// Tasks: quick input, three daily goals and the board.

const STATUS_LABELS = { todo: 'To do', in_progress: 'In progress', done: 'Done' };
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
const MAX_FOCUS = 3;

let currentTaskCategory = 'all';
let currentTaskSearch = '';

function findTask(id) { return appState.tasks.find((t) => t.id === id); }

function sortTasks(list) {
  return list.slice().sort((a, b) => {
    if (a.due !== b.due) {
      if (a.due === null) return 1;
      if (b.due === null) return -1;
      return a.due < b.due ? -1 : 1;
    }
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  });
}

function taskStats() {
  const open = appState.tasks.filter((t) => t.status !== 'done');
  const today = todayISO();
  return {
    open,
    overdue: open.filter((t) => t.due && t.due < today).length,
    today: open.filter((t) => t.due === today).length,
    running: open.filter((t) => t.status === 'in_progress').length,
    undated: open.filter((t) => !t.due).length,
  };
}

// Open goals come first, finished ones fill the free slots.
function focusSummary() {
  const goals = sortTasks(appState.tasks.filter((t) => t.isFocus));
  const isDone = (t) => t.status === 'done';
  const tasks = [...goals.filter((t) => !isDone(t)), ...goals.filter(isDone)].slice(0, MAX_FOCUS);
  const done = tasks.filter(isDone).length;
  return {
    tasks, done,
    pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    cleared: tasks.length > 0 && done === tasks.length,
  };
}

function visibleTasks() {
  const query = currentTaskSearch.trim().toLowerCase();
  return appState.tasks.filter((t) => (
    (currentTaskCategory === 'all' || t.category === currentTaskCategory)
    && (!query || `${t.text} ${t.notes} ${t.tags.join(' ')}`.toLowerCase().includes(query))
  ));
}

function renderTasks() {
  const view = document.getElementById('view-hub');
  // A half-typed task must survive a redraw.
  const typed = document.getElementById('quick-task-input');
  const draft = typed ? typed.value : '';

  const stats = taskStats();
  const focus = focusSummary();
  const visible = visibleTasks();
  const doneCount = appState.tasks.filter((t) => t.status === 'done').length;
  const filter = (id, label) => {
    const n = id === 'all' ? appState.tasks.length : appState.tasks.filter((t) => t.category === id).length;
    return `<button aria-pressed="${currentTaskCategory === id}" ${act('task-filter', id)}>${label}<span class="n">${n}</span></button>`;
  };

  view.innerHTML = `
    <div class="stack ${enterClass()}">
      <div class="kpi-row">
        ${kpi({ iconName: 'flame', label: 'Overdue', value: stats.overdue, foot: 'Past due', muted: !stats.overdue, tone: stats.overdue ? 'tone-critical' : '' })}
        ${kpi({ iconName: 'calendar', label: 'For today', value: stats.today, foot: 'Due today', muted: !stats.today, tone: stats.today ? 'tone-warning' : '' })}
        ${kpi({ iconName: 'play', label: 'In progress', value: stats.running, foot: 'Picked up', muted: !stats.running, tone: 'tone-accent' })}
        ${kpi({ iconName: 'calendarOff', label: 'No due date', value: stats.undated, foot: 'No date set', muted: !stats.undated })}
      </div>

      <section class="panel">
        ${panelHead({
          iconName: 'target', title: 'Daily focus', sub: 'Three results that make the day worth it',
          right: `<span class="counter num">${focus.done} of ${focus.tasks.length}</span>
                  <div class="ring-wrap ring-small">${progressRing(focus.pct, 34, 4)}</div>`,
        })}
        <div class="panel-body">
          <div class="focus-grid">${[0, 1, 2].map((i) => focusSlot(focus.tasks[i], i)).join('')}</div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-body">
          <form class="quickadd" data-submit="add-task">
            <input id="quick-task-input" class="field" type="text" autocomplete="off" aria-label="New task"
              placeholder="What needs doing? e.g. ship the release #product tomorrow !high">
            <button type="submit" class="btn btn-primary btn-lg">${icon('plus', 'icon-sm')}Add</button>
          </form>
          <div class="quickadd-hint">
            Understands:
            ${['#tag', 'today', 'tomorrow', 'fri', 'next mon', '+3d', 'Aug 25', '25.08', '!high', '!low'].map((c) => `<code>${c}</code>`).join('')}
          </div>
        </div>
      </section>

      <div class="row row-wrap">
        <div class="segmented">
          ${filter('all', 'All')}${Object.entries(CATEGORIES).map(([id, c]) => filter(id, c.label)).join('')}
        </div>
        <div class="spacer"></div>
        ${doneCount ? `<button class="btn btn-danger" ${act('clear-done')}>${icon('trash', 'icon-sm')}Clear done</button>` : ''}
      </div>

      <div class="board">
        ${TASK_STATUSES.map((s) => boardColumn(s, sortTasks(visible.filter((t) => t.status === s)))).join('')}
      </div>
    </div>`;
  document.getElementById('quick-task-input').value = draft;
}

