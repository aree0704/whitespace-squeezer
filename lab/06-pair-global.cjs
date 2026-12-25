'use strict';
// The pair table again, but cheap to build and cheap to reach: a native fill for the pairs
// without a blank or an LF, JavaScript only for the rest; arrays as constant globals; |0.
// Entry: bits 0..15 the bytes to write, 16..17 the next state, 24..25 forward, 26 back.
const LINE = 0;
const TEXT = 1;
const OWED = 2;
const kindOf = byte => (byte === 0x20 || byte === 0x09 ? 1 : byte === 0x0a ? 2 : 0);

function entryOf(state, first, second) {
  let now = state;
  let back = 0;
  let count = 0;
  let write = 0;
  for (let step = 0; step < 2; step++) {
    const byte = step === 0 ? first : second;
    const kind = kindOf(byte);
    if (kind === 1) {
      if (now !== TEXT) continue;
      write |= 0x20 << (count++ * 8);
      now = OWED;
    } else {
      if (kind === 2 && now === OWED) {
        if (count > 0) { count--; write &= 0xff >> (8 - count * 8); } else back = 1;
      }
      write |= byte << (count++ * 8);
      now = kind === 2 ? LINE : TEXT;
    }
  }
  return write | now << 16 | count << 24 | back << 26;
}

function build() {
  // A pair of two text bytes is written as it is, so the entry does not hold it.
  const table = new Int32Array(3 << 16).fill(1 << 27 | TEXT << 16 | 2 << 24);
  for (let state = 0; state < 3; state++) {
    for (const special of [0x20, 0x09, 0x0a]) {
      for (let other = 0; other < 256; other++) {
        table[state << 16 | special | other << 8] = entryOf(state, special, other);
        table[state << 16 | other | special << 8] = entryOf(state, other, special);
      }
    }
  }
  return table;
}
globalThis.pairTable = build();

function squeeze(unused, view, i, end, out) {
  let o = out | 0;
  const last = area[o - 1];
  let state = last === 0x0a ? 0 : last === 0x20 ? 0x20000 : 0x10000;
  if ((end - i) & 1) area[end] = 0x01; // a text byte to fill the last pair
  let at = i >> 1;
  const stop = (end + 1) >> 1;
  while (at < stop) {
    const pair = areaPairs[at];
    const entry = pairTable[state | pair];
    at = (at + 1) | 0;
    // bit 27: take the pair itself; the mask is all ones or all zeros
    areaView.setUint16((o - ((entry >>> 26) & 1)) | 0, entry | (pair & (entry << 4 >> 31)), true);
    o = (o + ((entry >>> 24) & 3) - ((entry >>> 26) & 1)) | 0;
    state = entry & 0x30000;
  }
  return (end - i) & 1 ? o - 1 : o;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
