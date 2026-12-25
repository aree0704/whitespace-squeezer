'use strict';
// One 768-entry table, one byte a step, no branch on the data.
// Entry: the byte to write, how far o moves back first and forward after, the next state.
const table = new Uint32Array(1024);
for (let state = 0; state < 3; state++) { // 0 line start, 1 after text, 2 a space is owed
  for (let byte = 0; byte < 256; byte++) {
    const blank = byte === 0x20 || byte === 0x09;
    const back = byte === 0x0a && state === 2 ? 1 : 0;
    const forward = blank && state !== 1 ? 0 : 1;
    const next = blank ? (state === 0 ? 0 : 2) : byte === 0x0a ? 0 : 1;
    const write = blank ? 0x20 : byte;
    table[state << 8 | byte] = next << 8 | write << 16 | forward << 24 | back << 25;
  }
}

function squeeze(bytes, view, i, end, o) {
  const last = bytes[o - 1];
  let state = last === 0x0a ? 0 : last === 0x20 ? 0x200 : 0x100;
  for (; i < end; i++) {
    const entry = table[state | bytes[i]];
    o -= entry >>> 25;
    bytes[o] = entry >>> 16;
    o += (entry >>> 24) & 1;
    state = entry & 0x300;
  }
  // Blanks that were not kept left a space behind o; the byte before o is the state.
  return o;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
