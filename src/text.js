// Text helpers for the post editor. No DOM access.

const POST_LIMIT = 4096; // one Telegram message
const X_LIMIT = 280;

// X counts every link as 23 characters, and emoji or CJK letters as two.
function xLength(text) {
  let n = 0;
  for (const ch of String(text).replace(/https?:\/\/\S+/g, 'x'.repeat(23))) {
    const code = ch.codePointAt(0);
    const single = code <= 4351 || (code >= 8192 && code <= 8205) || (code >= 8208 && code <= 8223) || (code >= 8242 && code <= 8247);
    n += single ? 1 : 2;
  }
  return n;
}

// Splits a post into numbered posts for X: by paragraph first, then by
// word, and inside a word only if it is longer than a whole post.
function splitThread(text) {
  const room = X_LIMIT - 8; // "123/123 "
  const chunks = [];
  for (const paragraph of String(text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    let chunk = '';
    for (const piece of paragraph.split(/(\s+)/)) {
      if (xLength(chunk + piece) <= room) { chunk += piece; continue; }
      if (chunk.trim()) chunks.push(chunk.trim());
      chunk = piece.trimStart();
      while (xLength(chunk) > room) {
        const letters = [...chunk];
        let end = letters.length;
        while (xLength(letters.slice(0, end).join('')) > room) end--;
        chunks.push(letters.slice(0, end).join(''));
        chunk = letters.slice(end).join('');
      }
    }
    if (chunk.trim()) chunks.push(chunk.trim());
  }
  if (chunks.length < 2) return chunks.join('');
  return chunks.map((c, i) => `${i + 1}/${chunks.length} ${c}`).join('\n\n');
}

function threadParts(thread) {
  return String(thread).split(/\n\s*\n/).filter((p) => p.trim());
}

function fixDashes(text) {
  return text.replace(/(?<!-)--(?!-)/g, '—').replace(/(\S) - (?=\S)/g, '$1 — ');
}

function addBullets(text) {
  return text.split('\n').map((line) => (line.trim() && !/^\s*([•—–-]|\d+[.)])/.test(line) ? `• ${line}` : line)).join('\n');
}

if (typeof module === 'object') {
  module.exports = { POST_LIMIT, X_LIMIT, xLength, splitThread, threadParts, fixDashes, addBullets };
}
