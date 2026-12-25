// Seeded generator: ten files like the hidden ones, each with its expected answer.
// node tests/generate.ts <directory> <seed>
// Input and answer are both written from the plan (words, runs, line ends).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MB = 1_000_000;

const SIZES: Record<string, number> = {
  mixed: 8.5 * MB,
  empty: 0,
  blanklines: 1.6 * MB,
  clean: 8.7 * MB,
  code: 5.4 * MB,
  longlines: 5.6 * MB,
  scripts: 3.6 * MB,
  shortwords: 2.2 * MB,
  tabs: 3.6 * MB,
  tables: 3.8 * MB,
};

const directory = process.argv[2];
let seed = Number(process.argv[3] ?? 1);

function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
}
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)];

class Plan {
  input = Buffer.alloc(10 * MB);
  answer = Buffer.alloc(10 * MB);
  at = 0;
  out = 0;
  lineHasWord = false;
  runWaits = false;
  borders: number[] = [];
  turn = 0;

  constructor(size: number) {
    for (let i = 1; i <= 8; i++) this.borders.push(i * 65536);
    for (let i = 1048576; i < size; i += 1048576) this.borders.push(i);
    for (let i = MB; i < size; i += MB) this.borders.push(i);
    this.borders.sort((a, b) => a - b);
  }

  word(text: string) {
    if (this.runWaits && this.lineHasWord) this.answer[this.out++] = 0x20;
    this.runWaits = false;
    this.lineHasWord = true;
    this.at += this.input.write(text, this.at);
    this.out += this.answer.write(text, this.out);
    this.border();
  }

  run(blanks: string) {
    this.at += this.input.write(blanks, this.at);
    this.runWaits = true;
  }

  end() {
    this.input[this.at++] = 0x0a;
    this.answer[this.out++] = 0x0a;
    this.runWaits = false;
    this.lineHasWord = false;
  }

  // Near a likely piece border, put something across it, by turns.
  border() {
    while (this.borders.length > 0 && this.borders[0] <= this.at + 40) {
      const target = this.borders.shift()!;
      const gap = target - this.at;
      if (gap < 12) continue;
      const kind = this.turn++ % 6;
      const before = [3, 5, 0, 1, 2, 4][kind];
      this.input.fill(0x78, this.at, this.at + gap - before);
      this.answer.fill(0x78, this.out, this.out + gap - before);
      this.at += gap - before;
      this.out += gap - before;
      if (kind === 0) this.run('  \t \t ');
      else if (kind === 1) this.run('  \t  ');
      else if (kind === 2) this.run(' \t  ');
      else if (kind === 3) this.raw('é');
      else if (kind === 4) this.raw('😀');
      else {
        this.run(' \t ');
        this.end();
        this.run('\t  ');
      }
      if (kind === 3 || kind === 4) this.run(' ');
      this.word('border');
    }
  }

  raw(text: string) {
    this.at += this.input.write(text, this.at);
    this.out += this.answer.write(text, this.out);
  }
}

const LETTERS = 'eeeeetttaaaooinnsshrdlucmfwypvbgkjqxz';
const CAPITALS = 'ABCDEFGHIKLMNOPRSTUVW';
function latin(low: number, high: number): string {
  let text = random() < 0.08 ? pick([...CAPITALS]) : '';
  const length = between(low, high);
  while (text.length < length) text += LETTERS[Math.floor(random() * LETTERS.length)];
  return text;
}
function proseWord(): string {
  let text = random() < 0.2 ? latin(1, 3) : latin(4, 15);
  if (random() < 0.1) text += pick([',', '.', ';', '!', '?', ':']);
  return text;
}
function letters(first: number, last: number, low: number, high: number): string {
  let text = '';
  for (let length = between(low, high); length > 0; length--) text += String.fromCodePoint(between(first, last));
  return text;
}
const ACCENTED = ['à', 'été', 'Ångström', 'naïve', 'çà', 'Zürich', 'señor', 'Čapek', 'Łódź', 'coöperate', 'voilà', 'Ċ', 'Ġ'];
const ODD_SPACES = ['\u00a0', '\u1680', '\u2000', '\u2003', '\u200a', '\u202f', '\u205f', '\u3000', '\u180e', '\u200b', '\u0085', '\u2028', '\u2029', '\ufeff', '\v', '\f'];
const EMOJI = ['😀', '🚀', '🌍', '👍🏽', '🎉', '❤️'];
function scriptWord(): string {
  const choice = random();
  if (choice < 0.24) return letters(0x430, 0x44f, 2, 11);
  if (choice < 0.42) return letters(0x3b1, 0x3c9, 2, 10);
  if (choice < 0.58) return letters(0x4e00, 0x9fa0, 1, 6);
  if (choice < 0.7) return letters(0x3041, 0x3096, 2, 7);
  if (choice < 0.88) return pick(ACCENTED);
  if (choice < 0.94) return pick(EMOJI);
  return pick(ODD_SPACES);
}
function mixedRun(low: number, high: number): string {
  let text = '';
  for (let length = between(low, high); length > 0; length--) text += random() < 0.6 ? ' ' : '\t';
  return text;
}
const spaces = (count: number) => ' '.repeat(count);

