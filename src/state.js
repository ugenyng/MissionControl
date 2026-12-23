// The shape of the saved data and the upgrade from older versions.
// No DOM access: the main process and the tests load this file in Node.

const SCHEMA_VERSION = 6;

const stateDates = typeof module === 'object'
  ? require('./dates.js')
  : { isISODate, todayISO, shiftDays, toISODate };

const PRIORITIES = { high: { label: 'High' }, medium: { label: 'Medium' }, low: { label: 'Low' } };
const TASK_STATUSES = ['todo', 'in_progress', 'done'];
const CATEGORIES = {
  routine: { label: 'Life', long: 'Life & tools' },
  ops: { label: 'Ops', long: 'Ops & code' },
  trading: { label: 'Research', long: 'Research & finance' },
  content: { label: 'Content', long: 'Content' },
};
const EXPENSE_CATEGORIES = ['Infrastructure', 'AI tools', 'Software', 'Team', 'Fees', 'Analytics', 'Personal', 'Other'];
const POST_COLUMNS = ['idea', 'draft', 'tg_published', 'x_adapted', 'archived'];

const MAX_LOG = 1000;
const MAX_HISTORY = 60;

// Versions before 6.0 were in Russian and stored some labels as data.
const LEGACY_EXPENSE_CATEGORIES = {
  'Зарплаты и команда': 'Team',
  'Аренда серверов': 'Infrastructure',
  'Прокси и софт': 'Software',
  'Фарм объёма и газ': 'Fees',
  'Инфраструктура и почты': 'Infrastructure',
  'Аналитика': 'Analytics',
  'Быт и личное': 'Personal',
  'Прочее': 'Other',
};
const LEGACY_DUE = { 'сегодня': 0, 'завтра': 1, 'вечер': 0, 'утро': 0 };

// A new install starts empty.
function emptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    tasks: [],
    capital: {
      totalCapital: 0,
      freeLiquidity: 0,
      startOfMonthCapital: 0,
      history: [],
      workingPositions: [],
      expenses: [],
    },
    content: { posts: [], brandChecklist: [] },
    completedLog: [],
    settings: { theme: 'dark', customThemes: [] },
    updatedAt: 0,
  };
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const asText = (v, fallback = '') => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : fallback);
const asNumber = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Keeps only real rows and gives every row its own id.
function rows(list, prefix) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter(isObject).map((row) => {
    let id = asText(row.id);
    if (!id || seen.has(id)) id = newId(prefix);
    seen.add(id);
    return { ...row, id };
  });
}

function looksLikeState(v) {
  return isObject(v) && ['tasks', 'capital', 'content'].some((key) => key in v);
}

// Old versions kept the token and other device settings inside the state.
// Removes them and returns what was there, or null.
function takeSyncSettings(state) {
  const sync = isObject(state) && isObject(state.settings) ? state.settings.sync : null;
  if (isObject(state) && isObject(state.settings)) delete state.settings.sync;
  if (!isObject(sync) || !(sync.token || sync.gistId)) return null;
  return {
    token: asText(sync.token),
    gistId: asText(sync.gistId),
    deviceName: asText(sync.deviceName),
  };
}

