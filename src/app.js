// App shell: navigation, command palette, drag and drop, shortcuts, start.

const VIEWS = [
  { id: 'dash', label: 'Overview', icon: 'gauge', sub: 'Everything at a glance', render: renderOverview },
  { id: 'hub', label: 'Tasks', icon: 'inbox', sub: 'Daily focus and the day board', render: renderTasks },
  { id: 'capital', label: 'Finances', icon: 'wallet', sub: 'Positions, yield and expenses', render: renderFinances },
  { id: 'content', label: 'Content', icon: 'pen', sub: 'Blog and X pipeline', render: renderContent },
];

// --- Navigation ----------------------------------------------------
let playEnter = false;
function enterClass() { return playEnter ? 'view-enter' : ''; }

function navCount(id) {
  if (id === 'hub') return appState.tasks.filter((t) => t.status !== 'done').length;
  if (id === 'capital') return appState.capital.workingPositions.length;
  if (id === 'content') return appState.content.posts.filter((p) => p.column !== 'archived').length;
  return 0;
}

function renderNav() {
  const nav = document.getElementById('nav');
  if (!nav.children.length) {
    nav.innerHTML = '<div class="nav-glider" id="nav-glider"></div>' + VIEWS.map((v) => `
      <button class="nav-item" ${act('tab', v.id)} data-nav="${v.id}">
        ${icon(v.icon)}<span class="nav-label">${v.label}</span><span class="nav-count"></span>
      </button>`).join('');
  }
  for (const v of VIEWS) {
    const button = nav.querySelector(`[data-nav="${v.id}"]`);
    const badge = button.querySelector('.nav-count');
    const n = navCount(v.id);
    button.setAttribute('aria-current', String(currentTab === v.id));
    badge.textContent = n;
    badge.hidden = !n;
  }
  positionNavGlider();
}

function positionNavGlider() {
  const glider = document.getElementById('nav-glider');
  const active = document.querySelector('#nav [aria-current="true"]');
  if (!glider || !active) return;
  glider.style.opacity = window.innerWidth <= 700 ? '0' : '1';
  glider.style.transform = `translateY(${active.offsetTop}px)`;
  glider.style.height = active.offsetHeight + 'px';
}
window.addEventListener('resize', positionNavGlider);

function toolbarActions() {
  const primary = (action, iconName, label) => `<button class="btn btn-primary" ${act(...action)}>${icon(iconName, 'icon-sm')}${label}</button>`;
  if (currentTab === 'hub') {
    return `
      <div class="search">
        ${icon('search', 'icon-sm')}
        <input id="task-search-input" class="field" type="text" value="${esc(currentTaskSearch)}" data-input="task-search"
          placeholder="Search" aria-label="Search tasks" autocomplete="off">
        <button class="search-clear" id="search-clear" ${act('clear-search')} aria-label="Clear search" ${currentTaskSearch ? '' : 'hidden'}>${icon('x', 'icon-sm')}</button>
      </div>
      ${primary(['new-task'], 'plus', 'Task')}`;
  }
  if (currentTab === 'capital') {
    return `<button class="btn" ${act('edit-balance')}>${icon('pencil', 'icon-sm')}Base numbers</button>
      ${primary(['finance-summary'], 'receipt', 'Summary')}`;
  }
  if (currentTab === 'content') return primary(['new-post'], 'plus', 'Post');
  return primary(['tab', 'hub'], 'target', 'To tasks');
}

function renderToolbar() {
  const view = VIEWS.find((v) => v.id === currentTab);
  document.getElementById('toolbar').innerHTML = `
    <div>
      <h1>${view.label}</h1>
      <div class="toolbar-sub">${view.sub}</div>
    </div>
    <div class="toolbar-spacer"></div>
    <button class="clock-chip" ${act('palette')} title="Command palette (⌘K)">${icon('command', 'icon-sm')}<b>⌘K</b></button>
    <span class="clock-chip" title="Local time">${icon('clock', 'icon-sm')}<span id="live-clock"></span></span>
    ${toolbarActions()}`;
  updateClock();
}

function renderCurrentTab() {
  VIEWS.find((v) => v.id === currentTab).render();
  renderNav();
}

function switchTab(id) {
  if (!VIEWS.some((v) => v.id === id)) return;
  playEnter = id !== currentTab;
  currentTab = id;
  for (const v of VIEWS) document.getElementById('view-' + v.id).hidden = v.id !== id;
  renderToolbar();
  renderCurrentTab();
  if (playEnter) document.querySelector('.content').scrollTop = 0;
  playEnter = false;
}

