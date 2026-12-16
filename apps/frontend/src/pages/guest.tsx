import { useEffect, useRef, useState } from 'react';
import { Brand } from '../components/brand';
import { ChatWelcome } from '../components/chat-welcome';
import { MarkdownContent } from '../components/markdown-content';
import { ChatComposer } from '../components/chat-composer';
import { ChatThread } from '../components/chat-thread';
import { MessageActions } from '../components/message-actions';
import { ConversationTimeline } from '../components/dataset-report';
import { useDataset } from '../hooks/use-dataset';
import type { Copy, Language } from '../i18n';
import { api, ApiError } from '../services/api';
import type { AccessCopy } from './access-copy';

export function Guest({ copy, access, language, switchLanguage, showPrompt, dismissPrompt }: {
  copy: Copy; access: AccessCopy; language: Language; switchLanguage: () => void;
  showPrompt: boolean; dismissPrompt: () => void;
}) {
  const [messages, setMessages] = useState<{ id: number; createdAt: string; question: string; answer: string }[]>([]);
  const [knowledge, setKnowledge] = useState<string>();
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [outgoing, setOutgoing] = useState('');
  const [notice, setNotice] = useState('');
  const dataset = useDataset();
  const fileInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const guestAction = useRef<HTMLButtonElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (showPrompt && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      guestAction.current?.focus();
    }
  }, [showPrompt]);

  function closePrompt(focusComposer: boolean) {
    dismissPrompt();
    if (focusComposer) requestAnimationFrame(() => composer.current?.focus());
  }

  async function send(value = draft) {
    const content = value.trim();
    if (pending || !content || Array.from(content).length > 4000) return;
    const createdAt = new Date().toISOString();
    setDraft('');
    setOutgoing(content);
    setPending(true);
    setNotice('');
    try {
      const reply = await api.guestReply(content, language, knowledge);
      setMessages((previous) => [...previous, { id: previous.length, createdAt, question: content, answer: reply.text }]);
      setKnowledge(reply.knowledgeId ?? undefined);
    } catch (error) {
      setDraft(previous => previous || value);
      setNotice(error instanceof ApiError && error.status === 429 ? 'retryLater' : 'requestError');
    } finally {
      setPending(false);
      setOutgoing('');
      requestAnimationFrame(() => composer.current?.focus());
    }
  }

  async function submit() {
    if (pending || dataset.pending) return;
    if (!dataset.selection && !dataset.active) return send();
    const question = draft.trim();
    if (!dataset.selection && !question) return;
    setDraft('');
    const sent = dataset.selection ? await dataset.send(question, language)
      : await dataset.ask(question, language, messages.slice(-4).map(message => message.question.slice(0, 240)));
    if (sent === false) setDraft(previous => previous || question);
    requestAnimationFrame(() => composer.current?.focus());
  }

  return <div className="workspace guest-workspace">
    <main className="chat-panel">
      <header className="chat-header guest-header">
        <Brand tagline={access.guest} />
        <div className="header-actions">
          <a className="action-link" href="#sign-in">{copy.signIn}</a>
          <a className="primary account-primary-link guest-register" href="#register">{access.register}</a>
          <button className="language-button" onClick={switchLanguage}>{copy.switchLanguage}</button>
        </div>
      </header>
      <ChatThread language={language} posting={pending || dataset.pending === 'upload' || dataset.pending === 'ask'}>
        {!pending && !dataset.pending && !dataset.reports.length && messages.length === 0 && <ChatWelcome title={copy.startTitle} description={copy.startIntro}
          features={copy.features} uploadLabel={copy.uploadLabel} disabled={pending}
          onUpload={() => fileInput.current?.click()} />}
        {(pending || messages.length > 0 || dataset.pending || dataset.reports.length > 0) && <section className="transcript" aria-live="polite">
          <ConversationTimeline dataset={dataset} language={language} messages={messages.map(({ id, createdAt, question, answer }) => ({
            id: String(id), createdAt, content: <GuestTurn copy={copy} language={language} question={question} answer={answer} />,
          }))} />
          {pending && <>
            <article className="message user"><div className="message-label">{copy.you}</div><p dir="auto">{outgoing}</p></article>
            <p className="thread-status response-status" role="status">{copy.sending}</p>
          </>}
        </section>}
      </ChatThread>
      <ChatComposer copy={copy} language={language} dataset={dataset} fileInput={fileInput} input={composer}
        draft={draft} setDraft={setDraft} disabled={pending} submit={() => void submit()}
        notice={notice && <p className="notice" role="alert">{notice === 'retryLater' ? copy.retryLater : copy.requestError}</p>} />
    </main>
    {showPrompt && <dialog ref={dialog} className="guest-dialog" aria-labelledby="guest-prompt-title" onCancel={() => closePrompt(true)}>
      <button className="guest-dialog-close" type="button" aria-label={access.close}
        onClick={(event) => closePrompt(event.detail === 0)}>×</button>
      <span className="brand-mark dialog-mark" aria-hidden="true"><i /><i /><i /></span>
      <h2 id="guest-prompt-title">{access.promptTitle}</h2>
      <p>{access.guestIntro}</p>
      <div className="guest-dialog-actions">
        <button ref={guestAction} className="primary" type="button"
          onClick={(event) => closePrompt(event.detail === 0)}>{access.continueGuest}</button>
        <a className="action-link" href="#sign-in" onClick={dismissPrompt}>{copy.signIn}</a>
        <a className="action-link" href="#register" onClick={dismissPrompt}>{access.register}</a>
      </div>
    </dialog>}
  </div>;
}

function GuestTurn({ copy, language, question, answer }: { copy: Copy; language: Language; question: string; answer: string }) {
  return <>
    <article className="message user"><div className="message-label">{copy.you}</div><p dir="auto">{question}</p></article>
    <article className="message assistant"><div className="message-label">{copy.assistant}</div>
      <MarkdownContent text={answer} /><MessageActions text={answer} language={language} />
    </article>
  </>;
}
