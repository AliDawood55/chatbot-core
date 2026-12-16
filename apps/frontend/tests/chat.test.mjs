import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer as createNetServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer as createViteServer } from 'vite';
import { loadDatabaseConfig } from '../../backend/dist/database/config.js';
import { runMigrations } from '../../backend/dist/database/migrations.js';
import { createDatabase } from '../../backend/dist/database/pool.js';
import { createAccount } from '../../backend/dist/modules/users/accounts.js';

assert.match(process.env.DB_NAME ?? '', /^chatbot_core_test_[a-z0-9]+$/, 'Use an isolated database');
const deployedOrigin = process.env.CHATBOT_E2E_ORIGIN;
if (deployedOrigin !== undefined) {
  const url = new URL(deployedOrigin);
  assert.equal(deployedOrigin, url.origin, 'Use a bare HTTP origin');
  assert.equal(url.protocol, 'http:', 'Use the local HTTP Compose stack');
  assert.equal(url.hostname, '127.0.0.1', 'Use an isolated Compose stack on loopback');
}

async function reserveAddress() {
  const server = createNetServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function startBackend(origin) {
  const entry = fileURLToPath(new URL('../../backend/dist/index.js', import.meta.url));
  const child = spawn(process.execPath, [entry], {
    env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: '0', APP_ORIGIN: origin },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  return {
    child,
    ready: new Promise((resolve, reject) => {
      let buffer = '';
      const timer = setTimeout(() => reject(new Error('Backend startup timed out')), 5_000);
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (data) => {
        buffer += data;
        let newline;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          const entry = JSON.parse(line);
          if (entry.event === 'server.listening') {
            clearTimeout(timer);
            resolve('http://127.0.0.1:' + entry.port);
          }
        }
      });
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error('Backend exited with ' + code)); });
      child.once('error', (error) => { clearTimeout(timer); reject(error); });
    }),
  };
}

