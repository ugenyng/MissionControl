// Overview: the day at a glance.

const POST_COLUMN_LABELS = { idea: 'Idea', draft: 'Draft', tg_published: 'Published', x_adapted: 'For X', archived: 'Archive' };

function monthDelta() {
  const { totalCapital, startOfMonthCapital } = appState.capital;
  return startOfMonthCapital ? ((totalCapital - startOfMonthCapital) / startOfMonthCapital) * 100 : 0;
}
function freeShare() {
  const { totalCapital, freeLiquidity } = appState.capital;
  return totalCapital ? Math.round((freeLiquidity / totalCapital) * 100) : 0;
}
function balanceHistory() {
  return appState.capital.history.map((h) => h.total).filter((v) => v > 0);
}

function kpi({ iconName, label, value, foot, tone = '', muted = false, footClass = '', action = '', extra = '' }) {
  const tag = action ? 'button' : 'div';
  return `
    <${tag} class="kpi ${tone}" ${action}>
      <div class="kpi-label">${icon(iconName, 'icon-sm')}${esc(label)}</div>
      <div class="kpi-value ${muted ? 'is-muted' : ''}">${esc(value)}</div>
      <div class="kpi-foot ${footClass}">${esc(foot)}</div>
      ${extra}
    </${tag}>`;
}

function panelHead({ iconName, title, sub, right = '' }) {
  return `
    <div class="panel-head">
      ${iconName ? icon(iconName) : ''}
      <div><h2>${esc(title)}</h2><p>${esc(sub)}</p></div>
      <div class="spacer"></div>
      ${right}
    </div>`;
}

function renderOverview() {
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 5 ? 'Late shift' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const date = now.toLocaleDateString(LOCALE, { weekday: 'long', month: 'long', day: 'numeric' });

  const focus = focusSummary();
  const stats = taskStats();
  const cap = appState.capital;
  const change = trend(monthDelta(), 'this month');
  const history = balanceHistory();
  const upcoming = sortTasks(stats.open).slice(0, 5);
  const posts = appState.content.posts;
  const active = posts.filter((p) => p.column !== 'archived').length;
  const drafts = posts.filter((p) => p.column === 'idea' || p.column === 'draft').length;
  const log = appState.completedLog;
  const closedToday = log.filter((e) => e.completedISO === todayISO()).length;
  const more = (label, tab) => `<button class="btn btn-ghost" ${act('tab', tab)}>${label}${icon('chevronR', 'icon-sm')}</button>`;

  document.getElementById('view-dash').innerHTML = `
    <div class="stack ${enterClass()}">
      <section class="hero">
        <div class="row hero-row">
          <div class="hero-main">
            <div class="hero-greet">${greeting}, <span>commander</span></div>
            <div class="hero-date">${esc(date)} · mission in progress</div>
            <div class="hero-stats">
              <div class="hero-stat ${stats.overdue ? 'is-alert' : ''}"><b>${stats.overdue}</b><span>overdue</span></div>
              <div class="hero-stat ${stats.today ? 'is-warn' : ''}"><b>${stats.today}</b><span>for today</span></div>
              <div class="hero-stat"><b>${compactUsd(cap.totalCapital)}</b><span>finances · ${percent(monthDelta())}</span></div>
              <div class="hero-stat is-ok"><b>${log.length}</b><span>tasks closed</span></div>
            </div>
          </div>
          <div class="hero-focus">
            <div class="ring-wrap">${progressRing(focus.pct)}
              <div class="ring-center"><b>${focus.pct}%</b><span>focus</span></div>
            </div>
            <div class="hero-focus-note">${focus.tasks.length ? `${focus.done} of ${count(focus.tasks.length, 'daily goal')}` : 'No daily goals yet'}</div>
          </div>
        </div>
        ${focus.cleared ? `<div class="day-cleared">${icon('sparkle')}All daily goals are done. Mission accomplished.</div>` : ''}
      </section>

      <div class="kpi-row cols-3">
        ${kpi({
          iconName: 'flame', label: 'Open tasks', value: stats.open.length, muted: !stats.open.length,
          foot: `${stats.running} in progress right now`, tone: stats.overdue ? 'tone-critical' : '', action: act('tab', 'hub'),
        })}
        ${kpi({
          iconName: 'wallet', label: 'Free cash', value: usd(cap.freeLiquidity),
          foot: `${freeShare()}% of finances available`, tone: 'tone-accent', action: act('tab', 'capital'),
        })}
        ${kpi({
          iconName: 'pen', label: 'Drafts', value: drafts, muted: !drafts,
          foot: drafts ? 'awaiting publishing' : 'nothing is waiting', action: act('tab', 'content'),
        })}
      </div>

      <div class="editor-grid">
        <section class="panel">
          ${panelHead({ iconName: 'target', title: 'Upcoming tasks', sub: 'Sorted by due date and priority', right: more('All tasks', 'hub') })}
          <div class="panel-body-flush">
            ${upcoming.map((t) => `
              <div class="list-row">
                ${checkbox(t)}
                <div class="list-grow">
                  <div class="list-title">${esc(t.text)}</div>
                  <div class="list-sub"><span class="due ${dueClass(t.due, t.status)}">${esc(dueLabel(t.due))}</span>${t.tags.length ? ' · ' + esc(t.tags.join(' ')) : ''}</div>
                </div>
                ${t.priority === 'high' ? `<span class="chip chip-critical" title="High priority">${icon('flag', 'icon-sm')}</span>` : ''}
              </div>`).join('') || '<p class="empty">All clear. Press N to add a task.</p>'}
          </div>
        </section>

        <div class="stack">
          <section class="panel">
            ${panelHead({ iconName: 'gauge', title: 'Finance pulse', sub: 'Daily snapshots of total balance', right: more('Details', 'capital') })}
            <div class="panel-body">
              <div class="kpi-label">${icon('wallet', 'icon-sm')}Total balance</div>
              <div class="pulse-row">
                <div class="kpi-value">${usd(cap.totalCapital)}</div>
                <div class="kpi-foot ${change.className}">${change.text}</div>
              </div>
              ${history.length >= 2 ? sparkline(history, 300, 52) : '<div class="hint">History appears after the first balance changes.</div>'}
            </div>
          </section>

          <section class="panel">
            ${panelHead({ iconName: 'board', title: 'Content pipeline', sub: `${count(active, 'post')} in progress`, right: more('Open', 'content') })}
            <div class="panel-body chip-row">
              ${POST_COLUMNS.map((column) => {
                const n = posts.filter((p) => p.column === column).length;
                return `<span class="chip ${n ? 'chip-accent' : ''}">${POST_COLUMN_LABELS[column]}<b class="num">&nbsp;${n}</b></span>`;
              }).join('')}
            </div>
          </section>
        </div>
      </div>

      <section class="panel">
        ${panelHead({
          iconName: 'check', title: 'Done log', sub: `${count(log.length, 'task')} closed · ${closedToday} today`,
          right: `<span class="chip ${closedToday ? 'chip-good' : ''}">${closedToday ? 'Day in motion' : 'Quiet so far'}</span>`,
        })}
        <div class="panel-body">
          <div class="journal-grid">
            <div>
              <div class="section-label">Activity · 12 weeks</div>
              ${renderHeatmap(12)}
            </div>
            <div>
              <div class="section-label">Recently closed</div>
              ${renderJournal(14)}
            </div>
          </div>
        </div>
      </section>
    </div>`;
}

