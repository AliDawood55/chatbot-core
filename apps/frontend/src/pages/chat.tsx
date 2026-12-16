import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Brand } from '../components/brand';
import { ChatWelcome } from '../components/chat-welcome';
import { MarkdownContent } from '../components/markdown-content';
import { ChatComposer } from '../components/chat-composer';
import { ChatThread } from '../components/chat-thread';
import { MessageActions } from '../components/message-actions';
import { ConversationTimeline } from '../components/dataset-report';
import { ConversationSettings } from '../components/conversation-settings';
import { useDataset } from '../hooks/use-dataset';
import { useChat } from '../hooks/use-chat';
import type { Copy, Language } from '../i18n';
import type { Conversation, Session } from '../services/api';

const historyTextLimit = 120;

export function Chat({ session, copy, language, switchLanguage, onSignOut }: {
  session: Session; copy: Copy; language: Language; switchLanguage: () => void; onSignOut: () => void;
}) {
  const chat = useChat(session.csrfToken, language, onSignOut);
  const dataset = useDataset(chat.active?.id, session.csrfToken);
  const fileInput = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('chatbot.sidebar.collapsed') === 'true'; }
    catch { return false; }
  });
  const [settings, setSettings] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [searchDraft, setSearchDraft] = useState('');
  const [invalidSearch, setInvalidSearch] = useState(false);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<'invalidTitle' | 'renameFailed' | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const editingTitle = titleDraft !== null;

  useEffect(() => {
    if (editingTitle) {
      titleInput.current?.focus();
      titleInput.current?.select();
    }
  }, [editingTitle]);

  useEffect(() => {
    if (!menuOpen) return;
    drawerClose.current?.focus();
    const mobile = window.matchMedia('(max-width: 760px)');
    const closeOnDesktop = () => { if (!mobile.matches) setMenuOpen(false); };
    mobile.addEventListener('change', closeOnDesktop);
    return () => mobile.removeEventListener('change', closeOnDesktop);
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
    requestAnimationFrame(() => menuButton.current?.focus());
  }

  function select(conversation: Conversation | null) {
    if (chat.pending) return;
    if (chat.active?.id !== conversation?.id || !conversation) dataset.clear();
    setConfirmDelete(false);
    setTitleDraft(null);
    if (menuOpen) closeMenu();
    void chat.select(conversation);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchDraft.trim();
    const invalid = Array.from(query).length > historyTextLimit;
    setInvalidSearch(invalid);
    if (!invalid) void chat.searchHistory(query);
  }

  function clearSearch() {
    setSearchDraft('');
    setInvalidSearch(false);
    void chat.searchHistory('');
    searchInput.current?.focus();
  }

  function startRename() {
    if (!chat.active) return;
    setConfirmDelete(false);
    setTitleError(null);
    setTitleDraft(chat.active.title);
  }

  function closeRename() {
    setTitleDraft(null);
    setTitleError(null);
    requestAnimationFrame(() => renameButton.current?.focus());
  }

  async function submitRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (titleDraft === null || chat.pending) return;
    const title = titleDraft.trim();
    if (!title || Array.from(title).length > historyTextLimit) {
      setTitleError('invalidTitle');
      titleInput.current?.focus();
      return;
    }
    setTitleError(null);
    if (await chat.rename(title)) closeRename();
    else setTitleError('renameFailed');
  }

  const sidebarLabel = collapsed
    ? (language === 'ar' ? 'إظهار الشريط الجانبي' : 'Show sidebar')
    : (language === 'ar' ? 'إخفاء الشريط الجانبي' : 'Hide sidebar');

  async function submit() {
    if (chat.pending || chat.loading || dataset.pending) return;
    if (!dataset.selection && !dataset.active) return chat.send();
    const question = chat.draft.trim();
    if (!dataset.selection && !question) return;
    chat.setDraft('');
    const sent = dataset.selection
      ? await dataset.send(question, language, async name => (await chat.createConversation(name.slice(0, 100))).id)
      : await dataset.ask(question, language);
    if (sent === false) chat.setDraft(previous => previous || question);
    requestAnimationFrame(() => chat.composer.current?.focus());
  }

  return <div className={'workspace' + (collapsed ? ' sidebar-collapsed' : '')}
    onKeyDown={(event) => { if (event.key === 'Escape' && menuOpen) closeMenu(); }}>
    {menuOpen && <button className="scrim" tabIndex={-1} aria-hidden="true" onClick={closeMenu} />}
    <aside className={'sidebar' + (menuOpen ? ' open' : '')} id="conversation-sidebar">
      <div className="sidebar-brand">
        <Brand tagline={copy.tagline} />
        {menuOpen && <button ref={drawerClose} className="drawer-close" type="button"
          aria-label={copy.closeMenu} onClick={closeMenu}>×</button>}
      </div>
      <button className="new-chat" onClick={() => select(null)} disabled={chat.pending}>
        <span aria-hidden="true">+</span>{copy.newChat}
      </button>
      <form className="history-search" role="search" aria-label={copy.searchHistory} onSubmit={submitSearch}>
        <input ref={searchInput} type="search" dir="auto" aria-label={copy.searchHistory}
          aria-invalid={invalidSearch} aria-describedby={invalidSearch ? 'history-search-error' : undefined}
          placeholder={copy.searchHistory} value={searchDraft} onChange={(event) => {
            setSearchDraft(event.currentTarget.value);
            setInvalidSearch(false);
          }} />
        <div className="search-actions">
          <button type="submit">{copy.search}</button>
          {(searchDraft || chat.historyQuery) && <button type="button" onClick={clearSearch}>{copy.clearSearch}</button>}
        </div>
        {invalidSearch && <p id="history-search-error" role="alert">{copy.invalidSearch}</p>}
      </form>
      <nav aria-label={copy.history} className="history" aria-busy={chat.historyLoading}>
        <h2>{copy.history}</h2>
        {chat.historyLoading && <p role="status">{copy.loading}</p>}
        {chat.historyFailed && <div className="history-error">
          <p role="alert">{copy.requestError}</p>
          <button type="button" onClick={() => void chat.searchHistory(chat.historyQuery)}>{copy.retry}</button>
        </div>}
        {!chat.historyLoading && !chat.historyFailed && chat.history.length === 0 &&
          <p role="status">{chat.historyQuery ? copy.noSearchResults : copy.noHistory}</p>}
        {chat.history.map((item) => <button key={item.id} dir="auto" className={chat.active?.id === item.id ? 'selected' : ''}
          aria-current={chat.active?.id === item.id ? 'true' : undefined} disabled={chat.pending}
          onClick={() => select(item)}><i className="history-icon" aria-hidden="true" /><span>{item.title}</span></button>)}
        {chat.historyCursor && <button className="more-history" disabled={chat.historyLoading}
          onClick={() => void chat.loadMoreHistory()}>{copy.olderChats}</button>}
      </nav>
      <div className="account">
        <span className="avatar" aria-hidden="true">{session.user.username.at(0)?.toUpperCase()}</span>
        <span className="account-name" dir="ltr">{session.user.username}</span>
        <button onClick={() => void chat.signOut()} disabled={chat.pending}>{copy.signOut}</button>
      </div>
    </aside>
    <main className="chat-panel" inert={menuOpen}>
      <header className={'chat-header' + (chat.active ? ' has-conversation' : '')}>
        <button className="sidebar-toggle" type="button" aria-controls="conversation-sidebar" aria-expanded={!collapsed}
          aria-label={sidebarLabel} title={sidebarLabel} onClick={() => {
            setCollapsed(!collapsed);
            try { localStorage.setItem('chatbot.sidebar.collapsed', String(!collapsed)); } catch {}
          }}><span aria-hidden="true" /></button>
        <button ref={menuButton} className="menu-button" aria-expanded={menuOpen} aria-controls="conversation-sidebar"
          onClick={() => setMenuOpen((open) => !open)}><i className="menu-icon" aria-hidden="true" />{copy.menu}</button>
        {chat.active ? <h1 dir="auto">{chat.active.title}</h1> : <span className="header-title" dir="ltr">Chatbot Core</span>}
        <div className="header-actions">
          <button className="language-button" type="button" ref={settingsButton}
            disabled={chat.pending || Boolean(dataset.pending)} onClick={() => setSettings(true)}>
            {language === 'ar' ? 'الإعدادات' : 'Settings'}
          </button>
          {chat.active && <>
            <button ref={renameButton} className="rename-button" disabled={chat.pending || chat.loading}
              aria-expanded={editingTitle} onClick={editingTitle ? closeRename : startRename}>{copy.renameChat}</button>
            <button className="delete-button" disabled={chat.pending || chat.loading || editingTitle}
              onClick={() => setConfirmDelete(true)}>{copy.deleteChat}</button>
          </>}
          <button className="language-button" onClick={switchLanguage}>{copy.switchLanguage}</button>
        </div>
      </header>
      {editingTitle && <form className="rename-form" onSubmit={(event) => void submitRename(event)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            event.stopPropagation();
            if (!chat.pending) closeRename();
          }
        }}>
        <label>{copy.chatTitle}
          <input ref={titleInput} dir="auto" value={titleDraft} readOnly={chat.pending}
            aria-invalid={titleError === 'invalidTitle'} aria-describedby={titleError ? 'rename-error' : undefined}
            onChange={(event) => { setTitleDraft(event.currentTarget.value); setTitleError(null); }} />
        </label>
        <div className="rename-actions">
          <button className="primary" type="submit" disabled={chat.pending}>{copy.saveTitle}</button>
          <button className="rename-cancel" type="button" disabled={chat.pending} onClick={closeRename}>{copy.cancel}</button>
        </div>
        {titleError && <p className="notice" id="rename-error" role="alert">{copy[titleError]}</p>}
      </form>}
      {confirmDelete && <div className="confirm-bar" role="group" aria-label={copy.deleteChat}>
        <span>{copy.confirmDelete}</span>
        <button className="danger" disabled={chat.pending} onClick={() => void chat.remove().then((deleted) => {
          if (deleted) {
            dataset.clear();
            setConfirmDelete(false);
          }
        })}>{copy.deleteChat}</button>
        <button onClick={() => setConfirmDelete(false)}>{copy.cancel}</button>
      </div>}
      <ChatThread language={language} resetKey={chat.active?.id} posting={chat.sending || dataset.pending === 'upload' || dataset.pending === 'ask'}>
        {!chat.active && !dataset.pending && !chat.sending ? <ChatWelcome title={copy.startTitle} description={copy.startIntro}
          features={copy.features} uploadLabel={copy.uploadLabel} disabled={chat.pending}
          onUpload={() => fileInput.current?.click()} />
          : <section className="transcript" aria-label={chat.active?.title ?? copy.history} aria-live="polite" aria-busy={chat.loading}>
          {chat.loading && <p className="thread-status">{copy.loading}</p>}
          {!chat.loading && !chat.sending && !dataset.pending && !chat.messages.length && !dataset.reports.length &&
            <p className="thread-status">{copy.emptyChat}</p>}
          {chat.messagesCursor && <button className="load-messages" disabled={chat.pending}
            onClick={() => void chat.loadMoreMessages()}>{copy.olderMessages}</button>}
          <ConversationTimeline dataset={dataset} language={language} messages={chat.messages.map(message => ({
            id: message.id, createdAt: message.createdAt, content: <article className={'message ' + message.role}>
            <div className="message-label">{message.role === 'user' ? copy.you : copy.assistant}</div>
            {message.content && (message.role === 'assistant'
              ? <MarkdownContent text={message.content} /> : <p dir="auto">{message.content}</p>)}
            {message.role === 'assistant' && message.content && !chat.streaming && <MessageActions text={message.content} language={language}>
              <button type="button" aria-pressed={message.feedback === 1} disabled={chat.pending}
                onClick={() => void chat.rate(message.id, 1)}>{copy.helpful}</button>
              <button type="button" aria-pressed={message.feedback === -1} disabled={chat.pending}
                onClick={() => void chat.rate(message.id, -1)}>{copy.unhelpful}</button>
            </MessageActions>}
          </article>,
          }))} />
          {chat.outgoing && <article className="message user">
            <div className="message-label">{copy.you}</div><p dir="auto">{chat.outgoing}</p>
          </article>}
          {chat.sending && !chat.streaming && <p className="thread-status response-status" role="status">{copy.sending}</p>}
        </section>}
      </ChatThread>
      <ChatComposer copy={copy} language={language} dataset={dataset} fileInput={fileInput} input={chat.composer}
        draft={chat.draft} setDraft={chat.setDraft} disabled={chat.pending || chat.loading} submit={() => void submit()}
        stop={chat.streaming ? chat.stopStream : undefined}
        notice={chat.failed && <p className="notice" role="alert">{copy.requestError}</p>} />
    </main>
    {settings && <ConversationSettings active={chat.active} language={language} csrf={session.csrfToken}
      close={() => { setSettings(false); requestAnimationFrame(() => settingsButton.current?.focus()); }}
      onChange={(id, archived) => {
        if (archived && chat.active?.id === id) select(null);
        void chat.searchHistory(chat.historyQuery);
      }} />}
  </div>;
}
