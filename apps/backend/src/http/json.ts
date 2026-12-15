import { MIMEType, TextDecoder } from 'node:util';
import { HttpError } from '../errors/http-error.js';
import type { RequestContext } from './context.js';

const utf8 = new TextDecoder('utf-8', { fatal: true });

function isJsonContentType(header: string | undefined): boolean {
  if (!header) return false;
  try {
    const media = new MIMEType(header);
    const charset = media.params.get('charset');
    return media.essence === 'application/json' && (charset === null || charset.toLowerCase() === 'utf-8');
  } catch {
    return false;
  }
}

export async function readJson({ request, bodyLimitBytes }: RequestContext): Promise<unknown> {
  const encoding = request.headers['content-encoding'];
  if (!isJsonContentType(request.headers['content-type']) ||
      (encoding !== undefined && encoding.trim().toLowerCase() !== 'identity')) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Expected an uncompressed UTF-8 application/json body');
  }

  const body = await readBody(request, bodyLimitBytes);
  try {
    const value: unknown = JSON.parse(utf8.decode(body));
    return value;
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body must contain valid UTF-8 JSON');
  }
}

export async function readBody(request: RequestContext['request'], bodyLimitBytes: number): Promise<Buffer> {
  const tooLarge = new HttpError(413, 'BODY_TOO_LARGE', 'Request body exceeds the size limit');
  if (Number(request.headers['content-length']) > bodyLimitBytes) throw tooLarge;

  let size = 0;
  const chunks: Buffer[] = [];
  // Keep the socket available for the 413 response when the iterator exits early.
  for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > bodyLimitBytes) throw tooLarge;
    chunks.push(chunk);
  }

  return Buffer.concat(chunks, size);
}

export function sendJson({ request, response }: RequestContext, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  if (payload === undefined) throw new TypeError('Response body is not JSON serializable');
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Content-Length', Buffer.byteLength(payload));
  response.end(request.method === 'HEAD' ? undefined : payload);
}
