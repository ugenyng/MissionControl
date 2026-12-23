const test = require('node:test');
const assert = require('node:assert/strict');
const { createSyncEngine, SYNC_FILE } = require('../src/sync-engine.js');
const { emptyState } = require('../src/state.js');

const TOKEN = 'ghp_fake_token_for_tests';

// A tiny GitHub: just the calls the engine makes. Nothing leaves the test.
function fakeGitHub() {
  const gists = new Map();
  const calls = [];
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => body });
  const hub = {
    gists, calls, status: 0, offline: false, truncate: false, rawHost: 'gist.githubusercontent.com',
    content: (id) => JSON.parse(gists.get(id)),
    put: (id, state) => gists.set(id, typeof state === 'string' ? state : JSON.stringify(state)),
    async fetch(url, options = {}) {
      const u = new URL(url);
      const method = options.method || 'GET';
      calls.push({ method, url, auth: options.headers && options.headers.Authorization, body: options.body });
      if (hub.offline) throw new TypeError('fetch failed');
      if (hub.status) return reply(hub.status, {});
      if (u.host !== 'api.github.com') return reply(200, gists.get(u.pathname.slice(1)));
      assert.equal(options.headers.Authorization, 'Bearer ' + TOKEN);
      assert.equal(options.cache, 'no-store');
      const file = (id) => ({ content: hub.truncate ? '{"cut' : gists.get(id), truncated: hub.truncate, raw_url: `https://${hub.rawHost}/${id}` });
      if (u.pathname === '/gists' && method === 'GET') {
        return reply(200, [...gists.keys()].map((id) => ({ id, files: { [SYNC_FILE]: {} } })));
      }
      if (u.pathname === '/gists') {
        const body = JSON.parse(options.body);
        assert.equal(body.public, false);
        gists.set('new', body.files[SYNC_FILE].content);
        return reply(201, { id: 'new' });
      }
      const id = u.pathname.split('/')[2];
      if (!gists.has(id)) return reply(404, {});
      if (method === 'PATCH') { gists.set(id, JSON.parse(options.body).files[SYNC_FILE].content); return reply(200, {}); }
      return reply(200, { id, files: { [SYNC_FILE]: file(id) } });
    },
  };
  return hub;
}

function state(text, updatedAt) {
  return { ...emptyState(), tasks: text ? [{ id: 't', text }] : [], updatedAt };
}

function device(hub, initial, config = {}) {
  const d = { state: initial, config: { token: TOKEN, ...config }, copies: [], busy: false };
  const engine = createSyncEngine({
    fetch: hub.fetch,
    getState: () => d.state,
    getConfig: () => d.config,
    setConfig: async (patch) => { d.config = { ...d.config, ...patch }; },
    snapshot: async (s, reason) => { d.copies.push([s.tasks[0].text, reason]); if (d.onSnapshot) d.onSnapshot(); },
    adopt: async (s) => { d.state = s; },
    canAdopt: () => !d.busy,
  });
  d.sync = engine.sync;
  d.text = () => d.state.tasks[0] && d.state.tasks[0].text;
  return d;
}

test('the first device creates a secret Gist, the second one joins it', async () => {
  const hub = fakeGitHub();
  const mac = device(hub, state('from mac', 100));
  assert.equal((await mac.sync()).action, 'push');
  assert.equal(mac.config.gistId, 'new');
  const phone = device(hub, state('', 0));
  assert.deepEqual(await phone.sync(), { action: 'pull', copied: false });
  assert.equal(phone.text(), 'from mac');
  assert.equal((await phone.sync()).action, 'none');
});

test('joining keeps the data that was on the device', async () => {
  const hub = fakeGitHub();
  hub.put('g', state('in gist', 50));
  const phone = device(hub, state('on phone', 999));
  assert.deepEqual(await phone.sync(), { action: 'pull', copied: true });
  assert.equal(phone.text(), 'in gist');
  assert.deepEqual(phone.copies, [['on phone', 'before-sync']]);
});

test('edits travel in both directions', async () => {
  const hub = fakeGitHub();
  const mac = device(hub, state('v1', 1));
  await mac.sync();
  const phone = device(hub, state('', 0));
  await phone.sync();
  phone.state = state('v2', 2);
  assert.equal((await phone.sync()).action, 'push');
  assert.equal((await mac.sync()).action, 'pull');
  assert.equal(mac.text(), 'v2');
  assert.deepEqual([...mac.copies, ...phone.copies], []);
});

