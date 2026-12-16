import { randomUUID } from 'node:crypto';
import type { Database } from '../../database/pool.js';
import { HttpError } from '../../errors/http-error.js';
import type { RequestContext } from '../../http/context.js';
import { readJson, sendJson } from '../../http/json.js';
import type { Route } from '../../router/router.js';
import type { SessionAccess } from '../auth/sessions.js';
import { appendTurn, findMessage, listMessages } from '../messages/messages.js';

const path = '/api/v1/conversations';
const conversationPath = path + '/:id';
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const timestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const conversationFields = 'id, title, created_at AS "createdAt"';

interface Conversation {
  id: string;
  title: string;
  createdAt: Date;
}

function notFound(): HttpError {
  return new HttpError(404, 'NOT_FOUND', 'Conversation not found');
}

function conversationId(context: RequestContext): string {
  const { id } = context.params;
  if (!id || !uuidPattern.test(id)) throw notFound();
  return id.toLowerCase();
}

function pagination(query: URLSearchParams): { limit: number; cursor: string | null } {
  const raw = query.get('limit') ?? '30';
  if (!/^[1-9][0-9]?$|^100$/.test(raw) || query.getAll('limit').length > 1 || query.getAll('cursor').length > 1) {
    throw new HttpError(400, 'INVALID_PAGINATION', 'Invalid pagination parameters');
  }
  return { limit: Number(raw), cursor: query.get('cursor') };
}

function conversationCursor(cursor: string | null) {
  if (cursor === null) return [null, null] as const;
  const [time, id, extra] = cursor.split('~');
  const date = new Date(time ?? '');
  if (time && id && extra === undefined && timestampPattern.test(time) && uuidPattern.test(id) &&
      Number.isFinite(date.getTime()) && date.toISOString() === time) return [time, id] as const;
  throw new HttpError(400, 'INVALID_PAGINATION', 'Invalid conversation cursor');
}

function messageCursor(cursor: string | null): number | null {
  if (cursor === null) return null;
  if (/^[1-9]\d{0,9}$/.test(cursor) && Number(cursor) <= 2_147_483_647) return Number(cursor);
  throw new HttpError(400, 'INVALID_PAGINATION', 'Invalid message cursor');
}

async function readFields(context: RequestContext): Promise<Record<string, unknown>> {
  const body = await readJson(context);
  return body && typeof body === 'object' ? body as Record<string, unknown> : {};
}

function validateText(value: unknown, field: 'title' | 'content' | 'q', max: number): string {
  if (typeof value !== 'string' || !value.trim() || !value.isWellFormed() || value.includes('\0') ||
      Array.from(value).length > max) throw new HttpError(400, 'INVALID_INPUT', 'Invalid ' + field);
  return value;
}

