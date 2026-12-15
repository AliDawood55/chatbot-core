import { api, ApiError } from './api';

export type DatasetFormat = 'csv' | 'xlsx';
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
}

export const maxDatasetBytes = 5 * 1024 * 1024;

export function datasetFormat(filename: string): DatasetFormat | undefined {
  const extension = filename.split('.').at(-1)?.toLowerCase();
  return filename.includes('.') && (extension === 'csv' || extension === 'xlsx') ? extension : undefined;
}

export async function analyzeDataset(file: File, format: DatasetFormat, signal: AbortSignal): Promise<DatasetResult> {
  const { csrfToken } = await api.csrf(signal);
  const response = await fetch('/api/v1/datasets/analyze', {
    method: 'POST', credentials: 'same-origin', signal, body: file,
    headers: { 'Content-Type': 'application/octet-stream', 'X-CSRF-Token': csrfToken, 'X-Dataset-Format': format },
  });
  if (!response.ok) throw new ApiError(response.status);
  return await response.json() as DatasetResult;
}
