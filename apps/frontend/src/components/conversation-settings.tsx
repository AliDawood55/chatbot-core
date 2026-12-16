import { useEffect, useRef, useState } from 'react';
import type { Language } from '../i18n';
import { api } from '../services/api';
import type { Conversation, Message } from '../services/api';
import { datasetTranscript } from '../services/datasets';

const labels = {
  ar: { title: 'إعدادات المحادثات', close: 'إغلاق', archive: 'أرشفة المحادثة الحالية', export: 'تنزيل سجل المحادثة',
    archived: 'المحادثات المؤرشفة', restore: 'استعادة', empty: 'ما في محادثات مؤرشفة.',
    search: 'البحث في الأرشيف', more: 'عرض المزيد', loading: 'جارٍ التحميل…', failed: 'تعذّر إكمال العملية. جرّب مرة ثانية.' },
  en: { title: 'Conversation settings', close: 'Close', archive: 'Archive current conversation', export: 'Download conversation history',
    archived: 'Archived conversations', restore: 'Restore', empty: 'No archived conversations.',
    search: 'Search archive', more: 'Show more', loading: 'Loading…', failed: 'Could not complete the action. Try again.' },
};

export function ConversationSettings({ active, language, csrf, close, onChange }: {
  active: Conversation | null; language: Language; csrf: string; close: () => void; onChange: (id: string, archived: boolean) => void;
}) {
  const copy = labels[language];
  const ref = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [items, setItems] = useState<Conversation[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function search(next: string | null, term: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setFailed(false);
    try {
      const page = await api.archivedConversations(next, controller.signal, term.trim());
      if (controller.signal.aborted) return;
      setItems(previous => next ? [...previous, ...page.items] : page.items);
      setCursor(page.nextCursor);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    void search(null, '');
    return () => { request.current?.abort(); dialog?.close(); };
  }, []);

  async function change(conversation: Conversation, archived: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      await api.archiveConversation(conversation.id, archived, csrf);
      onChange(conversation.id, archived);
      await search(null, query);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  async function download(conversation: Conversation) {
    setBusy(true);
    setFailed(false);
    try {
      const signal = AbortSignal.timeout(40_000);
      const { files, turns } = await datasetTranscript({ conversation: conversation.id, csrf }, signal);
      const messages: Message[] = [];
      let more: string | null = null;
      do {
        const page = await api.messages(conversation.id, more, signal);
        messages.push(...page.items);
        more = page.nextCursor;
      } while (more !== null);
      const answerRows = turns.map(turn => ({ ...turn, answer: { ...turn.answer,
        results: turn.answer.results.map(result => ({ ...result, data: { ...result.data, chart: result.data.chart?.kind } })),
      } }));
      const body = JSON.stringify({ conversation, messages: messages.reverse(), files, analyses: answerRows }, null, 2);
      const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `conversation-${conversation.id.slice(0, 8)}.json`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 15_000);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <dialog ref={ref} className="conversation-settings" aria-labelledby="conversation-settings-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header>
      <h2 id="conversation-settings-title">{copy.title}</h2>
      <button type="button" disabled={busy} onClick={close}>{copy.close}</button>
    </header>
    {active && <div className="settings-actions">
      <button type="button" className="dataset-attach" disabled={busy} onClick={() => void change(active, true)}>{copy.archive}</button>
      <button type="button" className="dataset-attach" disabled={busy} onClick={() => void download(active)}>{copy.export}</button>
    </div>}
    <h3>{copy.archived}</h3>
    <form className="settings-actions" onSubmit={event => { event.preventDefault(); void search(null, query); }}>
      <input type="search" maxLength={120} aria-label={copy.search} placeholder={copy.search}
        value={query} onChange={event => setQuery(event.target.value)} />
      <button type="submit" disabled={busy}>{copy.search}</button>
    </form>
    {failed && <p className="notice" role="alert">{copy.failed}</p>}
    {loading ? <p role="status">{copy.loading}</p> : items.length === 0 ? <p>{copy.empty}</p> : null}
    <ul>{items.map(item => <li key={item.id}>
      <bdi>{item.title}</bdi>
      <button type="button" disabled={busy} onClick={() => void change(item, false)}>{copy.restore}</button>
      <button type="button" disabled={busy} onClick={() => void download(item)}>{copy.export}</button>
    </li>)}</ul>
    {cursor && <button type="button" disabled={busy || loading} onClick={() => void search(cursor, query)}>{copy.more}</button>}
  </dialog>;
}
