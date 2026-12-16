import { api, ApiError } from './api';

export type DatasetFormat = 'csv' | 'xlsx' | 'md';
export type DatasetCell = string | number | boolean | null;

export interface ColumnProfile {
  name: string;
  kind: 'number' | 'text' | 'date' | 'empty' | 'mixed' | 'boolean';
  missing: number;
  unique: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  outliers?: number;
  q1?: number;
  q3?: number;
  iqr?: number;
  std?: number;
  identifier?: boolean;
}

export type DatasetModel = {
  status: 'insufficient_rows' | 'insufficient_features';
} | {
  status: 'trained';
  sampleRows: number;
  evaluatedRows: number;
  features: number;
  reconstructionError: number;
  baselineError: number;
  betterThanBaseline: boolean;
  candidateRows: number[];
};

export interface DatasetChart {
  kind: 'missing' | 'categories' | 'distribution' | 'trend';
  column?: string | null;
  dateColumn?: string;
  mean?: number;
  periods?: number;
  png: string;
  labels?: { label: string; value: number }[];
}

export interface DatasetSheet {
  name: string;
  originalRows: number;
  cleanedRows: number;
  blankRows: number;
  duplicateRows: number;
  normalizedCells: number;
  renamedHeaders: number;
  missingCells: number;
  profiles: ColumnProfile[];
  preview: DatasetCell[][];
  charts: DatasetChart[];
  model?: DatasetModel;
}

export interface DatasetResult {
  format: DatasetFormat;
  cleaned: string;
  protectedCells: number;
  sheets: DatasetSheet[];
  document?: { preview: string; truncated: boolean; lines: number };
  dataset?: DatasetFile;
}

export interface DatasetFile { id: string; name: string; createdAt: string }
export interface DatasetReport extends DatasetFile { result: DatasetResult }
export type DatasetScope = { conversation: string; csrf: string } | { guest: string };
export interface GuidedAnalysis {
  sheet: string; operation: string; chart: string; value?: string; group?: string; secondValue?: string;
  dateColumn?: string; open?: string; high?: string; low?: string; close?: string;
}
export interface DatasetTurn {
  id: string;
  question: string;
  createdAt: string;
  answer: {
    clarification: string;
    document?: { name: string; truncated: boolean };
    attachment?: string;
    results: {
      name: string;
      plan: Record<string, string>;
      data: {
        matched: number; missing: number; groupCount?: number;
        statistics: Record<string, number>;
        values: { label: string; value: number; n?: number }[];
        chart: { kind: string; png: string } | null;
      };
    }[];
  };
}

function scopeHeaders(scope: DatasetScope): Record<string, string> {
  return 'conversation' in scope ? { 'X-Dataset-Conversation': scope.conversation } : { 'X-Dataset-Guest': scope.guest };
}

async function mutationHeaders(scope: DatasetScope, signal: AbortSignal) {
  const csrf = 'csrf' in scope ? scope.csrf : (await api.csrf(signal)).csrfToken;
  return { ...scopeHeaders(scope), 'X-CSRF-Token': csrf };
}

async function datasetRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch('/api/v1/datasets/' + path, { ...init, credentials: 'same-origin' });
  if (!response.ok) throw new ApiError(response.status);
  return await response.json() as T;
}

export function maxDatasetBytes(format: DatasetFormat) {
  return format === 'md' ? 256 * 1024 : 5 * 1024 * 1024;
}

export function datasetFormat(filename: string): DatasetFormat | undefined {
  const extension = filename.split('.').at(-1)?.toLowerCase();
  return filename.includes('.') && (extension === 'csv' || extension === 'xlsx' || extension === 'md') ? extension : undefined;
}

export async function analyzeDataset(file: File, format: DatasetFormat, scope: DatasetScope, signal: AbortSignal) {
  return datasetRequest<DatasetResult>('analyze', {
    method: 'POST', signal, body: file,
    headers: { ...await mutationHeaders(scope, signal), 'Content-Type': 'application/octet-stream',
      'X-Dataset-Format': format, 'X-Dataset-Name': encodeURIComponent(file.name) },
  });
}

export async function datasetHistory(scope: DatasetScope, signal: AbortSignal) {
  const options = { headers: scopeHeaders(scope), signal };
  const history = await datasetRequest<{ files: DatasetFile[]; turns: DatasetTurn[] }>('history', options);
  const reports = [];
  for (const file of history.files) reports.push(await datasetRequest<DatasetReport>('history/' + file.id, options));
  return { reports, turns: history.turns };
}

export function datasetTranscript(scope: DatasetScope, signal: AbortSignal) {
  return datasetRequest<{ files: DatasetFile[]; turns: DatasetTurn[] }>('history', { headers: scopeHeaders(scope), signal });
}

export async function askDataset(question: string, active: string, language: string, scope: DatasetScope,
  signal: AbortSignal, context?: string[], attachment?: string, analysis?: GuidedAnalysis) {
  const plan = analysis ? {
    dataset: active, value: '', group: '', secondValue: '', dateColumn: '', start: '', end: '',
    filterColumn: '', filterValue: '', period: '', ...analysis,
  } : undefined;
  return datasetRequest<DatasetTurn>('ask', {
    method: 'POST', signal, headers: { ...await mutationHeaders(scope, signal), 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, active, language, context, attachment, plan }),
  });
}
