// Dates and quick input. No DOM access: the tests load this file in Node.
// `now` is a parameter everywhere so the tests can pin the day.

const LOCALE = 'en-US';

function toISODate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function todayISO(now = new Date()) { return toISODate(now); }

function shiftDays(n, now = new Date()) {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0); // noon keeps clear of daylight saving jumps
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

// Builds an ISO date and rejects days that do not exist, such as 31.02.
function makeISO(year, month, day) {
  const d = new Date(year, month - 1, day, 12);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return toISODate(d);
}
function isISODate(v) {
  const m = typeof v === 'string' && v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return !!m && makeISO(+m[1], +m[2], +m[3]) === v;
}

function daysUntil(iso, now = new Date()) {
  if (!isISODate(iso)) return null;
  return Math.round((new Date(iso + 'T00:00:00') - new Date(todayISO(now) + 'T00:00:00')) / 86400000);
}
function dueLabel(iso, now = new Date()) {
  const d = daysUntil(iso, now);
  if (d === null) return 'No date';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 0) return `${-d} ${-d === 1 ? 'day' : 'days'} overdue`;
  if (d <= 7) return `In ${d} days`;
  return shortDate(iso, now);
}
function shortDate(iso, now = new Date()) {
  const date = new Date(iso + 'T00:00:00');
  const options = { day: 'numeric', month: 'short' };
  if (date.getFullYear() !== now.getFullYear()) options.year = 'numeric';
  return date.toLocaleDateString(LOCALE, options);
}
function dueClass(iso, status, now = new Date()) {
  if (status === 'done') return '';
  const d = daysUntil(iso, now);
  if (d === null || d > 0) return '';
  return d < 0 ? 'is-overdue' : 'is-today';
}

// --- Quick input ---------------------------------------------------
// "Send the invoice #finance friday !high" becomes a task with a tag,
// a due date and a priority. Russian keywords work as well.

const TAG_RE = /(?<!\S)#(?=[\p{L}\d_-]*\p{L})[\p{L}\d_-]+/gu;
const DAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const RU_DAY_INDEX = { вс: 0, пн: 1, вт: 2, ср: 3, чт: 4, пт: 5, сб: 6 };
const MONTH_INDEX = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const DAY_NAMES = 'mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?';
const MONTH_NAMES = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

// Matches whole words only. \b knows ASCII letters alone, hence the
// lookarounds. A leading "by" or "on" goes away together with the date.
function word(body, flags = 'iu') {
  return new RegExp(`(?<![\\p{L}\\d'’$€£.:/#-])(?:(?:by|on|due|until|до|к|на|во?)\\s+)?(?:${body})(?![\\p{L}\\d'’])`, flags);
}

function parseTags(raw) {
  return [...new Set(String(raw).match(TAG_RE) || [])];
}

function parsePriority(raw) {
  const m = raw.match(/(?<!\S)!(high|medium|med|low|высок\p{L}*|сред\p{L}*|низк\p{L}*)(?![\p{L}\d])/iu);
  if (!m) return { priority: 'medium', rest: raw };
  const v = m[1].toLowerCase();
  const priority = /^(high|высок)/.test(v) ? 'high' : /^(low|низк)/.test(v) ? 'low' : 'medium';
  return { priority, rest: raw.replace(m[0], ' ') };
}

