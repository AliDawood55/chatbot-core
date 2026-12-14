import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../dist/config/env.js';

test('configuration defaults and explicit values', () => {
  const defaults = loadConfig({});
  assert.equal(defaults.host, '127.0.0.1');
  assert.equal(defaults.port, 3000);
  assert.equal(defaults.bodyLimitBytes, 65_536);
  assert.equal(defaults.headersTimeoutMs, 10_000);
  const config = loadConfig({
    NODE_ENV: 'test', HOST: '::1', PORT: '0', HTTP_BODY_LIMIT_BYTES: '128',
    HTTP_REQUEST_TIMEOUT_MS: '500', HTTP_KEEP_ALIVE_TIMEOUT_MS: '10',
    HTTP_SHUTDOWN_TIMEOUT_MS: '20',
  });
  assert.equal(config.port, 0);
  assert.equal(config.host, '::1');
  assert.equal(config.bodyLimitBytes, 128);
  assert.equal(config.headersTimeoutMs, 500);
  assert.equal(config.keepAliveTimeoutMs, 10);
  assert.equal(config.shutdownTimeoutMs, 20);
});

test('configuration rejects invalid values and incompatible timeouts', () => {
  const cases = [
    ['NODE_ENV', 'preview'], ['HOST', 'https://localhost'], ['HOST', ''],
    ['PORT', '0'], ['PORT', '65536'], ['PORT', '1e3'],
    ['HTTP_BODY_LIMIT_BYTES', '0'], ['HTTP_BODY_LIMIT_BYTES', '10485761'],
    ['HTTP_REQUEST_TIMEOUT_MS', '0'], ['HTTP_HEADERS_TIMEOUT_MS', '30001'],
    ['HTTP_KEEP_ALIVE_TIMEOUT_MS', '0'], ['HTTP_SHUTDOWN_TIMEOUT_MS', '-1'],
  ];
  for (const [name, value] of cases) {
    assert.throws(() => loadConfig({ [name]: value }), new RegExp(name));
  }
});
