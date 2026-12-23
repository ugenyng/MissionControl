// Content: a checklist, the post pipeline and the editor.

let currentPostId = null;

function findPost(id) { return appState.content.posts.find((p) => p.id === id); }
function currentPost() { return findPost(currentPostId) || appState.content.posts[0] || null; }

function contentChanged() {
  saveState();
  renderCurrentTab();
}

function renderContent() {
  const view = document.getElementById('view-content');
  const { posts, brandChecklist } = appState.content;
  const typed = ['brand-new-input', 'new-post-input'].map((id) => [id, fieldValue(id)]);
  const brandDone = brandChecklist.filter((b) => b.completed).length;
  const brandPct = brandChecklist.length ? Math.round((brandDone / brandChecklist.length) * 100) : 0;
  const post = currentPost();
  currentPostId = post ? post.id : null;

  view.innerHTML = `
    <div class="stack ${enterClass()}">
      <section class="panel">
        ${panelHead({
          iconName: 'sparkle', title: 'Personal brand', sub: 'X profile, channel, portfolio',
          right: `<span class="counter num">${brandDone} of ${brandChecklist.length}</span>
            <div class="meter-box"><div class="meter ${brandPct === 100 ? 'is-full' : ''}" role="img"
              aria-label="${brandPct} percent done"><span style="width:${brandPct}%"></span></div></div>`,
        })}
        <div class="panel-body">
          <div class="checklist">
            ${brandChecklist.map((item) => `
              <div class="checklist-item ${item.completed ? 'is-done' : ''}">
                <button class="check ${item.completed ? 'is-done' : ''}" ${act('brand-toggle', item.id)}
                  aria-pressed="${item.completed}" aria-label="${esc(item.text)}">${item.completed ? icon('check', 'icon-sm') : ''}</button>
                <span class="checklist-text">${esc(item.text)}</span>
                <div class="row-actions">
                  <button class="to-danger" ${act('brand-delete', item.id)} title="Delete" aria-label="Delete">${icon('x', 'icon-sm')}</button>
                </div>
              </div>`).join('')}
            <form class="checklist-item checklist-add" data-submit="brand-add">
              ${icon('plus', 'icon-sm')}
              <input id="brand-new-input" class="field" type="text" placeholder="New item" aria-label="New checklist item">
            </form>
          </div>
        </div>
      </section>

      <section class="panel">
        ${panelHead({
          iconName: 'board', title: 'Post pipeline', sub: 'Drag a card, or pick its column in the editor',
          right: `<form class="row" data-submit="post-add">
              <input id="new-post-input" class="field" type="text" placeholder="New idea" aria-label="New idea">
              <button type="submit" class="btn btn-primary">${icon('plus', 'icon-sm')}Add</button>
            </form>`,
        })}
        <div class="panel-body">
          <div class="pipeline">
            ${POST_COLUMNS.map((column) => {
              const cards = posts.filter((p) => p.column === column);
              return `
                <div class="column" data-drop-col="${column}">
                  <div class="column-head">
                    <span class="section-label">${POST_COLUMN_LABELS[column]}</span>
                    <div class="spacer"></div>
                    <span class="counter num">${cards.length}</span>
                  </div>
                  <div class="column-body">${cards.map((p) => postCard(p, post)).join('') || '<p class="empty">Empty</p>'}</div>
                </div>`;
            }).join('')}
          </div>
        </div>
      </section>

      ${post ? postEditor(post) : '<section class="panel"><p class="empty">No posts yet. Add an idea and it opens in the editor.</p></section>'}
    </div>`;
  for (const [id, value] of typed) document.getElementById(id).value = value;
  updateEditorCounters();
}

function postCard(p, active) {
  return `
    <article class="card ${active && active.id === p.id ? 'is-active' : ''}" draggable="true" data-post-id="${esc(p.id)}" ${act('post-open', p.id)}>
      <button class="card-title" ${act('post-open', p.id)}>${esc(p.title || 'Untitled')}</button>
      <div class="card-meta">
        <span>${p.text.length ? count(p.text.length, 'char') : 'empty'}</span>
        <div class="spacer"></div>
        <div class="row-actions is-visible">
          <button class="to-danger" ${act('post-delete', p.id)} title="Delete" aria-label="Delete post">${icon('trash', 'icon-sm')}</button>
        </div>
      </div>
    </article>`;
}

