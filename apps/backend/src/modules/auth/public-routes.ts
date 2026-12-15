import { answer } from '@chatbot-core/chatbot-engine';
import type { Log } from '../../core/logger.js';
import type { Database } from '../../database/pool.js';
import { HttpError } from '../../errors/http-error.js';
import type { RequestContext } from '../../http/context.js';
import { readJson, sendJson } from '../../http/json.js';
import type { Route } from '../../router/router.js';
import { createAccount } from '../users/accounts.js';
import { cookieToken, requireCsrf, requireOrigin } from './cookies.js';
import type { AuthConfig } from './cookies.js';
import { createLoginLimit } from './login-limit.js';
import { normalizeUsername, validPassword } from './password.js';
import { changePasswordFromCode, issueCode, normalizeEmail, recoverySeconds } from './recovery.js';
import type { RecoveryDelivery } from './recovery.js';

const invalid = () => new HttpError(400, 'INVALID_INPUT', 'Check the supplied fields');
const unavailable = () => new HttpError(503, 'RECOVERY_UNAVAILABLE', 'Password recovery is unavailable');

export function createPublicRoutes(database: Database, config: AuthConfig, log: Log, recovery?: RecoveryDelivery): Route[] {
  const registrationLimit = createLoginLimit({ address: 20, account: 5, concurrent: 4 }, 'RATE_LIMIT');
  const requestLimit = createLoginLimit({ address: 20, account: 3, concurrent: 8 }, 'RATE_LIMIT');
  const verificationLimit = createLoginLimit({ address: 40, account: 10, concurrent: 4 }, 'RATE_LIMIT');
  const guestLimit = createLoginLimit({ address: 90, account: 90, concurrent: 12 }, 'RATE_LIMIT');

  async function fields(context: RequestContext) {
    requireOrigin(context, config);
    requireCsrf(context, cookieToken(context, config.challenge));
    const body = await readJson(context);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    return body as Record<string, unknown>;
  }

  return [
    { method: 'POST', path: '/api/v1/accounts', async handler(context) {
      const { username, email: rawEmail, password } = await fields(context);
      const name = normalizeUsername(username);
      const email = normalizeEmail(rawEmail);
      if (!name || !email || !validPassword(password, 15)) throw invalid();

      const created = await registrationLimit(context, name, () => createAccount(database, name, password, 'user', email));
      if (!created) throw new HttpError(409, 'ACCOUNT_UNAVAILABLE', 'Username or email is unavailable');
      sendJson(context, 201, { username: name });
    } },
    { method: 'POST', path: '/api/v1/password-reset/requests', async handler(context) {
      const email = normalizeEmail((await fields(context)).email);
      if (!email) throw invalid();
      if (!recovery) throw unavailable();

      await requestLimit(context, email, async () => {
        sendJson(context, 202, { expiresIn: recoverySeconds });
        try {
          await issueCode(database, recovery, email);
        } catch {
          log({ event: 'auth.reset_delivery_failed', requestId: context.requestId });
        }
      });
    } },
    { method: 'POST', path: '/api/v1/password-reset/confirm', async handler(context) {
      const { email: rawEmail, code, password } = await fields(context);
      const email = normalizeEmail(rawEmail);
      if (!email || typeof code !== 'string' || !/^\d{8}$/.test(code) || !validPassword(password, 15)) throw invalid();
      if (!recovery) throw unavailable();

      const changed = await verificationLimit(context, email, () =>
        changePasswordFromCode(database, recovery.secret, email, code, password));
      if (!changed) throw new HttpError(400, 'INVALID_RESET_CODE', 'The code is invalid or expired');
      log({ event: 'auth.password_reset', requestId: context.requestId });
      context.response.writeHead(204).end();
    } },
    { method: 'POST', path: '/api/v1/guest/replies', async handler(context) {
      const { content, language, previousKnowledgeId } = await fields(context);
      if (typeof content !== 'string' || !content.trim() || !content.isWellFormed() || Array.from(content).length > 4000 ||
          (language !== 'ar' && language !== 'en') ||
          (previousKnowledgeId !== undefined && (typeof previousKnowledgeId !== 'string' || previousKnowledgeId.length > 80))) {
        throw invalid();
      }

      await guestLimit(context, context.request.socket.remoteAddress ?? 'guest', async () => {
        const { text, knowledgeId } = answer(content, language, previousKnowledgeId);
        sendJson(context, 200, { text, knowledgeId });
      });
    } },
  ];
}
