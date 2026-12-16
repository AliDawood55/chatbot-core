export interface Session {
  user: { id: string; username: string; role: 'user' | 'admin' };
  csrfToken: string;
}
export interface Conversation { id: string; title: string; createdAt: string }
export interface Message {
  id: string;
  position: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  feedback?: -1 | 1 | null;
}
interface Page<T> { items: T[]; nextCursor: string | null }

export class ApiError extends Error {
  constructor(readonly status: number) { super('HTTP ' + status); }
}

async function request<T>(path: string, signal?: AbortSignal,
  mutation?: { method: 'POST' | 'PATCH' | 'DELETE'; csrf: string; body?: object }) {
  const response = await fetch('/api/v1' + path, {
    credentials: 'same-origin',
    ...(signal ? { signal } : {}),
    ...(mutation ? {
      method: mutation.method,
      headers: {
        'X-CSRF-Token': mutation.csrf,
        ...(mutation.body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(mutation.body ? { body: JSON.stringify(mutation.body) } : {}),
    } : {}),
  });
  if (!response.ok) throw new ApiError(response.status);
  return response.status === 204 ? undefined as T : await response.json() as T;
}

function pagePath(path: string, cursor: string | null, query = ''): string {
  const params = new URLSearchParams();
  if (cursor !== null) params.set('cursor', cursor);
  if (query) params.set('q', query);
  return params.size ? path + '?' + params : path;
}

async function publicMutation<T>(path: string, body: object) {
  const { csrfToken } = await request<{ csrfToken: string }>('/session/csrf');
  return request<T>(path, undefined, { method: 'POST', csrf: csrfToken, body });
}

export const api = {
  csrf: (signal?: AbortSignal) => request<{ csrfToken: string }>('/session/csrf', signal),
  session: (signal?: AbortSignal) => request<Session>('/session', signal),
  signIn: (username: string, password: string) => publicMutation<Session>('/session', { username, password }),
  register: (username: string, email: string, password: string) =>
    publicMutation<{ username: string }>('/accounts', { username, email, password }),
  requestReset: (email: string) => publicMutation<{ expiresIn: number }>('/password-reset/requests', { email }),
  resetPassword: (email: string, code: string, password: string) =>
    publicMutation<void>('/password-reset/confirm', { email, code, password }),
  guestReply: (content: string, language: 'ar' | 'en', previousKnowledgeId?: string) =>
    publicMutation<{ text: string; knowledgeId: string | null }>('/guest/replies', { content, language, previousKnowledgeId }),
  signOut: (csrf: string) => request<void>('/session', undefined, { method: 'DELETE', csrf }),
  conversations: (cursor: string | null, signal?: AbortSignal, query = '') =>
    request<Page<Conversation>>(pagePath('/conversations', cursor, query), signal),
  archivedConversations: (cursor: string | null, signal?: AbortSignal, query = '') => {
    const path = pagePath('/conversations', cursor, query);
    return request<Page<Conversation>>(path + (path.includes('?') ? '&' : '?') + 'archived=true', signal);
  },
  archiveConversation: (id: string, archived: boolean, csrf: string) =>
    request<void>('/conversations/' + id + '/archive', undefined, { method: 'PATCH', csrf, body: { archived } }),
  async createConversation(title: string, csrf: string) {
    const { conversation } = await request<{ conversation: Conversation }>('/conversations', undefined, {
      method: 'POST', csrf, body: { title },
    });
    return conversation;
  },
  async renameConversation(id: string, title: string, csrf: string) {
    const { conversation } = await request<{ conversation: Conversation }>('/conversations/' + id, undefined, {
      method: 'PATCH', csrf, body: { title },
    });
    return conversation;
  },
  deleteConversation: (id: string, csrf: string) => request<void>('/conversations/' + id, undefined, { method: 'DELETE', csrf }),
  messages: (id: string, cursor: string | null, signal?: AbortSignal) =>
    request<Page<Message>>(pagePath('/conversations/' + id + '/messages', cursor), signal),
  sendMessage: (id: string, content: string, csrf: string, language: 'ar' | 'en') =>
    request<{ message: Message; reply?: Message }>('/conversations/' + id + '/messages', undefined, {
      method: 'POST', csrf, body: { content, language },
    }),
  rate: (id: string, rating: -1 | 1, csrf: string) =>
    request<void>('/messages/' + id + '/feedback', undefined, { method: 'POST', csrf, body: { rating } }),
};

export function streamReply(conversationId: string, messageId: string, onDelta: (text: string) => void, signal: AbortSignal) {
  if (signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const stream = new EventSource('/api/v1/conversations/' + conversationId + '/responses/' + messageId + '/events');
    const deadline = window.setTimeout(finish, 4_000);
    function finish() {
      window.clearTimeout(deadline);
      stream.close();
      signal.removeEventListener('abort', finish);
      resolve();
    }
    signal.addEventListener('abort', finish, { once: true });
    stream.addEventListener('delta', (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as { text?: unknown };
        if (typeof data.text === 'string') onDelta(data.text);
      } catch { finish(); }
    });
    stream.addEventListener('complete', finish);
    stream.addEventListener('error', (event) => {
      // EventSource retries temporary disconnects with the last received event ID.
      if (event instanceof MessageEvent || stream.readyState === EventSource.CLOSED) finish();
    });
  });
}
