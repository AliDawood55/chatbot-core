import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';
import { inTransaction } from './pool.js';
import type { Database, QueryExecutor } from './pool.js';

interface Migration {
  readonly id: string;
  readonly name: string;
  readonly checksum: string;
  readonly sql: string;
}

interface AppliedMigration {
  id: string;
  name: string;
  checksum: string;
}

export class MigrationError extends Error {}

export async function discoverMigrations(directory: string): Promise<Migration[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const migrations: Migration[] = [];
  const ids = new Set<string>();
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    if (!/\.sql$/i.test(entry.name)) continue;
    const match = /^(\d{6})_[a-z][a-z0-9_]*\.sql$/.exec(entry.name);
    const id = match?.[1];
    if (!entry.isFile() || !id || id === '000000') throw new MigrationError('Invalid SQL migration filename');
    if (ids.has(id)) throw new MigrationError(`Duplicate migration ID ${id}`);
    ids.add(id);

    const bytes = await readFile(join(directory, entry.name));
    let sql: string;
    try {
      sql = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new MigrationError(`Migration ${id} must be UTF-8`);
    }
    if (!sql.trim()) throw new MigrationError(`Migration ${id} is empty`);
    const checksum = createHash('sha256').update(bytes).digest('hex');
    migrations.push({ id, name: entry.name, sql, checksum });
  }
  return migrations;
}

const ledger = 'chatbot_migrations.history';

async function appliedMigrations(session: QueryExecutor): Promise<AppliedMigration[]> {
  const existing = await session.query<{ present: boolean }>(
    'SELECT to_regclass($1) IS NOT NULL AS present', [ledger],
  );
  if (!existing.rows[0]?.present) return [];
  return (await session.query<AppliedMigration>(
    `SELECT id, name, checksum FROM ${ledger} ORDER BY id`,
  )).rows;
}

export async function runMigrations(database: Database, directory: string, command: 'apply' | 'status') {
  return database.withSession(async (session) => {
    // Serialize discovery, history validation and application on a dedicated session.
    await session.query('SELECT pg_advisory_lock($1::integer, $2::integer)', [6_383_831, 5002]);
    const migrations = await discoverMigrations(directory);
    const applied = await appliedMigrations(session);

    for (const [index, record] of applied.entries()) {
      const current = migrations[index];
      if (record.id !== current?.id || record.name !== current.name || record.checksum !== current.checksum) {
        throw new MigrationError(`Migration history differs at applied ID ${record.id}`);
      }
    }

    const pending = migrations.slice(applied.length);
    if (command === 'apply') {
      await session.query(`CREATE TABLE IF NOT EXISTS ${ledger} (
        id text PRIMARY KEY,
        name text NOT NULL UNIQUE,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    }
    if (command === 'apply' && pending.length > 0) {
      // SPI executes a multi-statement file while rejecting transaction control inside it.
      await session.query(`CREATE FUNCTION pg_temp.apply_migration(script text) RETURNS void
        LANGUAGE plpgsql AS $$ BEGIN EXECUTE script; END; $$`);
      for (const migration of pending) {
        await inTransaction(session, async (transaction) => {
          await transaction.query('SELECT pg_temp.apply_migration($1)', [migration.sql]);
          await transaction.query(
            `INSERT INTO ${ledger}(id, name, checksum) VALUES ($1, $2, $3)`,
            [migration.id, migration.name, migration.checksum],
          );
        });
      }
    }

    return migrations.map(({ id, name }, index) => ({
      id, name, state: command === 'apply' || index < applied.length ? 'applied' : 'pending',
    }));
    // Discard the session on every exit so its advisory lock cannot survive in the pool.
  }, true);
}
