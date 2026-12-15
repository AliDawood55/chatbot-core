import { corpus } from './knowledge/corpus.js';
import type { Language } from './knowledge/corpus.js';
export type { Language } from './knowledge/corpus.js';

const stop = new Set([
  'a', 'an', 'the', 'to', 'of', 'i', 'my', 'do', 'can', 'how', 'what', 'is', 'it', 'and', 'in', 'on',
  'كيف', 'شو', 'ليش', 'ايش', 'ما', 'هو', 'هي', 'في', 'من', 'عن', 'انا', 'علي', 'هذا', 'هاي', 'طيب', 'هل',
]);

export function tokenize(text: string): string[] {
  const normalized = text.normalize('NFKC').toLowerCase()
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/gu, '')
    .replace(/[أإآٱ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه');
  return (normalized.match(/[\p{L}\p{N}]+/gu) ?? [])
    .map((word) => /^(?:ال|لل)\p{Script=Arabic}{3,}$/u.test(word) ? word.slice(2) : word)
    .filter((word) => !stop.has(word));
}

function frequency(words: readonly string[]) {
  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return counts;
}

const documents = corpus.map((entry) => ({
  entry,
  aliases: [...entry.ar.aliases, ...entry.en.aliases].map(tokenize),
})).map((document) => ({ ...document, terms: frequency(document.aliases.flat()) }));

const documentFrequency = new Map<string, number>();
for (const { terms } of documents) {
  for (const word of terms.keys()) documentFrequency.set(word, (documentFrequency.get(word) ?? 0) + 1);
}

function weights(terms: ReadonlyMap<string, number>) {
  const vector = new Map<string, number>();
  for (const [word, count] of terms) {
    const idf = Math.log((documents.length + 1) / ((documentFrequency.get(word) ?? 0) + 1)) + 1;
    vector.set(word, (1 + Math.log(count)) * idf);
  }
  return { vector, norm: Math.hypot(...vector.values()) };
}

const index = documents.map((document) => ({ ...document, ...weights(document.terms) }));
const followUpPattern = /^(?:and\s+)?(?:how so|why|what about it|how exactly|can you explain|tell me more|how does that work)$|^(?:طيب\s+)?(?:كيف يعني|ليش|كيف بالضبط|كيف ذلك|وضحلي|وضح اكثر|احكيلي اكثر|طيب كيف)$/u;
const greetingPattern = /^(hi|hello|hey|مرحبا|اهلا|السلام عليكم)[\s.!؟?]*$/u;
const fallback = {
  ar: 'ما لقيت جوابًا واضحًا في معلومات المشروع. جرّب توضيح سؤالك عن المحادثات، تسجيل الدخول، الخصوصية أو اللغة.',
  en: 'I could not find a clear answer in the project knowledge base. Try a more specific question about chats, sign-in, privacy, or language.',
};
const greet = {
  ar: 'أهلًا! اسألني عن استخدام Chatbot Core أو عن المحادثات واللغة.',
  en: 'Hello! Ask me about using Chatbot Core, your conversations, or the interface language.',
};

export function answer(text: string, language?: Language, previousKnowledgeId?: string) {
  const lang = language ?? (/\p{Script=Arabic}/u.test(text) ? 'ar' : 'en');
  const plain = text.normalize('NFKC').trim().toLowerCase().replace(/[أإآ]/gu, 'ا');
  if (greetingPattern.test(plain)) return { text: greet[lang], knowledgeId: null, confidence: 1 };

  if (followUpPattern.test(plain.replace(/[!؟?.]+$/u, ''))) {
    const prior = corpus.find(({ id }) => id === previousKnowledgeId);
    if (prior) return { text: prior.followUp?.[lang] ?? prior[lang].answer, knowledgeId: prior.id, confidence: 1 };
  }

  const words = tokenize(text);
  const query = weights(frequency(words));
  const phrase = ' ' + words.join(' ') + ' ';
  const ranked = index.map((document) => {
    let similarity = 0;
    let overlap = 0;
    for (const [word, weight] of query.vector) {
      const other = document.vector.get(word);
      if (other) { similarity += weight * other; overlap += 1; }
    }
    const exact = document.aliases.some((alias) => alias.length >= 1 &&
      (alias.length > 1 || words.length === 1) && phrase.includes(' ' + alias.join(' ') + ' '));
    const confidence = Math.min(1, (query.norm ? similarity / (query.norm * document.norm) : 0) + (exact ? .25 : 0));
    return { entry: document.entry, confidence, exact, overlap };
  }).sort((a, b) => b.confidence - a.confidence);

  const [best, second] = ranked;
  if (!best || best.confidence < .19 || (!best.exact && (
    (best.overlap < 2 && words.length > 2) || best.confidence - (second?.confidence ?? 0) < .055
  ))) return { text: fallback[lang], knowledgeId: null, confidence: 0 };
  return { text: best.entry[lang].answer, knowledgeId: best.entry.id, confidence: best.confidence };
}
