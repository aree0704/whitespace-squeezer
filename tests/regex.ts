// For comparison only: the regular-expression way that the rules describe as the reference.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const from = process.env.MAKEFUN_INPUT_DIR || '/input';
const to = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(from)[0];
const text = readFileSync(`${from}/${name}`, 'latin1')
  .replace(/[ \t]{2,}|\t/g, ' ')
  .replace(/^ | $|(?<=\n) | (?=\n)/g, '');
writeFileSync(`${to}/${name.slice(0, -3)}.out`, text, 'latin1');
