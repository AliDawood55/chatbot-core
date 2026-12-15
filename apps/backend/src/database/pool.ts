import pg from 'pg';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { writeLog } from '../core/logger.js';
import type { Log } from '../core/logger.js';
import type { DatabaseConfig } from './config.js';

export interface QueryExecutor {
  query<Row extends QueryResultRow = QueryResultRow>(sql: string, values?: readonly unknown[]): Promise<QueryResult<Row>>;
}

export class DatabaseError extends Error {
  constructor(public readonly code: 'DATABASE_UNAVAILABLE' | 'DATABASE_TIMEOUT' | 'DATABASE_QUERY_FAILED') {
    super('Database operation failed');
  }
}

function safeError(cause: unknown): DatabaseError {
  if (cause instanceof DatabaseError) return cause;
  const code = (cause as { code?: string } | null)?.code;
  if (code === '57014' || (cause instanceof Error && /timeout|timed out/i.test(cause.message) && !code)) {
    return new DatabaseError('DATABASE_TIMEOUT');
  }
  if (!code || code.startsWith('08') || ['53300', '57P01', '57P02', '57P03', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT'].includes(code)) {
    return new DatabaseError('DATABASE_UNAVAILABLE');
  }
  return new DatabaseError('DATABASE_QUERY_FAILED');
}

export function createDatabase(config: DatabaseConfig, log: Log = writeLog) {
  const pool = new pg.Pool({
    host: config.host, port: config.port, database: config.database, user: config.user, password: config.password,
    ssl: config.tls ? { rejectUnauthorized: true } : false,
    max: config.poolSize,
    connectionTimeoutMillis: config.connectTimeoutMs,
    statement_timeout: config.statementTimeoutMs,
    query_timeout: config.queryTimeoutMs,
    idle_in_transaction_session_timeout: config.queryTimeoutMs,
    application_name: 'chatbot-core',
  });
  pool.on('error', (cause) => log({ event: 'database.idle_error', code: safeError(cause).code }));

  let closing: Promise<void> | undefined;

  async function withSession<T>(
    operation: (query: QueryExecutor, discardClient: () => void) => Promise<T>,
    discard = false,
  ): Promise<T> {
    let client: PoolClient;
    let broken = discard;
    try {
      client = await pool.connect();
    } catch (cause) {
      const error = safeError(cause);
      log({ event: 'database.connect_failed', code: error.code });
      throw error;
    }

    const checkedOut = client;
    const query: QueryExecutor['query'] = async (sql, values = []) => {
      try {
        return await checkedOut.query(sql, [...values]);
      } catch (cause) {
        const error = safeError(cause);
        // A client-side deadline or disconnect can leave an in-flight query on the wire.
        if (!(cause instanceof pg.DatabaseError) || error.code === 'DATABASE_UNAVAILABLE') broken = true;
        log({ event: 'database.query_failed', code: error.code });
        throw error;
      }
    };
    const discardClient = () => { broken = true; };
    checkedOut.on('error', discardClient);
    try {
      return await operation({ query }, discardClient);
    } finally {
      checkedOut.off('error', discardClient);
      checkedOut.release(broken);
    }
  }

  const query: QueryExecutor['query'] = (sql, values) => withSession((session) => session.query(sql, values));

  return {
    query,
    withSession,
    transaction<T>(operation: (query: QueryExecutor) => Promise<T>): Promise<T> {
      return withSession((session, discardClient) => inTransaction(session, operation, discardClient));
    },
    async checkConnectivity(): Promise<void> {
      await query('SELECT 1');
    },
    poolStats() {
      return { connections: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount, capacity: config.poolSize };
    },
    close(): Promise<void> {
      return closing ??= pool.end();
    },
  };
}

export async function inTransaction<T>(
  session: QueryExecutor, operation: (query: QueryExecutor) => Promise<T>, onRollbackFailure?: () => void,
): Promise<T> {
  await session.query('BEGIN');
  try {
    const result = await operation(session);
    if ((await session.query('COMMIT')).command !== 'COMMIT') throw new DatabaseError('DATABASE_QUERY_FAILED');
    return result;
  } catch (cause) {
    try {
      await session.query('ROLLBACK');
    } catch {
      onRollbackFailure?.();
    }
    throw cause;
  }
}

export type Database = ReturnType<typeof createDatabase>;
