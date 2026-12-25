'use strict';
// Four bytes a step, two ways: a clean word is stored whole; any other word goes through
// a table of pairs. One entry holds the outcome for all three states, 8 bits each, and the
// state is a shift distance, so that no load waits for the state of the pair before.
//   bits 0..1 how far o moves   bit 2 the owed space before o is overwritten
//   bits 3..4 the next state    bit 5 the first byte is not written
const LINE = 0; // at the start of a line
const TEXT = 8; // after text
const OWED = 16; // after text and a space

function outcome(state, first, second) {
  let back = 0;
  let count = 2;
  let skip = 0;
  if (first === 0x20) {
    if (state !== TEXT) skip = 1;
    else state = OWED;
  } else {
    if (first === 0x0a && state === OWED) back = 1;
    state = first === 0x0a ? LINE : TEXT;
  }
  if (second === 0x20) {
    if (state === TEXT) state = OWED;
    else count = 1;
  } else {
    if (second === 0x0a && state === OWED) {
      if (skip) back = 1;
      else if (first === 0x20) skip = 1;
    }
    state = second === 0x0a ? LINE : TEXT;
  }
  return (count - skip - back) | back << 2 | state | skip << 5;
}

const outcomes = (first, second) =>
  outcome(LINE, first, second) | outcome(TEXT, first, second) << TEXT | outcome(OWED, first, second) << OWED;
// Only the kind of a byte counts, so nine outcomes make the whole table; fill runs in C++.
const pairs = new Int32Array(65536).fill(outcomes(0x61, 0x61));
pairs.fill(outcomes(0x61, 0x20), 0x2000, 0x2100);
pairs.fill(outcomes(0x61, 0x0a), 0x0a00, 0x0b00);
const afterSpace = outcomes(0x20, 0x61);
const afterLine = outcomes(0x0a, 0x61);
for (let second = 0; second < 65536; second += 256) {
  pairs[0x20 | second] = afterSpace;
  pairs[0x0a | second] = afterLine;
}
for (const first of [0x20, 0x0a]) {
  for (const second of [0x20, 0x0a]) pairs[first | second << 8] = outcomes(first, second);
}
globalThis.pairOutcomes = pairs;
globalThis.stateAfter = new Uint8Array(256).fill(TEXT);
stateAfter[0x20] = OWED;
stateAfter[0x0a] = LINE;

function squeezeWords(from, to, out) {
  let at = from | 0;
  const stop = to | 0;
  let o = out | 0;
  let before = 0x80; // 0x80 when the byte before may be a blank or an LF
  while (at < stop) {
    let word = areaWords[at];
    at = (at + 1) | 0;
    // 0x80 in every byte of 0x20 or less; exact, no borrow crosses a byte
    const low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
    if (((low & (low << 8 | before)) | ((low >>> 7) & word)) === 0) {
      areaView.setInt32(o, word, true);
      o = (o + 4) | 0;
    } else {
      // tabs become spaces: 0x80 where a byte is 0x09
      const seven = word & 0x7f7f7f7f;
      const tab = low & (seven + 0x77777777) & ~(seven + 0x76767676);
      word ^= Math.imul(tab >>> 7, 0x29);
      let found = pairOutcomes[word & 0xffff] >>> stateAfter[area[(o - 1) | 0]];
      areaView.setInt16((o - ((found >>> 2) & 1)) | 0, (word << 16 >> 16) >>> ((found >>> 2) & 8), true);
      o = (o + (found & 3)) | 0;
      found = pairOutcomes[word >>> 16] >>> (found & 24);
      areaView.setInt16((o - ((found >>> 2) & 1)) | 0, word >>> 16 >>> ((found >>> 2) & 8), true);
      o = (o + (found & 3)) | 0;
    }
    before = low >>> 24;
  }
  return o;
}

function squeeze(bytes, view, i, end, o) {
  const fill = -end & 3;
  bytes.fill(0x61, end, end + fill);
  return squeezeWords(i >> 2, (end + fill) >> 2, o) - fill;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
