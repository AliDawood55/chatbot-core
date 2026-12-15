import type { Log } from '../../core/logger.js';
import type { Database } from '../../database/pool.js';
import { HttpError } from '../../errors/http-error.js';
import { readJson, sendJson } from '../../http/json.js';
import type { Route } from '../../router/router.js';
import {
  cookieToken, loginChallengeSeconds, randomToken, requireCsrf, requireOrigin,
  sessionCsrf, sessionPath, sessionSeconds, setTokenCookie, tokenHash,
} from './cookies.js';
import type { AuthConfig } from './cookies.js';
import { createLoginLimit } from './login-limit.js';
import { normalizeUsername, validPassword, verifyPassword } from './password.js';
import type { Identity, SessionAccess } from './sessions.js';

const invalidCredentials = () => new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');

export function createAuthRoutes(database: Database, config: AuthConfig, requireSession: SessionAccess, log: Log): Route[] {
  const limitedLogin = createLoginLimit();
  return [
    { method: 'GET', path: sessionPath + '/csrf', handler(context) {
      const token = cookieToken(context, config.challenge) ?? randomToken();
      if (context.request.method !== 'HEAD') {
        setTokenCookie(context, config, config.challenge, token, loginChallengeSeconds);
      }
      sendJson(context, 200, { csrfToken: token });
    } },
    { method: 'POST', path: sessionPath, async handler(context) {
      requireOrigin(context, config);
      requireCsrf(context, cookieToken(context, config.challenge));
      const body = await readJson(context);
      const { username, password } = body && typeof body === 'object' ? body as Record<string, unknown> : {};
      const login = normalizeUsername(username);
      if (!login || !validPassword(password)) throw new HttpError(400, 'INVALID_INPUT', 'Username and password are required');

      const result = await limitedLogin(context, login, async () => {
        const { rows: [account] } = await database.query<{ id: string; password_hash: string }>(
          'SELECT id, password_hash FROM chatbot.users WHERE username = $1', [login],
        );
        if (!await verifyPassword(password, account?.password_hash) || !account) throw invalidCredentials();

        return database.transaction(async (tx) => {
          const { rows: [identity] } = await tx.query<Identity>(
            'SELECT id, username, role FROM chatbot.users WHERE id = $1 AND password_hash = $2 FOR UPDATE',
            [account.id, account.password_hash],
          );
          if (!identity) throw invalidCredentials();

          const prior = cookieToken(context, config.session);
          if (prior) await tx.query('DELETE FROM chatbot.sessions WHERE token_hash = $1', [tokenHash(prior)]);
          await tx.query(
            `DELETE FROM chatbot.sessions WHERE token_hash IN (
               SELECT token_hash FROM chatbot.sessions WHERE expires_at <= now()
               ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
             )`,
          );
          const token = randomToken();
          await tx.query(
            `INSERT INTO chatbot.sessions(token_hash, user_id, expires_at)
             VALUES ($1, $2, now() + $3 * interval '1 second')`,
            [tokenHash(token), identity.id, sessionSeconds],
          );
          return { identity, token };
        });
      });

      setTokenCookie(context, config, config.session, result.token, sessionSeconds);
      setTokenCookie(context, config, config.challenge, '', 0);
      log({ event: 'auth.signed_in', requestId: context.requestId });
      sendJson(context, 200, { user: result.identity, csrfToken: sessionCsrf(result.token) });
    } },
    { method: 'GET', path: sessionPath, async handler(context) {
      const { identity, csrfToken } = await requireSession(context);
      sendJson(context, 200, { user: identity, csrfToken });
    } },
    { method: 'DELETE', path: sessionPath, async handler(context) {
      const { hash } = await requireSession(context, true);
      await database.query('DELETE FROM chatbot.sessions WHERE token_hash = $1', [hash]);
      setTokenCookie(context, config, config.session, '', 0);
      log({ event: 'auth.signed_out', requestId: context.requestId });
      context.response.writeHead(204).end();
    } },
  ];
}
