import { writeLog } from '../../core/logger.js';
import { loadDatabaseConfig } from '../../database/config.js';
import { createDatabase, DatabaseError } from '../../database/pool.js';
import { normalizeUsername, validPassword } from '../auth/password.js';
import { changeRole, createAccount } from './accounts.js';

async function passwordFromStdin(): Promise<string> {
  if (process.stdin.isTTY) throw new Error('Pipe the password to stdin from a secret prompt or secret store');
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    bytes += chunk.length;
    if (bytes > 1026) throw new Error('Password input exceeds 1024 UTF-8 bytes');
    chunks.push(chunk);
  }
  const password = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(Buffer.concat(chunks, bytes)).replace(/\r?\n$/, '');
  if (!validPassword(password, 15)) throw new Error('Use a password with at least 15 characters and at most 1024 UTF-8 bytes');
  return password;
}

async function main() {
  const [command, user, role = 'user', ...extra] = process.argv.slice(2);
  const username = normalizeUsername(user);
  if ((command !== 'create' && command !== 'set-role') || !username || (role !== 'user' && role !== 'admin') || extra.length) {
    throw new Error('Usage: npm run users:manage -- <create|set-role> <username> [user|admin]');
  }
  const password = command === 'create' ? await passwordFromStdin() : undefined;
  const database = createDatabase(loadDatabaseConfig('runtime'));
  try {
    const success = password === undefined
      ? await changeRole(database, username, role)
      : await createAccount(database, username, password, role);
    if (!success) throw new Error(command === 'create' ? 'Username is already in use' : 'Account does not exist');
    writeLog({ event: 'account.updated', command });
  } finally {
    await database.close();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof DatabaseError ? error.code : error instanceof Error ? error.message : 'Unknown error';
  writeLog({ event: 'account.update_failed', message });
  process.exitCode = 1;
});
