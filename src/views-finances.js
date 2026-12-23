// Finances: balance, positions and expenses. All amounts are in dollars.

const POSITION_STATUS = { active: 'Active', locked: 'Locked' };
let expenseMonth = null; // 'YYYY-MM', null means the current month

function currentMonth() { return todayISO().slice(0, 7); }
function shiftMonth(month, step) {
  const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + step, 1, 12);
  return toISODate(d).slice(0, 7);
}
function monthLabel(month) {
  return new Date(month + '-01T12:00:00').toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
}
function sum(list, value) { return list.reduce((total, row) => total + (Number(value(row)) || 0), 0); }
function expensesOf(month) {
  return appState.capital.expenses.filter((e) => e.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
}
function expensesByCategory(list) {
  const totals = {};
  for (const e of list) totals[e.category] = (totals[e.category] || 0) + e.amount;
  return Object.entries(totals).sort((a, b) => b[1] - a[1]);
}
function monthlyIncome(position) { return position.apy > 0 ? (position.deposit * position.apy) / 1200 : 0; }

function financesChanged() {
  saveState();
  renderCurrentTab();
}

function rowButtons(edit, remove, id) {
  return `<div class="row-actions">
    <button ${act(edit, id)} title="Edit" aria-label="Edit">${icon('pencil', 'icon-sm')}</button>
    <button class="to-danger" ${act(remove, id)} title="Delete" aria-label="Delete">${icon('trash', 'icon-sm')}</button>
  </div>`;
}

function renderFinances() {
  const cap = appState.capital;
  const positions = cap.workingPositions;
  const invested = sum(positions, (p) => p.deposit);
  const earning = positions.filter((p) => p.apy > 0);
  const earningBase = sum(earning, (p) => p.deposit);
  const averageApy = earningBase ? sum(earning, (p) => p.deposit * p.apy) / earningBase : 0;
  const income = sum(positions, monthlyIncome);
  const gap = cap.totalCapital - cap.freeLiquidity - invested;
  const change = trend(monthDelta(), 'since the month began');
  const history = balanceHistory();
  const thisMonth = expensesOf(currentMonth());
  const spent = sum(thisMonth, (e) => e.amount);
  const top = expensesByCategory(thisMonth)[0];

  document.getElementById('view-capital').innerHTML = `
    <div class="stack ${enterClass()}">
      <div class="kpi-row">
        ${kpi({
          iconName: 'wallet', label: 'Total balance', value: usd(cap.totalCapital), tone: 'tone-accent', action: act('edit-balance'),
          foot: change.text, footClass: change.className,
          extra: history.length >= 2 ? sparkline(history, 200, 30) : '',
        })}
        ${kpi({ iconName: 'dot', label: 'Free cash', value: usd(cap.freeLiquidity), foot: `${freeShare()}% of finances available`, action: act('edit-balance') })}
        ${kpi({ iconName: 'sprout', label: 'Invested', value: usd(invested), foot: `${count(positions.length, 'position')} · avg APY ${averageApy.toFixed(1)}%`, tone: 'tone-good' })}
        ${kpi({ iconName: 'arrowDown', label: 'Spent this month', value: usd(spent), foot: top ? `Top: ${top[0]}` : 'No expenses yet', tone: spent > 0 ? 'tone-warning' : '' })}
      </div>

      ${income > 0 ? `
        <div class="notice notice-good">${icon('sprout', 'icon-sm')}
          <div>Passive income forecast: <b>+${usd(income)}/mo</b> from savings and funds at current APY. An estimate, not a guarantee.</div>
        </div>` : ''}
      ${Math.abs(gap) > 1 ? `
        <div class="notice notice-warning">${icon('alert', 'icon-sm')}
          <div>The numbers are off by <b>${usd(gap)}</b>. Total balance should equal free cash plus all positions.
          Check the base numbers or add the missing position.</div>
        </div>` : ''}

      <div class="editor-grid">
        <section class="panel">
          ${panelHead({ title: 'Invested', sub: 'Savings and investments', right: `<button class="btn btn-primary" ${act('position-edit')}>${icon('plus', 'icon-sm')}Position</button>` })}
          <div class="panel-body-flush table-scroll">
            ${positions.length ? `
              <table class="data">
                <thead><tr>
                  <th>Project</th><th>Platform</th><th class="num">Deposit</th>
                  <th class="num">APY</th><th class="num">/mo</th><th>Status</th><th></th>
                </tr></thead>
                <tbody>${positions.map(positionRow).join('')}</tbody>
              </table>` : '<p class="empty">No positions yet. Add the first one.</p>'}
          </div>
        </section>
        <div class="stack">${expensePanel()}</div>
      </div>
    </div>`;
}

function positionRow(p) {
  const income = monthlyIncome(p);
  return `
    <tr>
      <td>
        <div class="list-title">${esc(p.project)}</div>
        ${p.notes ? `<div class="list-sub">${esc(p.notes)}</div>` : ''}
      </td>
      <td class="muted">${esc(p.platform || '—')}</td>
      <td class="num-val">${usd(p.deposit)}</td>
      <td class="num-val muted">${p.apy > 0 ? p.apy + '%' : '—'}</td>
      <td class="num-val ${income ? 'is-good' : 'muted'}">${income ? '+' + usd(income) : '—'}</td>
      <td><span class="chip ${p.status === 'active' ? 'chip-good' : 'chip-warning'}">${icon(p.status === 'active' ? 'check' : 'key', 'icon-sm')}${POSITION_STATUS[p.status]}</span></td>
      <td>${rowButtons('position-edit', 'position-delete', p.id)}</td>
    </tr>`;
}

function expensePanel() {
  const cap = appState.capital;
  const month = expenseMonth || currentMonth();
  const isCurrent = month === currentMonth();
  const list = expensesOf(month);
  const spent = sum(list, (e) => e.amount);
  const left = cap.startOfMonthCapital - spent;
  const ranked = expensesByCategory(list);
  const later = appState.capital.expenses.some((e) => e.date.slice(0, 7) > month);
  const step = (label, value, iconName, enabled) => (
    `<button class="btn btn-ghost btn-icon" ${act('expense-month', value)} aria-label="${label}" title="${label}" ${enabled ? '' : 'disabled'}>${icon(iconName, 'icon-sm')}</button>`
  );
  return `
    <section class="panel">
      ${panelHead({ title: 'Monthly expenses', sub: 'Infrastructure, software, tools', right: `<button class="btn btn-primary" ${act('expense-edit')}>${icon('plus', 'icon-sm')}Expense</button>` })}
      <div class="panel-body month-bar">
        ${step('Previous month', -1, 'chevronL', true)}
        <b>${esc(monthLabel(month))}</b>
        ${step('Next month', 1, 'chevronR', !isCurrent || later)}
        <div class="month-sums">
        ${isCurrent ? `
          <span class="muted">Start</span><b class="num-val">${usd(cap.startOfMonthCapital)}</b>
          <span class="muted">− Expense</span><b class="num-val">${usd(spent)}</b>
          <span class="muted">= Balance</span><b class="num-val ${left >= 0 ? 'is-good' : 'is-bad'}">${usd(left)}</b>`
          : `<span class="muted">Spent</span><b class="num-val">${usd(spent)}</b>`}
        </div>
      </div>
      <div class="panel-body-flush">
        <div class="list expense-list">
          ${list.map((e) => `
            <div class="list-row">
              <div class="list-grow">
                <div class="list-title">${esc(e.item)}</div>
                <div class="list-sub mono">${esc([e.date, e.category, e.account].filter(Boolean).join(' · '))}</div>
              </div>
              <div class="num-val expense-sum">${usd(-e.amount)}</div>
              ${rowButtons('expense-edit', 'expense-delete', e.id)}
            </div>`).join('') || '<p class="empty">No expenses in this month</p>'}
        </div>
      </div>
      ${ranked.length > 1 ? `
        <div class="panel-body panel-divider">
          <div class="section-label">Expense breakdown</div>
          <div class="breakdown">
            ${ranked.slice(0, 6).map(([name, total]) => `
              <div class="breakdown-row">
                <div>
                  <div class="breakdown-name">${esc(name)}</div>
                  <div class="breakdown-track"><div class="breakdown-fill" style="width:${Math.max(0, Math.round((total / ranked[0][1]) * 100)) || 0}%"></div></div>
                </div>
                <div class="breakdown-value">${usd(total)}</div>
              </div>`).join('')}
          </div>
        </div>` : ''}
    </section>`;
}

// --- Dialogs -------------------------------------------------------
function openBalanceModal() {
  const c = appState.capital;
  openModal({
    title: 'Base numbers',
    focus: 'cn-total',
    body: modalForm('save-balance', '', `
      ${numberField('cn-total', 'Total balance, $', c.totalCapital, 'required')}
      ${numberField('cn-free', 'Free cash, $', c.freeLiquidity, 'required')}
      ${numberField('cn-start', 'Balance at the start of the month, $', c.startOfMonthCapital, 'required')}`),
    foot: modalButtons('Save'),
  });
}

function openPositionModal(id) {
  const p = appState.capital.workingPositions.find((row) => row.id === id) || { status: 'active' };
  openModal({
    title: p.id ? 'Position' : 'New position',
    focus: 'pos-project',
    body: modalForm('save-position', p.id, `
      ${textField('pos-project', 'Project or fund', p.project, 'required placeholder="Index fund"')}
      <div class="form-grid">
        ${textField('pos-platform', 'Platform', p.platform, 'placeholder="Broker, bank, network"')}
        ${numberField('pos-deposit', 'Deposit, $', p.deposit, 'required placeholder="10000"')}
        ${numberField('pos-apy', 'APY, %', p.apy, 'placeholder="5"')}
        ${selectField('pos-status', 'Status', Object.entries(POSITION_STATUS), p.status)}
      </div>
      ${textField('pos-notes', 'Notes', p.notes)}`),
    foot: modalButtons('Save'),
  });
}

function openExpenseModal(id) {
  const e = appState.capital.expenses.find((row) => row.id === id) || { date: todayISO(), category: EXPENSE_CATEGORIES[0] };
  const categories = EXPENSE_CATEGORIES.includes(e.category) ? EXPENSE_CATEGORIES : [e.category, ...EXPENSE_CATEGORIES];
  openModal({
    title: e.id ? 'Expense' : 'New expense',
    focus: 'exp-item',
    body: modalForm('save-expense', e.id, `
      ${textField('exp-item', 'What for', e.item, 'required placeholder="VPS rent"')}
      <div class="form-grid">
        ${numberField('exp-amount', 'Amount, $', e.amount, 'required placeholder="24"')}
        ${field('exp-date', 'Date', `<input id="exp-date" class="field" type="date" required value="${esc(e.date)}">`)}
        ${selectField('exp-category', 'Category', categories.map((c) => [c, c]), e.category)}
        ${textField('exp-account', 'Account', e.account, 'placeholder="Card, bank"')}
      </div>`),
    foot: modalButtons('Save'),
  });
}

// A plain text report of the current month, ready to paste anywhere.
function monthlySummary() {
  const cap = appState.capital;
  const expenses = expensesOf(currentMonth());
  const spent = sum(expenses, (e) => e.amount);
  const date = new Date().toLocaleDateString(LOCALE, { month: 'long', day: 'numeric', year: 'numeric' });
  const lines = [
    `FINANCES: ${date}`, '',
    'Balance',
    `• Total balance: ${usd(cap.totalCapital)} (${percent(monthDelta())} this month)`,
    `• Free cash: ${usd(cap.freeLiquidity)}`,
    `• Invested: ${usd(sum(cap.workingPositions, (p) => p.deposit))}`,
    `• Spent this month: ${usd(spent)}`,
  ];
  if (cap.workingPositions.length) {
    lines.push('', 'Positions', ...cap.workingPositions.map((p, i) => (
      `${i + 1}. ${p.project}${p.platform ? ` (${p.platform})` : ''}: ${usd(p.deposit)}, ${POSITION_STATUS[p.status].toLowerCase()}${p.apy ? `, APY ${p.apy}%` : ''}`
    )));
  }
  if (expenses.length) {
    lines.push('', 'Top expenses', ...expenses.slice().sort((a, b) => b.amount - a.amount).slice(0, 5)
      .map((e) => `• ${e.date} · ${e.item} (${e.category}): ${usd(e.amount)}`));
  }
  lines.push('', 'Month result', `Start ${usd(cap.startOfMonthCapital)}, after expenses ${usd(cap.startOfMonthCapital - spent)}`);
  return lines.join('\n');
}

function saveRow(list, id, prefix, data) {
  const existing = list.find((row) => row.id === id);
  if (existing) Object.assign(existing, data);
  else list.unshift({ id: newId(prefix), ...data });
  closeModal();
  financesChanged();
}

Object.assign(actions, {
  'edit-balance': openBalanceModal,
  'save-balance': () => {
    Object.assign(appState.capital, {
      totalCapital: numberValue('cn-total'), freeLiquidity: numberValue('cn-free'), startOfMonthCapital: numberValue('cn-start'),
    });
    recordCapitalHistory(appState);
    closeModal();
    financesChanged();
    showToast('Numbers updated');
  },
  'finance-summary': () => openModal({
    title: 'Monthly summary',
    body: `<textarea id="summary-text" class="field mono-area" rows="18" aria-label="Monthly summary">${esc(monthlySummary())}</textarea>`,
    foot: `<button type="button" class="btn" ${act('close-modal')}>Close</button>
           <button type="button" class="btn btn-primary" ${act('copy-summary')}>${icon('copy', 'icon-sm')}Copy</button>`,
  }),
  'copy-summary': () => copyText(document.getElementById('summary-text').value, 'Summary copied'),
  'position-edit': openPositionModal,
  'save-position': (id) => {
    saveRow(appState.capital.workingPositions, id, 'wp', {
      project: fieldValue('pos-project'), platform: fieldValue('pos-platform'), notes: fieldValue('pos-notes'),
      deposit: numberValue('pos-deposit'), apy: numberValue('pos-apy'), status: fieldValue('pos-status'),
    });
    showToast('Position saved');
  },
  'position-delete': (id) => deleteWithUndo(() => appState.capital.workingPositions, id, 'Position', financesChanged),
  'expense-edit': openExpenseModal,
  'save-expense': (id) => {
    const date = fieldValue('exp-date') || todayISO();
    expenseMonth = date.slice(0, 7) === currentMonth() ? null : date.slice(0, 7);
    saveRow(appState.capital.expenses, id, 'exp', {
      item: fieldValue('exp-item'), amount: numberValue('exp-amount'), date, category: fieldValue('exp-category'), account: fieldValue('exp-account'),
    });
    showToast('Expense saved');
  },
  'expense-delete': (id) => deleteWithUndo(() => appState.capital.expenses, id, 'Expense', financesChanged),
  'expense-month': (step) => {
    const month = shiftMonth(expenseMonth || currentMonth(), Number(step));
    expenseMonth = month === currentMonth() ? null : month;
    renderFinances();
  },
});
