import { randomUUID } from 'node:crypto';
import { answer } from '@chatbot-core/chatbot-engine';
import type { Language } from '@chatbot-core/chatbot-engine';
import type { Database } from '../../database/pool.js';

interface Message {
  id: string;
  position: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: Date;
  feedback?: -1 | 1 | null;
}

export async function findMessage(database: Database, userId: string, conversationId: string, messageId: string) {
  const { rows: [message] } = await database.query<Message>(
    `SELECT messages.id, messages.position, messages.role, messages.content,
            messages.created_at AS "createdAt", feedback.rating AS feedback
     FROM chatbot.conversations JOIN chatbot.messages ON messages.conversation_id = conversations.id
     LEFT JOIN chatbot.message_feedback AS feedback ON feedback.message_id = messages.id
     WHERE conversations.id = $1 AND conversations.user_id = $2 AND messages.id = $3`,
    [conversationId, userId, messageId],
  );
  return message;
}

export async function listMessages(database: Database, userId: string, conversationId: string, limit: number, before: number | null) {
  const { rows } = await database.query<{
    id: string | null; position: number | null; role: Message['role'] | null; content: string | null;
    createdAt: Date | null; feedback?: Message['feedback'];
  }>(
    `SELECT page.id, page.position, page.role, page.content, page.created_at AS "createdAt", feedback.rating AS feedback
     FROM chatbot.conversations
     LEFT JOIN LATERAL (
       SELECT id, position, role, content, created_at FROM chatbot.messages
       WHERE conversation_id = conversations.id AND ($3::integer IS NULL OR position < $3)
       ORDER BY position DESC LIMIT $4
     ) AS page ON true
     LEFT JOIN chatbot.message_feedback AS feedback ON feedback.message_id = page.id
     WHERE conversations.id = $1 AND conversations.user_id = $2
     ORDER BY page.position DESC`,
    [conversationId, userId, before, limit + 1],
  );
  if (rows.length === 0) return undefined;
  const items = rows.slice(0, limit).filter((row): row is Message => row.id !== null);
  const last = rows.length > limit ? items.at(-1) : undefined;
  return { items, nextCursor: last ? String(last.position) : null };
}

export async function appendTurn(database: Database, userId: string, conversationId: string, content: string, language?: Language) {
  return database.transaction(async (tx) => {
    const { rows: [allocated] } = await tx.query<{ position: number }>(
      `UPDATE chatbot.conversations SET next_position = next_position + 2
       WHERE id = $1 AND user_id = $2 RETURNING next_position - 2 AS position`,
      [conversationId, userId],
    );
    if (!allocated) return undefined;
    const { rows: [previous] } = await tx.query<{ knowledge_id: string | null }>(
      `SELECT knowledge_id FROM (
         SELECT knowledge_id, position, role FROM chatbot.messages WHERE conversation_id = $1
         ORDER BY position DESC LIMIT 8
       ) AS recent WHERE role = 'assistant' ORDER BY position DESC LIMIT 1`, [conversationId],
    );
    const reply = answer(content, language, previous?.knowledge_id ?? undefined);
    const userMessageId = randomUUID();
    const replyId = randomUUID();
    const { rows } = await tx.query<Message>(
      `INSERT INTO chatbot.messages(id, conversation_id, position, role, content, knowledge_id)
       VALUES ($1, $2, $3, 'user', $4, NULL), ($5, $2, $3 + 1, 'assistant', $6, $7)
       RETURNING id, position, role, content, created_at AS "createdAt"`,
      [userMessageId, conversationId, allocated.position, content, replyId, reply.text, reply.knowledgeId],
    );
    const message = rows.find(({ id }) => id === userMessageId);
    const response = rows.find(({ id }) => id === replyId);
    if (!message || !response) throw new Error('Both messages must be stored for a turn');
    return { message, reply: response };
  });
}