function focusSlot(task, index) {
  if (!task) {
    return `<div class="focus-slot is-empty">
      <span class="focus-empty-n">0${index + 1}</span>
      Free slot<br>Star a task to put it here
    </div>`;
  }
  return `
    <div class="focus-slot ${task.status === 'done' ? 'is-done' : ''}">
      <div class="task-main">
        ${checkbox(task)}
        <div class="task-text">${esc(task.text)}</div>
        <button class="focus-star" ${act('task-focus', task.id)} title="Remove from focus" aria-label="Remove from focus">${icon('star', 'icon-sm')}</button>
      </div>
      <div class="task-meta">
        <span class="due ${dueClass(task.due, task.status)}">${esc(dueText(task))}</span>
        <div class="spacer"></div>
        <span class="truncate mono task-tags">${esc(task.tags.join(' '))}</span>
      </div>
    </div>`;
}

function boardColumn(status, tasks) {
  const filtered = currentTaskSearch || currentTaskCategory !== 'all';
  const empty = filtered ? 'No matches' : { todo: 'Nothing to do', in_progress: 'Nothing started', done: 'Nothing finished yet' }[status];
  return `
    <section class="column" data-drop-status="${status}">
      <div class="column-head">
        <span class="dot dot-${status === 'in_progress' ? 'progress' : status}"></span>
        <span class="section-label">${STATUS_LABELS[status]}</span>
        <span class="counter num">${tasks.length}</span>
      </div>
      <div class="column-body">${tasks.map(taskCard).join('') || `<p class="empty">${empty}</p>`}</div>
    </section>`;
}

function checkbox(task) {
  const look = {
    todo: ['', ''],
    in_progress: ['is-progress', icon('play', 'icon-sm')],
    done: ['is-done', icon('check', 'icon-sm')],
  }[task.status];
  const label = STATUS_LABELS[task.status];
  return `<button class="check ${look[0]}" ${act('task-next', task.id)}
            title="${label}. Click for the next status" aria-label="Status: ${label}">${look[1]}</button>`;
}

// A finished task is never "overdue", so show its plain date
function dueText(task) {
  return task.status === 'done' && daysUntil(task.due) < 0 ? shortDate(task.due) : dueLabel(task.due);
}

function taskCard(task) {
  const due = dueClass(task.due, task.status);
  const button = (cls, action, label, iconName) => (
    `<button class="${cls}" ${act(action, task.id)} title="${label}" aria-label="${label}">${icon(iconName, 'icon-sm')}</button>`
  );
  return `
    <article class="task ${due === 'is-overdue' ? 'is-overdue' : ''} ${task.status === 'done' ? 'is-done' : ''}"
             draggable="true" data-task-id="${esc(task.id)}">
      <div class="task-main">
        ${checkbox(task)}
        <div class="list-grow">
          <div class="task-text">${esc(task.text)}</div>
          ${task.notes ? `<div class="task-note">${esc(task.notes)}</div>` : ''}
        </div>
        <div class="task-actions">
          ${button(task.isFocus ? 'is-on' : '', 'task-focus', task.isFocus ? 'Remove from focus' : 'Add to daily focus', 'star')}
          ${button('', 'task-edit', 'Edit', 'pencil')}
          ${button('to-danger', 'task-delete', 'Delete', 'trash')}
        </div>
      </div>
      <div class="task-meta">
        ${task.priority === 'high' ? `<span class="chip chip-critical">${icon('flag', 'icon-sm')}High</span>` : ''}
        <span class="truncate mono task-tags">${esc(task.tags.join(' '))}</span>
        <div class="spacer"></div>
        <button class="due ${due}" ${act('task-edit', task.id)} title="Change the due date">${esc(dueText(task))}</button>
      </div>
    </article>`;
}

// --- Changes -------------------------------------------------------
function tasksChanged() {
  saveState();
  renderCurrentTab();
}

function changeTaskStatus(task, status) {
  const before = focusSummary().cleared;
  setTaskStatus(appState, task, status);
  tasksChanged();
  if (!before && task.isFocus && focusSummary().cleared) showToast('All daily goals are done. Mission accomplished.');
}