export function createConversationRoutes(database: Database, requireSession: SessionAccess): Route[] {
  return [
    { method: 'GET', path, async handler(context) {
      const { identity } = await requireSession(context);
      const { limit, cursor } = pagination(context.query);
      const queryValues = context.query.getAll('q');
      const archived = context.query.getAll('archived');
      if (queryValues.length > 1) throw new HttpError(400, 'INVALID_INPUT', 'Invalid q');
      if (archived.length > 1 || (archived.length && archived[0] !== 'true')) {
        throw new HttpError(400, 'INVALID_INPUT', 'Invalid archived filter');
      }
      const query = queryValues[0];
      const search = query === undefined ? undefined : validateText(query, 'q', 120).trim();
      const parameters: (string | number | null)[] = [identity.id, ...conversationCursor(cursor), limit + 1];
      // Keep the unfiltered history on its existing indexed query path.
      const searchCondition = search === undefined ? '' : `
         AND (strpos(lower(title), lower($5::text)) > 0 OR EXISTS (
           SELECT 1 FROM chatbot.messages
           WHERE conversation_id = conversations.id AND strpos(lower(content), lower($5::text)) > 0
         ))`;
      if (search !== undefined) parameters.push(search);
      const { rows } = await database.query<Conversation>(
        `SELECT ${conversationFields} FROM chatbot.conversations
         WHERE user_id = $1 AND archived_at IS ${archived.length ? 'NOT NULL' : 'NULL'}
           AND ($2::timestamptz IS NULL OR (created_at, id) < ($2::timestamptz, $3::uuid))${searchCondition}
         ORDER BY created_at DESC, id DESC LIMIT $4`,
        parameters,
      );
      const items = rows.slice(0, limit);
      const last = rows.length > limit ? items.at(-1) : undefined;
      sendJson(context, 200, { items, nextCursor: last ? last.createdAt.toISOString() + '~' + last.id : null });
    } },
    { method: 'POST', path, async handler(context) {
      const { identity } = await requireSession(context, true);
      const title = validateText((await readFields(context)).title, 'title', 120).trim();
      const id = randomUUID();
      const { rows: [conversation] } = await database.query<Conversation>(
        `INSERT INTO chatbot.conversations(id, user_id, title) VALUES ($1, $2, $3) RETURNING ${conversationFields}`,
        [id, identity.id, title],
      );
      context.response.setHeader('Location', path + '/' + id);
      sendJson(context, 201, { conversation });
    } },
    { method: 'GET', path: conversationPath, async handler(context) {
      const { identity } = await requireSession(context);
      const { rows: [conversation] } = await database.query<Conversation>(
        `SELECT ${conversationFields} FROM chatbot.conversations WHERE id = $1 AND user_id = $2`,
        [conversationId(context), identity.id],
      );
      if (!conversation) throw notFound();
      sendJson(context, 200, { conversation });
    } },
    { method: 'PATCH', path: conversationPath, async handler(context) {
      const { identity } = await requireSession(context, true);
      const id = conversationId(context);
      const title = validateText((await readFields(context)).title, 'title', 120).trim();
      const { rows: [conversation] } = await database.query<Conversation>(
        `UPDATE chatbot.conversations SET title = $3 WHERE id = $1 AND user_id = $2 RETURNING ${conversationFields}`,
        [id, identity.id, title],
      );
      if (!conversation) throw notFound();
      sendJson(context, 200, { conversation });
    } },
    { method: 'DELETE', path: conversationPath, async handler(context) {
      const { identity } = await requireSession(context, true);
      const { rowCount } = await database.query(
        'DELETE FROM chatbot.conversations WHERE id = $1 AND user_id = $2', [conversationId(context), identity.id],
      );
      if (!rowCount) throw notFound();
      context.response.writeHead(204).end();
    } },
    { method: 'PATCH', path: conversationPath + '/archive', async handler(context) {
      const { identity } = await requireSession(context, true);
      const fields = await readFields(context);
      if (typeof fields.archived !== 'boolean') throw new HttpError(400, 'INVALID_INPUT', 'Archived must be boolean');
      const { rowCount } = await database.query(
        `UPDATE chatbot.conversations
         SET archived_at = CASE WHEN $3::boolean THEN COALESCE(archived_at, now()) ELSE NULL END
         WHERE id = $1 AND user_id = $2`, [conversationId(context), identity.id, fields.archived],
      );
      if (!rowCount) throw notFound();
      context.response.writeHead(204).end();
    } },
    { method: 'GET', path: conversationPath + '/messages', async handler(context) {
      const { identity } = await requireSession(context);
      const { limit, cursor } = pagination(context.query);
      const result = await listMessages(database, identity.id, conversationId(context), limit, messageCursor(cursor));
      if (!result) throw notFound();
      sendJson(context, 200, result);
    } },
    { method: 'POST', path: conversationPath + '/messages', async handler(context) {
      const { identity } = await requireSession(context, true);
      const id = conversationId(context);
      const fields = await readFields(context);
      const content = validateText(fields.content, 'content', 4000);
      const language = fields.language;
      if (language !== undefined && language !== 'ar' && language !== 'en') {
        throw new HttpError(400, 'INVALID_INPUT', 'Language must be ar or en');
      }
      const turn = await appendTurn(database, identity.id, id, content, language);
      if (!turn) throw notFound();
      context.response.setHeader('Location', path + '/' + id + '/messages/' + turn.message.id);
      sendJson(context, 201, turn);
    } },
    { method: 'GET', path: conversationPath + '/messages/:messageId', async handler(context) {
      const { identity } = await requireSession(context);
      const id = conversationId(context);
      const { messageId } = context.params;
      const missing = () => new HttpError(404, 'NOT_FOUND', 'Message not found');
      if (!messageId || !uuidPattern.test(messageId)) throw missing();
      const message = await findMessage(database, identity.id, id, messageId);
      if (!message) throw missing();
      sendJson(context, 200, { message });
    } },
  ];
}
