const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStorage, localDay, KEEP_BACKUPS, KEEP_SNAPSHOTS } = require('../lib/storage.js');

const TOKEN = 'ghp_fake_token_for_tests';
// Reversible and unreadable, like the real Keychain cipher.
const cipher = {
  available: () => true,
  encrypt: (t) => Buffer.from(t).reverse().toString('base64'),
  decrypt: (t) => Buffer.from(t, 'base64').reverse().toString(),
};

function setup(t, custom = cipher) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-control-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, store: createStorage(dir, custom) };
}
function everyFile(dir) {
  return fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => fs.statSync(f).isFile());
}
const state = (text) => ({ schemaVersion: 6, tasks: [{ id: 't', text }] });

test('a new install has no data', (t) => {
  assert.deepEqual(setup(t).store.load(), { state: null, recovered: null });
});

test('saves, loads and keeps one private backup per day', (t) => {
  const { dir, store } = setup(t);
  store.save(state('one'));
  store.save(state('two'));
  assert.deepEqual(store.load().state, state('two'));
  assert.deepEqual(fs.readdirSync(store.backupDir), [`mission-control-${localDay()}.json`]);
  for (const file of everyFile(dir)) assert.equal(fs.statSync(file).mode & 0o777, 0o600, file);
  assert.ok(!everyFile(dir).some((f) => f.endsWith('.tmp')));
});

test('refuses to save something that is not data', (t) => {
  const { store } = setup(t);
  store.save(state('good'));
  for (const bad of [null, undefined, [], 'x']) assert.throws(() => store.save(bad));
  assert.deepEqual(store.load().state, state('good'));
});

test('restores a damaged file from the newest backup and keeps the original', (t) => {
  const { store } = setup(t);
  store.save(state('good'));
  fs.writeFileSync(store.dataFile, '{"tasks": [');
  const { state: loaded, recovered } = store.load();
  assert.deepEqual(loaded, state('good'));
  assert.equal(fs.readFileSync(recovered.damagedCopy, 'utf8'), '{"tasks": [');
  assert.match(recovered.from, /^mission-control-/);
});

test('damaged file without backups', (t) => {
  const { store } = setup(t);
  fs.writeFileSync(store.dataFile, 'oops');
  const res = store.load();
  assert.equal(res.state, null);
  assert.equal(fs.readFileSync(res.recovered.damagedCopy, 'utf8'), 'oops');
});

test('a file that cannot be read is an error, not an empty start', (t) => {
  const { store } = setup(t);
  fs.mkdirSync(store.dataFile);
  assert.throws(() => store.load());
});

test('old backups and snapshots are removed', (t) => {
  const { store } = setup(t);
  fs.mkdirSync(store.backupDir);
  for (let d = 1; d <= 25; d++) fs.writeFileSync(path.join(store.backupDir, `mission-control-2020-01-${String(d).padStart(2, '0')}.json`), '{}');
  store.save(state('x'));
  const left = fs.readdirSync(store.backupDir).sort();
  assert.equal(left.length, KEEP_BACKUPS);
  assert.equal(left.at(-1), `mission-control-${localDay()}.json`);
  const files = Array.from({ length: KEEP_SNAPSHOTS + 3 }, (_, i) => store.snapshot(state(String(i)), 'before-sync'));
  assert.ok(fs.readdirSync(store.snapshotDir).length <= KEEP_SNAPSHOTS);
  assert.deepEqual(JSON.parse(fs.readFileSync(files.at(-1), 'utf8')), state(String(KEEP_SNAPSHOTS + 2)));
});

test('a snapshot name cannot leave its folder', (t) => {
  const { store } = setup(t);
  assert.equal(path.dirname(store.snapshot(state('x'), '../../evil')), store.snapshotDir);
});

test('the token is encrypted and survives a restart', (t) => {
  const { dir, store } = setup(t);
  assert.deepEqual(store.saveSync({ token: TOKEN, gistId: 'g', base: 5, tokenError: 'x' }), { tokenSaved: true });
  assert.deepEqual(createStorage(dir, cipher).loadSync(), { token: TOKEN, gistId: 'g', base: 5 });
  for (const file of everyFile(dir)) assert.ok(!fs.readFileSync(file, 'utf8').includes(TOKEN), file);
});

test('without encryption the token is not written at all', (t) => {
  const { store } = setup(t, { ...cipher, available: () => false });
  assert.deepEqual(store.saveSync({ token: TOKEN, gistId: 'g' }), { tokenSaved: false });
  assert.deepEqual(store.loadSync(), { gistId: 'g' });
});

test('a token that cannot be decrypted is reported', (t) => {
  const { dir, store } = setup(t);
  store.saveSync({ token: TOKEN, gistId: 'g' });
  const locked = createStorage(dir, { ...cipher, decrypt: () => { throw new Error('denied'); } });
  const config = locked.loadSync();
  assert.equal(config.token, '');
  assert.equal(config.gistId, 'g');
  assert.match(config.tokenError, /Enter it again/);
});

test('upgrade from 5.x moves the token out of the data and all backups', (t) => {
  const { dir, store } = setup(t);
  const old = { schemaVersion: 5, tasks: [{ id: 't', text: 'keep me' }], settings: { theme: 'dark', sync: { token: TOKEN, gistId: 'g', deviceName: 'Mac' } } };
  fs.mkdirSync(store.backupDir);
  fs.writeFileSync(store.dataFile, JSON.stringify(old));
  const backup = path.join(store.backupDir, 'mission-control-2020-01-01.json');
  fs.writeFileSync(backup, JSON.stringify(old));
  const age = new Date(2020, 0, 1);
  fs.utimesSync(backup, age, age);

  const { state: loaded } = store.load();
  assert.equal(loaded.tasks[0].text, 'keep me');
  assert.deepEqual(store.loadSync(), { token: TOKEN, gistId: 'g', deviceName: 'Mac', connected: true });
  for (const file of everyFile(dir)) assert.ok(!fs.readFileSync(file, 'utf8').includes(TOKEN), file);
  assert.equal(fs.readdirSync(store.snapshotDir).length, 1);
  assert.equal(JSON.parse(fs.readFileSync(backup, 'utf8')).tasks[0].text, 'keep me');
  assert.equal(fs.statSync(backup).mtimeMs, age.getTime(), 'the age of a backup is kept');
});
