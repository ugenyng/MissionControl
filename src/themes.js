// Themes: five built in, plus custom ones pasted as JSON.
// A theme is { id, name, base: 'dark' | 'light', vars: { '--token': value } }.

const BUILTIN_THEMES = [
  { id: 'dark', name: 'Deep space', base: 'dark', vars: null },
  { id: 'light', name: 'Daylight', base: 'light', vars: null },
  {
    id: 'midnight', name: 'Midnight', base: 'dark',
    vars: {
      '--bg-0': '#04060f', '--bg-1': '#080c1a',
      '--glass': 'rgba(120, 150, 230, 0.06)', '--glass-strong': 'rgba(120, 150, 230, 0.1)',
      '--glass-sunk': 'rgba(4, 7, 16, 0.6)', '--sidebar-tint': 'rgba(9, 13, 26, 0.6)',
      '--line': 'rgba(120, 150, 230, 0.15)', '--line-strong': 'rgba(120, 150, 230, 0.26)',
      '--ink': '#e8edfb', '--ink-2': '#9aa6cc', '--ink-3': '#7884ab',
      '--grad-a': '#6366f1', '--grad-b': '#3b82f6', '--grad-c': '#06b6d4',
      '--accent': '#60a5fa', '--accent-hover': '#7db4fb',
      '--accent-soft': 'rgba(96, 165, 250, 0.13)', '--accent-line': 'rgba(96, 165, 250, 0.4)',
    },
  },
  {
    id: 'ember', name: 'Ember', base: 'dark',
    vars: {
      '--bg-0': '#0d0705', '--bg-1': '#140b07',
      '--glass': 'rgba(230, 160, 120, 0.06)', '--glass-strong': 'rgba(230, 160, 120, 0.1)',
      '--glass-sunk': 'rgba(16, 8, 4, 0.6)', '--sidebar-tint': 'rgba(22, 12, 7, 0.6)',
      '--line': 'rgba(230, 160, 120, 0.15)', '--line-strong': 'rgba(230, 160, 120, 0.27)',
      '--ink': '#fbf0e6', '--ink-2': '#d0b3a0', '--ink-3': '#a3856f',
      '--grad-a': '#f97316', '--grad-b': '#f43f5e', '--grad-c': '#fbbf24',
      '--accent': '#fb923c', '--accent-hover': '#fda75c',
      '--accent-soft': 'rgba(251, 146, 60, 0.13)', '--accent-line': 'rgba(251, 146, 60, 0.4)',
    },
  },
  {
    id: 'matrix', name: 'Matrix', base: 'dark',
    vars: {
      '--bg-0': '#020a05', '--bg-1': '#04120a',
      '--glass': 'rgba(80, 220, 140, 0.06)', '--glass-strong': 'rgba(80, 220, 140, 0.1)',
      '--glass-sunk': 'rgba(2, 12, 6, 0.6)', '--sidebar-tint': 'rgba(4, 18, 9, 0.6)',
      '--line': 'rgba(80, 220, 140, 0.16)', '--line-strong': 'rgba(80, 220, 140, 0.28)',
      '--ink': '#e4fcec', '--ink-2': '#9ccdb0', '--ink-3': '#6b9680',
      '--grad-a': '#10b981', '--grad-b': '#34d399', '--grad-c': '#a3e635',
      '--accent': '#4ade80', '--accent-hover': '#6ce896',
      '--accent-soft': 'rgba(74, 222, 128, 0.13)', '--accent-line': 'rgba(74, 222, 128, 0.42)',
    },
  },
];

const THEME_JSON_EXAMPLE = `{
  "name": "My theme",
  "base": "dark",
  "vars": {
    "--bg-0": "#0a0f1e",
    "--bg-1": "#0f1526",
    "--ink": "#eef2fa",
    "--grad-a": "#818cf8",
    "--grad-b": "#38bdf8",
    "--grad-c": "#34d399",
    "--accent": "#38bdf8",
    "--accent-soft": "rgba(56,189,248,0.13)",
    "--accent-line": "rgba(56,189,248,0.4)"
  }
}`;

let appliedThemeVars = [];

