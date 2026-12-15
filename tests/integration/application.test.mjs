import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { loadConfig } from '../../apps/backend/dist/config/env.js';
import { createShutdown, startServer } from '../../apps/backend/dist/core/lifecycle.js';
import { loadDatabaseConfig } from '../../apps/backend/dist/database/config.js';
import { runMigrations } from '../../apps/backend/dist/database/migrations.js';
import { createDatabase } from '../../apps/backend/dist/database/pool.js';
import { createHttpServer } from '../../apps/backend/dist/http/server.js';
import { loadAuthConfig } from '../../apps/backend/dist/modules/auth/cookies.js';
import { createAuthRoutes } from '../../apps/backend/dist/modules/auth/routes.js';
import { createPublicRoutes } from '../../apps/backend/dist/modules/auth/public-routes.js';
import { createSessionAccess } from '../../apps/backend/dist/modules/auth/sessions.js';
import { createConversationRoutes } from '../../apps/backend/dist/modules/conversations/routes.js';
import { createFeedbackRoutes } from '../../apps/backend/dist/modules/feedback/routes.js';
import { createResponseStreamRoutes } from '../../apps/backend/dist/realtime/responses.js';
import { changeRole, createAccount } from '../../apps/backend/dist/modules/users/accounts.js';

assert.match(process.env.DB_NAME ?? '', /^chatbot_core_test_[a-z0-9]+$/, 'Use an isolated database');

