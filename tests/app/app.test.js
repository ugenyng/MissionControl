// Runs the real app. GitHub is replaced by an answer inside the test.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { launchApp, launchWeb, serveWebApp, tempDir } = require('./launch.js');
const { sampleState } = require('../../scripts/sample-data.js');
const { emptyState } = require('../../src/state.js');

const TOKEN = 'github_pat_fake_token_for_tests';

function setup(t) {
  const dir = tempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return { dir, read: () => JSON.parse(fs.readFileSync(path.join(dir, 'mission-control.json'), 'utf8')) };
}
const until = async (check, message) => {
  for (let i = 0; i < 50; i++) {
    try { if (await check()) return; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail('timed out: ' + message);
};

// One Gist in memory, reached through page.route.
async function mockGitHub(page, gist) {
  await page.route(/api\.github\.com/, async (route) => {
    const req = route.request();
    gist.log.push(`${req.method()} ${new URL(req.url()).pathname}`);
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (gist.status) return route.fulfill({ status: gist.status, headers, json: {} });
    if (req.method() === 'GET' && req.url().includes('/gists?')) {
      return route.fulfill({ headers, json: gist.content ? [{ id: 'g1', files: { 'mission-control.json': {} } }] : [] });
    }
    if (req.method() === 'GET') return route.fulfill({ headers, json: { id: 'g1', files: { 'mission-control.json': { content: gist.content } } } });
    gist.content = req.postDataJSON().files['mission-control.json'].content;
    return route.fulfill({ headers, json: { id: 'g1' } });
  });
}

test('a new user can add a task, a post and an expense, and finds them after a restart', async (t) => {
  const { dir, read } = setup(t);
  let { app, page, problems } = await launchApp(dir);
  t.after(() => app.close().catch(() => {}));

  await page.keyboard.press('KeyN');
  await page.keyboard.type('Ship <b>v1</b> #product tomorrow !high');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.task .task-text').innerText(), 'Ship <b>v1</b>');
  assert.equal(await page.locator('.task .due').innerText(), 'Tomorrow');
  await page.locator('.task [data-act="task-focus"]').click();
  await page.locator('.task .check').click();
  await page.locator('.task .check').click();
  assert.match(await page.locator('.toasts').innerText(), /All daily goals are done/);

  await page.keyboard.press('Escape');
  await page.locator('[data-nav="capital"]').click();
  await page.locator('[data-act="expense-edit"]').first().click();
  await page.fill('#exp-item', 'VPS');
  await page.fill('#exp-amount', '24.5');
  await page.keyboard.press('Enter');
  assert.match(await page.locator('.expense-list').innerText(), /VPS[\s\S]*−\$24\.5/);
  await page.locator('[data-act="position-edit"]').first().click();
  await page.fill('#pos-project', 'Index fund');
  await page.fill('#pos-deposit', '1200');
  await page.fill('#pos-apy', '10');
  await page.keyboard.press('Enter');
  assert.match(await page.locator('table.data').innerText(), /Index fund[\s\S]*\+\$10/);
  await page.locator('[data-act="position-delete"]').click();
  await page.locator('.toast button').click();
  assert.equal(await page.locator('table.data tbody tr').count(), 1, 'undo brings the row back');

  await page.locator('[data-nav="content"]').click();
  await page.fill('#new-post-input', 'First post');
  await page.keyboard.press('Enter');
  await page.fill('#post-text', 'One.\n\nTwo.');
  await page.locator('[data-act="post-thread"]').click();
  assert.equal(await page.inputValue('#post-thread'), '1/2 One.\n\n2/2 Two.');

  // Close right after an edit: it must be saved too.
  await page.fill('#post-links', 'https://example.com');
  await app.close();
  const saved = read();
  assert.equal(saved.tasks[0].status, 'done');
  assert.equal(saved.completedLog.length, 1);
  assert.equal(saved.capital.expenses[0].amount, 24.5);
  assert.equal(saved.content.posts[0].links, 'https://example.com');
  assert.deepEqual(problems, []);

  ({ app, page, problems } = await launchApp(dir));
  await page.keyboard.press('Digit2');
  assert.equal(await page.locator('.task').count(), 1);
  assert.deepEqual(problems, []);
});

test('every section, dialog and theme opens without errors', async (t) => {
  const { dir } = setup(t);
  const { app, page, problems } = await launchApp(dir, sampleState());
  t.after(() => app.close().catch(() => {}));

  for (const [id, title] of [['dash', 'Overview'], ['hub', 'Tasks'], ['capital', 'Finances'], ['content', 'Content']]) {
    await page.locator(`[data-nav="${id}"]`).click();
    assert.equal(await page.locator('.toolbar h1').innerText(), title);
    assert.equal(await page.locator('.content-inner > div:visible').count(), 1);
    assert.doesNotMatch(await page.locator('.content').innerText(), /undefined|NaN|\[object|\p{Script=Cyrillic}/u);
  }
  for (const action of ['edit-balance', 'finance-summary', 'position-edit', 'expense-edit', 'sync', 'themes']) {
    if (action !== 'sync' && action !== 'themes') await page.locator('[data-nav="capital"]').click();
    await page.locator(`[data-act="${action}"]`).first().click({ force: true });
    assert.ok(await page.locator('.modal').isVisible(), action);
    assert.doesNotMatch(await page.locator('.modal').innerText(), /undefined|NaN/, action);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.modal').count(), 0, action);
  }

  await page.locator('[data-act="themes"]').click();
  for (const name of ['Daylight', 'Midnight', 'Ember', 'Matrix']) await page.locator('.theme-card', { hasText: name }).click();
  await page.locator('[data-act="theme-example"]').click();
  await page.locator('[data-act="add-theme"]').click();
  assert.match(await page.locator('.theme-card.is-active').innerText(), /My theme/);
  await page.locator('.theme-del').click();
  await page.keyboard.press('Escape');

  await page.keyboard.press('Meta+KeyK');
  await page.keyboard.type('gpu idle');
  assert.match(await page.locator('.palette-item.is-selected').innerText(), /GPU idle/i);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.palette-scrim.is-open').count(), 0);
  await page.keyboard.press('Escape');

  await page.keyboard.press('Slash');
  await page.keyboard.type('demo');
  assert.equal(await page.locator('.task').count(), 1);
  await page.locator('#search-clear').click();

  await page.locator('[data-task-id="t-7"]').dragTo(page.locator('[data-drop-status="done"]'));
  assert.equal(await page.locator('[data-drop-status="done"] [data-task-id="t-7"]').count(), 1);
  assert.deepEqual(problems, []);
});

test('sync: connect, push an edit, pull, report an error, disconnect', async (t) => {
  const { dir, read } = setup(t);
  const { app, page, problems } = await launchApp(dir, { ...sampleState(), updatedAt: 100 });
  t.after(() => app.close().catch(() => {}));
  const gist = { content: null, log: [], status: 0 };
  await mockGitHub(page, gist);

  await page.locator('[data-act="sync"]').click();
  await page.fill('#sync-token', TOKEN);
  await page.keyboard.press('Enter');
  await until(() => gist.content, 'first upload');
  await until(async () => /SYNC · \d\d:\d\d/.test(await page.locator('#system-status').innerText()), 'status line');
  assert.ok(!gist.content.includes(TOKEN));
  for (const file of fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.json'))) {
    assert.ok(!fs.readFileSync(path.join(dir, file), 'utf8').includes(TOKEN), file);
  }
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'sync.json'), 'utf8')).encryptedToken);

  await page.locator('[data-nav="hub"]').click();
  await page.fill('#quick-task-input', 'Travels to the phone');
  await page.keyboard.press('Enter');
  await until(() => gist.content.includes('Travels to the phone'), 'upload of an edit');

  const remote = JSON.parse(gist.content);
  remote.tasks = [{ ...remote.tasks[0], id: 'r', text: 'Written on the phone' }];
  remote.updatedAt += 1000;
  gist.content = JSON.stringify(remote);
  await page.keyboard.press('Escape');
  await page.locator('[data-act="sync"]').click();
  await page.locator('[data-act="sync-now"]').click();
  await until(async () => (await page.locator('.task .task-text').allInnerTexts()).join() === 'Written on the phone', 'download');
  await until(() => read().tasks[0].text === 'Written on the phone', 'download saved');

  gist.status = 401;
  await page.locator('[data-act="sync"]').click();
  await page.locator('[data-act="sync-now"]').click();
  await until(async () => (await page.locator('#system-status').innerText()).includes('SYNC ERROR'), 'error in the status line');
  assert.match(await page.locator('#system-status').getAttribute('title'), /rejected the token/);

  await page.locator('[data-act="sync"]').click();
  await page.locator('[data-act="sync-off"]').click();
  await until(async () => (await page.locator('#system-status').innerText()).includes('SYSTEM ONLINE'), 'disconnect');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'sync.json'), 'utf8')), {});
  assert.deepEqual(problems.filter((p) => !p.includes('401')), []);
});

