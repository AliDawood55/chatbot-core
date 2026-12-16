import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planQuestion } from '../dist/modules/datasets/planner.js';

test('an explicit numeric aggregate resolves against the active worksheet without a model guess', async () => {
  const catalog = [{ id: 'energy', name: 'energy.csv', sheets: [
    { name: 'CSV', columns: [{ name: 'output_kw', kind: 'number' }] },
  ] }];
  for (const [question, operation] of [
    ['احسب مجموع output_kw من الملف', 'sum'], ['احسب متوسط output_kw', 'mean'],
  ]) {
    const result = await planQuestion(new URL('http://127.0.0.1:1'), 'unused', question, 'ar', 'energy',
      catalog, { prior: [], messages: [] }, AbortSignal.timeout(1000));
    assert.equal(result.plans[0].operation, operation);
    assert.equal(result.plans[0].value, 'output_kw');
    assert.equal(result.plans[0].group, '');
    assert.equal(result.plans[0].dateColumn, '');
  }
});

test('Arabic sales shorthand resolves to a mixed amount column and clarifies ambiguous columns', async () => {
  const columns = [{ name: 'الكمية', kind: 'number' }, { name: 'المبلغ', kind: 'mixed' }];
  const catalog = [{ id: 'retail', name: 'retail.raw.csv', sheets: [{ name: 'CSV', columns }] }];
  const ask = () => planQuestion(new URL('http://127.0.0.1:1'), 'unused', 'هات مجموع المبيعات', 'ar',
    'retail', catalog, { prior: [], messages: [] }, AbortSignal.timeout(1000));
  const answer = await ask();
  assert.equal(answer.plans[0].operation, 'sum');
  assert.equal(answer.plans[0].value, 'المبلغ');
  assert.equal(answer.plans[0].start, '');
  columns.push({ name: 'revenue', kind: 'number' });
  const ambiguous = await ask();
  assert.equal(ambiguous.plans.length, 0);
  assert.match(ambiguous.clarification, /المبلغ.*revenue/);
});
