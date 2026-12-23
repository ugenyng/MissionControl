// Sync through one GitHub Gist. No DOM access and no global state, so
// the tests run it against a fake GitHub.
//
// Every device remembers the version it saw last (`base`). Comparing
// both sides with it tells which side changed:
//   only this device  -> upload
//   only the Gist     -> download
//   both              -> the newer version wins, the other one is kept
//                        as a safety copy on this device

const SYNC_FILE = 'mission-control.json';
const GITHUB_API = 'https://api.github.com';
const RAW_HOST = 'gist.githubusercontent.com';

const syncState = typeof module === 'object'
  ? require('./state.js')
  : { SCHEMA_VERSION, takeSyncSettings, looksLikeState, isEmptyState };

// The uploaded document never contains the token or device settings.
function syncPayload(state) {
  const payload = JSON.parse(JSON.stringify(state));
  syncState.takeSyncSettings(payload);
  return payload;
}

// deps: fetch, getState(), getConfig(), setConfig(patch),
//       snapshot(state, reason), adopt(state), canAdopt()
function createSyncEngine(deps) {
  let running = null;

  async function request(url, options = {}, auth = true) {
    const headers = { ...options.headers };
    if (auth) {
      headers.Authorization = 'Bearer ' + deps.getConfig().token;
      headers.Accept = 'application/vnd.github+json';
      headers['X-GitHub-Api-Version'] = '2022-11-28';
    }
    let res;
    try {
      res = await deps.fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30000), ...options, headers });
    } catch {
      throw new Error('GitHub could not be reached. Check the internet connection.');
    }
    if (res.ok) return res;
    if (res.status === 401) throw new Error('GitHub rejected the token. It may be mistyped, expired or revoked.');
    if (res.status === 403 || res.status === 429) throw new Error('GitHub refused the request. The token needs access to Gists, or the hourly limit is used up.');
    if (res.status === 404) throw new Error('The sync Gist was not found, or the token has no access to Gists.');
    throw new Error(`GitHub answered with an error (${res.status}).`);
  }

  const api = async (path, options) => (await request(GITHUB_API + path, options)).json();

  async function findGist() {
    for (let page = 1; page <= 30; page++) {
      const list = await api(`/gists?per_page=100&page=${page}`);
      const found = list.find((g) => g.files && g.files[SYNC_FILE]);
      if (found) return found.id;
      if (list.length < 100) return null;
    }
    return null;
  }

  async function readRemote(gistId) {
    const gist = await api(`/gists/${encodeURIComponent(gistId)}`);
    const file = gist.files && gist.files[SYNC_FILE];
    if (!file) return null;
    let text = file.content;
    if (file.truncated) {
      // GitHub cuts files over 1 MB. The full text is on another host,
      // which gets no token.
      if (new URL(file.raw_url).host !== RAW_HOST) throw new Error('GitHub returned an unexpected file address.');
      text = await (await request(file.raw_url, {}, false)).text();
    }
    if (!text || !text.trim()) return null;
    let remote;
    try { remote = JSON.parse(text); } catch { remote = null; }
    if (!syncState.looksLikeState(remote)) throw new Error('The data in the Gist is damaged. Nothing was changed on this device.');
    if ((Number(remote.schemaVersion) || 0) > syncState.SCHEMA_VERSION) {
      throw new Error('The Gist was written by a newer version of Mission Control. Update this device first.');
    }
    return remote;
  }

  function done(base) {
    return deps.setConfig({ base, connected: true, lastSyncAt: Date.now() });
  }

  async function push(gistId) {
    const payload = syncPayload(deps.getState());
    const files = { [SYNC_FILE]: { content: JSON.stringify(payload) } };
    if (gistId) {
      await api(`/gists/${encodeURIComponent(gistId)}`, { method: 'PATCH', body: JSON.stringify({ files }) });
    } else {
      const created = await api('/gists', {
        method: 'POST',
        body: JSON.stringify({ description: 'Mission Control sync', public: false, files }),
      });
      await deps.setConfig({ gistId: created.id });
    }
    await done(payload.updatedAt);
  }

  async function run() {
    let { gistId } = deps.getConfig();
    if (!gistId) {
      gistId = await findGist();
      if (gistId) await deps.setConfig({ gistId });
    }
    const remote = gistId ? await readRemote(gistId) : null;

    const { base, connected } = deps.getConfig();
    const local = deps.getState();
    const localAt = Number(local.updatedAt) || 0;
    const remoteAt = remote ? Number(remote.updatedAt) || 0 : 0;

    let action;
    let copy = null; // the side that is about to be replaced
    if (!remote) action = 'push';
    else if (base === undefined && !connected) {
      // First sync of this device: it joins the data in the Gist.
      if (syncState.isEmptyState(remote)) action = 'push';
      else {
        action = 'pull';
        if (!syncState.isEmptyState(local)) copy = local;
      }
    } else if (localAt === remoteAt) action = 'none';
    else if (localAt === base) action = 'pull';
    else if (remoteAt === base) action = 'push';
    else {
      action = remoteAt > localAt ? 'pull' : 'push';
      copy = action === 'pull' ? local : remote;
    }

    if (action === 'none') {
      await done(localAt);
      return { action };
    }
    if (action === 'pull' && deps.canAdopt && !deps.canAdopt()) return { action: 'waiting' };
    if (copy) await deps.snapshot(syncPayload(copy), 'before-sync');
    if (action === 'push') {
      await push(gistId);
    } else {
      // An edit made while the copy was written must not get lost.
      if ((Number(deps.getState().updatedAt) || 0) !== localAt) return run();
      syncState.takeSyncSettings(remote);
      await deps.adopt(remote);
      await done(remoteAt);
    }
    return { action, copied: !!copy };
  }

  // Calls that arrive during a sync wait for it and then run once more.
  function sync() {
    if (running) {
      if (!running.next) running.next = running.promise.catch(() => {}).then(() => sync());
      return running.next;
    }
    const job = { next: null };
    running = job;
    job.promise = run().finally(() => { running = null; });
    return job.promise;
  }

  return { sync };
}

if (typeof module === 'object') {
  module.exports = { createSyncEngine, syncPayload, SYNC_FILE };
}