function parseDue(raw, now = new Date()) {
  const text = raw.replace(/\s+/g, ' ').trim();
  const today = todayISO(now);
  const weekday = now.getDay();
  const nextWeekday = (target) => shiftDays(((target - weekday + 7) % 7) || 7, now);
  // Weeks start on Monday, so "next fri" is the Friday after this Sunday.
  const inNextWeek = (target) => shiftDays(7 - ((weekday + 6) % 7) + ((target + 6) % 7), now);
  // Without a year the closest future date is meant.
  const dayMonth = (day, month, year) => {
    if (year) return makeISO(+year < 100 ? 2000 + +year : +year, month, day);
    const iso = makeISO(now.getFullYear(), month, day);
    if (iso && iso >= today) return iso;
    return makeISO(now.getFullYear() + 1, month, day);
  };
  const month = (name) => MONTH_INDEX[name.slice(0, 3).toLowerCase()];
  const day = (name) => DAY_INDEX[name.slice(0, 3).toLowerCase()];

  const rules = [
    [word('(\\d{4})-(\\d{2})-(\\d{2})'), (m) => makeISO(+m[1], +m[2], +m[3])],
    [word('(\\d{1,2})\\.(0[1-9]|1[0-2])(?:\\.(\\d{4}|\\d{2}))?(?!\\.?\\d|%)'), (m) => dayMonth(+m[1], +m[2], m[3])],
    [word(`(${MONTH_NAMES})\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?`), (m) => dayMonth(+m[2], month(m[1]), m[3])],
    [word(`(\\d{1,2})(?:st|nd|rd|th)? (${MONTH_NAMES})(?:,? (\\d{4}))?`), (m) => dayMonth(+m[1], month(m[2]), m[3])],
    [word('\\+(\\d{1,3}) ?(?:days?|d|дн|д)'), (m) => shiftDays(+m[1], now)],
    [word('\\+(\\d{1,2}) ?(?:weeks?|w|нед)'), (m) => shiftDays(+m[1] * 7, now)],
    [word('in (\\d{1,3}) days?'), (m) => shiftDays(+m[1], now)],
    [word('in (\\d{1,2}) weeks?'), (m) => shiftDays(+m[1] * 7, now)],
    [word('in a week'), () => shiftDays(7, now)],
    [word('(?:the )?day after tomorrow|послезавтра'), () => shiftDays(2, now)],
    [word('tomorrow|tmrw?|завтра'), () => shiftDays(1, now)],
    [word('today|tonight|сегодня|вечером|утром'), () => today],
    [word('next week'), () => inNextWeek(1)],
    [word(`next (${DAY_NAMES})`), (m) => inNextWeek(day(m[1]))],
    // A bare day name counts at the end of the line or after "on", "by"
    // or "this", so "Black Friday campaign" keeps its Friday.
    [new RegExp(`(?<![\\p{L}\\d'’-])(?:by|on|due|until|this) (${DAY_NAMES})(?![\\p{L}\\d'’])`, 'iu'), (m) => nextWeekday(day(m[1]))],
    [new RegExp(`(?<=^|\\s)(${DAY_NAMES})$`, 'iu'), (m) => nextWeekday(day(m[1]))],
    [word('(пн|вт|ср|чт|пт|сб|вс)'), (m) => nextWeekday(RU_DAY_INDEX[m[1].toLowerCase()])],
  ];

  for (const [re, toDate] of rules) {
    const m = text.match(re);
    const due = m && toDate(m);
    if (due) return { due, rest: text.replace(m[0], ' ') };
  }
  return { due: null, rest: text };
}

function detectCategory(tagList) {
  const has = (re) => tagList.some((t) => re.test(t.slice(1).toLowerCase()));
  if (has(/^(finances?|money|budget|invest(ing|ment|ments)?|crypto|trad(e|es|ing)|swaps?|defi|perps)$|^(крипт|торгов|свап|финанс)/)) return 'trading';
  if (has(/^(ops|server|servers|code|dev|vps|nodes?|proxy|deploy)$|^(сервер|код|нод|прокси)/)) return 'ops';
  if (has(/^(content|posts?|writing|blog|tg|telegram|x|twitter|video)$|^(контент|пост|видео)/)) return 'content';
  return 'routine';
}

function parseQuickInput(input, now = new Date()) {
  const raw = String(input).trim();
  const tagList = parseTags(raw);
  const prio = parsePriority(raw.replace(TAG_RE, ' '));
  const { due, rest } = parseDue(prio.rest, now);
  const text = rest.replace(/\s+/g, ' ').trim();
  return {
    text: text || raw,
    tags: tagList,
    category: detectCategory(tagList),
    priority: prio.priority,
    due,
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    LOCALE, toISODate, todayISO, shiftDays, makeISO, isISODate, daysUntil, dueLabel, shortDate, dueClass,
    parseTags, parsePriority, parseDue, detectCategory, parseQuickInput,
  };
}