test('bilingual chat, history search and rename across desktop and mobile', { timeout: 60_000 }, async (t) => {
  const username = 'browser-' + randomUUID().slice(0, 8);
  const webUser = username + '-recovery';
  const password = 'browser-only testing password';
  const migrator = deployedOrigin ? undefined : createDatabase(loadDatabaseConfig('migration'), () => {});
  const database = createDatabase(loadDatabaseConfig('runtime'), () => {});
  const directory = fileURLToPath(new URL('../../../database/migrations/', import.meta.url));
  let vite;
  let browser;
  let backend;
  let created = false;
  t.after(async () => {
    await browser?.close();
    await vite?.close();
    if (backend && backend.exitCode === null && backend.signalCode === null) {
      const exited = once(backend, 'exit');
      backend.kill();
      await exited;
    }
    try {
      if (created) await database.query('DELETE FROM chatbot.users WHERE username = ANY($1)', [[username, webUser]]);
    } finally { await Promise.all([migrator?.close(), database.close()]); }
  });

  if (migrator) await runMigrations(migrator, directory, 'apply');
  created = await createAccount(database, username, password, 'user');
  assert.equal(created, true);
  let origin = deployedOrigin;
  if (!origin) {
    const port = await reserveAddress();
    origin = 'http://127.0.0.1:' + port;
    const launch = startBackend(origin);
    backend = launch.child;
    const target = await launch.ready;
    vite = await createViteServer({
      root: fileURLToPath(new URL('..', import.meta.url)),
      server: { host: '127.0.0.1', port, strictPort: true, proxy: { '/api': target } },
    });
    await vite.listen();
  }

  browser = await chromium.launch(process.env.CHATBOT_BROWSER_EXECUTABLE
    ? { executablePath: process.env.CHATBOT_BROWSER_EXECUTABLE } : {});
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const document = await page.goto(origin);
  assert.equal(document.status(), 200);
  if (deployedOrigin) {
    assert.match(document.headers()['content-security-policy'], /frame-ancestors 'none'/);
    const readiness = await page.request.get(origin + '/health/ready');
    assert.equal(readiness.status(), 200);
    assert.deepEqual(await readiness.json(), { status: 'ok', probe: 'readiness' });
  }
  const prompt = page.getByRole('dialog', { name: 'خلّي محادثاتك محفوظة' });
  const continueGuest = prompt.getByRole('button', { name: 'تابع كضيف', exact: true });
  await continueGuest.waitFor();
  assert.equal(await continueGuest.evaluate((button) => button === document.activeElement), true);
  await prompt.getByRole('button', { name: 'إغلاق', exact: true }).click();
  await prompt.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.guest-workspace > main').evaluate((pane) =>
    Math.round(pane.getBoundingClientRect().width)), 1280);
  await page.setViewportSize({ width: 360, height: 720 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.equal(await page.locator('.guest-workspace .composer').evaluate((composer) =>
    composer.getBoundingClientRect().bottom <= window.innerHeight), true);
  await page.setViewportSize({ width: 1280, height: 800 });
  const guestComposer = page.getByRole('textbox', { name: 'نص الرسالة', exact: true });
  await page.getByText('مستندات Markdown', { exact: true }).waitFor();
  const dimensions = () => guestComposer.evaluate(input => ({
    clientHeight: input.clientHeight, scrollHeight: input.scrollHeight, resize: getComputedStyle(input).resize,
  }));
  const initialSize = await dimensions();
  await guestComposer.fill('سطر أول\nسطر ثاني\nسطر ثالث');
  assert.ok((await dimensions()).clientHeight > initialSize.clientHeight);
  await guestComposer.fill('سطر طويل\n'.repeat(45));
  const scrolled = await dimensions();
  assert.equal(scrolled.resize, 'none');
  assert.ok(scrolled.scrollHeight > scrolled.clientHeight);
  assert.ok(scrolled.clientHeight <= 162);
  await guestComposer.fill('');
  assert.equal((await dimensions()).clientHeight, initialSize.clientHeight);
  await page.route(origin + '/api/v1/guest/replies', (route) => route.fulfill({ status: 503 }), { times: 1 });
  await guestComposer.fill('مرحبا');
  await guestComposer.press('Enter');
  await page.getByRole('alert').waitFor();
  assert.equal(await guestComposer.inputValue(), 'مرحبا');
  await guestComposer.press('Enter');
  await page.locator('.message.assistant').waitFor();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'نسخ الرد', exact: true }).click();
  await page.getByText('تم النسخ', { exact: true }).waitFor();
  assert.ok((await page.evaluate(() => navigator.clipboard.readText())).length > 0);
  if (deployedOrigin) {
    await page.locator('.guest-workspace input[type="file"]').setInputFiles({
      name: 'sales.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Store,Amount,Day\r\n A ,1,2026-01-01\r\n A ,1,2026-01-01\r\nB,2,2026-01-02\r\nA,3,2026-01-03\r\n,,\r\n'),
    });
    await page.getByRole('button', { name: 'حلّل الملف', exact: true }).click();
    const report = page.getByRole('region', { name: 'تقرير تحليل البيانات' });
    await report.waitFor();
    await report.getByRole('heading', { name: 'شو بتقول البيانات؟' }).waitFor();
    assert.equal(await report.locator('tbody').first().locator('tr').count(), 3);
    const plot = report.locator('figure img').first();
    await plot.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('.dataset-chart img')?.naturalWidth > 0);
    const viewport = page.locator('.thread');
    await viewport.evaluate(thread => { thread.scrollTop = 0; });
    const jump = page.getByRole('button', { name: 'انتقل لآخر المحادثة' });
    await jump.click();
    await jump.waitFor({ state: 'hidden' });
    assert.ok(await viewport.evaluate(thread => thread.scrollHeight - thread.clientHeight - thread.scrollTop <= 72));
    const downloadPromise = page.waitForEvent('download');
    await report.getByRole('button', { name: 'نزّل البيانات المنظّفة' }).click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), 'sales.cleaned.csv');
    assert.match(await readFile(await download.path(), 'utf8'), /Store,Amount,Day\r?\nA,1,2026-01-01\r?\nB,2,2026-01-02/);
    await page.locator('.guest-workspace input[type="file"]').setInputFiles({
      name: 'training.csv', mimeType: 'text/csv',
      buffer: Buffer.from('a,b,c\n' + Array.from({ length: 160 }, (_, i) => `${i},${i * 2},${i * 3}`).join('\n')),
    });
    await page.getByRole('button', { name: 'حلّل الملف', exact: true }).click();
    await report.getByText('training.csv', { exact: true }).waitFor();
    await report.getByText('تدريب الشبكة العصبية', { exact: true }).click();
    await report.getByText(/درّبت نموذج Autoencoder/).waitFor();
    await report.getByText('اختر تحليلًا', { exact: true }).click();
    await report.getByRole('button', { name: 'شغّل التحليل', exact: true }).click();
    await page.getByRole('link', { name: 'نزّل رسم النتيجة', exact: true }).waitFor();
    assert.equal(await page.locator('.dataset-answer-chart').getAttribute('alt'), 'box');
    await page.route(origin + '/api/v1/datasets/ask', async route => {
      const { question, attachment } = route.request().postDataJSON();
      const clarification = question === 'لخّص المستند'
        ? '## ملخّص\n\n**معلومة مؤكدة**\n\n[رابط غير آمن](javascript:alert%281%29)' : 'تم استلام السؤال';
      const results = question === 'والآن احسب المتوسط' ? [{
        name: 'caption.csv',
        plan: { sheet: 'CSV', operation: 'mean', value: 'Amount', group: 'Store', start: '2026-01-01', end: '2026-02-01' },
        data: { values: [{ label: '＝North|West', value: 12.5 }], statistics: {}, matched: 3, missing: 1, chart: null },
      }] : [];
      await route.fulfill({ json: { id: randomUUID(), question, createdAt: new Date().toISOString(),
        answer: { clarification, results, attachment } } });
    });
    await page.locator('.guest-workspace input[type="file"]').setInputFiles({
      name: 'caption.csv', mimeType: 'text/csv', buffer: Buffer.from('Store,Amount\nA,10\nB,20\n'),
    });
    await guestComposer.fill('احسب المجموع من الملف المرفق');
    await guestComposer.press('Enter');
    await page.locator('.dataset-turn .message.user').getByText('احسب المجموع من الملف المرفق', { exact: true }).waitFor();
    await page.locator('.dataset-turn .message.assistant').getByText('تم استلام السؤال', { exact: true }).waitFor();
    assert.equal(await guestComposer.inputValue(), '');
    assert.equal(await page.locator('.composer .dataset-selected').count(), 0);
    await guestComposer.fill('والآن احسب المتوسط');
    await guestComposer.press('Enter');
    await page.locator('.dataset-turn .message.user').getByText('والآن احسب المتوسط', { exact: true }).waitFor();
    await page.getByText('＝North|West', { exact: true }).waitFor();
    assert.equal(await guestComposer.inputValue(), '');
    const sent = await page.locator('.dataset-turn .message.user').allTextContents();
    assert.deepEqual(sent.slice(-2), ['caption.csvاحسب المجموع من الملف المرفق', 'والآن احسب المتوسط']);
    const csvEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'نزّل نتائج CSV', exact: true }).last().click();
    const csv = await csvEvent;
    assert.match(csv.suggestedFilename(), /^analysis-[a-f0-9]{8}\.csv$/);
    const csvText = await readFile(await csv.path(), 'utf8');
    assert.match(csvText, /"start_inclusive","end_exclusive"/);
    assert.match(csvText, /"2026-01-01","2026-02-01"/);
    assert.match(csvText, /"'＝North\|West","12\.5"/);
    const mdEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'نزّل تقرير Markdown', exact: true }).last().click();
    const md = await mdEvent;
    assert.match(md.suggestedFilename(), /^analysis-[a-f0-9]{8}\.md$/);
    const mdText = await readFile(await md.path(), 'utf8');
    assert.match(mdText, /النهاية مستثناة.*2026/);
    assert.ok(mdText.includes('＝North\\|West | 12.5'));
    await page.locator('.guest-workspace input[type="file"]').setInputFiles({
      name: 'notes.md', mimeType: 'text/markdown',
      buffer: Buffer.from('# ملاحظات التجربة\n\n**نص مهم**\n\n![remote](https://example.com/pixel.png)'),
    });
    await page.getByRole('button', { name: 'حلّل الملف', exact: true }).click();
    const document = page.getByRole('region', { name: 'مستند Markdown', exact: true });
    await document.getByRole('heading', { name: 'ملاحظات التجربة', exact: true }).waitFor();
    assert.equal(await document.locator('img').count(), 0);
    await guestComposer.fill('لخّص المستند');
    await guestComposer.press('Enter');
    await page.getByRole('heading', { name: 'ملخّص', exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'رابط غير آمن', exact: true }).count(), 0);
  }
  await page.getByRole('link', { name: 'تسجيل الدخول', exact: true }).click();
  await page.getByLabel('اسم المستخدم').fill(username);
  const passwordField = page.getByLabel('كلمة المرور', { exact: true });
  await passwordField.fill(password);
  await page.getByRole('button', { name: 'إظهار كلمة المرور', exact: true }).click();
  assert.equal(await passwordField.getAttribute('type'), 'text');
  await page.getByRole('button', { name: 'إخفاء كلمة المرور', exact: true }).click();
  assert.equal(await passwordField.getAttribute('type'), 'password');
  await passwordField.press('Enter');
  await page.getByRole('heading', { name: 'كيف بقدر أساعدك اليوم؟' }).waitFor();
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('heading', { name: 'How can I help today?' }).waitFor();
  assert.equal(await page.locator('html').getAttribute('dir'), 'ltr');
  await page.getByRole('button', { name: 'Hide sidebar', exact: true }).click();
  await page.getByRole('navigation', { name: 'Conversations' }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Show sidebar', exact: true }).click();
  await page.getByRole('navigation', { name: 'Conversations' }).waitFor();

  if (deployedOrigin && process.env.CHATBOT_TEST_WORKBOOK) {
    await page.locator('input[type="file"]').setInputFiles({
      name: 'sales.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(process.env.CHATBOT_TEST_WORKBOOK, 'base64'),
    });
    await page.getByRole('button', { name: 'Analyze file', exact: true }).click();
    const report = page.getByRole('region', { name: 'Dataset analysis report' });
    await report.waitFor();
    await report.getByRole('heading', { name: 'What does the data show?' }).waitFor();
    await report.getByLabel('Worksheet').selectOption({ label: 'Notes' });
    await report.getByRole('cell', { name: '001', exact: true }).waitFor();
    const downloadPromise = page.waitForEvent('download');
    await report.getByRole('button', { name: 'Download cleaned data' }).click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), 'sales.cleaned.xlsx');
    assert.equal((await readFile(await download.path())).subarray(0, 2).toString(), 'PK');
    await page.reload();
    await page.getByRole('navigation', { name: 'Conversations' })
      .getByRole('button', { name: 'sales.xlsx', exact: true }).click();
    await page.getByRole('region', { name: 'Dataset analysis report' }).waitFor();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const settings = page.getByRole('dialog', { name: 'Conversation settings' });
    const exportEvent = page.waitForEvent('download');
    await settings.getByRole('button', { name: 'Download conversation history', exact: true }).click();
    const conversationExport = JSON.parse(await readFile(await (await exportEvent).path(), 'utf8'));
    assert.equal(conversationExport.files[0].name, 'sales.xlsx');
    await settings.getByRole('button', { name: 'Archive current conversation', exact: true }).click();
    await settings.getByRole('button', { name: 'Restore', exact: true }).waitFor();
    await page.getByRole('navigation', { name: 'Conversations' }).getByRole('button', { name: 'sales.xlsx', exact: true }).waitFor({ state: 'hidden' });
    await settings.getByRole('button', { name: 'Restore', exact: true }).click();
    await settings.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('navigation', { name: 'Conversations' }).getByRole('button', { name: 'sales.xlsx', exact: true }).waitFor();
    await page.getByRole('button', { name: 'New conversation', exact: true }).click();
  }

  const composer = page.getByRole('textbox', { name: 'Message text' });
  await composer.fill('How do I delete a chat?');
  await composer.press('Shift+Enter');
  assert.match(await composer.inputValue(), /\n$/);
  const stream = page.waitForResponse((response) => response.url().endsWith('/events'));
  await composer.press('Enter');
  const streamedReply = await stream;
  assert.equal(streamedReply.status(), 200);
  assert.match(streamedReply.headers()['content-type'], /^text\/event-stream\b/);
  await page.getByText('Open the conversation, select Delete conversation', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Helpful', exact: true }).click();
  await page.locator('button[aria-pressed="true"]').waitFor();
  await page.reload();
  await page.getByRole('navigation', { name: 'Conversations' })
    .getByRole('button', { name: 'How do I delete a chat?', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Helpful', exact: true }).getAttribute('aria-pressed'), 'true');
  await composer.fill('<b>literal text</b>');
  await composer.press('Enter');
  await page.getByText('<b>literal text</b>', { exact: true }).waitFor();
  assert.equal(await page.locator('.message.user b').count(), 0);
  await page.getByRole('textbox', { name: 'Message text' }).waitFor();
  await page.locator('.composer textarea:enabled').waitFor();

  const history = page.getByRole('navigation', { name: 'Conversations' });
  const search = page.getByRole('searchbox', { name: 'Search conversations' });
  const originalTitle = 'How do I delete a chat?';
  await composer.fill('Keep this draft');
  await search.fill('LITERAL TEXT');
  const matchResponse = page.waitForResponse((response) => new URL(response.url()).searchParams.get('q') === 'LITERAL TEXT');
  await search.press('Enter');
  const match = await matchResponse;
  assert.equal(match.status(), 200);
  const { items: [matched] } = await match.json();
  assert.equal(matched.title, originalTitle);
  await history.getByRole('button', { name: originalTitle, exact: true }).waitFor();

  await search.fill('no such matching phrase');
  await search.press('Enter');
  await history.getByText('No matching conversations.').waitFor();
  assert.equal(await composer.inputValue(), 'Keep this draft');
  await page.getByRole('heading', { name: originalTitle, exact: true }).waitFor();

  let releaseOldSearch;
  let oldSearchSeen;
  const oldSearchStarted = new Promise((resolve) => { oldSearchSeen = resolve; });
  const oldSearchGate = new Promise((resolve) => { releaseOldSearch = resolve; });
  await page.route((url) => url.searchParams.get('q') === 'old query', async (route) => {
    oldSearchSeen();
    await oldSearchGate;
    await route.fulfill({ json: { items: [], nextCursor: null } }).catch(() => {});
  });
  try {
    await search.fill('old query');
    await search.press('Enter');
    await oldSearchStarted;
    await search.fill('LITERAL TEXT');
    await search.press('Enter');
    await history.getByRole('button', { name: originalTitle, exact: true }).waitFor();
  } finally { releaseOldSearch(); }
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  assert.equal(await search.inputValue(), '');

  const { csrfToken } = await (await page.request.get(origin + '/api/v1/session')).json();
  const fixtures = await Promise.all(Array.from({ length: 31 }, (_, index) =>
    page.request.post(origin + '/api/v1/conversations', {
      headers: { Origin: origin, 'X-CSRF-Token': csrfToken }, data: { title: 'Page fixture ' + index },
    })));
  assert.ok(fixtures.every((fixture) => fixture.status() === 201));
  await search.fill('Page fixture');
  await search.press('Enter');
  const results = history.getByRole('button', { name: /^Page fixture \d+$/ });
  const more = history.getByRole('button', { name: 'Show older conversations' });
  await more.waitFor();
  assert.equal(await results.count(), 30);
  await more.click();
  await more.waitFor({ state: 'hidden' });
  assert.equal(await results.count(), 31);
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();

  const renameButton = page.getByRole('button', { name: 'Rename', exact: true });
  const title = page.getByRole('textbox', { name: 'Conversation title' });
  await renameButton.click();
  assert.equal(await title.inputValue(), originalTitle);
  await title.fill('Unsaved');
  await title.press('Escape');
  await title.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.textContent === 'Rename');
  await renameButton.click();
  await title.fill('   ');
  await title.press('Enter');
  await page.getByText('Enter a title with 1 to 120 characters.', { exact: true }).waitFor();
  const renamedTitle = 'محفوظة Archived notes';
  const renameUrl = origin + '/api/v1/conversations/' + matched.id;
  await page.route(renameUrl, (route) => route.fulfill({ status: 503 }));
  await title.fill(renamedTitle);
  await title.press('Enter');
  await page.getByText('Could not save the title. Try again.', { exact: true }).waitFor();
  assert.equal(await title.inputValue(), renamedTitle);
  await page.unroute(renameUrl);
  await title.press('Enter');
  await page.getByRole('heading', { name: renamedTitle, exact: true }).waitFor();
  assert.equal(await composer.inputValue(), 'Keep this draft');
  await search.fill('Archived notes');
  await search.press('Enter');
  await history.getByRole('button', { name: renamedTitle, exact: true }).waitFor();
  await page.reload();
  await search.fill('Archived notes');
  await search.press('Enter');
  await page.getByRole('navigation', { name: 'Conversations' })
    .getByRole('button', { name: renamedTitle, exact: true }).click();
  await page.getByRole('heading', { name: renamedTitle, exact: true }).waitFor();
  await page.getByText('<b>literal text</b>', { exact: true }).waitFor();

  await page.setViewportSize({ width: 320, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  const mobileMenu = page.getByRole('button', { name: 'قائمة المحادثات', exact: true });
  await mobileMenu.click();
  const arabicSearch = page.getByRole('searchbox', { name: 'البحث في المحادثات' });
  await arabicSearch.fill('محفوظة');
  await arabicSearch.press('Enter');
  await page.getByRole('navigation', { name: 'المحادثات' }).getByRole('button', { name: renamedTitle, exact: true }).click();
  await page.getByRole('button', { name: 'إعادة التسمية', exact: true }).click();
  const arabicTitle = page.getByRole('textbox', { name: 'عنوان المحادثة' });
  const mobileTitle = 'ملاحظات الهاتف';
  await arabicTitle.fill(mobileTitle);
  await page.getByRole('button', { name: 'حفظ العنوان', exact: true }).click();
  await page.getByRole('heading', { name: mobileTitle, exact: true }).waitFor();
  await page.getByRole('button', { name: 'English', exact: true }).click();
  const menu = page.getByRole('button', { name: 'Conversation menu', exact: true });
  await menu.click();
  assert.equal(await menu.getAttribute('aria-expanded'), 'true');
  const closeDrawer = page.getByRole('button', { name: 'Close conversation menu', exact: true });
  assert.equal(await closeDrawer.evaluate((button) => button === document.activeElement), true);
  assert.equal(await page.locator('.workspace main').evaluate((pane) => pane.inert), true);
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-controls') === 'conversation-sidebar');
  await page.getByRole('button', { name: 'Delete conversation', exact: true }).click();
  await page.getByRole('group', { name: 'Delete conversation' }).getByRole('button', { name: 'Delete conversation' }).click();
  await page.getByRole('heading', { name: 'How can I help today?' }).waitFor();
  await menu.click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('heading', { name: 'How can I help today?' }).waitFor();

  if (deployedOrigin && process.env.CHATBOT_MAILPIT_URL) {
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
    await page.locator('.account-switch').getByRole('link', { name: 'Create an account', exact: true }).click();
    await page.getByRole('heading', { name: 'Create an account', exact: true }).waitFor();
    const email = webUser + '@example.test';
    await page.getByLabel('Username').fill(webUser);
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password', { exact: true }).fill(password);
    const registrationResponse = page.waitForResponse((response) => response.url().endsWith('/api/v1/accounts'), { timeout: 5_000 });
    await page.getByRole('button', { name: 'Create an account', exact: true }).click();
    const registered = await registrationResponse.catch(async (error) => {
      const formState = await page.locator('form.login-form').evaluate((form) => Array.from(form.elements)
        .filter((field) => field instanceof HTMLInputElement)
        .map((field) => ({ name: field.name, valid: field.validity.valid, message: field.validationMessage })));
      throw new Error('Registration did not submit: ' + JSON.stringify(formState), { cause: error });
    });
    assert.equal(registered.status(), 201, await registered.text());
    await page.getByText('Account created.', { exact: false }).waitFor();
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    await page.getByRole('link', { name: 'Forgot your password?', exact: true }).click();
    await page.getByLabel('Email address').fill(email);
    await page.getByRole('button', { name: 'Send verification code', exact: true }).click();
    const codeField = page.getByLabel('Verification code');
    await codeField.waitFor();
    assert.equal(await codeField.evaluate((field) => field === document.activeElement), true);
    await page.getByText(email, { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Change email', exact: true }).click();
    assert.equal(await page.getByLabel('Email address').inputValue(), email);
    await page.getByRole('button', { name: 'Send verification code', exact: true }).click();
    await codeField.waitFor();
    let mailCode;
    const mailbox = new URL('/view/latest.txt', process.env.CHATBOT_MAILPIT_URL);
    mailbox.searchParams.set('query', 'to:' + email);
    for (let attempt = 0; attempt < 20 && !mailCode; attempt++) {
      const message = await fetch(mailbox);
      if (message.ok) mailCode = (await message.text()).match(/reset code: (\d{8})/)?.[1];
      if (!mailCode) await sleep(250);
    }
    assert.ok(mailCode, 'The reset email arrived in the isolated mailbox');
    const newPassword = 'browser changed password for testing';
    await page.getByLabel('Verification code').fill(mailCode);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm password', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Save password', exact: true }).click();
    await page.getByText('Password changed.', { exact: false }).waitFor();
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    await page.getByLabel('Username').fill(webUser);
    await page.getByLabel('Password', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'How can I help today?' }).waitFor();
    await page.getByRole('button', { name: 'Conversation menu', exact: true }).click();
    await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
  }
  assert.deepEqual(pageErrors, []);
});
