import type { IncomingMessage, ServerResponse } from 'node:http';

export interface RequestContext {
  readonly request: IncomingMessage;
  readonly response: ServerResponse;
  readonly requestId: string;
  readonly bodyLimitBytes: number;
  routeTemplate?: string;
  params: Readonly<Record<string, string>>;
  query: URLSearchParams;
}

export type Handler = (context: RequestContext) => void | Promise<void>;
export type Middleware = (context: RequestContext, next: () => Promise<void>) => void | Promise<void>;
