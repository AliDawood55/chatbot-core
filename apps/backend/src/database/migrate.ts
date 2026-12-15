import { fileURLToPath } from 'node:url';
import { writeLog } from '../core/logger.js';
import { loadDatabaseConfig } from './config.js';
import { MigrationError, runMigrations } from './migrations.js';
import { createDatabase, DatabaseError } from './pool.js';

async function main(): Promise<void> {
  const [command, ...extra] = process.argv.slice(2);
  if ((command !== 'status' && command !== 'apply') || extra.length > 0) {
    throw new MigrationError('Usage: npm run db:migrate -- <status|apply>');
  }
  let config;
  try {
    config = loadDatabaseConfig('migration');
  } catch (error) {
    throw new MigrationError((error as Error).message);
  }
  const database = createDatabase(config);
  const directory = fileURLToPath(new URL('../../../../database/migrations/', import.meta.url));
  try {
    const migrations = await runMigrations(database, directory, command);
    for (const migration of migrations) writeLog({ event: 'migration.status', ...migration });
    const applied = migrations.filter(({ state }) => state === 'applied').length;
    writeLog({ event: 'migration.complete', applied, pending: migrations.length - applied });
  } finally {
    await database.close();
  }
}

void main().catch((cause: unknown) => {
  const reason = cause instanceof MigrationError ? cause.message
    : cause instanceof DatabaseError ? cause.code : 'MIGRATION_FAILED';
  writeLog({ event: 'migration.failed', reason });
  process.exitCode = 1;
});
