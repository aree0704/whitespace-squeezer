'use strict';
// Two bytes a step: a table over all 65,536 pairs and three states (computed at start-up).
// Entry: the two bytes to write, back 0..1, forward 0..2, next state.
function build() {
  const table = new Uint32Array(3 * 65536);
  const kind = new Uint8Array(256);
  kind[0x20] = kind[0x09] = 1;
  kind[0x0a] = 2;
  for (let state = 0; state < 3; state++) {
    for (let pair = 0; pair < 65536; pair++) {
      const first = pair & 255;
      const second = pair >>> 8;
      let now = state;
      let back = 0;
      let write = pair;
      let count = 2;
      if (kind[first] | kind[second]) {
        const out = [];
        for (const byte of [first, second]) {
          if (kind[byte] === 1) {
            if (now === 1) { out.push(0x20); now = 2; }
          } else if (kind[byte] === 2) {
            if (now === 2) { if (out.length > 0) out.pop(); else back = 1; }
            out.push(byte);
            now = 0;
          } else {
            out.push(byte);
            now = 1;
          }
        }
        count = out.length;
        write = (out[0] | 0) | (out[1] | 0) << 8;
      } else now = 1;
      table[state << 16 | pair] = write | now << 16 | count << 24 | back << 26;
    }
  }
  return table;
}
const table = build();

function squeeze(bytes, view, i, end, o) {
  const last = bytes[o - 1];
  let state = last === 0x0a ? 0 : last === 0x20 ? 0x20000 : 0x10000;
  if ((end - i) & 1) bytes[end] = 0x01; // a text byte to fill the last pair
  const stop = end - 1;
  for (; i < stop; i += 2) {
    const entry = table[state | view.getUint16(i, true)];
    o -= entry >>> 26;
    view.setUint16(o, entry, true);
    o += (entry >>> 24) & 3;
    state = entry & 0x30000;
  }
  if (i < end) {
    const entry = table[state | view.getUint16(i, true)];
    o -= entry >>> 26;
    view.setUint16(o, entry, true);
    o += ((entry >>> 24) & 3) - 1;
  }
  return o;
}

module.exports = squeeze;
if (!module.parent || module.parent.filename.endsWith('main.ts')) require('./frame.cjs')(squeeze);
