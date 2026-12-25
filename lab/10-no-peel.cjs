'use strict';
// Design 09 with a short loop inside: it skips words of four spaces behind such a word, and
// it keeps V8 from compiling the first round of the long loop apart, which it does only for
// loops without a loop inside. The end is found by a word of tabs behind the last word, so
// clean words need no end check. This is the loop of the entry.
//
// On the way here, both dropped: a second inner loop over the words that are not clean (twice
// the code, compiled later and longer), and an inner loop over the clean words only.
require('./09-word-pairs.cjs'); // for its tables

function squeezeWords(from, to, out) {
  let at = from | 0;
  const stop = to | 0;
  let o = out | 0;
  let before = 0x80;
  for (;;) {
    let word = areaWords[at];
    at = (at + 1) | 0;
    const low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
    if ((low & (low << 8 | before | word << 7)) !== 0) {
      if (at > stop) return o;
      if (word === 0x20202020) {
        while (areaWords[at] === 0x20202020) at = (at + 1) | 0;
      }
      before = low >>> 24;
      const tab = low & ~(((word & 0x7f7f7f7f) ^ 0x09090909) + 0x7f7f7f7f);
      word ^= Math.imul(tab >>> 7, 0x29);
      let found = pairOutcomes[word & 0xffff] >>> stateAfter[area[(o - 1) | 0]];
      areaView.setInt16((o - ((found >>> 2) & 1)) | 0, word >>> ((found >>> 2) & 8), true);
      o = (o + (found & 3)) | 0;
      found = pairOutcomes[word >>> 16] >>> (found & 24);
      areaView.setInt16((o - ((found >>> 2) & 1)) | 0, word >>> 16 >>> ((found >>> 2) & 8), true);
      o = (o + (found & 3)) | 0;
      continue;
    }
    areaView.setInt32(o, word, true);
    o = (o + 4) | 0;
    before = low >>> 24;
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