function updateClock() {
  const el = document.getElementById('live-clock');
  if (el) el.textContent = new Date().toLocaleTimeString(LOCALE, { hourCycle: 'h23' });
}

// --- Command palette -----------------------------------------------
let paletteOpen = false;
let paletteSelected = 0;
let paletteItems = [];

const TEXT_MATCH = 1000;

// The typed text as it is beats everything, best at the start of a word.
// Otherwise the letters must appear in order, and runs score higher.
function fuzzyScore(query, text) {
  const t = String(text).toLowerCase();
  const at = t.indexOf(query.toLowerCase());
  if (at >= 0) return TEXT_MATCH * (at === 0 || /\s/.test(t[at - 1]) ? 2 : 1);
  const q = query.toLowerCase().replace(/\s+/g, '');
  let found = 0;
  let score = 0;
  let streak = 0;
  for (let i = 0; i < t.length && found < q.length; i++) {
    if (t[i] === q[found]) {
      streak++;
      score += 2 + streak * 2 + (i === 0 || /\s/.test(t[i - 1]) ? 4 : 0);
      found++;
    } else streak = 0;
  }
  return found === q.length ? score : -1;
}

function buildPaletteItems() {
  const command = (iconName, label, hint, action) => ({ group: 'Actions', icon: iconName, label, hint, run: () => actions[action]() });
  return [
    command('bolt', 'New task', 'Quick input', 'new-task'),
    command('plus', 'New post', 'Content pipeline', 'new-post'),
    { group: 'Actions', icon: 'arrowDown', label: 'New expense', hint: 'Finances', run: () => { switchTab('capital'); openExpenseModal(); } },
    { group: 'Actions', icon: 'receipt', label: 'Monthly summary', hint: 'Plain text report', run: () => { switchTab('capital'); actions['finance-summary'](); } },
    command('download', 'Export backup…', 'Save a JSON file', 'export'),
    command('upload', 'Import backup…', 'Load a JSON file', 'import'),
    command('trash', 'Erase all data…', 'A safety copy is saved first', 'reset'),
    command('moon', 'Themes', 'Built-in and your own', 'themes'),
    command('sun', 'Next theme', 'Switch right away', 'next-theme'),
    command('swap', 'Sync', 'Mac and iPhone through a GitHub Gist', 'sync'),
    ...VIEWS.map((v, i) => ({ group: 'Sections', icon: v.icon, label: v.label, hint: v.sub, kbd: String(i + 1), run: () => switchTab(v.id) })),
    ...sortTasks(appState.tasks).map((t) => ({
      group: 'Tasks', icon: t.status === 'done' ? 'check' : t.isFocus ? 'star' : 'dot', label: t.text,
      hint: `${t.status === 'done' ? 'Done' : dueLabel(t.due)} · ${CATEGORIES[t.category].long}${t.priority === 'high' ? ' · high priority' : ''}`,
      run: () => { switchTab('hub'); openTaskModal(t.id); },
    })),
    ...appState.content.posts.map((p) => ({
      group: 'Content', icon: 'pen', label: p.title || 'Untitled', hint: POST_COLUMN_LABELS[p.column],
      run: () => { currentPostId = p.id; switchTab('content'); },
    })),
    ...appState.capital.workingPositions.map((p) => ({
      group: 'Positions', icon: 'sprout', label: p.project, hint: `${p.platform} · ${usd(p.deposit)}`,
      run: () => { switchTab('capital'); openPositionModal(p.id); },
    })),
  ];
}

function openPalette() {
  if (modalIsOpen()) return;
  paletteOpen = true;
  document.getElementById('palette-scrim').classList.add('is-open');
  const input = document.getElementById('palette-input');
  input.value = '';
  updatePalette('');
  input.focus();
}
function closePalette() {
  paletteOpen = false;
  document.getElementById('palette-scrim').classList.remove('is-open');
  document.getElementById('palette-input').blur();
}