// Themes also arrive through import and sync, so the values are checked
// when they are used, not only when they are added.
function isSafeThemeVar(name, value) {
  return /^--[\w-]+$/.test(name) && typeof value === 'string' && value.length < 300 && !/url\s*\(|image|[;{}<>"\\]/i.test(value);
}
function safeVars(theme) {
  return Object.entries(theme.vars || {}).filter(([name, value]) => isSafeThemeVar(name, value));
}

function allThemes() { return [...BUILTIN_THEMES, ...appState.settings.customThemes]; }
function getThemeById(id) { return allThemes().find((t) => t.id === id) || BUILTIN_THEMES[0]; }

function applyTheme(id) {
  const theme = getThemeById(id);
  const root = document.documentElement;
  root.dataset.theme = theme.base === 'light' ? 'light' : 'dark';
  appliedThemeVars.forEach((name) => root.style.removeProperty(name));
  appliedThemeVars = safeVars(theme).map(([name, value]) => {
    root.style.setProperty(name, value);
    return name;
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg-0').trim();
  appState.settings.theme = theme.id;
}

function chooseTheme(id) {
  applyTheme(id);
  saveState();
  showToast('Theme: ' + getThemeById(id).name);
}
function cycleTheme() {
  const all = allThemes();
  const index = all.findIndex((t) => t.id === appState.settings.theme);
  chooseTheme(all[(index + 1) % all.length].id);
}

function parseCustomTheme(raw) {
  let parsed;
  try { parsed = JSON.parse(raw); } catch (err) { return { error: 'This is not valid JSON: ' + err.message }; }
  if (!parsed || typeof parsed !== 'object') return { error: 'A theme must be a JSON object' };
  const name = String(parsed.name || '').trim();
  if (!name) return { error: 'Add a "name" field' };
  if (!parsed.vars || typeof parsed.vars !== 'object' || Array.isArray(parsed.vars)) {
    return { error: 'Add a "vars" object with CSS variables' };
  }
  const bad = Object.entries(parsed.vars).find(([key, value]) => !isSafeThemeVar(key, value));
  if (bad) return { error: `"${bad[0]}" must start with -- and hold a plain color or size` };
  const slug = name.toLowerCase().replace(/[^\p{L}\d]+/gu, '-').replace(/^-+|-+$/g, '');
  return {
    theme: { id: 'custom-' + (slug || Date.now()), name, base: parsed.base === 'light' ? 'light' : 'dark', vars: { ...parsed.vars } },
  };
}

function themeDots(theme) {
  const vars = Object.fromEntries(safeVars(theme));
  const light = theme.base === 'light';
  const dot = (color) => `<i style="background:${esc(color)}"></i>`;
  return `<span class="theme-dots" style="background:${esc(vars['--bg-0'] || (light ? '#eef0f6' : '#05070d'))}">
    ${dot(vars['--grad-a'] || '#818cf8')}${dot(vars['--grad-b'] || (light ? '#2563eb' : '#38bdf8'))}${dot(vars['--grad-c'] || '#34d399')}
  </span>`;
}

function openThemeModal() {
  const card = (t) => {
    const active = appState.settings.theme === t.id;
    return `
    <div class="theme-item">
      <button class="theme-card ${active ? 'is-active' : ''}" ${act('pick-theme', t.id)} aria-pressed="${active}">
        ${themeDots(t)}
        <span class="theme-name">${esc(t.name)}</span>
      </button>
      ${BUILTIN_THEMES.includes(t) ? '' : `<button class="theme-del" ${act('delete-theme', t.id)} aria-label="Delete theme ${esc(t.name)}">${icon('trash', 'icon-sm')}</button>`}
    </div>`;
  };
  openModal({
    title: 'Themes',
    body: `
      <div class="theme-grid">${allThemes().map(card).join('')}</div>
      ${field('theme-json', 'Your own theme: paste JSON and press "Add theme"', `
        <textarea id="theme-json" class="field mono-area" rows="10" spellcheck="false" placeholder="${esc(THEME_JSON_EXAMPLE)}"></textarea>`)}
      <p class="hint">Any CSS variable from the top of <span class="mono">styles.css</span> can be set in <span class="mono">vars</span>.
      <span class="mono">base</span> is "dark" or "light" and decides the contrast and status colors.</p>`,
    foot: `<button type="button" class="btn" ${act('close-modal')}>Close</button>
           <button type="button" class="btn" ${act('theme-example')}>Insert example</button>
           <button type="button" class="btn btn-primary" ${act('add-theme')}>${icon('plus', 'icon-sm')}Add theme</button>`,
  });
}

Object.assign(actions, {
  themes: openThemeModal,
  'pick-theme': (id) => { chooseTheme(id); openThemeModal(); },
  'theme-example': () => {
    const input = document.getElementById('theme-json');
    if (!input.value.trim()) input.value = THEME_JSON_EXAMPLE;
  },
  'add-theme': () => {
    const raw = fieldValue('theme-json');
    if (!raw) { showToast('Paste the theme JSON first', 'error'); return; }
    const { theme, error } = parseCustomTheme(raw);
    if (error) { showToast(error, 'error'); return; }
    const custom = appState.settings.customThemes;
    const index = custom.findIndex((t) => t.id === theme.id);
    if (index >= 0) custom[index] = theme;
    else custom.push(theme);
    chooseTheme(theme.id);
    openThemeModal();
  },
  'delete-theme': (id) => {
    appState.settings.customThemes = appState.settings.customThemes.filter((t) => t.id !== id);
    if (appState.settings.theme === id) applyTheme('dark');
    saveState();
    openThemeModal();
    showToast('Theme deleted');
  },
});
