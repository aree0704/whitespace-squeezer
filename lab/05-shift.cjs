'use strict';
// The automaton as a shift. One table entry for each byte holds what happens in all three
// states, 7 bits a state; the state is the shift distance, so the next state costs one
// shift, and the table load is not part of the chain from byte to byte.
//   bits 0..4  distance of the next state      bit 5  o moves on by one after the byte
//   bit 6      the owed space is overwritten: write at o - 1 and stay
// The top byte is the byte to write (a space for a tab).
const LINE = 0; // at the start of a line
const TEXT = 7; // after text
const OWED = 14; // after text and a space
const table = new Int32Array(256);
for (let byte = 0; byte < 256; byte++) {
  const blank = byte === 0x20 || byte === 0x09;
  const next = blank ? OWED : byte === 0x0a ? LINE : TEXT;
  const inLine = blank ? LINE : next | 32;
  const inText = next | 32;
  const inOwed = blank ? OWED : byte === 0x0a ? next | 64 : next | 32;
  table[byte] = (blank ? 0x20 : byte) << 24 | inOwed << OWED | inText << TEXT | inLine;
}

function squeeze(bytes, view, i, end, o) {
  const last = bytes[o - 1];
  let state = last === 0x0a ? LINE : last === 0x20 ? OWED : TEXT;
  while (i < end) {
    const entry = table[bytes[i++]];
    state = entry >>> (state & 31);
    bytes[o - ((state >>> 6) & 1)] = entry >>> 24;
    o += (state >>> 5) & 1;
  }
  return o;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