test('database-backed authentication and private conversation lifecycle', { timeout: 30_000 }, async (t) => {
  const config = loadConfig({ NODE_ENV: 'test', PORT: '0' });
  const origin = 'https://chatbot.test';
  const auth = loadAuthConfig(config, { APP_ORIGIN: origin });
  const records = [];
  const streamClosures = new EventEmitter();
  const mail = new EventEmitter();
  const log = (entry) => {
    records.push(entry);
    if (entry.event === 'sse.closed') streamClosures.emit(entry.requestId, entry);
  };
  const database = createDatabase(loadDatabaseConfig('runtime'), log);
  const migrator = createDatabase(loadDatabaseConfig('migration'), log);
  const directory = fileURLToPath(new URL('../../database/migrations/', import.meta.url));
  const suffix = randomUUID().slice(0, 8);
  const alice = 'alice-' + suffix;
  const bob = 'bob-' + suffix;
  const recoverable = 'recoverable-' + suffix;
  const email = recoverable + '@example.test';
  const password = 'a test-only long password ✓';
  const sessionPath = '/api/v1/session';
  const path = '/api/v1/conversations';
  const sessions = createSessionAccess(database, auth);
  const server = createHttpServer(config, {
    additionalRoutes: [
      ...createAuthRoutes(database, auth, sessions, log), ...createConversationRoutes(database, sessions),
      ...createFeedbackRoutes(database, sessions), ...createResponseStreamRoutes(database, sessions, log),
      ...createPublicRoutes(database, auth, log, {
        secret: randomUUID(), async send(to, code) { mail.emit(to, code); },
      }),
    ],
    checkReadiness: database.checkConnectivity, log,
  });
  t.after(async () => {
    try {
      await createShutdown(server, 1_000)();
      await database.query('DELETE FROM chatbot.users WHERE username = ANY($1)', [[alice, bob, recoverable]]);
    } finally {
      await Promise.all([database.close(), migrator.close()]);
    }
  });

  const applied = await runMigrations(migrator, directory, 'apply');
  assert.ok(applied.length >= 2 && applied.every((migration) => migration.state === 'applied'));
  assert.deepEqual(await runMigrations(migrator, directory, 'apply'), applied);
  assert.equal(await createAccount(database, alice, password, 'user'), true);
  assert.equal(await createAccount(database, alice, password, 'user'), false);
  assert.equal(await createAccount(database, bob, password, 'admin'), true);
  const passwords = (await database.query(
    'SELECT password_hash FROM chatbot.users WHERE username = ANY($1)', [[alice, bob]],
  )).rows.map((row) => row.password_hash);
  assert.match(passwords[0], /^\$argon2id\$/);
  assert.notEqual(passwords[0], passwords[1]);
  const address = await startServer(server, config);
  const base = 'http://127.0.0.1:' + address.port;
  const get = (route, cookie) => fetch(base + route, { headers: cookie ? { Cookie: cookie } : {} });
  const mutate = (method, route, body, cookie, csrf, requestOrigin = origin) => fetch(base + route, {
    method, headers: {
      Origin: requestOrigin, ...(cookie ? { Cookie: cookie } : {}),
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const cookiePair = (header) => header.split(';')[0];
  async function prepareLogin() {
    const response = await get(sessionPath + '/csrf');
    assert.equal(response.status, 200);
    const [cookie] = response.headers.getSetCookie();
    assert.match(cookie, /^__Host-chatbot_login_csrf=.*Path=\/; HttpOnly; SameSite=Strict; Max-Age=600; Secure$/);
    const { csrfToken } = await response.json();
    return { cookie: cookiePair(cookie), csrfToken };
  }
  async function signIn(username, previous) {
    const challenge = await prepareLogin();
    const response = await mutate('POST', sessionPath, { username, password },
      [challenge.cookie, previous?.cookie].filter(Boolean).join('; '), challenge.csrfToken);
    assert.equal(response.status, 200);
    const [cookie, expired] = response.headers.getSetCookie();
    assert.match(cookie, /^__Host-chatbot_session=.*Path=\/; HttpOnly; SameSite=Strict; Max-Age=43200; Secure$/);
    assert.match(expired, /Max-Age=0/);
    const { user, csrfToken } = await response.json();
    return { cookie: cookiePair(cookie), user, csrfToken };
  }

  assert.equal((await get(sessionPath)).status, 401);
  const challenge = await prepareLogin();
  assert.equal((await mutate('POST', sessionPath, { username: alice, password }, challenge.cookie)).status, 403);
  assert.equal((await mutate('POST', sessionPath, { username: alice, password },
    challenge.cookie, challenge.csrfToken, 'https://foreign.test')).status, 403);

  const publicPost = (route, body) => mutate('POST', '/api/v1' + route, body, challenge.cookie, challenge.csrfToken);
  const guest = await publicPost('/guest/replies', { content: 'How do I delete a chat?', language: 'en' });
  assert.equal(guest.status, 200);
  const guestReply = await guest.json();
  assert.match(guestReply.text, /Delete conversation/);
  const guestFollowup = await publicPost('/guest/replies', {
    content: 'Tell me more', language: 'en', previousKnowledgeId: guestReply.knowledgeId,
  });
  assert.match((await guestFollowup.json()).text, /restore it/);
  assert.equal((await get(path)).status, 401);

  const registration = await publicPost('/accounts', { username: recoverable, email: email.toUpperCase(), password, role: 'admin' });
  assert.equal(registration.status, 201);
  assert.equal((await publicPost('/accounts', { username: recoverable + '-duplicate', email, password })).status, 409);
  const beforeReset = await signIn(recoverable);
  assert.equal(beforeReset.user.role, 'user');
  const missingCode = await publicPost('/password-reset/requests', { email: 'unknown@example.test' });
  assert.equal(missingCode.status, 202);
  assert.deepEqual(await missingCode.json(), { expiresIn: 60 });
  async function receiveReset() {
    const sent = once(mail, email, { signal: AbortSignal.timeout(2_000) });
    const reset = await publicPost('/password-reset/requests', { email });
    assert.equal(reset.status, 202);
    assert.deepEqual(await reset.json(), { expiresIn: 60 });
    return (await sent)[0];
  }
  const code = await receiveReset();
  const { rows: [lifetime] } = await database.query(
    'SELECT extract(epoch FROM expires_at - clock_timestamp()) AS seconds FROM chatbot.password_resets WHERE user_id = $1',
    [beforeReset.user.id],
  );
  assert.ok(Number(lifetime.seconds) > 55 && Number(lifetime.seconds) <= 60);
  const newPassword = 'a different test-only password';
  const confirm = (verificationCode) => publicPost('/password-reset/confirm', { email, code: verificationCode, password: newPassword });
  assert.equal((await confirm(code === '00000000' ? '00000001' : '00000000')).status, 400);
  assert.equal((await confirm(code)).status, 204);
  assert.equal((await confirm(code)).status, 400);
  assert.equal((await get(sessionPath, beforeReset.cookie)).status, 401);
  const expired = await receiveReset();
  await database.query("UPDATE chatbot.password_resets SET expires_at = clock_timestamp() - interval '1 second' WHERE user_id = $1",
    [beforeReset.user.id]);
  assert.equal((await confirm(expired)).status, 400);
  const limitedCode = await receiveReset();
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal((await confirm(limitedCode === '00000000' ? '00000001' : '00000000')).status, 400);
  }
  assert.equal((await confirm(limitedCode)).status, 400);
  const changedChallenge = await prepareLogin();
  assert.equal((await mutate('POST', sessionPath, { username: recoverable, password }, changedChallenge.cookie, changedChallenge.csrfToken)).status, 401);
  assert.equal((await mutate('POST', sessionPath, { username: recoverable, password: newPassword },
    changedChallenge.cookie, changedChallenge.csrfToken)).status, 200);

  const bad = await mutate('POST', sessionPath, { username: alice, password: 'wrong' }, challenge.cookie, challenge.csrfToken);
  const absent = await mutate('POST', sessionPath, { username: 'absent-' + suffix, password }, challenge.cookie, challenge.csrfToken);
  assert.equal(bad.status, 401);
  assert.equal(absent.status, 401);
  assert.equal((await bad.json()).error.code, (await absent.json()).error.code);
  const first = await signIn(alice.toUpperCase());
  const owner = await signIn(alice, first);
  const other = await signIn(bob);
  assert.equal(owner.user.username, alice);
  assert.equal(other.user.role, 'admin');
  assert.notEqual(first.cookie, owner.cookie);
  assert.notEqual(first.csrfToken, owner.csrfToken);
  assert.equal((await get(sessionPath, first.cookie)).status, 401);
  assert.equal((await get(sessionPath, owner.cookie)).status, 200);
  assert.equal((await mutate('POST', path, { title: 'Private' }, owner.cookie, other.csrfToken)).status, 403);

  const creations = [];
  for (const title of ['محادثة خاصة', 'Another conversation']) {
    const response = await mutate('POST', path, { title }, owner.cookie, owner.csrfToken);
    assert.equal(response.status, 201);
    const { conversation } = await response.json();
    assert.equal(response.headers.get('location'), path + '/' + conversation.id);
    assert.equal(conversation.title, title);
    creations.push(conversation);
  }
  const page = await (await get(path + '?limit=1', owner.cookie)).json();
  assert.equal(page.items.length, 1);
  const following = await (await get(path + '?limit=1&cursor=' + encodeURIComponent(page.nextCursor), owner.cookie)).json();
  assert.equal(following.items.length, 1);
  assert.notEqual(page.items[0].id, following.items[0].id);
  assert.equal(following.nextCursor, null);
  assert.equal((await get(path + '?cursor=broken', owner.cookie)).status, 400);
  assert.deepEqual(await (await get(path, other.cookie)).json(), { items: [], nextCursor: null });

  const selected = path + '/' + creations[0].id;
  const messages = selected + '/messages';
  const nextTitle = 'Shared marker 100%_Confirmed العربية';
  const rename = (title, session = owner, csrf = session.csrfToken, requestOrigin = origin) =>
    mutate('PATCH', selected, { title }, session.cookie, csrf, requestOrigin);
  assert.equal((await rename(nextTitle, other)).status, 404);
  assert.equal((await rename(nextTitle, owner, other.csrfToken)).status, 403);
  assert.equal((await rename(nextTitle, owner, owner.csrfToken, 'https://foreign.test')).status, 403);
  for (const title of ['   ', 'x'.repeat(121), 'null\0byte']) {
    assert.equal((await rename(title)).status, 400);
  }
  const renamed = await rename('  ' + nextTitle + '  ');
  assert.equal(renamed.status, 200);
  const updated = { ...creations[0], title: nextTitle };
  assert.deepEqual(await renamed.json(), { conversation: updated });
  assert.deepEqual(await (await rename(nextTitle)).json(), { conversation: updated });
  assert.deepEqual(await (await get(selected, owner.cookie)).json(), { conversation: updated });
  assert.equal((await get(selected, other.cookie)).status, 404);
  assert.equal((await get(messages, other.cookie)).status, 404);
  assert.equal((await mutate('POST', messages, { content: 'other' }, other.cookie, other.csrfToken)).status, 404);
  assert.equal((await mutate('DELETE', selected, null, other.cookie, other.csrfToken)).status, 404);
  assert.deepEqual(await (await get(messages, owner.cookie)).json(), { items: [], nextCursor: null });
  assert.equal((await mutate('POST', messages, { content: '   ' }, owner.cookie, owner.csrfToken)).status, 400);
  const posts = await Promise.all(Array.from({ length: 6 }, (_, index) =>
    mutate('POST', messages, { content: 'رسالة ' + index, role: 'assistant' }, owner.cookie, owner.csrfToken)));
  for (const response of posts) assert.equal(response.status, 201);
  const positions = (await Promise.all(posts.map((response) => response.json()))).map(({ message }) => {
    assert.equal(message.role, 'user');
    return message.position;
  });
  assert.deepEqual(positions.sort((a, b) => a - b), [1, 3, 5, 7, 9, 11]);
  const latest = await (await get(messages + '?limit=2', owner.cookie)).json();
  assert.deepEqual(latest.items.map(({ position }) => position), [12, 11]);
  const earlier = await (await get(messages + '?limit=2&cursor=' + latest.nextCursor, owner.cookie)).json();
  assert.deepEqual(earlier.items.map(({ position }) => position), [10, 9]);

  const { reply } = await (await mutate('POST', messages, {
    content: 'How do I delete a chat?', language: 'en',
  }, owner.cookie, owner.csrfToken)).json();
  assert.match(reply.content, /Delete conversation/);
  const followUp = await (await mutate('POST', messages, {
    content: 'Tell me more', language: 'en',
  }, owner.cookie, owner.csrfToken)).json();
  assert.match(followUp.reply.content, /restore it/);
  const unrelated = await (await mutate('POST', path + '/' + creations[1].id + '/messages', {
    content: 'Tell me more', language: 'en',
  }, owner.cookie, owner.csrfToken)).json();
  assert.match(unrelated.reply.content, /could not find/);

  const otherConversation = path + '/' + creations[1].id + '/messages';
  assert.equal((await mutate('POST', otherConversation, { content: 'SHARED MARKER in a message' },
    owner.cookie, owner.csrfToken)).status, 201);
  const privateMatch = await mutate('POST', path, { title: 'Shared marker private' }, other.cookie, other.csrfToken);
  assert.equal(privateMatch.status, 201);
  const { conversation: hiddenConversation } = await privateMatch.json();
  const searchPath = (q) => path + '?' + new URLSearchParams({ q });
  assert.equal((await get(searchPath('shared marker'))).status, 401);
  for (const invalid of [searchPath('   '), searchPath('x'.repeat(121)), searchPath('\0'), path + '?q=a&q=b']) {
    assert.equal((await get(invalid, owner.cookie)).status, 400);
  }
  for (const term of ['confirmed', 'العربية', '%_']) {
    const result = await get(searchPath(term), owner.cookie);
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { items: [updated], nextCursor: null });
  }
  const otherMatches = await (await get(searchPath('shared marker'), other.cookie)).json();
  assert.deepEqual(otherMatches, { items: [hiddenConversation], nextCursor: null });
  const filteredPath = searchPath('shared marker') + '&limit=1';
  const firstMatch = await (await get(filteredPath, owner.cookie)).json();
  assert.deepEqual(firstMatch.items, [creations[1]]);
  assert.ok(firstMatch.nextCursor);
  const secondMatch = await (await get(filteredPath + '&cursor=' + encodeURIComponent(firstMatch.nextCursor), owner.cookie)).json();
  assert.deepEqual(secondMatch, { items: [updated], nextCursor: null });

  const feedback = '/api/v1/messages/' + reply.id + '/feedback';
  assert.equal((await mutate('POST', feedback, { rating: 1 }, other.cookie, other.csrfToken)).status, 404);
  assert.equal((await mutate('POST', feedback, { rating: 1 }, owner.cookie, owner.csrfToken)).status, 204);
  assert.equal((await mutate('POST', feedback, { rating: -1 }, owner.cookie, owner.csrfToken)).status, 204);
  const transcript = await (await get(messages, owner.cookie)).json();
  assert.equal(transcript.items.find(({ id }) => id === reply.id).feedback, -1);
  const stored = await get(messages + '/' + reply.id, owner.cookie);
  assert.equal(stored.status, 200);
  assert.equal((await stored.json()).message.content, reply.content);
  assert.equal((await get(messages + '/' + reply.id, other.cookie)).status, 404);

  const events = selected + '/responses/' + reply.id + '/events';
  assert.equal((await get(events, other.cookie)).status, 404);
  const stream = await get(events, owner.cookie);
  assert.match(stream.headers.get('content-type'), /^text\/event-stream/);
  assert.equal(stream.headers.get('x-accel-buffering'), 'no');
  const frames = await stream.text();
  const deltas = [...frames.matchAll(/event: delta\ndata: ([^\n]+)/g)].map(([, data]) => JSON.parse(data).text);
  assert.ok(deltas.length >= 2);
  assert.equal(deltas.join(''), reply.content);
  assert.match(frames, /event: complete/);
  const streamRequestId = stream.headers.get('x-request-id');
  assert.deepEqual(records.filter((entry) => entry.requestId === streamRequestId && entry.event.startsWith('sse.')), [
    { event: 'sse.opened', requestId: streamRequestId, activeStreams: 1 },
    { event: 'sse.closed', requestId: streamRequestId, outcome: 'completed', activeStreams: 0 },
  ]);
  const streamRequest = records.find((entry) => entry.requestId === streamRequestId && entry.event === 'http.request');
  assert.equal(streamRequest.route, '/api/v1/conversations/:id/responses/:responseId/events');
  assert.doesNotMatch(JSON.stringify(records), new RegExp(creations[0].id + '|' + reply.id));
  const resumed = await fetch(base + events, { headers: { Cookie: owner.cookie, 'Last-Event-ID': '1' } });
  const replay = await resumed.text();
  assert.doesNotMatch(replay, /(?:^|\n)id: 1\n/);
  assert.match(replay, /id: 2\n/);
  const cancellation = new AbortController();
  const interrupted = await fetch(base + events, { headers: { Cookie: owner.cookie }, signal: cancellation.signal });
  const closeEvent = once(streamClosures, interrupted.headers.get('x-request-id'), { signal: AbortSignal.timeout(2_000) });
  const reader = interrupted.body.getReader();
  await reader.read();
  cancellation.abort();
  await assert.rejects(reader.read(), { name: 'AbortError' });
  const [disconnected] = await closeEvent;
  assert.equal(disconnected.outcome, 'disconnected');
  assert.equal(disconnected.activeStreams, 0);
  assert.equal((await get(events, owner.cookie)).status, 200);

  assert.equal((await mutate('DELETE', selected, null, owner.cookie, owner.csrfToken)).status, 204);
  assert.equal((await rename(nextTitle)).status, 404);
  assert.deepEqual(await (await get(searchPath('confirmed'), owner.cookie)).json(), { items: [], nextCursor: null });
  assert.equal((await get(messages, owner.cookie)).status, 404);
  assert.equal((await get(events, owner.cookie)).status, 404);

  assert.equal(await changeRole(database, alice, 'admin'), true);
  assert.equal((await get(sessionPath, owner.cookie)).status, 401);
  const upgraded = await signIn(alice);
  assert.equal(upgraded.user.role, 'admin');
  await database.query("UPDATE chatbot.sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1", [upgraded.user.id]);
  assert.equal((await get(sessionPath, upgraded.cookie)).status, 401);
  assert.equal((await mutate('DELETE', sessionPath, null, other.cookie, owner.csrfToken)).status, 403);
  const logout = await mutate('DELETE', sessionPath, null, other.cookie, other.csrfToken);
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await get(sessionPath, other.cookie)).status, 401);

  const guessed = 'limited-' + suffix;
  for (let i = 0; i < 10; i++) {
    assert.equal((await mutate('POST', sessionPath, { username: guessed, password }, challenge.cookie, challenge.csrfToken)).status, 401);
  }
  const limited = await mutate('POST', sessionPath, { username: guessed, password }, challenge.cookie, challenge.csrfToken);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
});