function focusQuickInput() {
  switchTab('hub');
  document.getElementById('quick-task-input').focus();
}

function openTaskModal(id) {
  const t = findTask(id);
  if (!t) return;
  const dueButton = (label, days) => `<button type="button" class="btn" ${act('set-due', days)}>${label}</button>`;
  openModal({
    title: 'Task',
    focus: 'et-text',
    body: modalForm('save-task', t.id, `
      ${field('et-text', 'What needs doing', `<textarea id="et-text" class="field" rows="2" required>${esc(t.text)}</textarea>`)}
      ${field('et-notes', 'Notes', `<textarea id="et-notes" class="field" rows="3" placeholder="Links, amounts, steps">${esc(t.notes)}</textarea>`)}
      <div class="form-grid">
        ${field('et-due', 'Due date', `<input id="et-due" class="field" type="date" value="${esc(t.due || '')}">`)}
        ${selectField('et-priority', 'Priority', Object.entries(PRIORITIES).map(([k, v]) => [k, v.label]), t.priority)}
        ${selectField('et-category', 'Category', Object.entries(CATEGORIES).map(([k, v]) => [k, v.long]), t.category)}
        ${selectField('et-status', 'Status', Object.entries(STATUS_LABELS), t.status)}
      </div>
      ${textField('et-tags', 'Tags', t.tags.join(' '), 'placeholder="#product #server"')}
      <div class="row row-wrap">
        ${dueButton('Today', 0)}${dueButton('Tomorrow', 1)}${dueButton('In a week', 7)}${dueButton('No date', '')}
      </div>`),
    foot: modalButtons('Save'),
  });
}

Object.assign(actions, {
  'new-task': focusQuickInput,
  'add-task': () => {
    const input = document.getElementById('quick-task-input');
    if (!input.value.trim()) return;
    const parsed = parseQuickInput(input.value);
    appState.tasks.unshift({
      id: newId('t'), status: 'todo', isFocus: false, notes: '', createdISO: todayISO(), ...parsed,
      tags: parsed.tags.length ? parsed.tags : ['#inbox'],
    });
    input.value = '';
    tasksChanged();
    document.getElementById('quick-task-input').focus();
    showToast('Task added' + (parsed.due ? ' · ' + dueLabel(parsed.due) : ''));
  },
  'task-next': (id) => {
    const task = findTask(id);
    if (task) changeTaskStatus(task, TASK_STATUSES[(TASK_STATUSES.indexOf(task.status) + 1) % TASK_STATUSES.length]);
  },
  'task-focus': (id) => {
    const task = findTask(id);
    if (!task) return;
    const active = appState.tasks.filter((t) => t.isFocus && t.status !== 'done').length;
    if (!task.isFocus && active >= MAX_FOCUS) {
      showToast('Three goals a day is the limit. Finish or unstar one first.', 'error');
      return;
    }
    task.isFocus = !task.isFocus;
    tasksChanged();
  },
  'task-edit': openTaskModal,
  'task-delete': (id) => deleteWithUndo(() => appState.tasks, id, 'Task', tasksChanged),
  'task-filter': (id) => { currentTaskCategory = id; renderTasks(); },
  'task-search': (_arg, _event, el) => { currentTaskSearch = el.value; updateSearchClear(); renderTasks(); },
  'clear-search': () => {
    currentTaskSearch = '';
    document.getElementById('task-search-input').value = '';
    updateSearchClear();
    renderTasks();
  },
  'set-due': (days) => { document.getElementById('et-due').value = days === '' ? '' : shiftDays(Number(days)); },
  'save-task': (id) => {
    const task = findTask(id);
    if (!task) { closeModal(); return; }
    task.text = fieldValue('et-text') || task.text;
    task.notes = fieldValue('et-notes');
    task.due = fieldValue('et-due') || null;
    task.priority = fieldValue('et-priority');
    task.category = fieldValue('et-category');
    task.tags = parseTags(fieldValue('et-tags'));
    const status = fieldValue('et-status');
    closeModal();
    if (status === task.status) tasksChanged();
    else changeTaskStatus(task, status);
    showToast('Task saved');
  },
  'clear-done': async () => {
    const n = appState.tasks.filter((t) => t.status === 'done').length;
    const ok = await bridge.confirm({
      message: `Delete ${count(n, 'finished task')}?`,
      detail: 'They stay in the done log on the overview.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    appState.tasks = appState.tasks.filter((t) => t.status !== 'done');
    tasksChanged();
    showToast('Finished tasks cleared');
  },
});
function updateSearchClear() {
  const button = document.getElementById('search-clear');
  if (button) button.hidden = !currentTaskSearch;
}
