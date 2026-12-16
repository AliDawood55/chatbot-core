import { randomUUID } from 'node:crypto';
import type { Database } from '../../database/pool.js';
import { HttpError } from '../../errors/http-error.js';
import type { CatalogEntry } from './planner.js';

export interface FileSummary { id: string; name: string; format: string; createdAt: Date; catalog: CatalogEntry['sheets'] }
export interface SavedFile extends FileSummary { bytes: Buffer; report: string }
export interface SavedTurn { id: string; question: string; answer: unknown; createdAt: Date }
export type Scope = { conversation: string; owner: string } | { guest: string };

const filesLimit = 6;
const turnsLimit = 30;
const expiresAfter = 30 * 60 * 1000;
const fields = 'id, name, format, catalog, created_at AS "createdAt"';

export function createDatasetHistory(db: Database) {
  const guests = new Map<string, { files: SavedFile[]; turns: SavedTurn[]; expires: number }>();

  function guest(key: string, create = false) {
    const now = Date.now();
    for (const [id, session] of guests) if (session.expires <= now) guests.delete(id);
    const existing = guests.get(key);
    if (existing) return existing;
    const fresh = { files: [], turns: [], expires: now + expiresAfter };
    if (create) {
      if (guests.size >= 12) throw new HttpError(429, 'DATASET_BUSY', 'Guest dataset capacity is full');
      guests.set(key, fresh);
    }
    return fresh;
  }

  async function list(scope: Scope) {
    if ('guest' in scope) {
      const session = guest(scope.guest);
      return { files: session.files.map(({ id, name, format, catalog, createdAt }) => ({ id, name, format, catalog, createdAt })), turns: session.turns };
    }
    const [files, turns] = await Promise.all([
      db.query<FileSummary>(`SELECT ${fields} FROM chatbot.conversation_datasets WHERE conversation_id = $1 ORDER BY created_at, id`, [scope.conversation]),
      db.query<SavedTurn>(`SELECT id, question, answer, created_at AS "createdAt" FROM chatbot.dataset_questions
        WHERE conversation_id = $1 ORDER BY created_at, id`, [scope.conversation]),
    ]);
    return { files: files.rows, turns: turns.rows };
  }

  async function file(scope: Scope, id: string) {
    const result = 'guest' in scope ? guest(scope.guest).files.find(item => item.id === id) :
      (await db.query<SavedFile>(`SELECT ${fields}, file_data AS bytes, report FROM chatbot.conversation_datasets
        WHERE conversation_id = $1 AND id = $2`, [scope.conversation, id])).rows[0];
    if (!result) throw new HttpError(404, 'DATASET_NOT_FOUND', 'Dataset not found');
    return result;
  }

  async function saveFile(scope: Scope, input: Omit<SavedFile, 'id' | 'createdAt'>) {
    const item = { ...input, id: randomUUID(), createdAt: new Date() };
    if ('guest' in scope) {
      const session = guest(scope.guest, true);
      const size = [...guests.values()].flatMap(item => item.files)
        .reduce((sum, file) => sum + file.bytes.length + Buffer.byteLength(file.report), 0);
      if (session.files.length >= filesLimit ||
          size + input.bytes.length + Buffer.byteLength(input.report) > 64 * 1024 * 1024) throw full();
      session.files.push(item);
    } else {
      await db.transaction(async tx => {
        const lock = await tx.query('SELECT id FROM chatbot.conversations WHERE id = $1 AND user_id = $2 FOR UPDATE',
          [scope.conversation, scope.owner]);
        if (!lock.rows.length) throw new HttpError(404, 'NOT_FOUND', 'Conversation not found');
        const count = await tx.query<{ total: number }>(
          'SELECT count(*)::int AS total FROM chatbot.conversation_datasets WHERE conversation_id = $1', [scope.conversation]);
        if ((count.rows[0]?.total ?? 0) >= filesLimit) throw full();
        await tx.query(`INSERT INTO chatbot.conversation_datasets(id, conversation_id, name, format, file_data, report, catalog, created_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [item.id, scope.conversation, item.name, item.format, item.bytes, item.report, JSON.stringify(item.catalog), item.createdAt]);
      });
    }
    return { id: item.id, name: item.name, createdAt: item.createdAt };
  }

  async function saveTurn(scope: Scope, question: string, answer: unknown) {
    const turn = { id: randomUUID(), createdAt: new Date(), question, answer };
    if ('guest' in scope) {
      const session = guest(scope.guest, true);
      if (session.turns.length >= turnsLimit) throw full();
      session.turns.push(turn);
    } else {
      await db.transaction(async tx => {
        const lock = await tx.query('SELECT id FROM chatbot.conversations WHERE id = $1 AND user_id = $2 FOR UPDATE',
          [scope.conversation, scope.owner]);
        if (!lock.rows.length) throw new HttpError(404, 'NOT_FOUND', 'Conversation not found');
        const count = await tx.query<{ total: number }>(
          'SELECT count(*)::int AS total FROM chatbot.dataset_questions WHERE conversation_id = $1', [scope.conversation]);
        if ((count.rows[0]?.total ?? 0) >= turnsLimit) throw full();
        await tx.query(`INSERT INTO chatbot.dataset_questions(id, conversation_id, question, answer, created_at)
          VALUES ($1, $2, $3, $4, $5)`, [turn.id, scope.conversation, question, answer, turn.createdAt]);
      });
    }
    return turn;
  }

  return { list, file, saveFile, saveTurn };
}

function full() {
  return new HttpError(409, 'DATASET_CONVERSATION_LIMIT', 'Dataset history is full for this conversation');
}
