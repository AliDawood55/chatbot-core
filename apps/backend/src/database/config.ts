export interface DatabaseConfig {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly user: 'chatbot_runtime' | 'chatbot_migrator';
  readonly password: string;
  readonly tls: boolean;
  readonly poolSize: number;
  readonly connectTimeoutMs: number;
  readonly queryTimeoutMs: number;
  readonly statementTimeoutMs: number;
}

export function loadDatabaseConfig(
  role: 'runtime' | 'migration',
  env: NodeJS.ProcessEnv = process.env,
): DatabaseConfig {
  function integer(name: string, fallback: number, max: number): number {
    const raw = env[name] ?? String(fallback);
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isInteger(value) || value < 1 || value > max) {
      throw new Error(`${name} must be an integer from 1 to ${max}`);
    }
    return value;
  }

  const host = env.DB_HOST ?? '127.0.0.1';
  if (!host || /[\s/\\]/.test(host)) throw new Error('DB_HOST must be a hostname or IP address');
  const database = env.DB_NAME ?? 'chatbot_core';
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(database)) throw new Error('DB_NAME must be a lowercase PostgreSQL identifier');
  const tls = env.DB_TLS ?? 'false';
  if (tls !== 'true' && tls !== 'false') throw new Error('DB_TLS must be true or false');

  const passwordKey = role === 'runtime' ? 'DB_RUNTIME_PASSWORD' : 'DB_MIGRATION_PASSWORD';
  const password = env[passwordKey];
  if (!password || !password.trim() || password.includes('\0')) throw new Error(`${passwordKey} must be set`);

  const statementTimeoutMs = role === 'runtime'
    ? integer('DB_STATEMENT_TIMEOUT_MS', 1_000, 60_000)
    : integer('DB_MIGRATION_TIMEOUT_MS', 30_000, 600_000);

  return {
    host, database, password, tls: tls === 'true',
    port: integer('DB_PORT', 5432, 65_535),
    user: role === 'runtime' ? 'chatbot_runtime' : 'chatbot_migrator',
    poolSize: role === 'runtime' ? integer('DB_POOL_SIZE', 5, 50) : 1,
    connectTimeoutMs: integer('DB_CONNECT_TIMEOUT_MS', 1_000, 30_000),
    statementTimeoutMs,
    queryTimeoutMs: statementTimeoutMs + 500,
  };
}
