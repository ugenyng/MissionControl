// Starts the real app, or the web version in a phone-sized window, with
// its own temporary data folder and a mock Keychain.

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { _electron: electron } = require('playwright-core');

const root = path.join(__dirname, '..', '..');

function tempDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'mission-control-app-')); }

async function start(entry, dir, { extraEnv = {}, ready = '.toolbar h1', args = [] } = {}) {
  const env = { ...process.env, MISSION_CONTROL_DATA_DIR: dir, ...extraEnv };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ executablePath: require('electron'), args: [entry, '--use-mock-keychain', ...args], env });
  const page = await app.firstWindow();
  const problems = [];
  page.on('pageerror', (err) => problems.push(String(err)));
  page.on('console', (msg) => { if (msg.type() === 'error') problems.push(msg.text()); });
  await page.waitForSelector(ready);
  return { app, page, problems };
}

function launchApp(dir, state, ready, args) {
  if (state) fs.writeFileSync(path.join(dir, 'mission-control.json'), JSON.stringify(state));
  return start(root, dir, { ready, args });
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function serveWebApp() {
  const src = path.join(root, 'src');
  const server = http.createServer((req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
    const file = path.join(src, path.basename(name));
    if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

function launchWeb(dir, url, args) {
  return start(path.join(__dirname, 'web-host.js'), dir, { extraEnv: { WEB_APP_URL: url }, args });
}

module.exports = { launchApp, launchWeb, serveWebApp, tempDir };
