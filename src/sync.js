// Sync settings, timers and the status line. The logic is in sync-engine.js.

const SYNC_PULL_MS = 90 * 1000;
const SYNC_PUSH_DELAY_MS = 2500;
const SYNC_RETRY_MS = [10, 30, 60, 300].map((s) => s * 1000);

let syncConfig = {}; // token, gistId, deviceName, base, connected, lastSyncAt
let syncEngine = null;
let syncTimer = null;
let syncFailures = 0;
let syncError = '';

function syncEnabled() { return !!syncConfig.token; }

async function setSyncConfig(patch) {
  syncConfig = { ...syncConfig, ...patch };
  return bridge.saveSync(syncConfig);
}

// Fresh data must not replace a form that is being filled in.
function userIsBusy() {
  const el = document.activeElement;
  return modalIsOpen() || paletteOpen || !!dragged || (!!el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

async function adoptState(remote) {
  const migrated = migrateState(remote);
  if (!migrated) throw new Error('The data in the Gist is damaged. Nothing was changed on this device.');
  savePending = false;
  clearTimeout(saveTimer);
  await bridge.saveState(migrated);
  appState = migrated;
  applyTheme(appState.settings.theme);
  renderCurrentTab();
}

function initSync(config) {
  const { tokenError, ...rest } = config;
  syncConfig = rest;
  syncError = tokenError || '';
  updateSyncBadge();
  if (syncEnabled()) runSync();
  setInterval(() => { if (!document.hidden) runSync(); }, SYNC_PULL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) runSync(); });
  window.addEventListener('online', () => runSync());
}

async function runSync({ manual = false } = {}) {
  if (!syncEnabled()) return null;
  clearTimeout(syncTimer);
  // A new token or a disconnect replaces the engine. Results of the
  // old one are ignored.
  const engine = syncEngine || (syncEngine = newEngine());
  try {
    const result = await engine.sync();
    if (engine !== syncEngine) return null;
    syncFailures = 0;
    syncError = '';
    if (result.copied) showToast('Two versions met. The newer one stayed, the other is kept as a safety copy.');
    else if (result.action === 'pull') showToast('Updated from another device');
    if (result.action === 'waiting') syncTimer = setTimeout(runSync, 10000);
    updateSyncBadge();
    return result;
  } catch (err) {
    if (engine !== syncEngine) return null;
    syncError = err.message;
    syncTimer = setTimeout(runSync, SYNC_RETRY_MS[Math.min(syncFailures++, SYNC_RETRY_MS.length - 1)]);
    updateSyncBadge();
    if (manual) showToast(err.message, 'error');
    return { error: err.message };
  }
}

function newEngine() {
  const engine = createSyncEngine({
    fetch: (...args) => window.fetch(...args),
    getState: () => appState,
    getConfig: () => syncConfig,
    setConfig: (patch) => (engine === syncEngine ? setSyncConfig(patch) : Promise.resolve()),
    snapshot: (state, reason) => bridge.snapshot(state, reason),
    adopt: (state) => { if (engine === syncEngine) return adoptState(state); throw new Error('Sync was stopped'); },
    canAdopt: () => !userIsBusy(),
  });
  return engine;
}

function scheduleSync() {
  if (!syncEnabled()) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(runSync, SYNC_PUSH_DELAY_MS);
}

function updateSyncBadge() {
  const el = document.getElementById('system-status');
  const failed = !!syncError;
  let text = 'SYSTEM ONLINE';
  if (failed) text = 'SYNC ERROR';
  else if (syncEnabled()) {
    text = 'SYNC · ' + (syncConfig.lastSyncAt
      ? new Date(syncConfig.lastSyncAt).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '…');
  }
  el.innerHTML = `<span class="status-dot ${failed ? 'is-error' : ''}"></span>${esc(text)}`;
  el.title = syncError || (syncEnabled() ? 'Synced through your GitHub Gist' : 'Your data is on this device only');
}

function openSyncModal() {
  const storage = bridge.platform === 'mac'
    ? 'The token is encrypted with a key from your macOS Keychain and never leaves this Mac, except to sign requests to GitHub.'
    : 'The token is kept in the storage of this browser and goes nowhere except to GitHub.';
  openModal({
    title: 'Sync between devices',
    body: modalForm('save-sync', '', `
      <p class="hint">Your data goes into one secret Gist in your own GitHub account. "Secret" means unlisted: anyone who has the link can read it.
      Create a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">fine-grained token</a> with
      the account permission <span class="mono">Gists: read and write</span> and nothing else.</p>
      ${syncError ? `<div class="notice notice-warning">${icon('alert', 'icon-sm')}<div>${esc(syncError)}</div></div>` : ''}
      ${field('sync-token', 'GitHub token', `<input id="sync-token" class="field mono" type="password" autocomplete="off" spellcheck="false"
        placeholder="${syncEnabled() ? 'Saved. Leave empty to keep it' : 'github_pat_…'}">`)}
      <p class="hint">${storage} If the Gist already has data, this device takes it over and keeps its own data as a safety copy.</p>
      ${syncConfig.gistId ? field('sync-gist', 'Gist ID', `<input id="sync-gist" class="field mono" type="text" readonly value="${esc(syncConfig.gistId)}">`) : ''}
      <div class="row row-wrap">
        ${syncEnabled() ? `<button type="button" class="btn" ${act('sync-now')}>${icon('swap', 'icon-sm')}Sync now</button>
          <button type="button" class="btn btn-danger" ${act('sync-off')}>Disconnect</button>` : ''}
        ${bridge.hasSafetyCopy && bridge.hasSafetyCopy() ? `<button type="button" class="btn" ${act('safety-copy')}>${icon('download', 'icon-sm')}Download safety copy</button>` : ''}
      </div>`),
    foot: modalButtons(syncEnabled() ? 'Save' : 'Connect'),
  });
}

Object.assign(actions, {
  sync: openSyncModal,
  'save-sync': async () => {
    const token = fieldValue('sync-token');
    closeModal();
    if (!token) return;
    syncEngine = null;
    const { tokenSaved } = await setSyncConfig({ token });
    if (!tokenSaved) showToast('The Keychain is not available. The token works until you close the app.', 'error');
    showToast('Connecting…');
    const result = await runSync({ manual: true });
    if (result && !result.error && !result.copied && result.action !== 'pull') showToast('Sync is on');
  },
  'sync-now': async () => {
    closeModal();
    const result = await runSync({ manual: true });
    if (result && result.action !== 'pull' && !result.error) showToast('Everything is up to date');
  },
  'sync-off': async () => {
    clearTimeout(syncTimer);
    syncEngine = null;
    syncConfig = {};
    syncError = '';
    await bridge.saveSync({});
    closeModal();
    updateSyncBadge();
    showToast('Sync is off. The Gist stays in your GitHub account.');
  },
  'safety-copy': () => bridge.downloadSafetyCopy(),
});
