'use strict';
// Clean stretches in windows of eight bytes that move on by seven: the last byte of a
// window is the first of the next, so each window checks its own neighbours and nothing
// is carried. 64-bit BigInts, with only the operations V8 turns into machine words (no ~,
// no right shift, no BigInt kept over an iteration). Other words as in design 09.
require('./09-word-pairs.cjs'); // for its tables

function squeezeBytes(from, to, out) {
  let i = from | 0;
  const stop = to | 0;
  let o = out | 0;
  for (;;) {
    for (;;) {
      const word = areaView.getBigInt64(i, true);
      // the high bit of every byte: set when the byte is above 0x20
      const high = BigInt.asIntN(64, (word & 0x7f7f7f7f7f7f7f7fn) + 0x5f5f5f5f5f5f5f5fn) | word;
      const low = (high & -0x7f7f7f7f7f7f7f80n) ^ -0x7f7f7f7f7f7f7f80n;
      const beside = BigInt.asIntN(64, low << 8n) | BigInt.asIntN(64, word << 7n);
      if ((low & beside) !== 0n) break;
      areaView.setBigInt64(o, word, true);
      i = (i + 7) | 0;
      o = (o + 7) | 0;
    }
    let state = stateAfter[area[(o - 1) | 0]];
    do {
      if (i >= stop) return (o + stop - i) | 0;
      let word = areaView.getInt32(i, true);
      i = (i + 4) | 0;
      const low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
      const seven = word & 0x7f7f7f7f;
      const tab = low & (seven + 0x77777777) & ~(seven + 0x76767676);
      word ^= Math.imul(tab >>> 7, 0x29);
      let found = pairOutcomes[word & 0xffff] >>> state;
      areaView.setInt16((o - ((found >>> 2) & 1)) | 0, (word & 0xffff) >>> ((found >>> 2) & 8), true);
      o = (o + (found & 3)) | 0;
      found = pairOutcomes[word >>> 16] >>> (found & 24);
      areaView.setInt16((o - ((found >>> 2) & 1)) | 0, word >>> 16 >>> ((found >>> 2) & 8), true);
      o = (o + (found & 3)) | 0;
      state = found & 24;
    } while (state !== 8);
  }
}

function squeeze(bytes, view, i, end, o) {
  // Text after the end: up to three bytes of it are squeezed too and taken off again.
  // The tabs behind it stop the windows.
  const saved = Buffer.from(bytes.subarray(end, end + 16));
  bytes.fill(0x61, end, end + 4);
  bytes.fill(0x09, end + 4, end + 16);
  const reached = squeezeBytes(i, end, o);
  saved.copy(bytes, end);
  return reached;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