test('data that tries to inject code is shown as text', async (t) => {
  const { dir } = setup(t);
  const evil = `"><img src=x onerror="window.hacked=1"><script>window.hacked=1</script>');window.hacked=1;('`;
  const state = emptyState();
  state.tasks = [{ id: evil, text: evil, notes: evil, tags: [evil], isFocus: true, status: 'todo', due: null }];
  state.capital.workingPositions = [{ id: evil, project: evil, platform: evil, notes: evil, deposit: 1, apy: 1 }];
  state.capital.expenses = [{ id: evil, item: evil, account: evil, category: evil, amount: 1 }];
  state.content.posts = [{ id: evil, title: evil, text: evil, channel: evil, links: evil, xThread: evil }];
  state.content.brandChecklist = [{ id: evil, text: evil }];
  state.completedLog = [{ id: evil, taskId: 'x', text: evil }];
  state.settings.customThemes = [{ id: evil, name: evil, base: 'dark', vars: { '--bg-0': `red;background:url(https://evil.example)` } }];
  const { app, page, problems } = await launchApp(dir, state);
  t.after(() => app.close().catch(() => {}));
  for (const id of ['dash', 'hub', 'capital', 'content']) {
    await page.locator(`[data-nav="${id}"]`).click();
    assert.equal(await page.locator('.content img, .content script').count(), 0, id);
  }
  await page.locator('[data-nav="hub"]').click();
  await page.locator('[data-act="task-edit"]').first().click({ force: true });
  assert.equal(await page.inputValue('#et-text'), evil);
  await page.keyboard.press('Escape');
  await page.locator('[data-act="themes"]').click();
  assert.equal(await page.locator('.modal img, .modal script').count(), 0);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.deepEqual(problems, []);
});

