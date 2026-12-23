const test = require('node:test');
const assert = require('node:assert/strict');
const { migrateState, emptyState, isEmptyState, takeSyncSettings, recordCapitalHistory, setTaskStatus, SCHEMA_VERSION, MAX_HISTORY } = require('../src/state.js');
const { sampleState } = require('../scripts/sample-data.js');

const NOW = new Date(2026, 7, 19, 15, 0);

test('upgrades data of the Russian versions', () => {
  const old = {
    schemaVersion: 5,
    tasks: [
      { id: 't1', text: 'A', status: 'todo', dueDate: 'завтра', priority: 'high', category: 'ops', tags: ['#a'] },
      { id: 't1', text: 'B', status: 'done', due: '2026-08-01' },
      null, 'junk',
    ],
    capital: { totalCapital: '1000', expenses: [{ id: 'e', item: 'VPS', amount: '24', date: '2026-08-01', category: 'Аренда серверов' }] },
    content: { posts: [{ id: 'p', title: 'T', column: 'nowhere' }] },
    otherSection: { rows: [{ id: 's' }] },
    settings: { theme: 'ember', sync: { token: 'secret', gistId: 'g' } },
    updatedAt: 77,
  };
  const before = JSON.stringify(old);
  const s = migrateState(old, NOW);
  assert.equal(JSON.stringify(old), before, 'the input is not changed');
  assert.equal(s.schemaVersion, SCHEMA_VERSION);
  assert.equal(s.updatedAt, 77, 'an upgrade is not an edit');
  assert.equal(s.tasks.length, 2);
  assert.equal(s.tasks[0].due, '2026-08-20');
  assert.notEqual(s.tasks[0].id, s.tasks[1].id);
  assert.equal(s.capital.totalCapital, 1000);
  assert.equal(s.capital.expenses[0].category, 'Infrastructure');
  assert.equal(s.capital.expenses[0].amount, 24);
  assert.equal(s.content.posts[0].column, 'idea');
  assert.deepEqual(s.otherSection, { rows: [{ id: 's' }] }, 'data of an unknown section is kept');
  assert.equal(s.completedLog.length, 1, 'an old finished task gets a log entry');
  assert.ok(!JSON.stringify(s).includes('secret'));
});

test('an upgrade can run twice without changes', () => {
  const once = migrateState(sampleState(NOW), NOW);
  assert.deepEqual(migrateState(once, NOW), once);
  assert.deepEqual(once.tasks, sampleState(NOW).tasks, 'current data stays as it is');
});

test('refuses files that are something else', () => {
  for (const junk of [null, 5, 'x', [], {}, { name: 'package' }]) assert.equal(migrateState(junk), null);
});

test('repairs wrong types instead of crashing', () => {
  const s = migrateState({ tasks: {}, capital: null, content: 'x', completedLog: 3, settings: [] });
  assert.deepEqual({ ...s, updatedAt: 0 }, emptyState());
});

test('knows when there is nothing to lose', () => {
  assert.equal(isEmptyState(emptyState()), true);
  assert.equal(isEmptyState(sampleState()), false);
  assert.equal(isEmptyState({ tasks: [], otherSection: { rows: [{}] } }), false);
});

test('takes the token out of old settings', () => {
  const s = { settings: { theme: 'dark', sync: { token: 't', gistId: 'g', deviceName: 'Mac' } } };
  assert.deepEqual(takeSyncSettings(s), { token: 't', gistId: 'g', deviceName: 'Mac' });
  assert.deepEqual(s, { settings: { theme: 'dark' } });
  assert.equal(takeSyncSettings(s), null);
});

test('one balance snapshot per day, sixty days at most', () => {
  const s = emptyState();
  for (let d = 1; d <= 80; d++) {
    s.capital.totalCapital = d;
    recordCapitalHistory(s, new Date(2026, 0, d));
    recordCapitalHistory(s, new Date(2026, 0, d, 20));
  }
  assert.equal(s.capital.history.length, MAX_HISTORY);
  assert.equal(s.capital.history.at(-1).total, 80);
});

test('the done log follows the task', () => {
  const s = emptyState();
  const t = { id: 't', text: 'A', category: 'ops', status: 'todo' };
  s.tasks.push(t);
  setTaskStatus(s, t, 'done', NOW);
  setTaskStatus(s, t, 'done', NOW);
  assert.equal(s.completedLog.length, 1);
  assert.equal(s.completedLog[0].completedISO, '2026-08-19');
  setTaskStatus(s, t, 'todo', NOW);
  assert.equal(s.completedLog.length, 0);
});
