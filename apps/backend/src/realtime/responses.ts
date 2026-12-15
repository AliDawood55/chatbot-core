import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Log } from '../core/logger.js';
import type { Database } from '../database/pool.js';
import { HttpError } from '../errors/http-error.js';
import { uuidPattern } from '../modules/conversations/routes.js';
import type { SessionAccess } from '../modules/auth/sessions.js';
import { findMessage } from '../modules/messages/messages.js';
import type { Route } from '../router/router.js';

const path = '/api/v1/conversations/:id/responses/:responseId/events';

function parts(text: string): string[] {
  const characters = Array.from(text);
  const chunks: string[] = [];
  for (let offset = 0; offset < characters.length; offset += 48) {
    chunks.push(characters.slice(offset, offset + 48).join(''));
  }
  return chunks;
}

export function createResponseStreamRoutes(database: Database, requireSession: SessionAccess, log?: Log): Route[] {
  const active = new Map<string, number>();
  let total = 0;

  return [{
    method: 'GET', path, async handler(context) {
      const { identity } = await requireSession(context);
      const { id, responseId } = context.params;
      const missing = () => new HttpError(404, 'NOT_FOUND', 'Assistant response not found');
      if (!id || !responseId || !uuidPattern.test(id) || !uuidPattern.test(responseId)) throw missing();
      const message = await findMessage(database, identity.id, id, responseId);
      if (message?.role !== 'assistant') throw missing();
      const chunks = parts(message.content);
      const rawOffset = context.request.headers['last-event-id'] ?? '0';
      const offset = Number(rawOffset);
      if (typeof rawOffset !== 'string' || !/^\d{1,3}$/.test(rawOffset) || offset > chunks.length + 1) {
        throw new HttpError(400, 'INVALID_EVENT_CURSOR', 'Last-Event-ID is invalid');
      }

      const { response } = context;
      const count = active.get(identity.id) ?? 0;
      if (context.request.method !== 'HEAD' && (total >= 100 || count >= 3)) {
        response.setHeader('Retry-After', '2');
        log?.({ event: 'sse.rejected', requestId: context.requestId, activeStreams: total });
        throw new HttpError(429, 'STREAM_LIMIT', 'Too many open response streams');
      }
      response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      response.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
      response.setHeader('X-Accel-Buffering', 'no');
      if (context.request.method === 'HEAD') {
        response.writeHead(200).end();
        return;
      }

      total += 1;
      active.set(identity.id, count + 1);
      const cancellation = new AbortController();
      const closed = () => cancellation.abort();
      response.once('close', closed);
      const signal = AbortSignal.any([cancellation.signal, AbortSignal.timeout(8_000)]);
      async function write(frame: string) {
        signal.throwIfAborted();
        if (!response.write(frame)) await once(response, 'drain', { signal });
      }

      let outcome = 'completed';
      try {
        log?.({ event: 'sse.opened', requestId: context.requestId, activeStreams: total });
        response.writeHead(200).flushHeaders();
        await write(': connected\n\n');
        for (let index = offset; index < chunks.length; index += 1) {
          await write('id: ' + (index + 1) + '\nevent: delta\ndata: ' + JSON.stringify({ text: chunks[index] }) + '\n\n');
          await sleep(15, undefined, { signal });
        }
        if (offset <= chunks.length) {
          await write('id: ' + (chunks.length + 1) + '\nevent: complete\ndata: ' + JSON.stringify({ id: message.id }) + '\n\n');
        }
        response.end();
      } catch {
        outcome = cancellation.signal.aborted || response.destroyed ? 'disconnected'
          : signal.aborted ? 'timed_out' : 'interrupted';
        if (!response.destroyed && !response.writableEnded) {
          if (response.writableNeedDrain || signal.aborted) response.destroy();
          else response.end('event: error\ndata: {"code":"STREAM_INTERRUPTED"}\n\n');
        }
      } finally {
        response.off('close', closed);
        total -= 1;
        const remaining = (active.get(identity.id) ?? 1) - 1;
        if (remaining) active.set(identity.id, remaining);
        else active.delete(identity.id);
        log?.({ event: 'sse.closed', requestId: context.requestId, outcome, activeStreams: total });
      }
    },
  }];
}
