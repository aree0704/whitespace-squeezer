'use strict';
// Let C++ find the next place where something changes (a tab, two spaces, a space before
// or after an LF), copy the stretch up to it in C++, and do only that place in JavaScript.
// A needle that is absent is looked for once in a piece, not again and again.
const needles = [Buffer.from('\t'), Buffer.from('  '), Buffer.from(' \n'), Buffer.from('\n ')];

function squeeze(bytes, view, i, end, o) {
  const piece = bytes.subarray(0, end);
  const next = [-1, -1, -1, -1];
  while (i < end) {
    // the blanks and LFs at i, byte by byte
    for (let byte = bytes[i]; i < end && (byte === 0x20 || byte === 0x09 || byte === 0x0a); byte = bytes[++i]) {
      const last = bytes[o - 1];
      if (byte === 0x0a) {
        if (last === 0x20) o--;
        bytes[o++] = 0x0a;
      } else if (last !== 0x20 && last !== 0x0a) bytes[o++] = 0x20;
    }
    let stop = end;
    for (let n = 0; n < 4; n++) {
      if (next[n] < i) {
        const found = piece.indexOf(needles[n], i);
        next[n] = found < 0 ? end : found;
      }
      if (next[n] < stop) stop = next[n];
    }
    if (o !== i) bytes.copyWithin(o, i, stop);
    o += stop - i;
    i = stop;
  }
  return o;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
