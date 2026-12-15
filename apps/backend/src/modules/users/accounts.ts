import { randomUUID } from 'node:crypto';
import type { Database } from '../../database/pool.js';
import { hashPassword } from '../auth/password.js';
import type { Identity } from '../auth/sessions.js';

export async function createAccount(database: Database, username: string, password: string, role: Identity['role'], email?: string) {
  const hash = await hashPassword(password);
  const { rowCount } = await database.query(
    'INSERT INTO chatbot.users(id, username, password_hash, role, email) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING',
    [randomUUID(), username, hash, role, email ?? null],
  );
  return rowCount === 1;
}

export async function changeRole(database: Database, username: string, role: Identity['role']) {
  return database.transaction(async (tx) => {
    const { rows: [account] } = await tx.query<{ id: string; role: Identity['role'] }>(
      'SELECT id, role FROM chatbot.users WHERE username = $1 FOR UPDATE', [username],
    );
    if (!account) return false;
    if (account.role !== role) {
      await tx.query('UPDATE chatbot.users SET role = $1 WHERE id = $2', [role, account.id]);
      await tx.query('DELETE FROM chatbot.sessions WHERE user_id = $1', [account.id]);
    }
    return true;
  });
}
