'use strict';
// Squeezes the blanks of one file. main.ts hands over to this file, because plain
// CommonJS starts faster than an ES module and needs no type stripping.
//
// One buffer is used again and again: read a piece, squeeze it in place, write it.
// The only thing carried from piece to piece is the byte written last:
//   LF     we are at the start of a line, blanks go
//   space  a space is owed: it stays if text follows, it goes before an LF or at the end
//   other  we are after text
const fs = require('fs');

const PIECE = 1 << 18;
const FRONT = 16; // room before the piece for the byte written last
const SPACE = 0x20;
const LF = 0x0a;

// The state is a shift distance into the entries of the pair table.
const LINE = 0;
const TEXT = 8;
const OWED = 16;

// What two bytes (no tab) do in one state, in 8 bits:
//   bits 0..1 how far the output moves   bit 2 the owed space is overwritten
//   bits 3..4 the next state             bit 5 the first byte is not written
function outcome(state, first, second) {
  let back = 0;
  let count = 2;
  let skip = 0;
  if (first === SPACE) {
    if (state === TEXT) state = OWED;
    else skip = 1;
  } else {
    if (first === LF && state === OWED) back = 1;
    state = first === LF ? LINE : TEXT;
  }
  if (second === SPACE) {
    if (state === TEXT) state = OWED;
    else count = 1;
  } else {
    if (second === LF && state === OWED) {
      if (skip === 1) back = 1;
      else skip = 1;
    }
    state = second === LF ? LINE : TEXT;
  }
  return (count - skip - back) | back << 2 | state | skip << 5;
}

function outcomes(first, second) {
  return outcome(LINE, first, second) << LINE | outcome(TEXT, first, second) << TEXT | outcome(OWED, first, second) << OWED;
}

// Globals that are set once are constants to the optimising compiler: the addresses and
// lengths of these arrays go straight into the loop's machine code.
// Only the kind of a byte counts, so nine outcomes make the whole table of pairs.
const LETTER = 0x61;
// A row holds the 256 first bytes for one second byte: fill and copyWithin make the 256
// rows in C++, by doubling, and only the rows of the space and the LF differ.
globalThis.pairOutcomes = new Int32Array(65536);
function fillRow(second) {
  const row = second << 8;
  pairOutcomes.fill(outcomes(LETTER, second), row, row + 256);
  pairOutcomes[row | SPACE] = outcomes(SPACE, second);
  pairOutcomes[row | LF] = outcomes(LF, second);
}
fillRow(0); // any second byte that is text
for (let done = 256; done < 65536; done *= 2) pairOutcomes.copyWithin(done, 0, done);
fillRow(SPACE);
fillRow(LF);
globalThis.stateAfter = new Uint8Array(256).fill(TEXT);
stateAfter[SPACE] = OWED;
stateAfter[LF] = LINE;
const SAMPLE = FRONT + PIECE + 16; // the warm-up has its own place behind the piece
const SAMPLE_SIZE = 1024;
const TABS = 0x09090909; // stands behind the last word
const SAMPLE_OUT = SAMPLE + SAMPLE_SIZE + 16;
globalThis.area = Buffer.from(new ArrayBuffer(SAMPLE_OUT + SAMPLE_SIZE + 16));
globalThis.areaWords = new Int32Array(area.buffer);
globalThis.areaView = new DataView(area.buffer);