// Turns any older or damaged state into the current shape. Returns null
// when the input is not Mission Control data. Unknown keys are kept, so
// data of a section that this version does not have survives the upgrade.
function migrateState(input, now = new Date()) {
  if (!looksLikeState(input)) return null;
  const { isISODate, todayISO, shiftDays, toISODate } = stateDates;
  const state = JSON.parse(JSON.stringify(input));
  const today = todayISO(now);
  const blank = emptyState();
  takeSyncSettings(state);

  state.tasks = rows(state.tasks, 't').map((t) => {
    const task = {
      ...t,
      text: asText(t.text),
      notes: asText(t.notes),
      category: CATEGORIES[t.category] ? t.category : 'routine',
      status: TASK_STATUSES.includes(t.status) ? t.status : 'todo',
      priority: PRIORITIES[t.priority] ? t.priority : 'medium',
      isFocus: !!t.isFocus,
      tags: (Array.isArray(t.tags) ? t.tags : [t.tags]).map((tag) => asText(tag)).filter(Boolean),
      createdISO: isISODate(t.createdISO) ? t.createdISO : today,
    };
    if (t.due === null) task.due = null;
    else if (!isISODate(t.due)) {
      const raw = asText(t.dueDate || t.due).toLowerCase().trim();
      const legacy = Object.keys(LEGACY_DUE).find((key) => raw.includes(key));
      task.due = isISODate(raw) ? raw : legacy ? shiftDays(LEGACY_DUE[legacy], now) : null;
    }
    delete task.dueDate;
    delete task.createdAt;
    return task;
  });

  const capital = isObject(state.capital) ? state.capital : {};
  state.capital = {
    ...blank.capital,
    ...capital,
    totalCapital: asNumber(capital.totalCapital),
    freeLiquidity: asNumber(capital.freeLiquidity),
    startOfMonthCapital: asNumber(capital.startOfMonthCapital),
    history: (Array.isArray(capital.history) ? capital.history : [])
      .filter((h) => isObject(h) && isISODate(h.date))
      .map((h) => ({ date: h.date, total: asNumber(h.total) }))
      .slice(-MAX_HISTORY),
    workingPositions: rows(capital.workingPositions, 'wp').map((p) => ({
      ...p,
      project: asText(p.project),
      platform: asText(p.platform),
      notes: asText(p.notes),
      deposit: asNumber(p.deposit),
      apy: asNumber(p.apy),
      status: p.status === 'locked' ? 'locked' : 'active',
    })),
    expenses: rows(capital.expenses, 'exp').map((e) => ({
      ...e,
      item: asText(e.item),
      account: asText(e.account),
      amount: asNumber(e.amount),
      date: isISODate(e.date) ? e.date : today,
      category: LEGACY_EXPENSE_CATEGORIES[e.category] || asText(e.category) || 'Other',
    })),
  };

  const content = isObject(state.content) ? state.content : {};
  state.content = {
    ...content,
    posts: rows(content.posts, 'post').map((p) => ({
      ...p,
      title: asText(p.title),
      text: asText(p.text),
      xThread: asText(p.xThread),
      links: asText(p.links),
      channel: asText(p.channel),
      tags: (Array.isArray(p.tags) ? p.tags : []).map((tag) => asText(tag)).filter(Boolean),
      column: POST_COLUMNS.includes(p.column) ? p.column : 'idea',
    })),
    brandChecklist: rows(content.brandChecklist, 'br').map((b) => ({
      ...b, text: asText(b.text), completed: !!b.completed,
    })),
  };

  // The journal of finished tasks feeds the activity charts.
  state.completedLog = rows(state.completedLog, 'log').map((e) => {
    const at = asNumber(e.completedAt);
    const iso = isISODate(e.completedISO) ? e.completedISO : at ? toISODate(new Date(at)) : today;
    return {
      ...e,
      taskId: asText(e.taskId),
      text: asText(e.text),
      category: CATEGORIES[e.category] ? e.category : 'routine',
      completedISO: iso,
      completedAt: at || new Date(iso + 'T12:00:00').getTime(),
    };
  });
  // Tasks finished before the journal existed get one entry.
  const logged = new Set(state.completedLog.map((e) => e.taskId));
  for (const t of state.tasks) {
    if (t.status !== 'done' || logged.has(t.id)) continue;
    state.completedLog.push({
      id: newId('log'), taskId: t.id, text: t.text, category: t.category,
      completedISO: today, completedAt: now.getTime(),
    });
  }
  state.completedLog = state.completedLog.sort((a, b) => b.completedAt - a.completedAt).slice(0, MAX_LOG);

  const settings = isObject(state.settings) ? state.settings : {};
  state.settings = {
    ...settings,
    theme: asText(settings.theme) || 'dark',
    customThemes: (Array.isArray(settings.customThemes) ? settings.customThemes : []).filter(isObject),
  };
  state.updatedAt = asNumber(state.updatedAt);
  state.schemaVersion = Math.max(SCHEMA_VERSION, asNumber(state.schemaVersion));
  return state;
}

function isEmptyState(state) {
  const s = migrateState(state);
  if (!s) return true;
  const c = s.capital;
  const known = Object.keys(emptyState());
  const other = Object.keys(s).filter((key) => !known.includes(key))
    .flatMap((key) => (isObject(s[key]) ? Object.values(s[key]) : [s[key]]));
  return ![
    s.tasks, s.completedLog, c.workingPositions, c.expenses, s.content.posts, s.content.brandChecklist, ...other,
  ].some((list) => Array.isArray(list) && list.length) && !c.totalCapital && !c.freeLiquidity;
}

// One balance snapshot per day draws the line on the overview.
function recordCapitalHistory(state, now = new Date()) {
  const history = state.capital.history;
  const today = stateDates.todayISO(now);
  const total = asNumber(state.capital.totalCapital);
  const last = history[history.length - 1];
  if (last && last.date === today) last.total = total;
  else history.push({ date: today, total });
  while (history.length > MAX_HISTORY) history.shift();
}

// Puts a task into the given status and keeps the journal in step:
// one entry per finished task, newest first, gone when it is reopened.
function setTaskStatus(state, task, status, now = new Date()) {
  if (task.status === status) return;
  task.status = status;
  state.completedLog = state.completedLog.filter((e) => e.taskId !== task.id);
  if (status !== 'done') return;
  state.completedLog.unshift({
    id: newId('log'), taskId: task.id, text: task.text, category: task.category,
    completedISO: stateDates.todayISO(now), completedAt: now.getTime(),
  });
  if (state.completedLog.length > MAX_LOG) state.completedLog.length = MAX_LOG;
}

if (typeof module === 'object') {
  module.exports = {
    SCHEMA_VERSION, PRIORITIES, TASK_STATUSES, CATEGORIES, EXPENSE_CATEGORIES, POST_COLUMNS, MAX_LOG, MAX_HISTORY,
    emptyState, newId, looksLikeState, takeSyncSettings, migrateState, isEmptyState, recordCapitalHistory, setTaskStatus,
  };
}
