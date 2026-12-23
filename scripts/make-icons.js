// Draws every icon and the README banner from docs/logo/logo.svg.
// Run with `npm run icons`, after `npm run screenshots`. Needs macOS (iconutil).

const { app, BrowserWindow, nativeImage } = require('electron');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const out = (...p) => path.join(root, ...p);
const logo = fs.readFileSync(out('docs/logo/logo.svg'), 'utf8');

const tile = logo.replace(/ width="\d+" height="\d+"/, '');
const [defs] = logo.match(/<defs>.*?<\/defs>/s);
const [rocket] = logo.match(/<g transform=.*?<\/g>/s);

// macOS icons have an empty margin: the tile takes 824 of 1024 points.
const macIcon = tile.replace('viewBox="0 0 512 512"', 'viewBox="-62.14 -62.14 636.28 636.28"');

// Phones cut their own shape out of a full square. Android may cut as far
// in as a circle of 80%, so the rocket is smaller there.
const fullBleed = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}
  <rect width="512" height="512" fill="url(#t)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${rocket}</g></svg>`;

// 1280 x 640 is the size of a GitHub social preview
function banner() {
  const shot = nativeImage.createFromPath(out('docs/images/overview.png')).resize({ width: 1240, quality: 'best' }).toDataURL();
  return `
  <style>
    body { width: 1280px; height: 640px; position: relative; font-family: -apple-system, "Helvetica Neue", sans-serif; color: #f2f5fc;
      background: radial-gradient(circle at 16% 30%, #2c2260 0, transparent 46%), linear-gradient(135deg, #131126, #09080f); }
    svg { position: absolute; left: 72px; top: 118px; width: 124px; height: 124px; }
    h1 { position: absolute; left: 72px; top: 272px; font-size: 62px; letter-spacing: -0.035em; margin: 0; line-height: 1.1; }
    p { position: absolute; left: 72px; top: 362px; width: 440px; font-size: 26px; line-height: 1.4; margin: 0; color: #b4b2cf; }
    img { position: absolute; left: 590px; top: 72px; width: 930px; border-radius: 12px; box-shadow: 0 0 0 1px #ffffff24, 0 30px 80px #000c; }
  </style>
  ${tile}<h1>Mission Control</h1><p>Tasks, finances and content in one calm window. On your Mac and your iPhone.</p><img src="${shot}">`;
}

async function render(html, width, height, file) {
  const win = new BrowserWindow({
    width, height, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true },
  });
  const page = `<!doctype html><style>html,body{margin:0;overflow:hidden}body>svg:only-of-type{display:block}</style>${html}`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(page));
  await win.webContents.executeJavaScript('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
  const image = await win.webContents.capturePage();
  win.destroy();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // A Retina screen doubles the picture, so set the exact size.
  const { width: w } = image.getSize();
  fs.writeFileSync(file, (w === width && image.getScaleFactors().length === 1 ? image : image.resize({ width, height, quality: 'best' })).toPNG({ scaleFactor: 1 }));
}

const square = (svg, size, file) => render(svg.replace('<svg ', `<svg width="${size}" height="${size}" `), size, size, file);

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const iconset = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mission-control-icon-')), 'icon.iconset');
  for (const size of [16, 32, 128, 256, 512]) {
    await square(macIcon, size, path.join(iconset, `icon_${size}x${size}.png`));
    await square(macIcon, size * 2, path.join(iconset, `icon_${size}x${size}@2x.png`));
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', out('build/icon.icns')]);
  fs.rmSync(path.dirname(iconset), { recursive: true });

  await square(tile, 1024, out('docs/images/logo.png'));
  await square(tile, 192, out('src/icon-192.png'));
  await square(tile, 512, out('src/icon-512.png'));
  await square(fullBleed(0.8), 512, out('src/icon-maskable-512.png'));
  await square(fullBleed(0.94), 180, out('src/apple-touch-icon.png'));
  await render(banner(), 1280, 640, out('docs/images/banner.png'));
  app.quit();
}).catch((err) => { console.error(err); app.exit(1); });
app.on('window-all-closed', () => {});