// Squeezes the words from..to of the area, writing from byte out on; returns the end of
// what was written. The output never passes the input, so one buffer is enough.
// The word at to must be TABS: it is never clean, so only the way of the other words needs
// an end check.
//
// Why two loops: V8 compiles the body of an innermost loop twice (it peels the first round
// off), and here that is only the short way of the clean words. Why the other way stands
// inside the inner loop: V8 calls a function hot after so many bytes of loop, counted from
// the end of a loop to its start, and this way each round counts in full.
function squeezeWords(from, to, out) {
  let at = from | 0; // |0 keeps these plain 32-bit integers in the compiled loop
  const stop = to | 0;
  let o = out | 0;
  let before = 0x80; // 0x80 when the byte before may be a blank or an LF
  words: for (;;) {
    for (;;) {
      let word = areaWords[at];
      at = (at + 1) | 0;
      // 0x80 in every byte of 0x20 or less. Exact: no borrow crosses a byte.
      const low = ~(((word | -0x7f7f7f80) - 0x21212121) | word) & -0x7f7f7f80;
      // Clean: no two such bytes side by side and none of them odd (a tab is odd). The
      // shift by 7 brings the lowest bit of every byte to its highest.
      if ((low & (low << 8 | before | word << 7)) !== 0) {
        if (at > stop) return o;
        before = low >>> 24;
        // 0x80 in every byte that is a tab, then those bytes become spaces.
        const tab = low & ~(((word & 0x7f7f7f7f) ^ 0x09090909) + 0x7f7f7f7f);
        word ^= Math.imul(tab >>> 7, 0x09 ^ 0x20); // a named constant would be read each time
        // Two pairs. What a store writes beyond the new o is overwritten by the next one.
        let found = pairOutcomes[word & 0xffff] >>> stateAfter[area[(o - 1) | 0]];
        areaView.setInt16((o - ((found >>> 2) & 1)) | 0, word >>> ((found >>> 2) & 8), true);
        o = (o + (found & 3)) | 0;
        found = pairOutcomes[word >>> 16] >>> (found & 24);
        areaView.setInt16((o - ((found >>> 2) & 1)) | 0, word >>> 16 >>> ((found >>> 2) & 8), true);
        o = (o + (found & 3)) | 0;
        continue words;
      }
      areaView.setInt32(o, word, true);
      o = (o + 4) | 0;
      before = low >>> 24;
    }
  }
}

// Gets the loop compiled before the first piece. V8 compiles a hot function on a second
// thread; with one CPU, going on in the interpreter meanwhile only takes that CPU away
// from the compiler. So: short calls until the function is hot, then rest until a call
// runs at compiled speed. The start of the text takes every path, so that the compiled
// code is never thrown away; the rest is clean, because V8 counts rounds of the loop and
// clean words make the quickest rounds.
function warmUp() {
  area.fill('clean', SAMPLE, SAMPLE + SAMPLE_SIZE);
  area.write('two  blanks\ttab \n\n \t lead\v \f x', SAMPLE);
  areaWords[(SAMPLE + SAMPLE_SIZE) >> 2] = TABS;
  const call = () => {
    const started = process.hrtime();
    squeezeWords(SAMPLE >> 2, (SAMPLE + SAMPLE_SIZE) >> 2, SAMPLE_OUT);
    return process.hrtime(started)[1];
  };
  const bell = new Int32Array(new SharedArrayBuffer(4)); // never rung: a sleep
  let slow = Infinity; // the quickest of the first calls, all of them interpreted
  for (let n = 0; n < 30; n++) {
    // V8 asks for the compilation at call 13; it takes 2 ms here, longer on a slower CPU.
    if (n > 14) Atomics.wait(bell, 0, 0, n === 15 ? 1.5 : 0.5);
    const time = call();
    if (n < 6) slow = Math.min(slow, time);
    else if (time < slow / 4) break;
  }
}

// The bytes FRONT..end of the area. The last word is filled up with text, which is
// written byte for byte and so can be taken off again.
function squeezePiece(end) {
  const fill = -end & 3;
  area.fill(LETTER, end, end + fill);
  areaWords[(end + fill) >> 2] = TABS;
  return squeezeWords(FRONT >> 2, (end + fill) >> 2, FRONT) - fill;
}

function writeAll(file, start, end) {
  while (start < end) start += fs.writeSync(file, area, start, end - start);
}

function squeezeFile(source, target, pieceSize) {
  const input = fs.openSync(source, 'r');
  const output = fs.openSync(target, 'w');
  let last = LF;
  let cold = true;
  for (;;) {
    const count = fs.readSync(input, area, FRONT, pieceSize, null);
    if (count === 0) break;
    if (cold && count === PIECE) warmUp(); // not worth it for a small file
    cold = false;
    area[FRONT - 1] = last;
    // An owed space stands just before the piece and is written with it.
    const begin = last === SPACE ? FRONT - 1 : FRONT;
    const end = squeezePiece(FRONT + count);
    last = area[end - 1];
    writeAll(output, begin, last === SPACE ? end - 1 : end);
  }
  return [input, output];
}

function main() {
  const from = process.env.MAKEFUN_INPUT_DIR || '/input';
  const to = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const name = fs.readdirSync(from).find(entry => entry.endsWith('.in'));
  squeezeFile(from + '/' + name, to + '/' + name.slice(0, -3) + '.out', PIECE);
  // Every write was synchronous and complete; leaving now saves the tear-down, and the
  // system closes both files.
  process.exit(0);
}

module.exports = { main, squeezeFile, PIECE };