function searchPalette(all, query) {
  const found = all
    .map((item) => ({ item, score: Math.max(fuzzyScore(query, item.label), fuzzyScore(query, item.hint) * 0.6) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  // Loose matches only help when nothing contains the typed text
  const exact = found.filter((x) => x.score >= TEXT_MATCH * 0.6);
  const best = (exact.length ? exact : found).slice(0, 14).map((x) => x.item);
  const groups = [...new Set(best.map((item) => item.group))];
  return groups.flatMap((group) => best.filter((item) => item.group === group));
}

function updatePalette(rawQuery) {
  const query = rawQuery.trim();
  const all = buildPaletteItems();
  paletteItems = query
    ? searchPalette(all, query)
    : all.filter((item) => item.group === 'Actions' || item.group === 'Sections');
  paletteSelected = 0;
  let lastGroup = null;
  document.getElementById('palette-list').innerHTML = paletteItems.map((item, i) => {
    const group = item.group === lastGroup ? '' : `<div class="palette-group">${item.group}</div>`;
    lastGroup = item.group;
    return `${group}
      <button class="palette-item" ${act('palette-run', i)} tabindex="-1">
        ${icon(item.icon, 'icon-sm')}
        <span class="palette-item-label">${esc(item.label)}<small>${esc(item.hint)}</small></span>
        ${item.kbd ? `<span class="kbd">${item.kbd}</span>` : ''}
      </button>`;
  }).join('') || '<p class="palette-empty">Nothing found. Try another word.</p>';
  selectPaletteItem(0);
}
function selectPaletteItem(index, scroll = true) {
  if (!paletteItems.length) return;
  paletteSelected = (index + paletteItems.length) % paletteItems.length;
  document.querySelectorAll('.palette-item').forEach((el, i) => {
    el.classList.toggle('is-selected', i === paletteSelected);
    if (scroll && i === paletteSelected) el.scrollIntoView({ block: 'nearest' });
  });
}
function runPaletteItem(index) {
  const item = paletteItems[index];
  if (!item) return;
  closePalette();
  item.run();
}

document.getElementById('palette-scrim').addEventListener('mousedown', (e) => {
  if (e.target.id === 'palette-scrim') closePalette();
});
document.getElementById('palette-input').addEventListener('input', (e) => updatePalette(e.target.value));
document.getElementById('palette-list').addEventListener('mousemove', (e) => {
  const el = e.target.closest('.palette-item');
  if (el && Number(el.dataset.arg) !== paletteSelected) selectPaletteItem(Number(el.dataset.arg), false);
});

// --- Drag and drop -------------------------------------------------
let dragged = null;

function dropColumn(e) {
  if (!dragged || !e.target.closest) return null;
  return e.target.closest(dragged.kind === 'task' ? '[data-drop-status]' : '[data-drop-col]');
}
function clearDropTargets() {
  document.querySelectorAll('.is-target').forEach((el) => el.classList.remove('is-target'));
}
document.addEventListener('dragstart', (e) => {
  const el = e.target.closest && e.target.closest('[data-task-id], [data-post-id]');
  if (!el) return;
  dragged = el.dataset.taskId ? { kind: 'task', id: el.dataset.taskId } : { kind: 'post', id: el.dataset.postId };
  el.classList.add('is-dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragged.id);
});
document.addEventListener('dragend', () => {
  document.querySelectorAll('.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
  clearDropTargets();
  dragged = null;
});
document.addEventListener('dragover', (e) => {
  const column = dropColumn(e);
  if (!column) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  if (!column.classList.contains('is-target')) { clearDropTargets(); column.classList.add('is-target'); }
});
document.addEventListener('drop', (e) => {
  const column = dropColumn(e);
  if (!column) return;
  e.preventDefault();
  const { kind, id } = dragged;
  dragged = null;
  clearDropTargets();
  if (kind === 'post') { movePost(id, column.dataset.dropCol); return; }
  const task = findTask(id);
  if (task && task.status !== column.dataset.dropStatus) changeTaskStatus(task, column.dataset.dropStatus);
});

// --- Backup --------------------------------------------------------
async function exportBackup() {
  await flushState();
  const res = await bridge.exportState(appState);
  if (res.ok) showToast('Backup saved: ' + res.fileName);
  else if (res.error) showToast('The backup was not saved: ' + res.error, 'error');
}

const SYNC_WARNING = 'Sync is on, so your other devices will change too.';

// Replaces everything, but only after a copy of the current data is safe.
async function replaceState(next, reason) {
  try {
    await bridge.snapshot(appState, reason);
  } catch (err) {
    showToast('Nothing was changed: the safety copy could not be saved. ' + err.message, 'error');
    return false;
  }
  next.updatedAt = appState.updatedAt;
  appState = next;
  saveState();
  await flushState();
  applyTheme(appState.settings.theme);
  renderCurrentTab();
  return true;
}

async function importBackup() {
  const res = await bridge.importState();
  if (!res.ok) {
    if (res.error) showToast('The file could not be read: ' + res.error, 'error');
    return;
  }
  const next = migrateState(res.state);
  if (!next) { showToast('This file is not a Mission Control backup', 'error'); return; }
  const ok = await bridge.confirm({
    message: 'Replace the current data with this file?',
    detail: [
      `${count(next.tasks.length, 'task')}, ${count(next.capital.workingPositions.length, 'position')}, ${count(next.content.posts.length, 'post')}.`,
      'A safety copy of the current data is saved first.', syncEnabled() ? SYNC_WARNING : '',
    ].filter(Boolean).join(' '),
    confirmLabel: 'Import',
  });
  if (ok && await replaceState(next, 'before-import')) showToast('Backup imported');
}

async function eraseAll() {
  const ok = await bridge.confirm({
    message: 'Erase all tasks, finances and posts?',
    detail: ['A safety copy of the current data is saved first.', syncEnabled() ? SYNC_WARNING : ''].filter(Boolean).join(' '),
    confirmLabel: 'Erase',
  });
  if (ok && await replaceState(emptyState(), 'before-reset')) showToast('All data erased');
}

function focusSearch() {
  if (currentTab !== 'hub') switchTab('hub');
  const input = document.getElementById('task-search-input');
  input.focus();
  input.select();
}

Object.assign(actions, {
  tab: switchTab,
  palette: openPalette,
  'palette-run': (index) => runPaletteItem(Number(index)),
  export: exportBackup,
  import: importBackup,
  search: focusSearch,
  'next-theme': cycleTheme,
  reset: eraseAll,
});

// --- Keyboard and menu ---------------------------------------------
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK') {
    e.preventDefault();
    if (paletteOpen) closePalette();
    else openPalette();
    return;
  }
  if (paletteOpen) {
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (move) { e.preventDefault(); selectPaletteItem(paletteSelected + move); }
    if (e.key === 'Enter') { e.preventDefault(); runPaletteItem(paletteSelected); }
    if (e.key === 'Escape') closePalette();
    return;
  }
  if (modalIsOpen()) {
    if (e.key === 'Escape') closeModal();
    return;
  }
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
  if (typing) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  // `code` is the physical key, so shortcuts work in every layout.
  const digit = e.code.match(/^Digit([1-4])$/);
  if (digit && !e.shiftKey) switchTab(VIEWS[digit[1] - 1].id);
  if (e.code === 'KeyN') { e.preventDefault(); focusQuickInput(); }
  if (e.key === '/' || e.code === 'Slash') { e.preventDefault(); focusSearch(); }
});

let started = false;
let queuedMenuAction = null;
function runMenuAction(name) {
  if (!started) { queuedMenuAction = name; return; }
  if (paletteOpen) closePalette();
  else if (name === 'palette') { openPalette(); return; }
  if (name === 'palette') return;
  closeModal();
  if (name.startsWith('tab:')) switchTab(name.slice(4));
  else if (actions[name]) actions[name]();
}
bridge.onMenu(runMenuAction);

// --- Start ---------------------------------------------------------
(async function start() {
  let loaded;
  try {
    loaded = await bridge.loadState();
  } catch (err) {
    // Starting empty here would later overwrite data that may be fine.
    document.querySelector('.content-inner').innerHTML = `
      <section class="panel"><p class="empty">Your data could not be opened, so nothing was changed.<br>${esc(err.message)}<br>
      Close the app, check the data folder and try again.</p></section>`;
    return;
  }

  appState = migrateState(loaded.state) || emptyState();
  recordCapitalHistory(appState);
  applyTheme(appState.settings.theme);
  playEnter = true;
  switchTab('dash');
  started = true;

  // Saves an upgraded file without marking it as a new edit, so an old
  // device never wins over fresher data in the Gist.
  bridge.saveState(appState).catch((err) => showToast('Your data could not be saved: ' + err.message, 'error'));
  if (loaded.recovered) {
    showToast(loaded.recovered.from
      ? `The data file was damaged. Restored from ${loaded.recovered.from}, the damaged file was kept.`
      : 'The data was damaged and there was no backup. The damaged copy was kept.', 'error');
  }
  setInterval(updateClock, 1000);
  let day = todayISO();
  setInterval(() => {
    if (day === todayISO() || userIsBusy()) return;
    day = todayISO();
    renderCurrentTab();
  }, 60000);
  initSync(await bridge.loadSync().catch(() => ({})));
  if (queuedMenuAction) runMenuAction(queuedMenuAction);
})();
