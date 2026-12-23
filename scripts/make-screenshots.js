// Takes the README screenshots with made-up data: `npm run screenshots`.
// The real data folder is not touched.

const fs = require('fs');
const path = require('path');
const { launchApp, launchWeb, serveWebApp, tempDir } = require('../tests/app/launch.js');
const { sampleState } = require('./sample-data.js');

const out = path.join(__dirname, '..', 'docs', 'images');
const SCALE = ['--force-device-scale-factor=2'];

// The window frame is not part of the page, so round the corners and
// draw the three window buttons here.
const FRAME = `
  html, body { background: transparent !important; }
  .shell { background: var(--bg-0); border-radius: 12px; overflow: hidden; }
  .sidebar { background: color-mix(in srgb, var(--bg-1) 60%, var(--bg-0)) !important; }
  .toasts { display: none !important; }
  * { animation: none !important; transition: none !important; }
  .sidebar::before { content: ""; position: absolute; left: 19px; top: 18px; width: 12px; height: 12px; border-radius: 50%;
    background: #ff5f57; box-shadow: 20px 0 #febc2e, 40px 0 #28c840; }`;

async function resize(app, width, height) {
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height), { width, height });
}
async function shot(page, name) {
  await page.mouse.move(700, 5);
  await page.evaluate(() => { document.activeElement.blur(); });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, name + '.png'), omitBackground: true });
}

(async () => {
  const dirs = [tempDir(), tempDir()];
  const state = sampleState();

  const { app, page } = await launchApp(dirs[0], state, undefined, SCALE);
  await resize(app, 1320, 880);
  await page.addStyleTag({ content: FRAME });
  for (const [id, name] of [['dash', 'overview'], ['hub', 'tasks'], ['capital', 'finances'], ['content', 'content']]) {
    await page.locator(`[data-nav="${id}"]`).click();
    await shot(page, name);
  }
  await page.locator('[data-nav="dash"]').click();
  await page.keyboard.press('Meta+KeyK');
  await page.keyboard.type('gpu');
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, 'palette.png'), omitBackground: true });
  await app.close();

  const { server, url } = await serveWebApp();
  const phone = await launchWeb(dirs[1], url, SCALE);
  await phone.page.evaluate((s) => localStorage.setItem('mission-control', JSON.stringify(s)), state);
  await phone.page.reload();
  await phone.page.addStyleTag({ content: '::-webkit-scrollbar { display: none; }' });
  await resize(phone.app, 430, 860);
  for (const [id, name] of [['dash', 'iphone-overview'], ['hub', 'iphone-tasks'], ['capital', 'iphone-finances'], ['content', 'iphone-content']]) {
    await phone.page.locator(`[data-nav="${id}"]`).click();
    await phone.page.waitForTimeout(400);
    await phone.page.screenshot({ path: path.join(out, name + '.png') });
  }
  await phone.app.close();
  server.close();
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
})().catch((err) => { console.error(err); process.exit(1); });
