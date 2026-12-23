const test = require('node:test');
const assert = require('node:assert/strict');
const { parseQuickInput, parseDue, dueLabel, dueClass, isISODate, shiftDays } = require('../src/dates.js');

const NOW = new Date(2026, 7, 19, 15, 0); // Wednesday
const due = (text) => parseQuickInput(text, NOW).due;

test('splits text, tags, date and priority', () => {
  assert.deepEqual(parseQuickInput('ship the release #product tomorrow !high', NOW), {
    text: 'ship the release', tags: ['#product'], category: 'routine', priority: 'high', due: '2026-08-20',
  });
});

test('understands English dates', () => {
  const cases = {
    'a today': '2026-08-19', 'a tonight': '2026-08-19', 'a tomorrow': '2026-08-20', 'a day after tomorrow': '2026-08-21',
    'a fri': '2026-08-21', 'a by friday': '2026-08-21', 'a wed': '2026-08-26', 'a next mon': '2026-08-24', 'a next fri': '2026-08-28',
    'a next week': '2026-08-24', 'a +3d': '2026-08-22', 'a +2w': '2026-09-02', 'a in 5 days': '2026-08-24', 'a in a week': '2026-08-26',
    'a 25.08': '2026-08-25', 'a 01.02': '2027-02-01', 'a Aug 25': '2026-08-25', 'a 25th august': '2026-08-25',
    'a Jan 5, 2028': '2028-01-05', 'a 2026-12-31': '2026-12-31',
  };
  for (const [text, expected] of Object.entries(cases)) {
    const parsed = parseQuickInput(text, NOW);
    assert.equal(parsed.due, expected, text);
    assert.equal(parsed.text, 'a', text);
  }
});

test('still understands Russian words', () => {
  assert.deepEqual(parseQuickInput('купить билеты завтра !высокий #дом', NOW), {
    text: 'купить билеты', tags: ['#дом'], category: 'routine', priority: 'high', due: '2026-08-20',
  });
  assert.equal(due('созвон в пт'), '2026-08-21');
  assert.equal(due('отчёт послезавтра'), '2026-08-21');
});

test('leaves ordinary text alone', () => {
  for (const text of [
    'plan the Black Friday campaign', 'pay $25.08 for hosting', 'update to version 1.12.3', 'read chapter 4',
    'ask May about the logo', "review today's numbers", 'call sun-care supplier', 'raise it by 12.05%', 'open issue #42',
  ]) {
    const parsed = parseQuickInput(text, NOW);
    assert.equal(parsed.due, null, text);
    assert.equal(parsed.text, text, text);
    assert.deepEqual(parsed.tags, [], text);
  }
});

test('rejects dates that do not exist', () => {
  assert.equal(due('a 31.02'), null);
  assert.equal(isISODate('2026-02-30'), false);
  assert.equal(parseDue('a 29.02', NOW).due, null, '2027 is not a leap year');
});

test('never loses a task that holds only keywords', () => {
  const parsed = parseQuickInput('tomorrow', NOW);
  assert.equal(parsed.text, 'tomorrow');
  assert.equal(parsed.due, '2026-08-20');
});

test('priority and category', () => {
  assert.equal(parseQuickInput('a !low', NOW).priority, 'low');
  assert.equal(parseQuickInput('a !med', NOW).priority, 'medium');
  assert.equal(parseQuickInput('a', NOW).priority, 'medium');
  assert.equal(parseQuickInput('wow !highlight', NOW).priority, 'medium');
  assert.equal(parseQuickInput('a #server', NOW).category, 'ops');
  assert.equal(parseQuickInput('a #finance', NOW).category, 'trading');
  assert.equal(parseQuickInput('a #blog', NOW).category, 'content');
});

test('labels for due dates', () => {
  assert.equal(dueLabel('2026-08-19', NOW), 'Today');
  assert.equal(dueLabel('2026-08-18', NOW), '1 day overdue');
  assert.equal(dueLabel('2026-08-22', NOW), 'In 3 days');
  assert.equal(dueLabel('2026-10-01', NOW), 'Oct 1');
  assert.equal(dueLabel('2027-10-01', NOW), 'Oct 1, 2027');
  assert.equal(dueLabel(null, NOW), 'No date');
  assert.equal(dueClass('2026-08-18', 'todo', NOW), 'is-overdue');
  assert.equal(dueClass('2026-08-18', 'done', NOW), '');
});

test('adding days survives month ends and clock changes', () => {
  assert.equal(shiftDays(1, new Date(2026, 11, 31, 23, 59)), '2027-01-01');
  assert.equal(shiftDays(1, new Date(2026, 2, 28, 0, 30)), '2026-03-29');
  assert.equal(shiftDays(-1, new Date(2026, 2, 1)), '2026-02-28');
});
