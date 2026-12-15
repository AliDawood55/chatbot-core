import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answer, tokenize } from '../dist/index.js';

// Acceptance is at least 7 out of 8 relevant queries per language and zero matches for the unrelated fixtures.
const english = [
  ['What does this chatbot do?', 'about'], ['How can I remove a conversation?', 'delete'],
  ['Can I change the interface to Arabic?', 'language'], ['Where are my earlier chats shown?', 'history'],
  ['My login password fails', 'login'], ['How do I sign out?', 'logout'],
  ['Who has access to my private chats?', 'privacy'], ['How can I send a question?', 'send'],
];
const arabic = [
  ['كيف بيشتغل محرك الردود؟', 'about'], ['بقدر أعمل حذف للمحادثة؟', 'delete'],
  ['وين تبديل اللغة للعربية؟', 'language'], ['من وين أفتح محادثاتي السابقة؟', 'history'],
  ['عندي مشكلة في كلمة السر', 'login'], ['بدي أطلع من الحساب', 'logout'],
  ['مين ممكن يقرأ رسائلي الخاصة؟', 'privacy'], ['بدي أكتب رسالة جديدة', 'send'],
];

for (const [language, queries] of [['en', english], ['ar', arabic]]) {
  test('held-out support queries in ' + language, (t) => {
    const incorrect = queries.map(([query, expected]) => ({ query, expected, actual: answer(query, language).knowledgeId }))
      .filter(({ expected, actual }) => expected !== actual);
    t.diagnostic((queries.length - incorrect.length) + '/' + queries.length + ' matched');
    if (incorrect.length) t.diagnostic(JSON.stringify(incorrect));
    assert.ok(incorrect.length <= 1);
  });
}

test('falls back on unrelated queries and uses an explicit contextual follow-up', () => {
  for (const query of ['weather tomorrow in Sydney', 'tell me about whales', 'سعر الذهب اليوم', 'كيف أطبخ المقلوبة؟']) {
    assert.equal(answer(query).knowledgeId, null, query);
  }
  assert.equal(answer('Tell me more', 'en').knowledgeId, null);
  assert.equal(answer('Tell me more', 'en', 'delete').knowledgeId, 'delete');
  assert.match(answer('طيب كيف؟', 'ar', 'language').text, /المتصفح/);
  assert.deepEqual(tokenize('الـمُحادَثَة، أَهْلًا'), ['محادثه', 'اهلا']);
});
