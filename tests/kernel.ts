// Steady speed of loop designs, in one process, without files: ms for each case and the sum.
// node tests/kernel.ts <set> <piece size> lab/03-word32.cjs ...
// Designs that take their buffer from globals find it there, set once, as in lab/frame.cjs.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join, resolve } from 'node:path';

const load = createRequire(import.meta.url);
const [set, pieceText, ...designs] = process.argv.slice(2);
const piece = Number(pieceText);
const CASES = ['blanklines', 'clean', 'code', 'longlines', 'mixed', 'scripts', 'shortwords', 'tables', 'tabs'];
const FRONT = 16;

type Squeeze = (bytes: Uint8Array, view: DataView, i: number, end: number, o: number) => number;

const { area, areaView } = load('../lab/frame.cjs').makeArea(FRONT + piece + 16);

function pass(squeeze: Squeeze, input: Buffer): number {
  let spent = 0;
  area[FRONT - 1] = 0x0a;
  for (let at = 0; at < input.length; at += piece) {
    const count = Math.min(piece, input.length - at);
    input.copy(area, FRONT, at, at + count);
    const started = process.hrtime.bigint();
    const o = squeeze(area, areaView, FRONT, FRONT + count, FRONT);
    spent += Number(process.hrtime.bigint() - started);
    area[FRONT - 1] = area[o - 1];
  }
  return spent / 1e6;
}

const inputs = CASES.map(name => readFileSync(join(set, `${name}.in`)));
console.log('design'.padEnd(20) + CASES.map(name => name.padStart(11)).join('') + '        sum');
for (const design of designs) {
  const squeeze: Squeeze = load(resolve(design));
  const best = inputs.map(() => Infinity);
  for (let round = 0; round < 7; round++) {
    inputs.forEach((input, index) => { best[index] = Math.min(best[index], pass(squeeze, input)); });
  }
  const sum = best.reduce((a, b) => a + b);
  console.log(basename(design).padEnd(20) + best.map(ms => ms.toFixed(2).padStart(11)).join('') + sum.toFixed(1).padStart(11));
}
