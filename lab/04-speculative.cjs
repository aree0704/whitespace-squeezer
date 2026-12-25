'use strict';
// Speculative space, one byte a step: write first, then move o by a comparison with the
// byte written last. No table, no branch except for blanks and LFs.
function squeeze(bytes, view, i, end, o) {
  let last = bytes[o - 1];
  while (i < end) {
    const byte = bytes[i++];
    if (byte > 0x20) {
      bytes[o++] = last = byte;
    } else if (byte === 0x20 || byte === 0x09) {
      if (last !== 0x20 && last !== 0x0a) bytes[o++] = last = 0x20;
    } else {
      if (byte === 0x0a && last === 0x20) o--;
      bytes[o++] = last = byte;
    }
  }
  return o;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
