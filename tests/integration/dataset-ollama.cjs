const assert = require('node:assert/strict');
const origin = process.env.APP_ORIGIN;
const base = origin + '/api/v1';
async function main() {
  const csrfResponse = await fetch(base + '/session/csrf');
  const {csrfToken} = await csrfResponse.json();
  const cookie = csrfResponse.headers.get('set-cookie').split(';')[0];
  const scope = { Cookie: cookie, 'X-Dataset-Guest': crypto.randomUUID() };
  const mutation = { ...scope, Origin: origin, 'X-CSRF-Token': csrfToken };
  async function upload(name, amounts) {
    const response = await fetch(base + '/datasets/analyze', { method:'POST', headers:{
      ...mutation, 'Content-Type':'application/octet-stream','X-Dataset-Name': name, 'X-Dataset-Format':'csv',
    },body:Buffer.from('Day,Sales\n'+amounts.map(([date,value])=>date+','+value).join('\n')) });
    const data = await response.json();
    assert.equal(response.status,200,JSON.stringify(data.error));
    return data.dataset.id;
  }
  const first = await upload('first.csv',[['2026-01-03',10],['2026-01-07',15],['2026-02-01',40]]);
  const second = await upload('second.csv',[['2026-01-02',20],['2026-01-09',30],['2026-02-01',45]]);
  async function ask(question) {
    const response = await fetch(base + '/datasets/ask', {method:'POST',
      headers:{...mutation,'Content-Type':'application/json'},body:JSON.stringify({question,language:'ar',active:second})});
    const data = await response.json();
    assert.equal(response.status,200, JSON.stringify(data.error));
    console.log(JSON.stringify({question, clarification:data.answer.clarification, results:data.answer.results.map(({name, plan, data})=>({name, plan, values:data.values}))}));
    return data.answer.results;
  }
  const answer = await ask('احسب مجموع Sales لشهر يناير 2026 في second.csv');
  assert.equal(answer[0]?.plan.dataset, second);
  assert.equal(answer[0]?.data.values[0]?.value, 50);
  const followup = await ask('احسب نفس المجموع ونفس الفترة بس من أول ملف first.csv');
  assert.equal(followup[0]?.plan.dataset, first);
  assert.equal(followup[0]?.data.values[0]?.value, 25);
  const comparison = await ask('قارن مجموع Sales لشهر يناير 2026 بين first.csv و second.csv');
  assert.deepEqual(comparison.map(item => [item.name, item.data.values[0]?.value]), [['first.csv', 25], ['second.csv', 50]]);
  const items = await (await fetch(base + '/datasets/history', {headers:scope})).json();
  assert.equal(items.files.length,2);
  assert.equal(items.turns.length,3);
  const isolated = await (await fetch(base + '/datasets/history', {headers:{...scope,'X-Dataset-Guest':crypto.randomUUID()}})).json();
  assert.equal(isolated.files.length,0);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
