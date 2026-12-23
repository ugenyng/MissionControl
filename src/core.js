// Shared parts of the interface: storage bridge, formatting, actions,
// saving, toasts, dialogs and small charts.

// --- Storage bridge ------------------------------------------------
// The Mac app gets `window.missionControl` from preload.js and saves to
// disk. In a browser (the iPhone web app) localStorage takes its place.
const bridge = window.missionControl || createWebBridge();

function createWebBridge() {
  const KEY = 'mission-control';
  const OLD_KEYS = ['mc_dev_state', 'mission_control_os_state_v3'];
  const SYNC_KEY = 'mission-control-sync';
  const COPY_KEY = 'mission-control-safety-copy';

  const write = (state) => { localStorage.setItem(KEY, JSON.stringify(state)); return true; };
  const readSync = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch { return {}; } };

  function download(state) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `mission-control-backup-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return a.download;
  }

  return {
    platform: 'web',
    loadState: async () => {
      const key = [KEY, ...OLD_KEYS].find((k) => localStorage.getItem(k));
      if (!key) return { state: null, recovered: null };
      let state;
      try {
        state = JSON.parse(localStorage.getItem(key));
      } catch {
        localStorage.setItem(KEY + '-damaged', localStorage.getItem(key));
        localStorage.removeItem(key);
        return { state: null, recovered: { from: null } };
      }
      const legacy = takeSyncSettings(state);
      if (legacy) {
        if (!localStorage.getItem(SYNC_KEY)) {
          localStorage.setItem(SYNC_KEY, JSON.stringify({ ...legacy, connected: !!legacy.gistId }));
        }
        localStorage.setItem(key, JSON.stringify(state));
      }
      return { state, recovered: null };
    },
    saveState: async (state) => write(state),
    saveStateSync: write,
    snapshot: async (state) => { localStorage.setItem(COPY_KEY, JSON.stringify(state)); return true; },
    hasSafetyCopy: () => !!localStorage.getItem(COPY_KEY),
    downloadSafetyCopy: () => download(JSON.parse(localStorage.getItem(COPY_KEY))),
    exportState: async (state) => ({ ok: true, fileName: download(state) }),
    importState: () => new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.addEventListener('cancel', () => resolve({ ok: false }));
      input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) return resolve({ ok: false });
        if (file.size > 20 * 1024 * 1024) return resolve({ ok: false, error: 'the file is larger than 20 MB' });
        try { resolve({ ok: true, state: JSON.parse(await file.text()) }); } catch (err) { resolve({ ok: false, error: err.message }); }
      });
      input.click();
    }),
    loadSync: async () => readSync(),
    saveSync: async (config) => {
      const { tokenError, ...rest } = config;
      localStorage.setItem(SYNC_KEY, JSON.stringify(rest));
      return { tokenSaved: true };
    },
    confirm: async ({ message = '', detail = '' } = {}) => window.confirm(detail ? `${message}\n\n${detail}` : message),
    onMenu: () => {},
  };
}

// --- Formatting ----------------------------------------------------
// Everything that ends up in an HTML string goes through esc().
function esc(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function usd(n) {
  const v = Number(n) || 0;
  return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString(LOCALE, { maximumFractionDigits: 2 });
}
function compactUsd(n) {
  const v = Math.abs(Number(n) || 0);
  const text = v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'k' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'k' : String(Math.round(v));
  return (n < 0 ? '−$' : '$') + text;
}
function percent(n) { return (n < 0 ? '−' : '+') + Math.abs(n).toFixed(1) + '%'; }
// Text and color for a change in percent; a change that rounds to zero stays neutral.
function trend(n, period) {
  if (Math.abs(n) < 0.05) return { text: `No change ${period}`, className: '' };
  return n > 0 ? { text: `▲ ${percent(n)} ${period}`, className: 'is-up' } : { text: `▼ ${percent(n)} ${period}`, className: 'is-down' };
}
function count(n, one, many = one + 's') { return `${n} ${n === 1 ? one : many}`; }
function options(entries, selected) {
  return entries.map(([value, label]) => (
    `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`
  )).join('');
}

// --- Actions -------------------------------------------------------
// Templates never contain JavaScript. A button names its action in
// data-act and passes one value in data-arg; the page listens once.
const actions = {};
function act(name, arg) {
  return `data-act="${name}"` + (arg === undefined ? '' : ` data-arg="${esc(arg)}"`);
}
function runAction(attribute, el, event) {
  const handler = actions[el.dataset[attribute]];
  if (handler) handler(el.dataset.arg, event, el);
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el) runAction('act', el, e);
});
document.addEventListener('input', (e) => {
  if (e.target.dataset.input) runAction('input', e.target, e);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.dataset.submit) runAction('submit', e.target, e);
});
function fieldValue(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}
function numberValue(id) {
  const n = Number(fieldValue(id));
  return Number.isFinite(n) ? n : 0;
}

// --- State and saving ----------------------------------------------
/* eslint-disable prefer-const -- other scripts assign these two */
let appState = emptyState();
let currentTab = 'dash';
/* eslint-enable prefer-const */
let saveTimer = null;
let savePending = false;
let saveFailed = false;

// Every edit gets a higher number, even if the clock was turned back:
// sync compares these numbers.
function saveState() {
  appState.updatedAt = Math.max(Date.now(), (Number(appState.updatedAt) || 0) + 1);
  savePending = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushState, 400);
  scheduleSync();
}
async function flushState() {
  clearTimeout(saveTimer);
  if (!savePending) return;
  savePending = false;
  try {
    await bridge.saveState(appState);
    if (saveFailed) showToast('Saved again');
    saveFailed = false;
  } catch (err) {
    savePending = true;
    saveTimer = setTimeout(flushState, 5000);
    if (!saveFailed) showToast('Your changes are not saved yet: ' + err.message, 'error');
    saveFailed = true;
  }
}
function flushNow() {
  if (!savePending) return;
  clearTimeout(saveTimer);
  try {
    if (bridge.saveStateSync(appState)) savePending = false;
  } catch { /* flushState reports problems */ }
}
window.addEventListener('beforeunload', flushNow);
window.addEventListener('pagehide', flushNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushNow(); });

// --- Toasts --------------------------------------------------------
function showToast(message, type = 'success', action = null) {
  const toast = document.createElement('div');
  toast.className = 'toast' + (type === 'error' ? ' is-error' : '');
  toast.innerHTML = icon(type === 'error' ? 'alert' : 'check') + `<span>${esc(message)}</span>`;
  if (action) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost';
    btn.textContent = action.label;
    btn.addEventListener('click', () => { action.onClick(); toast.remove(); });
    toast.appendChild(btn);
  }
  document.getElementById('toast-container').appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 220);
  }, action || type === 'error' ? 6000 : 2400);
}

// Removes a row and offers to put it back. `getList` is a function, as
// sync may have replaced the whole state before "Undo" is pressed.
function deleteWithUndo(getList, id, label, after) {
  const index = getList().findIndex((row) => row.id === id);
  if (index < 0) return;
  const [row] = getList().splice(index, 1);
  after();
  showToast(`${label} deleted`, 'success', {
    label: 'Undo',
    onClick: () => { getList().splice(index, 0, row); after(); },
  });
}

// --- Dialogs -------------------------------------------------------
let focusBeforeModal = null;
function modalIsOpen() {
  return document.getElementById('modal-container').classList.contains('is-open');
}
function openModal({ title, body, foot, focus }) {
  const scrim = document.getElementById('modal-container');
  const shell = document.querySelector('.shell');
  if (!modalIsOpen()) focusBeforeModal = document.activeElement;
  scrim.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <h2>${esc(title)}</h2>
        <button class="btn btn-ghost btn-icon" ${act('close-modal')} aria-label="Close">${icon('x', 'icon-sm')}</button>
      </div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot">${foot}</div>
    </div>`;
  scrim.classList.add('is-open');
  shell.inert = true; // the keyboard stays inside the dialog
  const target = focus && document.getElementById(focus);
  if (target) target.focus();
}
function closeModal() {
  const scrim = document.getElementById('modal-container');
  if (!modalIsOpen()) return;
  scrim.classList.remove('is-open');
  scrim.innerHTML = '';
  document.querySelector('.shell').inert = false;
  if (focusBeforeModal && focusBeforeModal.isConnected) focusBeforeModal.focus();
  focusBeforeModal = null;
}
actions['close-modal'] = closeModal;
document.addEventListener('mousedown', (e) => {
  if (e.target.id === 'modal-container') closeModal();
});

