// Is every answer right, byte for byte?
// node tests/verify.ts <part> [kit directory]
//   small     every string up to length 7 over space, tab, LF, a; 24,000 random small files
//   borders   runs, line ends and cut characters at every offset within 8 bytes of a border
//   examples  the kit's public examples and an empty file
// Whole runs of main.ts on the ten kinds are checked by tests/bench.py in its first round.
// The parts are independent; run them side by side.
import { closeSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { reference } from './reference.ts';

const load = createRequire(import.meta.url);
const [part, kit] = process.argv.slice(2);
const work = join(import.meta.dirname, '..', '.work', `verify-${part}`);
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const source = join(work, 'case.in');
const target = join(work, 'case.out');

let checked = 0;
function check(input: Buffer, pieceSizes: number[], run: (from: string, to: string, piece: number) => number[]) {
  const wanted = reference(input);
  writeFileSync(source, input);
  for (const pieceSize of pieceSizes) {
    run(source, target, pieceSize).forEach(file => closeSync(file));
    const got = readFileSync(target);
    checked++;
    if (!got.equals(wanted)) {
      console.log(`WRONG with pieces of ${pieceSize}`);
      console.log('input ', JSON.stringify(input.toString('latin1').slice(0, 200)));
      console.log('wanted', JSON.stringify(wanted.toString('latin1').slice(0, 200)));
      console.log('got   ', JSON.stringify(got.toString('latin1').slice(0, 200)));
      process.exit(1);
    }
  }
}

let seed = 4242;
const random = (below: number) => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return Math.floor((seed / 0x80000000) * below);
};

if (part === 'small') {
  const { squeezeFile, PIECE } = load('../squeeze.cjs');
  const letters = [' ', '\t', '\n', 'a'];
  for (let length = 0; length <= 7; length++) {
    for (let number = 0; number < 4 ** length; number++) {
      let text = '';
      for (let i = 0, rest = number; i < length; i++, rest >>= 2) text += letters[rest & 3];
      check(Buffer.from(text), length < 6 ? [1, 2, 3, PIECE] : [PIECE], squeezeFile);
    }
  }
  // Long runs of spaces alone, at every place in a word and between all kinds of neighbours.
  const sides = ['', 'a', '\n', '\t', 'a ', '\n ', '\v', '\u00a0'];
  for (let blanks = 1; blanks <= 40; blanks++) {
    for (let shift = 0; shift < 4; shift++) {
      for (const before of sides) {
        for (const after of sides) {
          check(Buffer.from('b'.repeat(shift) + before + ' '.repeat(blanks) + after), [PIECE], squeezeFile);
        }
      }
    }
  }
  const alphabet = [' ', '\t', '\n', 'a', '\u00a0', '😀'];
  const wide = [...alphabet, ' ', '\t', '\n', '\v', '\f', '\u0001', '\u0008', '\u000e', '\u001f', '!', '\u007f', '\u3000', '\u2028', '\u0085', '\ufeff', 'à'];
  for (let round = 0; round < 24000; round++) {
    const from = round % 3 === 0 ? wide : alphabet;
    let text = '';
    const size = random(61);
    while (Buffer.byteLength(text) < size) text += from[random(from.length)];
    check(Buffer.from(text), round % 4 === 0 ? [1 + random(20), PIECE] : [PIECE], squeezeFile);
  }
} else if (part === 'borders') {
  const { squeezeFile, PIECE } = load('../squeeze.cjs');
  const events = ['  \t \t  ', ' ', '\t', '\n', ' \n ', ' \t\n\t  \n', '\n\n\n', 'é', '\u3000', '😀', ' \u00a0 ', ' \v\t\f ', '  x', 'x  '];
  for (const border of [PIECE, 2 * PIECE]) {
    for (const event of events) {
      const bytes = Buffer.from(event);
      for (let shift = -8 - bytes.length; shift <= 8; shift++) {
        const head = Buffer.alloc(border + shift, 'ab cd ');
        check(Buffer.concat([head, bytes, Buffer.from('tail \t')]), [PIECE], squeezeFile);
      }
    }
  }
  // The same events, also as the end of the file, around the borders of short pieces and of
  // the system's pages.
  for (const border of [4096, 8192]) {
    for (const event of events) {
      const bytes = Buffer.from(event);
      for (let shift = -8 - bytes.length; shift <= 8; shift++) {
        const head = Buffer.alloc(border + shift, 'ab cd ');
        for (const tail of ['', 'tail \t']) {
          check(Buffer.concat([head, bytes, Buffer.from(tail)]), [1000, 4095, 4096, PIECE], squeezeFile);
        }
      }
    }
  }
  for (const blanks of [4095, 4096, 4097, PIECE - 1, PIECE, PIECE + 1, 3 * PIECE + 5]) {
    for (const [before, after] of [['a', 'b'], ['a', '\nb'], ['\n', 'b'], ['', ''], ['a', ''], ['a\n', '\n']]) {
      check(Buffer.concat([Buffer.from(before), Buffer.alloc(blanks, ' \t '), Buffer.from(after)]), [PIECE], squeezeFile);
    }
  }
} else {
  const { squeezeFile, PIECE } = load('../squeeze.cjs');
  const input = join(kit, 'examples', 'input');
  for (const name of readdirSync(input)) {
    const wanted = readFileSync(join(kit, 'examples', 'reference', name.replace('.in', '.out')));
    const bytes = readFileSync(join(input, name));
    if (!reference(bytes).equals(wanted)) throw new Error(`the reference is wrong on ${name}`);
    check(bytes, [PIECE, 7, 1000, 4096], squeezeFile);
  }
  check(Buffer.alloc(0), [PIECE], squeezeFile);
}
console.log(`${part}: ${checked} answers right`);
