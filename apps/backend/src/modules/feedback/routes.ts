import type { Database } from '../../database/pool.js';
import { HttpError } from '../../errors/http-error.js';
import { readJson } from '../../http/json.js';
import type { Route } from '../../router/router.js';
import type { SessionAccess } from '../auth/sessions.js';
import { uuidPattern } from '../conversations/routes.js';

export function createFeedbackRoutes(database: Database, requireSession: SessionAccess): Route[] {
  return [{
    method: 'POST', path: '/api/v1/messages/:id/feedback', async handler(context) {
      const { identity } = await requireSession(context, true);
      const id = context.params.id;
      const missing = () => new HttpError(404, 'NOT_FOUND', 'Assistant message not found');
      if (!id || !uuidPattern.test(id)) throw missing();
      const body = await readJson(context);
      const rating = body && typeof body === 'object' ? (body as Record<string, unknown>).rating : undefined;
      if (rating !== 1 && rating !== -1) throw new HttpError(400, 'INVALID_INPUT', 'Rating must be 1 or -1');
      const updated = await database.transaction(async (tx) => {
        const { rowCount } = await tx.query(
          `SELECT conversations.id FROM chatbot.messages JOIN chatbot.conversations
           ON conversations.id = messages.conversation_id
           WHERE messages.id = $1 AND messages.role = 'assistant' AND conversations.user_id = $2
           FOR KEY SHARE OF conversations`, [id, identity.id],
        );
        if (!rowCount) return false;
        await tx.query(
          `INSERT INTO chatbot.message_feedback(message_id, rating) VALUES ($1, $2)
           ON CONFLICT (message_id) DO UPDATE SET rating = EXCLUDED.rating, updated_at = clock_timestamp()`,
          [id, rating],
        );
        return true;
      });
      if (!updated) throw missing();
      context.response.writeHead(204).end();
    },
  }];
}
