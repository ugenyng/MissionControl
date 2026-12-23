const test = require('node:test');
const assert = require('node:assert/strict');
const { xLength, splitThread, threadParts, fixDashes, addBullets, X_LIMIT } = require('../src/text.js');

test('counts characters the way X does', () => {
  assert.equal(xLength('hello'), 5);
  assert.equal(xLength('see https://example.com/a/very/long/path?x=1'), 27);
  assert.equal(xLength('🚀'), 2);
});

test('every post of a thread fits, and no word is lost', () => {
  const text = `${'word '.repeat(200)}\n\nshort one\n\n${'x'.repeat(700)}`;
  const parts = threadParts(splitThread(text));
  assert.ok(parts.length > 4);
  parts.forEach((p, i) => {
    assert.ok(xLength(p) <= X_LIMIT, `${i}: ${xLength(p)}`);
    assert.ok(p.startsWith(`${i + 1}/${parts.length} `));
  });
  const joined = parts.map((p) => p.replace(/^\d+\/\d+ /, '')).join('').replace(/\s/g, '');
  assert.equal(joined, text.replace(/\s/g, ''));
});

test('a short post gets no number', () => {
  assert.equal(splitThread('  just this  '), 'just this');
  assert.equal(splitThread(''), '');
});

test('dashes and bullets', () => {
  assert.equal(fixDashes('a -- b - c well-known --- 5-6'), 'a — b — c well-known --- 5-6');
  assert.equal(addBullets('one\n\n• two\n3. three'), '• one\n\n• two\n3. three');
});
