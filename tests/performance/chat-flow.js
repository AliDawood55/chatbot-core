import http from 'k6/http';
import { check, sleep } from 'k6';

const base = __ENV.CHATBOT_LOAD_URL || 'http://frontend';
const origin = __ENV.APP_ORIGIN || base;

export const options = {
  vus: 2,
  duration: '30s',
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    'http_req_duration{name:send turn}': ['p(95)<500'],
    'http_req_duration{name:receive stream}': ['p(95)<1000'],
    iterations: ['count>=50'],
  },
};

function request(method, path, name, { body, csrfToken, cookies } = {}) {
  const headers = {};
  if (csrfToken) {
    headers.Origin = origin;
    headers['X-CSRF-Token'] = csrfToken;
  }
  if (body) headers['Content-Type'] = 'application/json';
  return http.request(method, base + path, body ? JSON.stringify(body) : null, {
    headers, cookies, tags: { name }, timeout: '5s', redirects: 0,
  });
}

const sessionPath = '/api/v1/session';
const conversations = '/api/v1/conversations';

export function setup() {
  const username = __ENV.CHATBOT_LOAD_USERNAME;
  const password = __ENV.CHATBOT_LOAD_PASSWORD;
  if (!username || !password) throw new Error('Set credentials for a dedicated test account');
  const challenge = request('GET', sessionPath + '/csrf', 'login challenge');
  if (challenge.status !== 200) throw new Error('Login challenge status: ' + challenge.status);
  const login = request('POST', sessionPath, 'sign in', {
    csrfToken: challenge.json('csrfToken'), body: { username, password },
  });
  if (login.status !== 200) throw new Error('Sign-in status: ' + login.status);
  const sessionCookie = login.cookies.chatbot_session?.[0]?.value;
  if (!sessionCookie) throw new Error('Use a local development stack with the chatbot_session cookie');
  return { csrfToken: login.json('csrfToken'), cookies: { chatbot_session: sessionCookie } };
}

export default function (session) {
  const created = request('POST', conversations, 'create conversation', {
    ...session, body: { title: 'k6 local fixture' },
  });
  if (!check(created, { 'conversation created': (response) => response.status === 201 })) return;
  const conversation = conversations + '/' + created.json('conversation.id');
  try {
    const turn = request('POST', conversation + '/messages', 'send turn', {
      ...session,
      body: { content: 'How do I delete a chat?', language: 'en' },
    });
    if (!check(turn, { 'turn accepted': (response) => response.status === 201 })) return;

    const reply = turn.json('reply');
    const stream = request('GET', conversation + '/responses/' + reply.id + '/events', 'receive stream', session);
    if (check(stream, {
      'SSE response': (response) => response.status === 200 &&
        response.headers['Content-Type']?.startsWith('text/event-stream'),
    })) {
      const frames = stream.body.trimEnd().split('\n\n');
      check(frames, {
        'stream ended with the reply ID': (events) =>
          events[events.length - 1]?.endsWith('event: complete\ndata: ' + JSON.stringify({ id: reply.id })),
        'stream matched the stored reply': (events) => events
          .filter((event) => event.includes('\nevent: delta\n'))
          .map((event) => JSON.parse(event.split('\ndata: ')[1]).text)
          .join('') === reply.content,
      });
    }
  } finally {
    check(request('DELETE', conversation, 'delete conversation', session),
      { 'conversation deleted': (response) => response.status === 204 });
    sleep(0.25);
  }
}

export function teardown(session) {
  check(request('DELETE', sessionPath, 'sign out', session),
    { 'session revoked': (response) => response.status === 204 });
}
