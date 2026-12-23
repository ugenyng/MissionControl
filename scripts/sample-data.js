// Made-up data for the screenshots and the app test. Dates are relative
// to today, so the pictures always look current.

const { shiftDays } = require('../src/dates.js');
const { emptyState } = require('../src/state.js');

function sampleState(now = new Date()) {
  const state = emptyState();
  const day = (n) => shiftDays(n, now);
  const inThisMonth = (daysAgo) => (day(-daysAgo).slice(0, 7) === day(0).slice(0, 7) ? day(-daysAgo) : day(0));
  const task = (id, text, extra) => ({
    id, text, notes: '', category: 'routine', status: 'todo', priority: 'medium',
    due: null, isFocus: false, tags: ['#inbox'], createdISO: day(-3), ...extra,
  });

  state.tasks = [
    task('t-1', 'Ship batch-queue budget alerts', { category: 'ops', priority: 'high', due: day(0), isFocus: true, status: 'in_progress', tags: ['#product'], notes: 'Email at 80%, hard stop at 100%' }),
    task('t-2', 'Write a case study: cutting GPU idle cost', { category: 'content', due: day(1), isFocus: true, tags: ['#blog'] }),
    task('t-3', 'Rotate the API keys on the staging server', { category: 'ops', priority: 'high', due: day(-1), tags: ['#server'] }),
    task('t-4', 'Rebalance the index fund', { category: 'trading', due: day(4), tags: ['#finance'] }),
    task('t-5', 'Book a dentist appointment', { due: day(6), priority: 'low', tags: ['#life'] }),
    task('t-6', 'Record a two-minute product demo', { category: 'content', status: 'in_progress', due: day(2), tags: ['#video'] }),
    task('t-7', 'Compare three VPS providers', { category: 'trading', tags: ['#research'] }),
    task('t-8', 'Send the invoice for the design sprint', { status: 'done', isFocus: true, due: day(0), tags: ['#finance'] }),
    task('t-9', 'Move nightly backups to the new disk', { category: 'ops', status: 'done', due: day(-1), tags: ['#server'] }),
  ];

  state.capital = {
    totalCapital: 24800, freeLiquidity: 10300, startOfMonthCapital: 24150,
    history: [21900, 22150, 22080, 22600, 22950, 22870, 23300, 23540, 23480, 23900, 24150, 24090, 24420, 24800]
      .map((total, i, all) => ({ date: day(i - all.length + 1), total })),
    workingPositions: [
      { id: 'wp-1', project: 'Index fund', platform: 'Broker', deposit: 10000, apy: 7, status: 'active', notes: 'Monthly top-up' },
      { id: 'wp-2', project: 'Savings account', platform: 'Bank', deposit: 4500, apy: 3.5, status: 'locked', notes: '' },
    ],
    expenses: [
      ['GPU compute', 120, 'Infrastructure', 'Card'], ['LLM API', 85, 'AI tools', 'Card'],
      ['Design software', 55, 'Software', 'Card'], ['VPS', 24, 'Infrastructure', 'Bank'],
    ].map(([item, amount, category, account], i) => ({ id: 'exp-' + i, item, amount, category, account, date: inThisMonth(i * 4) })),
  };

  const caseStudy = 'Our GPUs were idle 61% of the time, and we paid for every minute of it.\n\n'
    + 'The fix was not a bigger cluster. We put small jobs into a shared queue, set a budget per team and let idle machines shut down after ten minutes.\n\n'
    + 'Three weeks later the bill was down by a third, and nobody had to wait longer than before.';
  const post = (id, title, column, text = '') => ({ id, title, column, text, tags: [], channel: '@example', links: '', xThread: '' });
  state.content = {
    posts: [
      { ...post('post-1', 'Cutting GPU idle cost', 'draft', caseStudy), links: 'https://example.com/gpu-costs' },
      post('post-2', 'What a budget alert should say', 'idea'),
      post('post-3', 'Five prompts I use every day', 'idea', 'A short list, with the reason behind each one.'),
      post('post-4', 'Release notes people read', 'tg_published', 'Start with what changed for the reader.'),
      post('post-5', 'Why small tools win', 'x_adapted', 'A small tool does one thing and gets out of the way.'),
    ],
    brandChecklist: [
      ['Update the portfolio cover', true], ['Pin the best post', true], ['Write a one-line bio', true],
      ['Add contact links', false], ['Ask two clients for a quote', false],
    ].map(([text, completed], i) => ({ id: 'br-' + i, text, completed })),
  };

  const finished = [
    'Send the invoice for the design sprint', 'Move nightly backups to the new disk', 'Fix the broken signup email',
    'Review the pricing page', 'Update dependencies', 'Plan the next sprint', 'Clean up old branches',
  ];
  let n = 0;
  for (let back = 0; back < 80; back++) {
    // A fixed pattern that looks like real weeks: busy, quiet, weekends off.
    const date = new Date(day(-back) + 'T12:00:00');
    const perDay = [0, 6].includes(date.getDay()) ? 0 : [2, 4, 1, 0, 6, 3, 8, 2, 5][back % 9];
    for (let i = 0; i < perDay; i++) {
      const linked = { 0: 't-8', 1: 't-9' }[n];
      state.completedLog.push({
        id: 'log-' + n, taskId: linked || 'old-' + n, text: finished[n % finished.length],
        category: ['routine', 'ops', 'content', 'trading'][n % 4],
        completedISO: day(-back), completedAt: date.getTime() - i * 40 * 60000,
      });
      n++;
    }
  }
  state.updatedAt = now.getTime();
  return state;
}

module.exports = { sampleState };
