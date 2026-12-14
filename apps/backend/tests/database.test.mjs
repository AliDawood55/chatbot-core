import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadDatabaseConfig } from '../dist/database/config.js';
import { discoverMigrations } from '../dist/database/migrations.js';
import { inTransaction } from '../dist/database/pool.js';

test('database configuration separates role credentials and validates bounded timeouts', () => {
  const env = { DB_RUNTIME_PASSWORD: 'runtime', DB_MIGRATION_PASSWORD: 'migration' };
  const runtime = loadDatabaseConfig('runtime', env);
  const migration = loadDatabaseConfig('migration', { ...env, DB_TLS: 'true' });
  assert.equal(runtime.user, 'chatbot_runtime');
  assert.equal(runtime.password, 'runtime');
  assert.equal(runtime.host, '127.0.0.1');
  assert.equal(runtime.port, 5432);
  assert.equal(migration.user, 'chatbot_migrator');
  assert.equal(migration.password, 'migration');
  assert.equal(migration.poolSize, 1);
  assert.equal(migration.tls, true);
  assert.ok(migration.statementTimeoutMs > runtime.statementTimeoutMs);
  assert.throws(() => loadDatabaseConfig('runtime', {}), /DB_RUNTIME_PASSWORD/);
  for (const [key, value] of Object.entries({
    DB_TLS: 'optional', DB_PORT: '0', DB_POOL_SIZE: '51', DB_NAME: 'bad name',
    DB_CONNECT_TIMEOUT_MS: '0', DB_STATEMENT_TIMEOUT_MS: '61000',
  })) assert.throws(() => loadDatabaseConfig('runtime', { ...env, [key]: value }), new RegExp(key));
});

test('discovers ordered, checksummed files and rejects duplicate IDs and malformed SQL names', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'chatbot-migrations-unit-'));
  t.after(() => rm(directory, { recursive: true }));
  const write = (name, sql) => writeFile(join(directory, name), sql);
  await write('000020_second.sql', 'SELECT 2;');
  await write('000001_first.sql', 'SELECT 1;');
  await write('README.md', 'Ignored');
  const files = await discoverMigrations(directory);
  assert.deepEqual(files.map(({ id }) => id), ['000001', '000020']);
  assert.match(files[0].checksum, /^[0-9a-f]{64}$/);
  await write('000001_first.sql', 'SELECT 4;');
  assert.notEqual((await discoverMigrations(directory))[0].checksum, files[0].checksum);
  await write('malformed.sql', 'SELECT 1;');
  await assert.rejects(discoverMigrations(directory), /filename/);
  await rm(join(directory, 'malformed.sql'));
  await write('000020_duplicate.sql', 'SELECT 3;');
  await assert.rejects(discoverMigrations(directory), /Duplicate migration ID 000020/);
});

test('transaction helper commits successful work and preserves the original error on rollback failure', async () => {
  const statements = [];
  const session = { async query(sql) {
    statements.push(sql);
    if (sql === 'ROLLBACK') throw new Error('rollback failed');
    return { command: sql };
  } };
  assert.equal(await inTransaction(session, async (tx) => {
    await tx.query('work');
    return 42;
  }), 42);
  assert.deepEqual(statements.splice(0), ['BEGIN', 'work', 'COMMIT']);

  const failure = new Error('original');
  await assert.rejects(inTransaction(session, async () => { throw failure; }), (cause) => cause === failure);
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK']);
});
