import type { RequestContext } from '../../http/context.js';
import { HttpError } from '../../errors/http-error.js';

const minute = 60_000;

export function createLoginLimit(limits = { address: 30, account: 10, concurrent: 4 }, code = 'SIGN_IN_LIMIT') {
  const attempts = new Map<string, { used: number; expires: number }>();
  let nextSweep = 0;
  let active = 0;

  return async function limitedLogin<T>(context: RequestContext, username: string, operation: () => Promise<T>): Promise<T> {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [key, entry] of attempts) if (entry.expires <= now) attempts.delete(key);
      nextSweep = now + minute;
    }

    function consume(key: string, limit: number): void {
      const entry = attempts.get(key);
      if (!entry || entry.expires <= now) {
        if (!entry && attempts.size >= 10_000) throw limited(context, Math.ceil((nextSweep - now) / 1000), code);
        attempts.set(key, { used: 1, expires: now + minute });
      } else {
        if (entry.used >= limit) throw limited(context, Math.ceil((entry.expires - now) / 1000), code);
        entry.used += 1;
      }
    }

    if (active >= limits.concurrent) throw limited(context, 1, code);
    consume('address:' + context.request.socket.remoteAddress, limits.address);
    consume('account:' + username, limits.account);
    active += 1;
    try {
      return await operation();
    } finally {
      active -= 1;
    }
  };
}

function limited(context: RequestContext, seconds: number, code: string): HttpError {
  context.response.setHeader('Retry-After', String(seconds));
  return new HttpError(429, code, 'Too many attempts. Try again later');
}
