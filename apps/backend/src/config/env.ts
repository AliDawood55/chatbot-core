import { isIP } from 'node:net';

export interface Config {
  readonly environment: 'development' | 'test' | 'production';
  readonly host: string;
  readonly port: number;
  readonly bodyLimitBytes: number;
  readonly headersTimeoutMs: number;
  readonly requestTimeoutMs: number;
  readonly keepAliveTimeoutMs: number;
  readonly shutdownTimeoutMs: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  function integer(name: string, fallback: number, max: number, min = 1): number {
    const raw = env[name] ?? String(fallback);
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isInteger(value) || value < min || value > max) {
      throw new Error(`${name} must be an integer from ${min} to ${max}`);
    }
    return value;
  }

  const environment = env.NODE_ENV ?? 'development';
  if (environment !== 'development' && environment !== 'test' && environment !== 'production') {
    throw new Error('NODE_ENV must be development, test or production');
  }
  const host = env.HOST ?? '127.0.0.1';
  if (host !== 'localhost' && (!isIP(host) || host.includes('%'))) {
    throw new Error('HOST must be an IP address or localhost');
  }
  const requestTimeoutMs = integer('HTTP_REQUEST_TIMEOUT_MS', 30_000, 300_000);
  const headersTimeoutMs = integer('HTTP_HEADERS_TIMEOUT_MS', Math.min(10_000, requestTimeoutMs), requestTimeoutMs);

  return Object.freeze({
    environment,
    host,
    port: integer('PORT', 3000, 65_535, environment === 'test' ? 0 : 1),
    bodyLimitBytes: integer('HTTP_BODY_LIMIT_BYTES', 65_536, 10_485_760),
    headersTimeoutMs,
    requestTimeoutMs,
    keepAliveTimeoutMs: integer('HTTP_KEEP_ALIVE_TIMEOUT_MS', 5_000, 120_000),
    shutdownTimeoutMs: integer('HTTP_SHUTDOWN_TIMEOUT_MS', 10_000, 120_000),
  });
}