test('a data file that cannot be read is not overwritten', async (t) => {
  const { dir } = setup(t);
  fs.mkdirSync(path.join(dir, 'mission-control.json'));
  const { app } = await launchApp(dir, null, 'text=could not be opened');
  t.after(() => app.close().catch(() => {}));
  await app.close();
  assert.ok(fs.statSync(path.join(dir, 'mission-control.json')).isDirectory());
});

test('the web app works, saves in the browser and opens offline', async (t) => {
  const { dir } = setup(t);
  const { server, url } = await serveWebApp();
  t.after(() => server.close());
  const { app, page, problems } = await launchWeb(dir, url);
  t.after(() => app.close().catch(() => {}));
  await page.locator('[data-nav="hub"]').click();
  await page.fill('#quick-task-input', 'Buy milk today');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.task .due').innerText(), 'Today');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'fits a phone');
  await page.evaluate((state) => localStorage.setItem('mission-control', JSON.stringify(state)), sampleState());
  await page.reload();
  for (const section of ['dash', 'hub', 'capital', 'content']) {
    await page.locator(`[data-nav="${section}"]`).click();
    const wide = await page.evaluate(() => [...document.querySelectorAll('html, .content, .main')].filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.className || 'html'));
    assert.deepEqual(wide, [], `${section} fits a phone`);
  }
  await page.evaluate(() => localStorage.removeItem('mission-control'));
  await page.reload();
  await page.locator('[data-nav="hub"]').click();
  await page.fill('#quick-task-input', 'Buy milk today');
  await page.keyboard.press('Enter');
  await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.active.state === 'activated' || new Promise((done) => { r.active.onstatechange = done; })));
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await page.reload();
  await page.locator('[data-nav="hub"]').click();
  assert.equal(await page.locator('.task .task-text').innerText(), 'Buy milk');
  assert.deepEqual(problems, []);
});
