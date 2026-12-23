// Checks on the source itself: rules that are easy to break by accident.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const srcFiles = fs.readdirSync(path.join(root, 'src'));
const scripts = srcFiles.filter((f) => f.endsWith('.js'));

test('the offline cache lists every file and has the right version', () => {
  const sw = read('src/sw.js');
  const { version } = JSON.parse(read('package.json'));
  assert.ok(sw.includes(`'mission-control-${version}'`), 'update CACHE in src/sw.js');
  const listed = [...sw.matchAll(/^ {2}'\.\/(.+)',$/gm)].map((m) => m[1]).sort();
  assert.deepEqual(listed, srcFiles.filter((f) => f !== 'sw.js' && !f.startsWith('.')).sort());
});

test('the page loads every script', () => {
  const html = read('src/index.html');
  const loaded = [...html.matchAll(/<script src="\.\/(.+?)"/g)].map((m) => m[1]);
  assert.deepEqual([...loaded].sort(), scripts.filter((f) => f !== 'sw.js').sort());
});

test('scripts do not declare the same global twice', () => {
  const owner = {};
  for (const file of scripts.filter((f) => f !== 'sw.js')) {
    for (const [, name] of read('src/' + file).matchAll(/^(?:async )?(?:function|const|let) (\w+)/gm)) {
      assert.equal(owner[name], undefined, `${name} is in ${file} and ${owner[name]}`);
      owner[name] = file;
    }
  }
});

test('templates contain no inline JavaScript', () => {
  for (const file of ['index.html', ...scripts]) assert.doesNotMatch(read('src/' + file), /\son\w+="/, file);
  assert.match(read('src/index.html'), /script-src 'self';/);
});

test('every action that a template uses exists', () => {
  const code = scripts.map((f) => read('src/' + f)).join('\n') + read('src/index.html');
  const used = new Set([
    ...[...code.matchAll(/act\('([\w-]+)'/g)].map((m) => m[1]),
    ...[...code.matchAll(/data-(?:act|input|submit)="([\w-]+)"/g)].map((m) => m[1]),
    ...[...code.matchAll(/modalForm\('([\w-]+)'/g)].map((m) => m[1]),
    ...[...code.matchAll(/rowButtons\('([\w-]+)', '([\w-]+)'/g)].flatMap((m) => [m[1], m[2]]),
  ]);
  assert.ok(used.size > 30);
  for (const name of used) {
    assert.match(code, new RegExp(`^ {2}'?${name}'?:|actions\\['${name}'\\] =`, 'm'), name);
  }
});

test('the interface is in English', () => {
  for (const file of ['main.js', 'preload.js', 'lib/storage.js', ...srcFiles.filter((f) => /\.(js|html|css|webmanifest)$/.test(f)).map((f) => 'src/' + f)]) {
    // dates.js reads Russian keywords, state.js upgrades old Russian data.
    if (['src/dates.js', 'src/state.js'].includes(file)) continue;
    assert.doesNotMatch(read(file), /\p{Script=Cyrillic}/u, file);
  }
});
