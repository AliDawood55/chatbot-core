import { HttpError } from '../../errors/http-error.js';
import { readBody, sendJson } from '../../http/json.js';
import type { Route } from '../../router/router.js';
import { cookieToken, requireCsrf, requireOrigin } from '../auth/cookies.js';
import type { AuthConfig } from '../auth/cookies.js';
import { createLoginLimit } from '../auth/login-limit.js';
import type { createDatasetConversation } from './conversation.js';
import type { CatalogEntry } from './planner.js';

const maxUpload = 5 * 1024 * 1024;
const maxResponse = 24 * 1024 * 1024;
const unavailable = () => new HttpError(503, 'DATASET_UNAVAILABLE', 'Dataset analysis is unavailable');

export function loadDatasetWorker(raw: string | undefined): URL | undefined {
  if (!raw) return undefined;
  const url = URL.parse(raw);
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw new Error('Invalid DATASET_WORKER_URL');
  return url;
}

export async function readWorkerResponse(response: Response): Promise<Buffer> {
  if (!response.body) throw unavailable();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, length);
      length += value.byteLength;
      if (length > maxResponse) {
        await reader.cancel();
        throw new HttpError(413, 'DATASET_LIMIT', 'Dataset analysis result exceeds the size limit');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
}

export function createDatasetRoutes(config: AuthConfig, worker: URL | undefined,
  conversations?: ReturnType<typeof createDatasetConversation>): Route[] {
  const limit = createLoginLimit({ address: 12, account: 12, concurrent: 1 }, 'DATASET_BUSY');
  return [{ method: 'POST', path: '/api/v1/datasets/analyze', async handler(context) {
    const headers = context.request.headers;
    const scoped = conversations && (headers['x-dataset-conversation'] || headers['x-dataset-guest'])
      ? await conversations.scope(context, true) : undefined;
    if (!scoped) {
      requireOrigin(context, config);
      requireCsrf(context, cookieToken(context, config.challenge));
    }
    if (!worker) throw unavailable();
    const { request, response } = context;
    const format = request.headers['x-dataset-format'];
    if ((format !== 'csv' && format !== 'xlsx' && format !== 'md') || request.headers['content-type'] !== 'application/octet-stream' ||
        (request.headers['content-encoding'] && request.headers['content-encoding'] !== 'identity')) {
      throw new HttpError(415, 'DATASET_FORMAT', 'Upload an uncompressed CSV, XLSX or Markdown file');
    }

    await limit(context, request.socket.remoteAddress ?? 'local', async () => {
      const file = await readBody(request, format === 'md' ? 256 * 1024 : maxUpload);
      if (!file.length) throw new HttpError(422, 'DATASET_EMPTY', 'The dataset is empty');
      const cancellation = new AbortController();
      const onClose = () => cancellation.abort();
      response.once('close', onClose);
      try {
        const result = await fetch(new URL('/analyze/' + format, worker), {
          method: 'POST', body: new Uint8Array(file), redirect: 'error',
          signal: AbortSignal.any([cancellation.signal, AbortSignal.timeout(65_000)]),
        });
        const payload = await readWorkerResponse(result);
        if (!result.ok) {
          const code: unknown = JSON.parse(payload.toString('utf-8')).code;
          if (code === 'DATASET_INVALID' || code === 'DATASET_EMPTY' || code === 'DATASET_LIMIT' || code === 'DATASET_BUSY') {
            throw new HttpError(result.status, code, 'Cannot analyze this dataset');
          }
          throw unavailable();
        }
        if (scoped && conversations) {
          if (cancellation.signal.aborted) return;
          const name = decodeURIComponent(typeof headers['x-dataset-name'] === 'string' ? headers['x-dataset-name'] : 'dataset.' + format);
          if (!name.trim() || name.includes('\0') || name.length > 180) {
            throw new HttpError(400, 'INVALID_INPUT', 'Invalid dataset filename');
          }
          const rawReport = payload.toString('utf8');
          const report = JSON.parse(rawReport) as { sheets: { name: string; profiles: CatalogEntry['sheets'][number]['columns'] }[] };
          const catalog = report.sheets.map(sheet => ({ name: sheet.name,
            columns: sheet.profiles.map(({ name, kind }) => ({ name, kind })) }));
          const dataset = await conversations.saveFile(scoped, { format, name, bytes: file, report: rawReport, catalog });
          sendJson(context, 200, { ...report, dataset });
          return;
        }
        response.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': payload.length,
          'Cache-Control': 'no-store',
        }).end(payload);
      } catch (error) {
        if (error instanceof HttpError) throw error;
        throw unavailable();
      } finally { response.off('close', onClose); }
    });
  } }];
}
