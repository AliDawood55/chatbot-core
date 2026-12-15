import { HttpError } from '../errors/http-error.js';
import type { Handler, RequestContext } from '../http/context.js';

export interface Route {
  readonly method: string;
  readonly path: string;
  readonly handler: Handler;
}

function splitPath(path: string): string[] {
  return path === '/' ? [] : path.slice(1).split('/');
}

function parseTarget(target: string): { segments: string[]; query: URLSearchParams } {
  const invalid = new HttpError(400, 'INVALID_REQUEST_TARGET', 'Invalid request target');
  if (!target.startsWith('/') || target.startsWith('//') || target.includes('#')) throw invalid;
  const separator = target.indexOf('?');
  const path = separator < 0 ? target : target.slice(0, separator);
  const query = separator < 0 ? '' : target.slice(separator + 1);
  try {
    const segments = splitPath(path).map(decodeURIComponent);
    if (segments.some((segment) => segment === '.' || segment === '..' || /[/\\\x00-\x1f\x7f]/.test(segment))) {
      throw invalid;
    }
    return { segments, query: new URLSearchParams(query) };
  } catch {
    throw invalid;
  }
}

function match(parts: readonly string[], segments: readonly string[]): Record<string, string> | undefined {
  if (parts.length !== segments.length) return;
  const params: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [index, part] of parts.entries()) {
    const value = segments[index];
    if (value === undefined) return;
    if (part.startsWith(':') && value !== '') params[part.slice(1)] = value;
    else if (part.startsWith(':') || value !== part) return;
  }
  return params;
}

export function createRouter(routes: readonly Route[]): Handler {
  const compiled = routes.map((route) => ({ ...route, parts: splitPath(route.path) }));
  // At the first differing segment, a literal wins over a parameter.
  compiled.sort((left, right) => {
    if (left.parts.length !== right.parts.length) return left.parts.length - right.parts.length;
    for (const [index, part] of left.parts.entries()) {
      const other = right.parts[index];
      if (other === undefined) break;
      const difference = Number(part.startsWith(':')) - Number(other.startsWith(':'));
      if (difference) return difference;
    }
    return 0;
  });

  return async (context: RequestContext) => {
    const { segments, query } = parseTarget(context.request.url ?? '');
    const candidates = compiled.flatMap((route) => {
      const params = match(route.parts, segments);
      return params ? [{ route, params }] : [];
    });
    const first = candidates[0];
    if (!first) throw new HttpError(404, 'NOT_FOUND', 'Route not found');
    context.routeTemplate = first.route.path;

    // A literal resource owns its method boundary, even if a parameter route also matches.
    const resource = candidates.filter(({ route }) =>
      route.parts.every((part, index) => part.startsWith(':') === first.route.parts[index]?.startsWith(':')));
    const method = context.request.method;
    const selected = resource.find(({ route }) => route.method === method) ??
      (method === 'HEAD' ? resource.find(({ route }) => route.method === 'GET') : undefined);
    if (!selected) {
      const allowed = new Set(resource.map(({ route }) => route.method));
      if (allowed.has('GET')) allowed.add('HEAD');
      context.response.setHeader('Allow', [...allowed].sort().join(', '));
      throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed for this route');
    }

    context.params = selected.params;
    context.query = query;
    await selected.route.handler(context);
  };
}