function postEditor(post) {
  const tool = (action, label, iconName, title, cls = '') => (
    `<button class="btn ${cls}" ${act(action)} title="${title}">${icon(iconName, 'icon-sm')}${label}</button>`
  );
  return `
    <section class="panel">
      <div class="panel-head is-block">
        <div class="editor-head">
          ${icon('pen')}
          <input class="editor-title" type="text" value="${esc(post.title)}" data-input="post-field" data-arg="title" placeholder="Post title" aria-label="Post title">
        </div>
        <div class="row row-wrap editor-tools">
          <label class="muted" for="post-channel">Channel</label>
          <input id="post-channel" class="field" type="text" value="${esc(post.channel)}" data-input="post-field" data-arg="channel" placeholder="@channel">
          <select id="post-column" class="field" aria-label="Column" data-input="post-column">${options(Object.entries(POST_COLUMN_LABELS), post.column)}</select>
          <div class="spacer"></div>
          ${tool('post-dashes', 'Dashes', 'scissors', 'Turn -- into a long dash')}
          ${tool('post-bullets', 'Bullets', 'dot', 'Put a bullet before every line')}
          ${tool('post-thread', 'Build thread', 'layers', 'Split the text into posts for X')}
          ${tool('post-copy', 'Copy text', 'send', 'Copy the text with its links', 'btn-primary')}
        </div>
      </div>
      <div class="panel-body">
        <div class="editor-grid">
          <div class="editor-col">
            <div class="row">
              <label class="section-label" for="post-text">Post text</label>
              <div class="spacer"></div>
              <span id="post-count" class="counter"></span>
            </div>
            <textarea id="post-text" class="field mono-area" rows="15" data-input="post-field" data-arg="text">${esc(post.text)}</textarea>
            <div>
              <label class="field-label" for="post-links">Links</label>
              <input id="post-links" class="field mono" type="text" value="${esc(post.links)}" data-input="post-field" data-arg="links" placeholder="https://…">
            </div>
          </div>
          <div class="editor-col">
            <div class="row">
              <label class="section-label" for="post-thread">Thread for X</label>
              <div class="spacer"></div>
              <button class="btn btn-ghost" ${act('post-copy-thread')}>${icon('copy', 'icon-sm')}Copy</button>
            </div>
            <textarea id="post-thread" class="field mono-area" rows="15" data-input="post-field" data-arg="xThread">${esc(post.xThread)}</textarea>
            <div id="thread-hint" class="hint"></div>
          </div>
        </div>
      </div>
    </section>`;
}

// Refreshes the counters without redrawing the editor under the cursor.
function updateEditorCounters() {
  const post = currentPost();
  const counter = document.getElementById('post-count');
  if (!post || !counter) return;
  counter.textContent = `${post.text.length} / ${POST_LIMIT}`;
  counter.classList.toggle('is-over', post.text.length > POST_LIMIT);
  const parts = threadParts(post.xThread);
  const long = parts.filter((p) => xLength(p) > X_LIMIT).length;
  document.getElementById('thread-hint').innerHTML = !parts.length
    ? 'Press "Build thread" to split the post into numbered posts for X.'
    : `${count(parts.length, 'post')} · ${long
      ? `<span class="is-bad">${long} over ${X_LIMIT} characters</span>`
      : `<span class="is-good">${parts.length === 1 ? 'fits' : 'all fit'} into ${X_LIMIT} characters</span>`}`;
}

function rewritePost(change, message) {
  const post = currentPost();
  if (!post) return;
  if (!post.text.trim()) { showToast('Write the post text first', 'error'); return; }
  change(post);
  contentChanged();
  showToast(message(post));
}

function movePost(id, column) {
  const post = findPost(id);
  if (!post || post.column === column) return;
  post.column = column;
  contentChanged();
}

Object.assign(actions, {
  'new-post': () => {
    switchTab('content');
    document.getElementById('new-post-input').focus();
  },
  'post-add': () => {
    const title = fieldValue('new-post-input');
    if (!title) return;
    const { posts } = appState.content;
    const post = {
      id: newId('post'), title, column: 'idea', tags: [], channel: posts[0] ? posts[0].channel : '', text: '', links: '', xThread: '',
    };
    posts.unshift(post);
    currentPostId = post.id;
    document.getElementById('new-post-input').value = '';
    contentChanged();
    document.getElementById('post-text').focus();
    showToast('Idea added');
  },
  'post-open': (id) => { currentPostId = id; renderContent(); },
  'post-delete': (id) => deleteWithUndo(() => appState.content.posts, id, 'Post', contentChanged),
  'post-column': (_arg, _event, el) => movePost(currentPostId, el.value),
  'post-field': (name, _event, el) => {
    const post = currentPost();
    if (!post) return;
    post[name] = el.value;
    if (name === 'title') {
      const card = document.querySelector(`[data-post-id="${CSS.escape(post.id)}"] .card-title`);
      if (card) card.textContent = el.value || 'Untitled';
    }
    updateEditorCounters();
    saveState();
  },
  'post-dashes': () => rewritePost((p) => { p.text = fixDashes(p.text); }, () => 'Dashes replaced'),
  'post-bullets': () => rewritePost((p) => { p.text = addBullets(p.text); }, () => 'Bullets added'),
  'post-thread': () => rewritePost((p) => { p.xThread = splitThread(p.text); }, (p) => `Thread ready: ${count(threadParts(p.xThread).length, 'post')}`),
  'post-copy': () => {
    const post = currentPost();
    if (post) copyText([post.text, post.links].filter(Boolean).join('\n\n'), 'Post text copied');
  },
  'post-copy-thread': () => {
    const post = currentPost();
    if (post) copyText(post.xThread, 'Thread copied');
  },
  'brand-toggle': (id) => {
    const item = appState.content.brandChecklist.find((b) => b.id === id);
    if (!item) return;
    item.completed = !item.completed;
    contentChanged();
  },
  'brand-add': () => {
    const text = fieldValue('brand-new-input');
    if (!text) return;
    appState.content.brandChecklist.push({ id: newId('br'), text, completed: false });
    document.getElementById('brand-new-input').value = '';
    contentChanged();
    document.getElementById('brand-new-input').focus();
  },
  'brand-delete': (id) => deleteWithUndo(() => appState.content.brandChecklist, id, 'Item', contentChanged),
});
