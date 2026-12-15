import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/api';
import { analyzeDataset, datasetFormat, maxDatasetBytes } from '../services/datasets';
import type { DatasetFormat, DatasetResult } from '../services/datasets';

type DatasetNotice = 'format' | 'size' | 'invalid' | 'busy' | 'failed';

export function useDataset() {
  const [selection, setSelection] = useState<{ file: File; format: DatasetFormat }>();
  const [report, setReport] = useState<{ name: string; result: DatasetResult }>();
  const [notice, setNotice] = useState<DatasetNotice>();
  const [pending, setPending] = useState(false);
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  function select(file: File) {
    if (current.current) return;
    const format = datasetFormat(file.name);
    setNotice(undefined);
    if (!format || !file.size || file.size > maxDatasetBytes) {
      setSelection(undefined);
      setNotice(!format ? 'format' : !file.size ? 'invalid' : 'size');
      return;
    }
    setSelection({ file, format });
  }

  function cancelSelection() {
    current.current?.abort();
    current.current = null;
    setPending(false);
    setSelection(undefined);
    setNotice(undefined);
  }

  function clear() {
    cancelSelection();
    setReport(undefined);
  }

  async function send() {
    if (!selection || current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setPending(true);
    setNotice(undefined);
    try {
      const result = await analyzeDataset(selection.file, selection.format, controller.signal);
      if (!controller.signal.aborted) {
        setReport({ name: selection.file.name, result });
        setSelection(undefined);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const status = error instanceof ApiError ? error.status : 0;
        setNotice(status === 413 ? 'size' : status === 415 ? 'format'
          : status === 422 ? 'invalid' : status === 429 ? 'busy' : 'failed');
      }
    } finally {
      if (current.current === controller) {
        current.current = null;
        setPending(false);
      }
    }
  }

  return { selection, report, notice, pending, select, cancelSelection, clear, send };
}
