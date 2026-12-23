// Everything the main process writes to disk goes through this file:
// the data file, daily backups, safety snapshots and sync settings.
// It has no Electron dependency, so the tests run it in a temp folder.

const fs = require('fs');
const path = require('path');

const { SCHEMA_VERSION, takeSyncSettings } = require('../src/state.js');

const KEEP_BACKUPS = 20;
const KEEP_SNAPSHOTS = 10;
const PRIVATE_FILE = 0o600;

function localDay(d = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

function fileStamp(d = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${localDay(d)}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}${ms}`;
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

// Write to a temp file, then rename: a crash can never leave half a file.
function writeAtomicSync(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, 'w', PRIVATE_FILE);
  try {
    fs.writeFileSync(fd, text, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

// `cipher` keeps the GitHub token unreadable on disk:
// { available(): boolean, encrypt(text): string, decrypt(text): string }
function createStorage(dir, cipher) {
  const dataFile = path.join(dir, 'mission-control.json');
  const syncFile = path.join(dir, 'sync.json');
  const backupDir = path.join(dir, 'backups');
  const snapshotDir = path.join(dir, 'snapshots');

  function listJson(folder) {
    try {
      return fs.readdirSync(folder).filter((f) => f.endsWith('.json')).sort();
    } catch {
      return [];
    }
  }

  function prune(folder, keep) {
    for (const stale of listJson(folder).slice(0, -keep)) {
      try { fs.unlinkSync(path.join(folder, stale)); } catch { /* try again next time */ }
    }
  }

  function readState(file) {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!isPlainObject(parsed)) throw new Error('not a data file');
    return parsed;
  }

  function snapshot(state, reason) {
    if (!isPlainObject(state)) throw new Error('nothing to snapshot');
    const label = String(reason || 'manual').replace(/[^a-z-]/g, '') || 'manual';
    const clean = JSON.parse(JSON.stringify(state));
    takeSyncSettings(clean);
    const file = path.join(snapshotDir, `${fileStamp()}-${label}.json`);
    writeAtomicSync(file, JSON.stringify(clean, null, 2));
    prune(snapshotDir, KEEP_SNAPSHOTS);
    return file;
  }

  // Versions before 6.0 kept the token inside the data file, so every
  // backup has a readable copy of it. Rewrite those files without it.
  function removeTokensFromBackups() {
    for (const name of listJson(backupDir)) {
      const file = path.join(backupDir, name);
      try {
        const state = readState(file);
        const { atime, mtime } = fs.statSync(file);
        if (takeSyncSettings(state)) {
          writeAtomicSync(file, JSON.stringify(state, null, 2));
          fs.utimesSync(file, atime, mtime); // the age decides which backup is restored
        }
      } catch { /* unreadable backups stay as they are */ }
    }
  }

  function restoreFromBackup() {
    const candidates = [
      ...listJson(backupDir).map((f) => path.join(backupDir, f)),
      ...listJson(snapshotDir).map((f) => path.join(snapshotDir, f)),
    ].map((file) => ({ file, at: fs.statSync(file).mtimeMs })).sort((a, b) => b.at - a.at);
    for (const { file } of candidates) {
      try { return { state: readState(file), from: path.basename(file) }; } catch { /* try an older one */ }
    }
    return { state: null, from: null };
  }

  // Returns { state, recovered }. A missing file is a fresh install.
  // A damaged file is set aside, never overwritten. Any other read error
  // is thrown, so the app does not start empty and save over good data.
  function load() {
    let state;
    let recovered = null;
    try {
      state = readState(dataFile);
    } catch (err) {
      if (err.code === 'ENOENT') return { state: null, recovered: null };
      if (err.code) throw err;
      const damagedCopy = path.join(dir, `mission-control.damaged-${fileStamp()}.json`);
      fs.renameSync(dataFile, damagedCopy);
      const found = restoreFromBackup();
      state = found.state;
      recovered = { damagedCopy, from: found.from };
      if (!state) return { state: null, recovered };
    }

    if ((Number(state.schemaVersion) || 0) < SCHEMA_VERSION) {
      snapshot(state, 'before-upgrade');
      const legacy = takeSyncSettings(state);
      if (legacy) {
        // `connected` tells sync that this device already used the Gist.
        if (!fs.existsSync(syncFile)) saveSync({ ...legacy, connected: !!legacy.gistId });
        writeAtomicSync(dataFile, JSON.stringify(state, null, 2));
        removeTokensFromBackups();
      }
    }
    return { state, recovered };
  }

  function save(state) {
    if (!isPlainObject(state)) throw new Error('invalid data');
    const text = JSON.stringify(state, null, 2);
    writeAtomicSync(dataFile, text);
    // One backup per day, always the latest state of that day.
    writeAtomicSync(path.join(backupDir, `mission-control-${localDay()}.json`), text);
    prune(backupDir, KEEP_BACKUPS);
    return true;
  }

  function loadSync() {
    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(syncFile, 'utf8'));
    } catch {
      return {};
    }
    if (!isPlainObject(raw)) return {};
    const { encryptedToken, ...config } = raw;
    if (encryptedToken) {
      try {
        config.token = cipher.decrypt(encryptedToken);
      } catch {
        config.token = '';
        config.tokenError = 'The saved token could not be read from the Keychain. Enter it again.';
      }
    }
    return config;
  }

  // The token is written only in encrypted form. If encryption is not
  // available, the rest is saved and the caller learns about it.
  function saveSync(config) {
    const { token, tokenError, ...rest } = config || {};
    const out = { ...rest };
    let tokenSaved = !token;
    if (token && cipher.available()) {
      out.encryptedToken = cipher.encrypt(token);
      tokenSaved = true;
    }
    writeAtomicSync(syncFile, JSON.stringify(out, null, 2));
    return { tokenSaved };
  }

  return { dataFile, syncFile, backupDir, snapshotDir, load, save, snapshot, loadSync, saveSync };
}

module.exports = { createStorage, writeAtomicSync, localDay, fileStamp, KEEP_BACKUPS, KEEP_SNAPSHOTS };
