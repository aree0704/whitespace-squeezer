'use strict';
// Four bytes a step, three ways: a clean word is stored whole; a word with blanks to drop
// or tabs to turn is packed without a branch on the data; an LF after a blank, or a
// control character that is text, goes byte by byte. No table, no tail: the caller fills
// the last word with text bytes and takes them off again. at, stop: indexes of words.
function squeezeWords(from, to, out) {
  // Without |0 the loop variables stay tagged values, converted and checked at every step.
  let at = from | 0;
  const stop = to | 0;
  let o = out | 0;
  let before = 0x80; // 0x80 when the byte before may be a blank or an LF
  while (at < stop) {
    const word = areaWords[at];
    at = (at + 1) | 0;
    // 0x80 in every byte of 0x20 or less; exact, no borrow crosses a byte
    const low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
    if (((low & (low << 8 | before)) | ((low >>> 7) & word)) === 0) {
      areaView.setInt32(o, word, true);
      o = (o + 4) | 0;
      before = low >>> 24;
      continue;
    }
    before = low >>> 24;
    const last = area[(o - 1) | 0];
    const seven = word & 0x7f7f7f7f;
    const control = low & ~(word << 2); // below 0x20
    const line = control & (seven + 0x76767676); // 0x0a or more
    const other = control & ((seven + 0x75757575) | ~(seven + 0x77777777)); // neither 0x09 nor 0x0a
    const blank = low ^ line;
    if ((other | (line & (blank << 8 | (last === 0x20 ? 0x80 : 0)))) === 0) {
      const text = word ^ Math.imul((control ^ line) >>> 7, 0x29); // tabs become spaces
      const drop = blank & (low << 8 | (last === 0x20 || last === 0x0a ? 0x80 : 0));
      const keep = (drop >>> 7) ^ 0x01010101;
      area[o] = text;
      o = (o + (keep & 1)) | 0;
      area[o] = text >>> 8;
      o = (o + ((keep >>> 8) & 1)) | 0;
      area[o] = text >>> 16;
      o = (o + ((keep >>> 16) & 1)) | 0;
      area[o] = text >>> 24;
      o = (o + (keep >>> 24)) | 0;
    } else {
      let rest = word;
      let previous = last;
      for (let step = 0; step < 4; step = (step + 1) | 0) {
        const byte = rest & 255;
        rest >>>= 8;
        if (byte === 0x20 || byte === 0x09) {
          if (previous === 0x20 || previous === 0x0a) continue;
          previous = 0x20;
        } else {
          if (byte === 0x0a && previous === 0x20) o = (o - 1) | 0;
          previous = byte;
        }
        area[o] = previous;
        o = (o + 1) | 0;
      }
    }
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
