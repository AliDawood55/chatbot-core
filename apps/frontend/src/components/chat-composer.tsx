import type { ReactNode, RefObject } from 'react';
import type { Copy, Language } from '../i18n';
import type { useDataset } from '../hooks/use-dataset';
import { DatasetAttachment, datasetButton } from './dataset-report';
import { PromptInput } from './prompt-input';

export function ChatComposer({ copy, language, dataset, fileInput, input, draft, setDraft, disabled, submit, stop, notice }: {
  copy: Copy; language: Language; dataset: ReturnType<typeof useDataset>;
  fileInput: RefObject<HTMLInputElement | null>; input: RefObject<HTMLTextAreaElement | null>;
  draft: string; setDraft: (value: string) => void; disabled: boolean;
  submit: () => void; stop?: (() => void) | undefined; notice?: ReactNode;
}) {
  const busy = disabled || Boolean(dataset.pending);
  const sendLabel = dataset.selection ? datasetButton(language) : copy.send;

  return <form className="composer" onSubmit={event => { event.preventDefault(); submit(); }}>
    {notice}
    <div className="compose-box">
      <PromptInput inputRef={input} aria-label={copy.messageInput} aria-describedby="composer-hint"
        value={draft} dir="auto" disabled={disabled} placeholder={copy.prompt}
        onChange={event => setDraft(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (!busy) submit();
          }
        }} />
      <div className="compose-tools">
        <DatasetAttachment dataset={dataset} language={language} input={fileInput} disabled={busy} />
        {stop ? <button className="composer-stop" type="button" onClick={stop} aria-label={copy.stopStream} title={copy.stopStream}>
          <span aria-hidden="true" />
        </button> : <button className="primary send-button" type="submit" aria-label={sendLabel} title={sendLabel}
          disabled={busy || (!dataset.selection && !draft.trim())}>
          <span aria-hidden="true">↑</span>
        </button>}
      </div>
    </div>
    <p className="compose-hint" id="composer-hint">{copy.hint}</p>
  </form>;
}
