import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig } from '../../apps/backend/dist/config/env.js';
import { createShutdown, startServer } from '../../apps/backend/dist/core/lifecycle.js';
import { loadDatabaseConfig } from '../../apps/backend/dist/database/config.js';
import { runMigrations } from '../../apps/backend/dist/database/migrations.js';
import { createDatabase, DatabaseError } from '../../apps/backend/dist/database/pool.js';
import { createHttpServer } from '../../apps/backend/dist/http/server.js';

assert.match(process.env.DB_NAME ?? '', /^chatbot_core_test_[a-z0-9]+$/, 'Use a fresh isolated Compose database');

test('isolated PostgreSQL migration, query, transaction, authorization and readiness lifecycle', { timeout: 25_000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'chatbot-pg-test-'));
  const records = [];
  const log = (entry) => records.push(entry);
  const runtimeConfig = loadDatabaseConfig('runtime', { ...process.env, DB_POOL_SIZE: '1', DB_STATEMENT_TIMEOUT_MS: '250' });
  const runtime = createDatabase(runtimeConfig, log);
  const migrator = createDatabase(loadDatabaseConfig('migration'), log);
  const secondMigrator = createDatabase(loadDatabaseConfig('migration'), log);
  const httpConfig = loadConfig({ NODE_ENV: 'test', PORT: '0' });
  let dependency = runtime;
  const server = createHttpServer(httpConfig, { log, checkReadiness: () => dependency.checkConnectivity() });
  const stop = createShutdown(server, 1_000, runtime.close);
  t.after(async () => {
    await stop();
    await Promise.all([migrator.close(), secondMigrator.close()]);
    await rm(directory, { recursive: true });
  });

  const first = '000001_integration_fixture.sql';
  const firstSql = 'CREATE TABLE integration_probe (id integer PRIMARY KEY, value text NOT NULL); SELECT pg_sleep(0.2);';
  await writeFile(join(directory, first), firstSql);
  assert.equal((await runMigrations(migrator, directory, 'status'))[0].state, 'pending');
  const applications = await Promise.all([
    runMigrations(migrator, directory, 'apply'),
    runMigrations(secondMigrator, directory, 'apply'),
  ]);
  assert.deepEqual(applications[0], applications[1]);
  assert.equal(applications[0][0].state, 'applied');
  assert.equal((await migrator.query('SELECT count(*)::int AS entries FROM chatbot_migrations.history')).rows[0].entries, 1);
  assert.deepEqual(await runMigrations(migrator, directory, 'apply'), applications[0]);

  const target = await runtime.query('SELECT current_database() AS db, current_user AS role');
  assert.deepEqual(target.rows[0], { db: process.env.DB_NAME, role: 'chatbot_runtime' });
  const privateValue = "quoted ' value \\ café";
  await runtime.transaction(async (tx) => {
    await tx.query('INSERT INTO integration_probe (id, value) VALUES ($1, $2)', [1, privateValue]);
  });
  assert.equal((await runtime.query('SELECT value FROM integration_probe WHERE id = $1', [1])).rows[0].value, privateValue);
  await assert.rejects(runtime.transaction(async (tx) => {
    await tx.query('INSERT INTO integration_probe (id, value) VALUES ($1, $2)', [2, 'rolled_back']);
    await tx.query('INSERT INTO integration_probe (id, value) VALUES ($1, $2)', [1, privateValue]);
  }), { code: 'DATABASE_QUERY_FAILED' });
  assert.equal((await runtime.query('SELECT count(*)::int AS rows FROM integration_probe')).rows[0].rows, 1);
  await assert.rejects(runtime.query('SELECT * FROM chatbot_migrations.history'), { code: 'DATABASE_QUERY_FAILED' });
  await assert.rejects(runtime.query('CREATE TABLE forbidden_runtime_ddl (id integer)'), { code: 'DATABASE_QUERY_FAILED' });
  await assert.rejects(runtime.query('SELECT pg_sleep(2)'), { code: 'DATABASE_TIMEOUT' });
  await runtime.checkConnectivity();
  assert.deepEqual(runtime.poolStats(), { connections: 1, idle: 1, waiting: 0, capacity: 1 });

  const acquired = Promise.withResolvers();
  const release = Promise.withResolvers();
  const heldClient = runtime.withSession(async () => {
    acquired.resolve();
    await release.promise;
  });
  await acquired.promise;
  const queuedQuery = runtime.checkConnectivity();
  try {
    assert.deepEqual(runtime.poolStats(), { connections: 1, idle: 0, waiting: 1, capacity: 1 });
  } finally {
    release.resolve();
    await Promise.all([heldClient, queuedQuery]);
  }

  await writeFile(join(directory, first), firstSql + '\n-- changed');
  await assert.rejects(runMigrations(migrator, directory, 'status'), /history differs at applied ID 000001/);
  await writeFile(join(directory, first), firstSql);

  const second = join(directory, '000002_rollback_fixture.sql');
  for (const failingSql of ['SELECT 1 / 0;', 'COMMIT;']) {
    await writeFile(second, 'CREATE TABLE rollback_probe (id integer); ' + failingSql);
    await assert.rejects(runMigrations(migrator, directory, 'apply'), DatabaseError);
    assert.equal((await migrator.query("SELECT to_regclass('chatbot.rollback_probe') AS relation")).rows[0].relation, null);
    assert.equal((await runMigrations(migrator, directory, 'status'))[1].state, 'pending');
  }
  await writeFile(second, 'CREATE TABLE rollback_probe (id integer);');
  assert.equal((await runMigrations(migrator, directory, 'apply'))[1].state, 'applied');

  const address = await startServer(server, httpConfig);
  const url = `http://127.0.0.1:${address.port}`;
  let response = await fetch(url + '/health/ready');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', probe: 'readiness' });

  // Use a real PostgreSQL connection that fails authentication, without changing the database.
  dependency = createDatabase({ ...runtimeConfig, password: 'unused-test-credential' }, log);
  t.after(dependency.close);
  response = await fetch(url + '/health/ready');
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    error: { code: 'SERVICE_UNAVAILABLE', message: 'Service is not ready', requestId: response.headers.get('x-request-id') },
  });
  response = await fetch(url + '/health');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).probe, 'liveness');
  assert.ok(records.some(({ event }) => event === 'database.query_failed'));
  assert.ok(records.some(({ event }) => event === 'database.connect_failed'));
  assert.doesNotMatch(JSON.stringify(records), /quoted|rolled_back|SELECT|unused-test-credential/);
  await stop();
  assert.equal(server.listening, false);
  await assert.rejects(runtime.checkConnectivity(), { code: 'DATABASE_UNAVAILABLE' });
});
