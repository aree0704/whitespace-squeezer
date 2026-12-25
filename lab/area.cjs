'use strict';
// The one buffer, seen as bytes, pairs, words and at any alignment, kept in globals.
// TurboFan treats a global that is set once as a constant: address and length of the
// array go into the machine code. A module-level const is read from its context instead.
module.exports = function area(size) {
  const bytes = Buffer.from(new ArrayBuffer((size + 7) & ~7));
  globalThis.area = bytes;
  globalThis.areaPairs = new Uint16Array(bytes.buffer);
  globalThis.areaWords = new Int32Array(bytes.buffer);
  globalThis.areaView = new DataView(bytes.buffer);
  return globalThis;
};
