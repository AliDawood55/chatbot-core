import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';
import type { Config } from '../config/env.js';
import { writeLog } from '../core/logger.js';
import type { Log } from '../core/logger.js';
import { HttpError } from '../errors/http-error.js';
import { compose } from '../middleware/compose.js';
import { createRouter } from '../router/router.js';
import type { Route } from '../router/router.js';
import { applySecurityHeaders } from '../security/headers.js';
import type { Middleware, RequestContext } from './context.js';
import { sendJson } from './json.js';

const health: Route['handler'] = (context) => sendJson(context, 200, { status: 'ok', probe: 'liveness' });
const defaultRoutes: readonly Route[] = [
  { method: 'GET', path: '/health', handler: health },
  { method: 'GET', path: '/api/v1', handler: (context) => sendJson(context, 200, { service: 'chatbot-core', version: 'v1' }) },
  { method: 'GET', path: '/api/v1/health', handler: health },
];

interface ServerOptions {
  readonly routes?: readonly Route[];
  readonly additionalRoutes?: readonly Route[];
  readonly middleware?: readonly Middleware[];
  readonly log?: Log;
  readonly checkReadiness?: () => Promise<void>;
}

export function createHttpServer(config: Config, options: ServerOptions = {}) {
  const log = options.log ?? writeLog;
  const readiness: Route = {
    method: 'GET', path: '/health/ready',
    handler: async (context) => {
      try {
        if (!options.checkReadiness) throw new Error('Database is unconfigured');
        await options.checkReadiness();
      } catch {
        throw new HttpError(503, 'SERVICE_UNAVAILABLE', 'Service is not ready');
      }
      sendJson(context, 200, { status: 'ok', probe: 'readiness' });
    },
  };
  const handle = compose(options.middleware ?? [], createRouter(options.routes ?? [...defaultRoutes, readiness, ...(options.additionalRoutes ?? [])]));
  const server = createServer({
    headersTimeout: config.headersTimeoutMs,
    requestTimeout: config.requestTimeoutMs,
    keepAliveTimeout: config.keepAliveTimeoutMs,
    connectionsCheckingInterval: Math.min(1_000, config.headersTimeoutMs),
  }, async (request, response) => {
    const started = performance.now();
    const context: RequestContext = {
      request, response, requestId: randomUUID(), bodyLimitBytes: config.bodyLimitBytes,
      params: {}, query: new URLSearchParams(),
    };
    applySecurityHeaders(response);
    response.setHeader('X-Request-Id', context.requestId);
    response.once('finish', () => {
      if (!server.listening) setImmediate(() => server.closeIdleConnections());
    });
    response.once('close', () => {
      log({
        event: 'http.request',
        requestId: context.requestId,
        method: request.method ?? 'UNKNOWN',
        route: context.routeTemplate ?? 'unmatched',
        status: response.headersSent ? response.statusCode : 0,
        outcome: response.writableFinished ? 'completed' : 'aborted',
        durationMs: Math.round(performance.now() - started),
      });
    });

    // A route may respond before consuming an unsolicited body. End that connection
    // rather than letting an unread body hold the keep-alive socket open.
    const hasBody = Boolean(request.headers['transfer-encoding']) || Number(request.headers['content-length']) > 0;
    if (hasBody) response.setHeader('Connection', 'close');

    try {
      await handle(context);
      if (!response.headersSent && !response.destroyed) throw new Error('Handler did not send a response');
    } catch (cause) {
      const error = cause instanceof HttpError
        ? cause
        : new HttpError(500, 'INTERNAL_ERROR', 'Internal server error');
      if (error.status >= 500) {
        log({ event: 'http.error', requestId: context.requestId, code: error.code });
      }
      if (response.destroyed || response.writableEnded) return;
      if (response.headersSent) {
        response.destroy();
        return;
      }
      sendJson(context, error.status, {
        error: { code: error.code, message: error.message, requestId: context.requestId },
      });
    }
  });
  return server;
}
