'use strict';
// Design 09 with an inner loop over the clean words only, ended by a word of tabs behind
// the last one. The code for the other words stands inside the inner loop and leaves it:
// so the compiler peels only the short way, and V8 still counts the whole length of the
// code for each round and calls the function hot as early as before.
// (A first version had a second inner loop over the other words: 45 ms for the loop, but
// twice the code, compiled later and longer; it cost more than it saved.)
require('./09-word-pairs.cjs'); // for its tables

function squeezeWords(from, to, out) {
  let at = from | 0;
  const stop = to | 0;
  let o = out | 0;
  let before = 0x80;
  words: for (;;) {
    for (;;) {
      let word = areaWords[at];
      at = (at + 1) | 0;
      const low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
      if ((low & (low << 8 | before | word << 7)) !== 0) {
        if (at > stop) return o;
        before = low >>> 24;
        const tab = low & ~(((word & 0x7f7f7f7f) ^ 0x09090909) + 0x7f7f7f7f);
        word ^= Math.imul(tab >>> 7, 0x29);
        let found = pairOutcomes[word & 0xffff] >>> stateAfter[area[(o - 1) | 0]];
        areaView.setInt16((o - ((found >>> 2) & 1)) | 0, word >>> ((found >>> 2) & 8), true);
        o = (o + (found & 3)) | 0;
        found = pairOutcomes[word >>> 16] >>> (found & 24);
        areaView.setInt16((o - ((found >>> 2) & 1)) | 0, word >>> 16 >>> ((found >>> 2) & 8), true);
        o = (o + (found & 3)) | 0;
        continue words;
      }
      areaView.setInt32(o, word, true);
      o = (o + 4) | 0;
      before = low >>> 24;
    }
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
