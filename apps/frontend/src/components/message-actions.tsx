import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Language } from '../i18n';

export function MessageActions({ text, language, children }: { text: string; language: Language; children?: ReactNode }) {
  const [status, setStatus] = useState<'copied' | 'failed'>();
  const ar = language === 'ar';
  const label = ar ? 'نسخ الرد' : 'Copy reply';

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(undefined), 2200);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  return <div className="feedback">
    <button type="button" onClick={() => void copy()}>{label}</button>
    {children}
    {status && <span className="copy-status" role="status">{status === 'copied'
      ? (ar ? 'تم النسخ' : 'Copied') : (ar ? 'تعذّر النسخ' : 'Could not copy')}</span>}
  </div>;
}
