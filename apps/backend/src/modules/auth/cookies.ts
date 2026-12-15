import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Config } from '../../config/env.js';
import { HttpError } from '../../errors/http-error.js';
import type { RequestContext } from '../../http/context.js';

export const sessionPath = '/api/v1/session';
export const sessionSeconds = 12 * 60 * 60;
export const loginChallengeSeconds = 10 * 60;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export function loadAuthConfig(config: Config, env: NodeJS.ProcessEnv = process.env) {
  const configured = env.APP_ORIGIN;
  const raw = configured ?? (config.environment === 'production' ? '' : 'http://127.0.0.1:' + config.port);
  const origin = URL.parse(raw);
  const loopbackHttp = origin?.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname);
  if (!origin || origin.origin !== raw || (origin.protocol !== 'https:' &&
      (config.environment === 'production' || !loopbackHttp))) {
    throw new Error('APP_ORIGIN must be a canonical HTTPS origin or a loopback HTTP origin for local development');
  }
  const secure = origin.protocol === 'https:';
  return { origin: raw, secure, session: secure ? '__Host-chatbot_session' : 'chatbot_session',
    challenge: secure ? '__Host-chatbot_login_csrf' : 'chatbot_login_csrf' };
}

export type AuthConfig = ReturnType<typeof loadAuthConfig>;

export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

export function tokenHash(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

export function sessionCsrf(token: string): string {
  return createHash('sha256').update('chatbot-core/session-csrf/v1\0').update(token).digest('base64url');
}

export function cookieToken(context: RequestContext, name: string): string | undefined {
  let value: string | undefined;
  for (const segment of context.request.headers.cookie?.split(';') ?? []) {
    const pair = segment.trim();
    if (!pair.startsWith(name + '=')) continue;
    const token = pair.slice(name.length + 1);
    if (value || !tokenPattern.test(token)) return undefined;
    value = token;
  }
  return value;
}

export function setTokenCookie(context: RequestContext, config: AuthConfig, name: string, token: string, age: number): void {
  const flags = config.secure ? '; Secure' : '';
  context.response.appendHeader('Set-Cookie', name + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + flags);
}

export function requireOrigin(context: RequestContext, config: AuthConfig): void {
  if (context.request.headers.origin !== config.origin) throw csrfError();
}

export function requireCsrf(context: RequestContext, expected: string | undefined): void {
  const supplied = context.request.headers['x-csrf-token'];
  if (!expected || typeof supplied !== 'string' || !tokenPattern.test(supplied) ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) throw csrfError();
}

function csrfError(): HttpError {
  return new HttpError(403, 'CSRF_REJECTED', 'Request origin or CSRF proof is invalid');
}
