import { useEffect, useRef, useState } from 'react';
import { Brand } from '../components/brand';
import { ChatWelcome } from '../components/chat-welcome';
import { DatasetAttachment, DatasetOutput, datasetButton } from '../components/dataset-report';
import { useDataset } from '../hooks/use-dataset';
import type { Copy, Language } from '../i18n';
import { api, ApiError } from '../services/api';
import type { AccessCopy } from './access-copy';

export function Guest({ copy, access, language, switchLanguage, showPrompt, dismissPrompt }: {
  copy: Copy; access: AccessCopy; language: Language; switchLanguage: () => void;
  showPrompt: boolean; dismissPrompt: () => void;
}) {
  const [messages, setMessages] = useState<{ id: number; question: string; answer: string }[]>([]);
  const [knowledge, setKnowledge] = useState<string>();
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const dataset = useDataset();
  const dialog = useRef<HTMLDialogElement>(null);
  const guestAction = useRef<HTMLButtonElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const latest = useRef<HTMLDivElement>(null);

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
    setDraft(value);
    setPending(true);
    setNotice('');
    requestAnimationFrame(() => latest.current?.scrollIntoView({ block: 'end' }));
    try {
      const reply = await api.guestReply(content, language, knowledge);
      setMessages((previous) => [...previous, { id: previous.length, question: content, answer: reply.text }]);
      setKnowledge(reply.knowledgeId ?? undefined);
      setDraft('');
      requestAnimationFrame(() => latest.current?.scrollIntoView({ block: 'end' }));
    } catch (error) {
      setNotice(error instanceof ApiError && error.status === 429 ? 'retryLater' : 'requestError');
    } finally {
      setPending(false);
      requestAnimationFrame(() => composer.current?.focus());
    }
  }

  function submit() {
    if (pending || dataset.pending) return;
    if (dataset.selection) void dataset.send();
    else void send();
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
      <div className="thread">
        {!pending && !dataset.pending && !dataset.report && messages.length === 0 && <ChatWelcome title={copy.startTitle} description={access.guestIntro}
          suggestions={copy.suggestions} disabled={Boolean(dataset.selection)} onSuggest={(question) => void send(question)} />}
        {(pending || messages.length > 0) && <section className="transcript" aria-live="polite">
          {messages.map(({ id, question, answer }) => <GuestTurn key={id} copy={copy} question={question} answer={answer} />)}
          {pending && <>
            <article className="message user"><div className="message-label">{copy.you}</div><p dir="auto">{draft.trim()}</p></article>
            <p className="thread-status response-status" role="status">{copy.sending}</p>
          </>}
          <div ref={latest} />
        </section>}
        <DatasetOutput dataset={dataset} language={language} />
      </div>
      <form className="composer" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <DatasetAttachment dataset={dataset} language={language} disabled={pending} />
        {notice && <p className="notice" role="alert">{notice === 'retryLater' ? copy.retryLater : copy.requestError}</p>}
        <div className="compose-box">
          <textarea ref={composer} aria-label={copy.messageInput} dir="auto" rows={2} maxLength={4000} value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)} disabled={pending} placeholder={copy.prompt}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }} />
          <button className="primary send-button" type="submit" disabled={pending || dataset.pending || (!dataset.selection && !draft.trim())}>
            {dataset.selection ? datasetButton(language) : copy.send}<i className="prompt-arrow" aria-hidden="true" />
          </button>
        </div>
        <p className="compose-hint">{copy.hint}</p>
      </form>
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

function GuestTurn({ copy, question, answer }: { copy: Copy; question: string; answer: string }) {
  return <>
    <article className="message user"><div className="message-label">{copy.you}</div><p dir="auto">{question}</p></article>
    <article className="message assistant"><div className="message-label">{copy.assistant}</div><p dir="auto">{answer}</p></article>
  </>;
}
