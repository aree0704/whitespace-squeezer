'use strict';
// Four bytes at once through a DataView (any alignment). A word is copied whole when it
// holds no tab and no blank beside a blank or an LF; otherwise its bytes go one by one.
function squeeze(bytes, view, i, end, o) {
  const stop = end - 3;
  let before = bytes[o - 1] <= 0x20 ? 0x80 : 0; // was the last byte a blank or a control?
  while (i < stop) {
    const word = view.getInt32(i, true);
    // 0x80 in every byte that is 0x20 or less (exact: no borrow crosses a byte)
    const low = ~(((word | 0x80808080) - 0x21212121) | word) & 0x80808080;
    if (((low & (low << 8 | before)) | ((low >>> 7) & word)) === 0) {
      view.setInt32(o, word, true);
      i += 4;
      o += 4;
      before = low >>> 24;
    } else {
      const four = i + 4;
      do {
        const byte = bytes[i++];
        if (byte === 0x20 || byte === 0x09) {
          const last = bytes[o - 1];
          if (last !== 0x20 && last !== 0x0a) bytes[o++] = 0x20;
        } else {
          if (byte === 0x0a && bytes[o - 1] === 0x20) o--;
          bytes[o++] = byte;
        }
      } while (i < four);
      before = bytes[o - 1] <= 0x20 ? 0x80 : 0;
    }
  }
  while (i < end) {
    const byte = bytes[i++];
    if (byte === 0x20 || byte === 0x09) {
      const last = bytes[o - 1];
      if (last !== 0x20 && last !== 0x0a) bytes[o++] = 0x20;
    } else {
      if (byte === 0x0a && bytes[o - 1] === 0x20) o--;
      bytes[o++] = byte;
    }
  }
  return o;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