test('after a conflict the newer version stays and the other one is kept', async () => {
  const hub = fakeGitHub();
  hub.put('g', state('remote', 20));
  const older = device(hub, state('mine', 15), { gistId: 'g', base: 10 });
  assert.deepEqual(await older.sync(), { action: 'pull', copied: true });
  assert.equal(older.text(), 'remote');
  assert.deepEqual(older.copies, [['mine', 'before-sync']]);

  const newer = device(hub, state('mine', 30), { gistId: 'g', base: 10 });
  assert.deepEqual(await newer.sync(), { action: 'push', copied: true });
  assert.equal(hub.content('g').tasks[0].text, 'mine');
  assert.deepEqual(newer.copies, [['remote', 'before-sync']]);
});

test('an upgraded device continues instead of joining again', async () => {
  const hub = fakeGitHub();
  hub.put('g', state('old remote', 10));
  const mac = device(hub, state('newer here', 20), { gistId: 'g', connected: true });
  assert.equal((await mac.sync()).action, 'push');
  assert.equal(hub.content('g').tasks[0].text, 'newer here');
});

test('the token and device settings never reach the Gist', async () => {
  const hub = fakeGitHub();
  const local = state('x', 5);
  local.settings.sync = { token: TOKEN, gistId: 'g' };
  await device(hub, local).sync();
  assert.ok(!hub.gists.get('new').includes(TOKEN));
  assert.ok(hub.calls.every((c) => !c.url.includes(TOKEN) && !String(c.body).includes(TOKEN)));
});

test('waits while the user is typing', async () => {
  const hub = fakeGitHub();
  hub.put('g', state('remote', 20));
  const mac = device(hub, state('mine', 10), { gistId: 'g', base: 10 });
  mac.busy = true;
  assert.equal((await mac.sync()).action, 'waiting');
  assert.equal(mac.text(), 'mine');
  mac.busy = false;
  await mac.sync();
  assert.equal(mac.text(), 'remote');
});

test('an edit made during a sync is not lost', async () => {
  const hub = fakeGitHub();
  hub.put('g', state('remote', 20));
  const mac = device(hub, state('mine', 15), { gistId: 'g', base: 10 });
  mac.onSnapshot = () => { mac.onSnapshot = null; mac.state = state('edited meanwhile', 40); };
  await mac.sync();
  assert.equal(mac.text(), 'edited meanwhile');
  assert.equal(hub.content('g').tasks[0].text, 'edited meanwhile');
});

test('parallel calls do not run on top of each other', async () => {
  const hub = fakeGitHub();
  const mac = device(hub, state('x', 5));
  await Promise.all([mac.sync(), mac.sync(), mac.sync()]);
  assert.equal(hub.calls.filter((c) => c.method === 'POST').length, 1);
});

test('large files are read without sending the token', async () => {
  const hub = fakeGitHub();
  hub.put('g', state('big', 20));
  hub.truncate = true;
  const mac = device(hub, state('mine', 10), { gistId: 'g', base: 10 });
  await mac.sync();
  assert.equal(mac.text(), 'big');
  assert.equal(hub.calls.at(-1).auth, undefined);
  hub.rawHost = 'evil.example';
  mac.config.base = 1;
  await assert.rejects(mac.sync(), /unexpected file address/);
});

test('damaged or newer data in the Gist changes nothing', async () => {
  const hub = fakeGitHub();
  const mac = device(hub, state('mine', 10), { gistId: 'g', base: 10 });
  hub.put('g', '{"tasks": [');
  await assert.rejects(mac.sync(), /damaged/);
  hub.put('g', { ...state('future', 99), schemaVersion: 7 });
  await assert.rejects(mac.sync(), /newer version/);
  assert.equal(mac.text(), 'mine');
  assert.equal(hub.content('g').schemaVersion, 7);
});

test('errors are explained and never contain the token', async () => {
  const hub = fakeGitHub();
  const mac = device(hub, state('mine', 10), { gistId: 'g', base: 1 });
  for (const [status, message] of [[401, /rejected the token/], [403, /refused/], [404, /not found/], [500, /500/]]) {
    hub.status = status;
    await assert.rejects(mac.sync(), (err) => message.test(err.message) && !err.message.includes(TOKEN));
  }
  hub.status = 0;
  hub.offline = true;
  await assert.rejects(mac.sync(), /internet connection/);
  hub.offline = false;
  hub.put('g', state('x', 1));
  assert.equal((await mac.sync()).action, 'push', 'works again after an error');
});
