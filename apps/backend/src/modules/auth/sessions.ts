import { HttpError } from '../../errors/http-error.js';
import type { Database } from '../../database/pool.js';
import type { RequestContext } from '../../http/context.js';
import { cookieToken, requireCsrf, requireOrigin, sessionCsrf, tokenHash } from './cookies.js';
import type { AuthConfig } from './cookies.js';

export interface Identity {
  readonly id: string;
  readonly username: string;
  readonly role: 'user' | 'admin';
}

export function createSessionAccess(database: Database, config: AuthConfig) {
  return async function requireSession(context: RequestContext, write = false) {
    if (write) requireOrigin(context, config);
    const token = cookieToken(context, config.session);
    if (!token) throw unauthorized();
    if (write) requireCsrf(context, sessionCsrf(token));

    const hash = tokenHash(token);
    const { rows: [identity] } = await database.query<Identity>(
      `SELECT users.id, users.username, users.role
       FROM chatbot.sessions JOIN chatbot.users ON users.id = sessions.user_id
       WHERE sessions.token_hash = $1 AND sessions.expires_at > clock_timestamp()`,
      [hash],
    );
    if (!identity) throw unauthorized();
    return { identity, hash, csrfToken: sessionCsrf(token) };
  };
}

export type SessionAccess = ReturnType<typeof createSessionAccess>;

export function unauthorized(): HttpError {
  return new HttpError(401, 'UNAUTHENTICATED', 'A valid session is required');
}
