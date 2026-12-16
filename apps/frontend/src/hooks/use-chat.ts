import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../i18n';
import { api, ApiError, streamReply } from '../services/api';
import type { Conversation, Message } from '../services/api';

export function useChat(csrf: string, language: Language, onSignOut: () => void) {
  const [history, setHistory] = useState<Conversation[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historyQuery, setHistoryQuery] = useState('');
  const [active, setActive] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesCursor, setMessagesCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [sending, setSending] = useState(false);
  const [outgoing, setOutgoing] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState('');
  const composer = useRef<HTMLTextAreaElement>(null);
  const currentRead = useRef<AbortController | null>(null);
  const currentStream = useRef<AbortController | null>(null);
  const currentHistory = useRef<AbortController | null>(null);
  const submittedQuery = useRef('');

  function handleError(error: unknown) {
    if (error instanceof ApiError && error.status === 401) onSignOut();
    else setFailed(true);
  }

  const readHistory = useCallback(async (query: string, cursor: string | null = null) => {
    currentHistory.current?.abort();
    const controller = new AbortController();
    currentHistory.current = controller;
    setHistoryLoading(true);
    setHistoryFailed(false);
    try {
      const page = await api.conversations(cursor, controller.signal, query);
      if (controller.signal.aborted) return;
      setHistory((previous) => cursor === null ? page.items
        : [...previous, ...page.items.filter(({ id }) => !previous.some((item) => item.id === id))]);
      setHistoryCursor(page.nextCursor);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSignOut();
      else setHistoryFailed(true);
    } finally {
      if (!controller.signal.aborted) {
        currentHistory.current = null;
        setHistoryLoading(false);
      }
    }
  }, [onSignOut]);

  useEffect(() => {
    void readHistory('');
    return () => {
      currentHistory.current?.abort();
      currentRead.current?.abort();
      currentStream.current?.abort();
    };
  }, [readHistory]);

  function searchHistory(query: string) {
    if (query !== submittedQuery.current) {
      submittedQuery.current = query;
      setHistoryQuery(query);
      setHistory([]);
      setHistoryCursor(null);
    }
    return readHistory(query);
  }

  function refreshHistoryAfterMutation() {
    if (submittedQuery.current || currentHistory.current) void readHistory(submittedQuery.current);
  }

  async function select(conversation: Conversation | null) {
    if (pending) return;
    currentRead.current?.abort();
    setFailed(false);
    setActive(conversation);
    setMessages([]);
    setMessagesCursor(null);
    setDraft('');
    setLoading(Boolean(conversation));
    if (!conversation) return;
    const controller = new AbortController();
    currentRead.current = controller;
    try {
      const page = await api.messages(conversation.id, null, controller.signal);
      if (controller.signal.aborted) return;
      setMessages(page.items.reverse());
      setMessagesCursor(page.nextCursor);
    } catch (error) {
      if (!controller.signal.aborted) handleError(error);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  async function loadMoreMessages() {
    if (pending || !active || messagesCursor === null) return;
    setPending(true);
    setFailed(false);
    try {
      const page = await api.messages(active.id, messagesCursor);
      setMessages((previous) => [...page.items.reverse(), ...previous]);
      setMessagesCursor(page.nextCursor);
    } catch (error) { handleError(error); }
    finally { setPending(false); }
  }

  async function createConversation(title: string) {
    const created = await api.createConversation(title, csrf);
    setActive(created);
    if (!submittedQuery.current) {
      setHistory(previous => [created, ...previous.filter(({ id }) => id !== created.id)]);
    }
    return created;
  }

  async function send(value = draft) {
    const content = value.trim();
    if (pending || loading || !content || Array.from(content).length > 4000) return;
    setPending(true);
    setSending(true);
    setFailed(false);
    setDraft('');
    setOutgoing(content);
    let historyChanged = false;
    let delivered = false;
    try {
      let conversation = active;
      if (!conversation) {
        const title = Array.from(content.split(/\r?\n/, 1)[0] ?? content).slice(0, 100).join('');
        conversation = await createConversation(title);
        historyChanged = true;
      }
      const { message, reply } = await api.sendMessage(conversation.id, content, csrf, language);
      delivered = true;
      historyChanged = true;
      setMessages((previous) => [...previous, message, ...(reply ? [{ ...reply, content: '' }] : [])]);
      setOutgoing('');
      if (reply) {
        const controller = new AbortController();
        currentStream.current = controller;
        setStreaming(true);
        try {
          let partial = '';
          await streamReply(conversation.id, reply.id, (delta) => {
            partial += delta;
            const next = partial;
            setMessages((previous) => previous.map((item) => item.id === reply.id ? { ...item, content: next } : item));
          }, controller.signal);
        } finally {
          setMessages((previous) => previous.map((item) => item.id === reply.id ? reply : item));
          currentStream.current = null;
          setStreaming(false);
        }
      }
    } catch (error) {
      if (!delivered) setDraft(previous => previous || value);
      handleError(error);
    }
    finally {
      if (historyChanged) refreshHistoryAfterMutation();
      setPending(false);
      setSending(false);
      setOutgoing('');
      requestAnimationFrame(() => composer.current?.focus());
    }
  }

  async function remove() {
    if (!active || pending || loading) return false;
    setPending(true);
    setFailed(false);
    try {
      await api.deleteConversation(active.id, csrf);
      setHistory((previous) => previous.filter(({ id }) => id !== active.id));
      await select(null);
      refreshHistoryAfterMutation();
      return true;
    } catch (error) {
      handleError(error);
      return false;
    } finally { setPending(false); }
  }

  async function rename(title: string) {
    if (!active || pending || loading) return false;
    setPending(true);
    try {
      const conversation = await api.renameConversation(active.id, title, csrf);
      setActive((previous) => previous?.id === conversation.id ? conversation : previous);
      setHistory((previous) => previous.map((item) => item.id === conversation.id ? conversation : item));
      refreshHistoryAfterMutation();
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSignOut();
      return false;
    } finally { setPending(false); }
  }

  async function signOut() {
    if (pending) return;
    setPending(true);
    try {
      await api.signOut(csrf);
      onSignOut();
    } catch (error) { handleError(error); }
    finally { setPending(false); }
  }

  async function rate(id: string, rating: -1 | 1) {
    if (pending) return;
    setPending(true);
    setFailed(false);
    try {
      await api.rate(id, rating, csrf);
      setMessages((previous) => previous.map((item) => item.id === id ? { ...item, feedback: rating } : item));
    } catch (error) { handleError(error); }
    finally { setPending(false); }
  }

  return { history, historyCursor, historyLoading, historyFailed, historyQuery, searchHistory,
    loadMoreHistory: () => !historyLoading && historyCursor !== null && readHistory(submittedQuery.current, historyCursor),
    active, messages, messagesCursor, loading, pending, sending, streaming,
    failed, draft, setDraft, outgoing, composer, select, loadMoreMessages, createConversation, send, rename, remove, signOut, rate,
    stopStream: () => currentStream.current?.abort() };
}