function modalForm(submit, arg, fields) {
  return `<form id="modal-form" data-submit="${submit}" data-arg="${esc(arg)}" class="stack">${fields}</form>`;
}
function modalButtons(submitLabel) {
  return `<button type="button" class="btn" ${act('close-modal')}>Cancel</button>
          <button type="submit" form="modal-form" class="btn btn-primary">${esc(submitLabel)}</button>`;
}
function field(id, label, control) {
  return `<div><label class="field-label" for="${id}">${esc(label)}</label>${control}</div>`;
}
function textField(id, label, value, attrs = '') {
  return field(id, label, `<input id="${id}" class="field" type="text" value="${esc(value)}" ${attrs}>`);
}
function numberField(id, label, value, attrs = '') {
  return field(id, label, `<input id="${id}" class="field" type="number" step="any" value="${esc(value)}" ${attrs}>`);
}
function selectField(id, label, entries, selected) {
  return field(id, label, `<select id="${id}" class="field">${options(entries, selected)}</select>`);
}

// --- Small charts --------------------------------------------------
function sparkline(values, w = 220, h = 40) {
  const pts = values.filter((v) => Number.isFinite(v));
  if (pts.length < 2) return '';
  const min = Math.min(...pts);
  const span = Math.max(...pts) - min || 1;
  const step = w / (pts.length - 1);
  const line = pts.map((v, i) => `${(i * step).toFixed(1)},${(h - 4 - ((v - min) / span) * (h - 8)).toFixed(1)}`).join(' ');
  return `
    <svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:${h}px" aria-hidden="true">
      <polygon points="0,${h} ${line} ${w},${h}"/>
      <polyline points="${line}"/>
    </svg>`;
}
function progressRing(pct, size = 92, stroke = 7) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - Math.min(Math.max(pct, 0), 100) / 100);
  const circle = (cls, extra = '') => `<circle class="${cls}" cx="${size / 2}" cy="${size / 2}" r="${r}" ${extra}></circle>`;
  return `<svg width="${size}" height="${size}" aria-hidden="true">${circle('ring-track')}${
    circle('ring-fill', `stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"`)}</svg>`;
}

// --- Clipboard -----------------------------------------------------
async function copyText(text, message = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(message);
  } catch {
    showToast('Copying is not available here. Select the text and copy it by hand.', 'error');
  }
}
