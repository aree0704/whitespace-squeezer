'use strict';
// The frame every loop design of the lab runs in: one reused buffer, read a piece,
// squeeze it in place, write it. A design is a function squeeze(bytes, view, i, end, o)
// that returns the new o. bytes[o - 1] is what was written last and is all the state:
//   LF     at the start of a line (blanks go)
//   space  a space that is owed: it goes again if an LF or the end of the file follows
//   other  after text
const mark = globalThis.mark || (() => {}); // tests/stages.py measures between marks
const fs = require('fs');

const FRONT = 16; // room before the piece for that last byte
const SPACE = 0x20;

// The one buffer, seen as bytes, pairs, words and at any alignment, kept in globals.
// TurboFan treats a global that is set once as a constant: address and length of the
// array go into the machine code. A module-level const is read from its context instead.
function makeArea(size) {
  const bytes = Buffer.from(new ArrayBuffer((size + 7) & ~7));
  globalThis.area = bytes;
  globalThis.areaPairs = new Uint16Array(bytes.buffer);
  globalThis.areaWords = new Int32Array(bytes.buffer);
  globalThis.areaView = new DataView(bytes.buffer);
  return globalThis;
}

// sample, calls: before the file, squeeze this many bytes of a built-in text this often, so
// that V8 compiles the loop once, having seen every path; rest: then sleep this many ms,
// so that the compile thread has the CPU alone.
module.exports = function run(squeeze, options = {}) {
  // slice, slices: the first piece goes in short calls of real data, then the rest.
  const { pieceSize = 1 << 16, rest = 0, sample = 0, calls = 1, slice = 1024, slices = 0 } = options;
  mark('load');
  const from = process.env.MAKEFUN_INPUT_DIR || '/input';
  const to = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const name = fs.readdirSync(from)[0];
  const input = fs.openSync(from + '/' + name, 'r');
  const output = fs.openSync(to + '/' + name.slice(0, -3) + '.out', 'w');
  mark('open');
  const { area: bytes, areaView: view } = makeArea(FRONT + pieceSize + 16);
  mark('area');
  if (sample > 0) {
    // Every path of the loop once at every alignment (the length is odd), over and over.
    const text = Buffer.from('plain words, clean words here\nand a  b\tc \t\n\n  \t lead\v \f x é\u3000 end \n \n\t\tt  u                 v\n');
    for (let n = 0; n < calls; n++) {
      bytes[FRONT - 1] = 0x0a;
      bytes.fill(text, FRONT, FRONT + sample);
      squeeze(bytes, view, FRONT, FRONT + sample, FRONT);
    }
    mark('sample');
    if (rest > 0 && slices === 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, rest);
    mark('rest');
  }
  bytes[FRONT - 1] = 0x0a;
  let begin = FRONT; // FRONT - 1 when the byte there is a space that is owed
  let pieces = 0;
  for (;;) {
    const count = fs.readSync(input, bytes, FRONT, pieceSize, null);
    mark('read');
    if (count === 0) break;
    let i = FRONT;
    let o = FRONT;
    if (pieces === 0 && slices > 0) {
      for (let n = 0; n < slices && i + slice < FRONT + count; n++) {
        o = squeeze(bytes, view, i, i + slice, o);
        i += slice;
      }
      mark('slices');
      if (rest > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, rest);
      mark('rest');
    }
    o = squeeze(bytes, view, i, FRONT + count, o);
    mark(pieces++ < 6 ? 'loop first 6' : 'loop');
    const last = bytes[o - 1];
    const stop = last === SPACE ? o - 1 : o;
    if (stop > begin) fs.writeSync(output, bytes, begin, stop - begin);
    mark('write');
    bytes[FRONT - 1] = last;
    begin = last === SPACE ? FRONT - 1 : FRONT;
  }
  mark('end');
  process.reallyExit(0);
};
module.exports.makeArea = makeArea;
