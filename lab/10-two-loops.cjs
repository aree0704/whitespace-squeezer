'use strict';
// Design 09 with two inner loops: one over clean words, one over the others. The second
// keeps the state in a register, so no word waits for the byte stored by the one before.
// A word of tabs after the end stops the first loop, which then needs no end check.
require('./09-word-pairs.cjs'); // for its tables

function squeezeWords(from, to, out) {
  let at = from | 0;
  const stop = to | 0;
  let o = out | 0;
  let before = 0x80;
  for (;;) {
    let word = areaWords[at];
    let low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
    while (((low & (low << 8 | before)) | ((low >>> 7) & word)) === 0) {
      areaView.setInt32(o, word, true);
      o = (o + 4) | 0;
      at = (at + 1) | 0;
      before = low >>> 24;
      word = areaWords[at];
      low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
    }
    let state = stateAfter[area[(o - 1) | 0]];
    do {
      if (at >= stop) return o;
      at = (at + 1) | 0;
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
      before = low >>> 24;
      word = areaWords[at];
      low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
    } while (((low & (low << 8 | before)) | ((low >>> 7) & word)) !== 0);
  }
}

function squeeze(bytes, view, i, end, o) {
  const fill = -end & 3;
  bytes.fill(0x61, end, end + fill);
  const stop = (end + fill) >> 2;
  const saved = areaWords[stop];
  areaWords[stop] = 0x09090909;
  const reached = squeezeWords(i >> 2, stop, o) - fill;
  areaWords[stop] = saved;
  return reached;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
