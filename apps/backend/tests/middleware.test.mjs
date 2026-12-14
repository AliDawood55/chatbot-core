import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compose } from '../dist/middleware/compose.js';

test('asynchronous middleware wraps the handler in order', async () => {
  const calls = [];
  const context = {};
  const handle = compose([
    async (received, next) => {
      assert.equal(received, context);
      calls.push('outer before');
      await next();
      calls.push('outer after');
    },
    async (_, next) => {
      await Promise.resolve();
      calls.push('inner before');
      await next();
      calls.push('inner after');
    },
  ], () => { calls.push('handler'); });
  await handle(context);
  assert.deepEqual(calls, ['outer before', 'inner before', 'handler', 'inner after', 'outer after']);
});

test('middleware may short-circuit or fail, and cannot dispatch twice', async () => {
  const unreachable = () => assert.fail('handler reached');
  await compose([() => {}], unreachable)({});
  const cause = new Error('async failure');
  await assert.rejects(compose([async () => { throw cause; }], unreachable)({}), cause);
  await assert.rejects(compose([async (_, next) => { await next(); await next(); }], () => {})({}), /more than once/);
});