// One column per week, Monday on top. More finished tasks, more color.
function renderHeatmap(weeks) {
  const counts = {};
  for (const e of appState.completedLog) counts[e.completedISO] = (counts[e.completedISO] || 0) + 1;
  const today = todayISO();
  const mondayOffset = (new Date().getDay() + 6) % 7;
  let lastMonth = '';
  let columns = '';
  for (let w = 0; w < weeks; w++) {
    let cells = '';
    let month = '';
    for (let d = 0; d < 7; d++) {
      const iso = shiftDays(d - mondayOffset - 7 * (weeks - 1 - w));
      const date = new Date(iso + 'T00:00:00');
      if (d === 0) month = date.toLocaleDateString(LOCALE, { month: 'short' });
      const n = counts[iso] || 0;
      const level = n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
      const label = date.toLocaleDateString(LOCALE, { weekday: 'long', month: 'long', day: 'numeric' });
      cells += `<span class="heat-cell lv${level}${iso > today ? ' is-future' : ''}${iso === today ? ' is-today' : ''}" title="${esc(label)}: ${n ? count(n, 'task') : 'quiet'}"></span>`;
    }
    columns += `<div class="heat-col"><span class="heat-month">${month === lastMonth ? '' : month}</span>${cells}</div>`;
    lastMonth = month;
  }
  return `
    <div class="heat">
      <div class="heat-weekdays">${['Mon', '', 'Wed', '', 'Fri', '', ''].map((d) => `<span>${d}</span>`).join('')}</div>
      ${columns}
    </div>
    <div class="heat-legend">Less ${[0, 1, 2, 3, 4].map((l) => `<span class="heat-cell lv${l}"></span>`).join('')} More</div>`;
}

function renderJournal(limit) {
  const log = appState.completedLog.slice(0, limit);
  if (!log.length) return '<p class="empty">Empty for now. The first task you close shows up here.</p>';
  let lastDay = null;
  return `<div class="journal-list">${log.map((e) => {
    let day = '';
    if (e.completedISO !== lastDay) {
      lastDay = e.completedISO;
      const d = daysUntil(e.completedISO);
      const label = d === 0 ? 'Today' : d === -1 ? 'Yesterday'
        : new Date(e.completedISO + 'T00:00:00').toLocaleDateString(LOCALE, { weekday: 'short', month: 'short', day: 'numeric' });
      day = `<div class="journal-day">${esc(label)}</div>`;
    }
    const time = new Date(e.completedAt).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return `${day}
      <div class="list-row journal-row">
        <span class="journal-check">${icon('check', 'icon-sm')}</span>
        <div class="list-grow">
          <div class="list-title">${esc(e.text)}</div>
          <div class="list-sub">${CATEGORIES[e.category].long}</div>
        </div>
        <span class="journal-time">${time}</span>
      </div>`;
  }).join('')}</div>`;
}
