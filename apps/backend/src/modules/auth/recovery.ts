import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Database } from '../../database/pool.js';
import { hashPassword } from './password.js';

export const recoverySeconds = 60;

export interface RecoveryDelivery {
  readonly secret: string;
  send(email: string, code: string): Promise<void>;
}

export function normalizeEmail(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9_+%.-]{1,64}@[a-z0-9][a-z0-9.-]*\.[a-z]{2,63}$/.test(email)) return undefined;
  return email;
}

function codeHash(secret: string, email: string, code: string): Buffer {
  return createHmac('sha256', secret).update('chatbot-core/reset/v1\0').update(email).update('\0').update(code).digest();
}

export async function issueCode(database: Database, delivery: RecoveryDelivery, email: string): Promise<void> {
  const code = String(randomInt(100_000_000)).padStart(8, '0');
  const hash = codeHash(delivery.secret, email, code);
  const { rows: [issued] } = await database.query<{ user_id: string }>(
    `INSERT INTO chatbot.password_resets AS resets (user_id, code_hash, expires_at)
     SELECT id, $2, clock_timestamp() + $3 * interval '1 second' FROM chatbot.users WHERE email = $1
     ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0
       WHERE resets.expires_at <= clock_timestamp()
     RETURNING user_id`,
    [email, hash, recoverySeconds],
  );
  if (!issued) return;
  try {
    await delivery.send(email, code);
  } catch (error) {
    await database.query('DELETE FROM chatbot.password_resets WHERE user_id = $1 AND code_hash = $2', [issued.user_id, hash]);
    throw error;
  }
}

export async function changePasswordFromCode(database: Database, secret: string, email: string, code: string, password: string) {
  const candidate = codeHash(secret, email, code);
  return database.transaction(async (tx) => {
    const { rows: [reset] } = await tx.query<{ user_id: string; code_hash: Buffer }>(
      `SELECT r.user_id, r.code_hash FROM chatbot.password_resets r
       JOIN chatbot.users u ON u.id = r.user_id
       WHERE u.email = $1 AND r.attempts < 5 AND r.expires_at > clock_timestamp() FOR UPDATE OF r`, [email],
    );
    if (!reset) return false;
    if (!timingSafeEqual(candidate, reset.code_hash)) {
      await tx.query('UPDATE chatbot.password_resets SET attempts = attempts + 1 WHERE user_id = $1', [reset.user_id]);
      return false;
    }
    const passwordHash = await hashPassword(password);
    const { rowCount } = await tx.query(
      'DELETE FROM chatbot.password_resets WHERE user_id = $1 AND expires_at > clock_timestamp()', [reset.user_id],
    );
    if (!rowCount) return false;
    await tx.query('UPDATE chatbot.users SET password_hash = $2 WHERE id = $1', [reset.user_id, passwordHash]);
    await tx.query('DELETE FROM chatbot.sessions WHERE user_id = $1', [reset.user_id]);
    return true;
  });
}
