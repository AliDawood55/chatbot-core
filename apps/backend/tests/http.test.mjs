import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { createConnection } from 'node:net';
import { test } from 'node:test';
import { loadConfig } from '../dist/config/env.js';
import { createShutdown, startServer } from '../dist/core/lifecycle.js';
import { readJson, sendJson } from '../dist/http/json.js';
import { createHttpServer } from '../dist/http/server.js';

async function fixture(t, options = {}, env = {}) {
  const config = loadConfig({ NODE_ENV: 'test', PORT: '0', ...env });
  const records = [];
  const server = createHttpServer(config, { log: (entry) => records.push(entry), ...options });
  const stop = createShutdown(server, config.shutdownTimeoutMs);
  t.after(stop);
  const address = await startServer(server, config);
  return { url: `http://127.0.0.1:${address.port}`, port: address.port, server, stop, records };
}

const echo = { method: 'POST', path: '/echo', handler: async (context) => {
  sendJson(context, 200, { body: await readJson(context) });
} };

test('starts, reports liveness and API metadata, supplies headers and unique IDs, then stops', async (t) => {
  const { url, server, stop } = await fixture(t);
  assert.equal(server.listening, true);
  const ids = new Set();
  for (const path of ['/health', '/api/v1/health', '/api/v1']) {
    const response = await fetch(url + path, { headers: { 'x-request-id': 'supplied' } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
    const id = response.headers.get('x-request-id');
    assert.match(id, /^[0-9a-f-]{36}$/);
    ids.add(id);
    assert.deepEqual(await response.json(), path === '/api/v1'
      ? { service: 'chatbot-core', version: 'v1' }
      : { status: 'ok', probe: 'liveness' });
  }
  assert.equal(ids.size, 3);
  const head = await fetch(url + '/health', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const shutdown = stop();
  assert.equal(stop(), shutdown);
  await shutdown;
  assert.equal(server.listening, false);
  await assert.rejects(fetch(url + '/health'));
});

test('router matches methods, prefers literals, decodes path and query values, and rejects invalid targets', async (t) => {
  const dynamic = { method: 'GET', path: '/items/:id', handler: (context) =>
    sendJson(context, 200, { id: context.params.id, tags: context.query.getAll('tag') }) };
  const literal = { method: 'POST', path: '/items/new', handler: (context) => sendJson(context, 201, {}) };
  const { url } = await fixture(t, { routes: [dynamic, literal] });

  const response = await fetch(url + '/items/a%20b?tag=one&tag=two+words');
  assert.deepEqual(await response.json(), { id: 'a b', tags: ['one', 'two words'] });
  assert.equal((await fetch(url + '/items/new', { method: 'POST' })).status, 201);
  const disallowed = await fetch(url + '/items/new');
  assert.equal(disallowed.status, 405);
  assert.equal(disallowed.headers.get('allow'), 'POST');
  assert.equal((await disallowed.json()).error.code, 'METHOD_NOT_ALLOWED');
  for (const [path, status, code] of [
    ['/missing', 404, 'NOT_FOUND'], ['/items/%zz', 400, 'INVALID_REQUEST_TARGET'],
    ['/items/a%2Fb', 400, 'INVALID_REQUEST_TARGET'],
  ]) {
    const failed = await fetch(url + path);
    assert.equal(failed.status, status);
    assert.deepEqual(Object.keys((await failed.clone().json()).error).sort(), ['code', 'message', 'requestId']);
    const { error } = await failed.json();
    assert.equal(error.code, code);
    assert.equal(error.requestId, failed.headers.get('x-request-id'));
  }
});

test('JSON reader handles UTF-8, invalid JSON, media type and encoding, and declared size', async (t) => {
  const { url } = await fixture(t, { routes: [echo] }, { HTTP_BODY_LIMIT_BYTES: '16' });
  for (const [body, type, status, code, encoding] of [
    ['{"x":"é"}', 'application/json; charset=UTF-8', 200],
    ['x'.repeat(17), 'application/json', 413, 'BODY_TOO_LARGE'],
    ['{', 'application/json', 400, 'INVALID_JSON'],
    ['', 'application/json', 400, 'INVALID_JSON'],
    [Buffer.from([0x22, 0xff, 0x22]), 'application/json', 400, 'INVALID_JSON'],
    ['{}', undefined, 415, 'UNSUPPORTED_MEDIA_TYPE'],
    ['{}', 'text/plain', 415, 'UNSUPPORTED_MEDIA_TYPE'],
    ['{}', 'application/json; charset=latin1', 415, 'UNSUPPORTED_MEDIA_TYPE'],
    ['{}', 'application/json', 415, 'UNSUPPORTED_MEDIA_TYPE', 'gzip'],
  ]) {
    const headers = {};
    if (type) headers['content-type'] = type;
    if (encoding) headers['content-encoding'] = encoding;
    const response = await fetch(url + '/echo', { method: 'POST', headers, body });
    assert.equal(response.status, status);
    const data = await response.json();
    if (code) assert.equal(data.error.code, code);
    else assert.deepEqual(data.body, { x: 'é' });
  }
});

test('streamed JSON exceeds the byte limit without losing the 413 response', async (t) => {
  const { url } = await fixture(t, { routes: [echo] }, { HTTP_BODY_LIMIT_BYTES: '8' });
  const response = await new Promise((resolve, reject) => {
    const outgoing = request(url + '/echo', { method: 'POST', headers: { 'content-type': 'application/json' } }, resolve);
    outgoing.on('error', reject);
    outgoing.write('"1234');
    outgoing.end('56789"');
  });
  let payload = '';
  for await (const chunk of response) payload += chunk;
  assert.equal(response.statusCode, 413);
  assert.equal(JSON.parse(payload).error.code, 'BODY_TOO_LARGE');
});

test('async middleware failures produce a safe error and structured redacted logs', async (t) => {
  const { url, records } = await fixture(t, { middleware: [async () => {
    await Promise.resolve();
    throw new Error('private-failure');
  }] });
  const response = await fetch(url + '/health?token=private-query', {
    method: 'POST',
    headers: { authorization: 'Bearer private-auth', cookie: 'session=private-cookie' },
    body: 'private-body',
  });
  const id = response.headers.get('x-request-id');
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    error: { code: 'INTERNAL_ERROR', message: 'Internal server error', requestId: id },
  });
  assert.equal(records.find((entry) => entry.event === 'http.error').requestId, id);
  const completed = records.find((entry) => entry.event === 'http.request');
  assert.equal(completed.requestId, id);
  assert.equal(completed.status, 500);
  assert.equal(completed.route, 'unmatched');
  assert.equal(completed.outcome, 'completed');
  assert.doesNotMatch(JSON.stringify(records), /private-/);
});

for (const [name, data] of [
  ['headers', 'GET /health HTTP/1.1\r\nHost: localhost\r\n'],
  ['body', 'POST /echo HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 6\r\n\r\n{'],
]) {
  test(`incomplete request ${name} time out with HTTP 408`, { timeout: 4_000 }, async (t) => {
    const { port } = await fixture(t, { routes: [echo] }, {
      HTTP_HEADERS_TIMEOUT_MS: '100', HTTP_REQUEST_TIMEOUT_MS: '200',
    });
    const socket = createConnection({ host: '127.0.0.1', port });
    t.after(() => { socket.destroy(); });
    await once(socket, 'connect');
    socket.write(data);
    let raw = '';
    for await (const chunk of socket) raw += chunk;
    assert.match(raw, /^HTTP\/1\.1 408 /);
  });
}

test('graceful shutdown drains a request already in flight', { timeout: 4_000 }, async (t) => {
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const routes = [{ method: 'GET', path: '/hold', handler: async (context) => {
    entered.resolve();
    await release.promise;
    sendJson(context, 200, { drained: true });
  } }];
  const { url, server, stop } = await fixture(t, { routes }, { HTTP_SHUTDOWN_TIMEOUT_MS: '1000' });
  const pending = fetch(url + '/hold');
  await entered.promise;
  const stopping = stop();
  assert.equal(server.listening, false);
  release.resolve();
  assert.deepEqual(await (await pending).json(), { drained: true });
  await stopping;
});

test('shutdown closes connections that outlive the drain deadline', { timeout: 4_000 }, async (t) => {
  const entered = Promise.withResolvers();
  const routes = [{ method: 'GET', path: '/hold', handler: async ({ response }) => {
    entered.resolve();
    await once(response, 'close');
  } }];
  const { url, stop } = await fixture(t, { routes }, { HTTP_SHUTDOWN_TIMEOUT_MS: '50' });
  const rejected = assert.rejects(fetch(url + '/hold'));
  await entered.promise;
  await stop();
  await rejected;
});
