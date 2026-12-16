import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/api';
import { analyzeDataset, askDataset, datasetFormat, datasetHistory, maxDatasetBytes } from '../services/datasets';
import type { DatasetFormat, DatasetReport, DatasetScope, DatasetTurn, GuidedAnalysis } from '../services/datasets';

type DatasetNotice = 'format' | 'size' | 'invalid' | 'busy' | 'failed' | 'modelUnavailable' | 'invalidQuestion' | 'historyFull';

export function useDataset(conversation?: string, csrf?: string) {
  const [guest] = useState(() => crypto.randomUUID());
  const [selection, setSelection] = useState<{ file: File; format: DatasetFormat }>();
  const [reports, setReports] = useState<DatasetReport[]>([]);
  const [turns, setTurns] = useState<DatasetTurn[]>([]);
  const [active, setActive] = useState('');
  const [notice, setNotice] = useState<DatasetNotice>();
  const [pending, setPending] = useState<'upload' | 'ask' | 'history'>();
  const [outgoing, setOutgoing] = useState<{ name?: string; question: string; attachment?: string }>();
  const current = useRef<AbortController | null>(null);
  const scoped = (id = conversation): DatasetScope | undefined =>
    csrf ? (id ? { conversation: id, csrf } : undefined) : { guest };

  useEffect(() => {
    if (!conversation || !csrf) return;
    const controller = new AbortController();
    setPending(previous => previous ?? 'history');
    void datasetHistory({ conversation, csrf }, controller.signal).then(({ reports, turns }) => {
      if (controller.signal.aborted) return;
      setReports(previous => [...reports, ...previous.filter(item => !reports.some(report => report.id === item.id))]);
      setTurns(previous => [...turns, ...previous.filter(item => !turns.some(turn => turn.id === item.id))]);
      setActive(previous => previous || reports.at(-1)?.id || '');
    }).catch(() => {
      if (!controller.signal.aborted) setNotice('failed');
    }).finally(() => {
      if (!controller.signal.aborted) setPending(previous => previous === 'history' ? undefined : previous);
    });
    return () => controller.abort();
  }, [conversation, csrf]);

  useEffect(() => () => current.current?.abort(), []);

  function select(file: File) {
    if (current.current || pending) return;
    const format = datasetFormat(file.name);
    setNotice(undefined);
    if (!format || !file.size || file.size > maxDatasetBytes(format)) {
      setSelection(undefined);
      setNotice(!format ? 'format' : !file.size ? 'invalid' : 'size');
      return;
    }
    setSelection({ file, format });
  }

  function cancelSelection() {
    current.current?.abort();
    current.current = null;
    setPending(undefined);
    setOutgoing(undefined);
    setSelection(undefined);
    setNotice(undefined);
  }

  function clear() {
    cancelSelection();
    setReports([]);
    setTurns([]);
    setActive('');
  }

  function setError(error: unknown, asking: boolean) {
    const status = error instanceof ApiError ? error.status : 0;
    setNotice(status === 413 ? 'size' : status === 415 ? 'format'
      : status === 422 ? (asking ? 'invalidQuestion' : 'invalid') : status === 429 ? 'busy'
      : status === 409 ? 'historyFull' : status === 503 && asking ? 'modelUnavailable' : 'failed');
  }

  async function send(question: string, language: string, createConversation?: (name: string) => Promise<string>) {
    if (!selection || current.current || pending) return false;
    if (question.trim().length > 1000) {
      setNotice('invalidQuestion');
      return false;
    }
    const controller = new AbortController();
    const upload = selection;
    current.current = controller;
    setSelection(undefined);
    setOutgoing({ name: upload.file.name, question });
    setPending('upload');
    setNotice(undefined);
    let uploaded = false;
    try {
      const scope = scoped() ?? scoped(await createConversation?.(upload.file.name));
      if (controller.signal.aborted) return;
      if (!scope) throw new Error('Missing dataset conversation');
      const result = await analyzeDataset(upload.file, upload.format, scope, controller.signal);
      if (controller.signal.aborted) return;
      if (!result.dataset) throw new Error('Missing dataset reference');
      uploaded = true;
      const report = { ...result.dataset, result };
      setReports(previous => [...previous.filter(item => item.id !== report.id), report]);
      setActive(report.id);
      if (question.trim()) {
        setPending('ask');
        setOutgoing({ question, attachment: report.id });
        const turn = await askDataset(question.trim(), report.id, language, scope, controller.signal, undefined, report.id);
        if (controller.signal.aborted) return;
        setTurns(previous => [...previous, turn]);
      }
      return true;
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!uploaded) setSelection(upload);
      setError(error, uploaded);
      return false;
    } finally {
      if (current.current === controller) {
        current.current = null;
        setPending(undefined);
        setOutgoing(undefined);
      }
    }
  }

  async function ask(question: string, language: string, context?: string[], guided?: { id: string; plan: GuidedAnalysis }) {
    const value = question.trim();
    const scope = scoped();
    const target = guided?.id ?? active;
    if (current.current || pending || !value || !target || !scope) return false;
    if (value.length > 1000) {
      setNotice('invalidQuestion');
      return false;
    }
    const controller = new AbortController();
    current.current = controller;
    setOutgoing({ question: value });
    setPending('ask');
    setNotice(undefined);
    try {
      const turn = await askDataset(value, target, language, scope, controller.signal, context, undefined, guided?.plan);
      if (controller.signal.aborted) return;
      setTurns(previous => [...previous, turn]);
      return true;
    } catch (error) {
      if (controller.signal.aborted) return;
      setError(error, true);
      return false;
    } finally {
      if (current.current === controller) {
        current.current = null;
        setPending(undefined);
        setOutgoing(undefined);
      }
    }
  }

  return { selection, report: reports.find(item => item.id === active), reports, turns, active, setActive,
    notice, pending, outgoing, select, cancelSelection, clear, send, ask,
    analyze: (id: string, plan: GuidedAnalysis, title: string, language: string) => ask(title, language, undefined, { id, plan }),
  };
}
