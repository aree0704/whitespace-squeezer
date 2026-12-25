'use strict';
// The word check again with constant globals, aligned loads and |0 arithmetic.
function squeeze(unused, view, i, end, out) {
  let o = out | 0;
  let at = i >> 2;
  const stop = end >> 2;
  let before = area[o - 1] <= 0x20 ? 0x80 : 0;
  while (at < stop) {
    const word = areaWords[at];
    at = (at + 1) | 0;
    const low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
    if (((low & (low << 8 | before)) | ((low >>> 7) & word)) === 0) {
      areaView.setInt32(o, word, true);
      o = (o + 4) | 0;
      before = low >>> 24;
    } else {
      let rest = word;
      let last = area[(o - 1) | 0];
      for (let step = 0; step < 4; step = (step + 1) | 0) {
        const byte = rest & 255;
        rest >>>= 8;
        if (byte === 0x20 || byte === 0x09) {
          if (last !== 0x20 && last !== 0x0a) {
            area[o] = last = 0x20;
            o = (o + 1) | 0;
          }
        } else {
          if (byte === 0x0a && last === 0x20) o = (o - 1) | 0;
          area[o] = last = byte;
          o = (o + 1) | 0;
        }
      }
      before = last <= 0x20 ? 0x80 : 0;
    }
  }
  for (at <<= 2; at < end; at++) {
    const byte = area[at];
    const last = area[o - 1];
    if (byte === 0x20 || byte === 0x09) {
      if (last !== 0x20 && last !== 0x0a) area[o++] = 0x20;
    } else {
      if (byte === 0x0a && last === 0x20) o--;
      area[o++] = byte;
    }
  }
  return o;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