type Kind = (plan: Plan) => void;

function words(plan: Plan, count: number, word: () => string, blanks: () => string) {
  for (let i = 0; i < count; i++) {
    if (i > 0) plan.run(blanks());
    plan.word(word());
  }
}

// The odd lines every file holds, whatever its kind.
const SPECIAL: Kind[] = [
  plan => { words(plan, between(3, 12), proseWord, () => '\t'); plan.end(); },
  plan => { words(plan, between(3, 12), proseWord, () => mixedRun(1, 6)); plan.end(); },
  plan => { plan.run(mixedRun(1, 9)); words(plan, between(1, 9), proseWord, () => ' '); plan.run(mixedRun(1, 9)); plan.end(); },
  plan => { plan.run(pick([' ', '\t', mixedRun(1, 9)])); words(plan, between(1, 9), proseWord, () => ' '); plan.end(); },
  plan => { words(plan, between(1, 9), proseWord, () => ' '); plan.run(pick([' ', '\t', mixedRun(1, 9)])); plan.end(); },
  plan => { plan.run(mixedRun(1, 20)); plan.end(); },
  plan => { for (let i = between(1, 4); i > 0; i--) plan.end(); },
  plan => { words(plan, between(3, 9), () => pick(ODD_SPACES), () => pick([' ', '\t', '  '])); plan.end(); },
  plan => { words(plan, between(3, 12), scriptWord, () => ' '); plan.end(); },
  plan => { plan.word(latin(1, 5)); plan.run(random() < 0.5 ? spaces(between(100, 1500)) : mixedRun(100, 1500)); plan.word(latin(1, 5)); plan.end(); },
  plan => { plan.word(pick(['x', '}', '1', 'é'])); plan.end(); },
  plan => { plan.word('say'); plan.run(' '); plan.word('"'); plan.run('   '); plan.word('quoted'); plan.run(' \t '); plan.word('"\\t"'); plan.end(); },
];

const prose: Kind = plan => {
  const start = plan.at;
  const width = between(50, 110);
  plan.word(proseWord());
  while (plan.at - start < width) {
    plan.run(' ');
    plan.word(proseWord());
  }
  plan.end();
};

const blankLines: Kind = plan => {
  const choice = random();
  if (choice < 0.5) plan.end();
  else if (choice < 0.72) { plan.run(mixedRun(1, 12)); plan.end(); }
  else {
    if (random() < 0.6) plan.run(mixedRun(1, 10));
    words(plan, between(1, 4), proseWord, () => ' ');
    if (random() < 0.6) plan.run(mixedRun(1, 10));
    plan.end();
  }
};

let depth = 1;
const CODE = ['const', 'return', 'if', 'else', 'for', '=', '=>', '{', '}', '();', '+=', '===', 'value', 'index', 'items.length', 'state.next(index)', 'null', '0;', '//'];
const code: Kind = plan => {
  depth = Math.max(0, Math.min(6, depth + between(-1, 1)));
  if (random() < 0.1) { plan.end(); return; }
  if (depth > 0) plan.run((plan.turn + (plan.at >> 14)) % 2 ? '\t'.repeat(depth) : spaces(depth * 4));
  const aligned = random() < 0.15;
  words(plan, between(1, 8), () => (random() < 0.6 ? pick(CODE) : latin(3, 12)), () => (aligned ? spaces(between(1, 12)) : ' '));
  if (random() < 0.08) plan.run(mixedRun(1, 4));
  plan.end();
};

const scripts: Kind = plan => {
  words(plan, between(4, 18), scriptWord, () => (random() < 0.9 ? ' ' : mixedRun(1, 4)));
  plan.end();
};

const shortWords: Kind = plan => {
  words(plan, between(8, 40), () => latin(1, 2), () => mixedRun(1, 3));
  plan.end();
};

const fields: Kind = plan => {
  words(plan, between(8, 18), () => (random() < 0.5 ? String(between(0, 99999)) : latin(2, 10)), () => {
    const choice = random();
    return choice < 0.75 ? '\t' : choice < 0.85 ? '\t\t' : choice < 0.93 ? mixedRun(2, 4) : ' ';
  });
  plan.end();
};

let columns = [12, 9, 16, 8, 10];
const table: Kind = plan => {
  if (random() < 0.02) columns = Array.from({ length: between(4, 9) }, () => between(6, 22));
  for (const width of columns) {
    const text = random() < 0.5 ? latin(2, Math.min(12, width - 1)) : (random() * 10 ** between(1, 4)).toFixed(random() < 0.5 ? 2 : 0);
    const right = random() < 0.3;
    if (right) plan.run(spaces(Math.max(1, width - text.length)));
    plan.word(text);
    if (!right) plan.run(spaces(Math.max(1, width - text.length)));
  }
  plan.end();
};

function manySections(kinds: Kind[]): Kind {
  let current = pick(kinds);
  let left = 0;
  return plan => {
    if (left-- <= 0) {
      current = pick(kinds);
      left = between(40, 400);
      if (random() < 0.05) { words(plan, between(5000, 15000), proseWord, () => ' '); plan.end(); }
    }
    current(plan);
  };
}

const KINDS: Record<string, () => Kind> = {
  mixed: () => manySections([prose, prose, blankLines, prose, code, scripts, shortWords, fields, table]),
  blanklines: () => blankLines,
  clean: () => prose,
  code: () => code,
  longlines: () => prose,
  scripts: () => scripts,
  shortwords: () => shortWords,
  tabs: () => fields,
  tables: () => table,
};

const STARTS: Kind[] = [
  plan => plan.word('Start'),
  plan => { plan.run(' \t '); plan.word('start'); },
  plan => { plan.run(' \t '); plan.end(); },
  plan => { plan.end(); plan.end(); },
  plan => plan.word('\ufeff'),
];
const ENDS: Kind[] = [
  plan => { plan.word('end'); plan.end(); },
  plan => plan.word('end'),
  plan => { plan.word('end'); plan.run(' \t  '); },
  plan => { plan.end(); plan.run('  \t '); },
  plan => { plan.word('end'); plan.end(); plan.end(); plan.end(); },
];

function longLines(plan: Plan, size: number) {
  let line = 0;
  while (plan.at < size && line < 11) {
    const count = between(40_000, Math.min(120_000, 40_000 + Math.floor((size - plan.at) / 7)));
    for (let i = 0; i < count && plan.at < size; i++) {
      if (i > 0) plan.run(random() < 0.002 ? mixedRun(2, random() < 0.05 ? 5000 : 40) : ' ');
      plan.word(proseWord());
      if (i === 1000 && line === 1) { plan.run(spaces(200_000)); plan.word('after'); }
      if (i === 2000 && line === 3) { plan.run(mixedRun(200_000, 200_000)); plan.word('after'); }
    }
    plan.end();
    line++;
    for (let i = 0; i < 70; i++) { prose(plan); if (i % 3 === 0) pick(SPECIAL)(plan); }
  }
}

mkdirSync(directory, { recursive: true });
Object.keys(SIZES).forEach((name, index) => {
  const size = SIZES[name];
  const plan = new Plan(size);
  if (size > 0) {
    STARTS[index % STARTS.length](plan);
    if (name === 'longlines') longLines(plan, size);
    else {
      const kind = KINDS[name]();
      const every = name === 'clean' ? 0.004 : 0.02;
      while (plan.at < size) {
        kind(plan);
        if (random() < every) pick(SPECIAL)(plan);
      }
    }
    ENDS[(index * 2) % ENDS.length](plan);
  }
  writeFileSync(join(directory, `${name}.in`), plan.input.subarray(0, plan.at));
  writeFileSync(join(directory, `${name}.out`), plan.answer.subarray(0, plan.out));
});
