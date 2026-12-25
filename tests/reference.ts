// The slow, obviously right answer. It shares no code with the entry.
// A file is cut at its LFs, each line into its words, and the words are joined again.
import { readFileSync, writeFileSync } from 'node:fs';

const SPACE = 0x20;
const TAB = 0x09;
const LF = 0x0a;

function wordsOf(line: number[]): number[][] {
  const words: number[][] = [];
  let word: number[] = [];
  for (const byte of line) {
    if (byte === SPACE || byte === TAB) {
      if (word.length > 0) words.push(word);
      word = [];
    } else {
      word.push(byte);
    }
  }
  if (word.length > 0) words.push(word);
  return words;
}

function linesOf(input: Uint8Array): number[][] {
  const lines: number[][] = [[]];
  for (const byte of input) {
    if (byte === LF) lines.push([]);
    else lines[lines.length - 1].push(byte);
  }
  return lines;
}

export function reference(input: Uint8Array): Buffer {
  const answer: number[] = [];
  linesOf(input).forEach((line, lineIndex) => {
    if (lineIndex > 0) answer.push(LF);
    wordsOf(line).forEach((word, wordIndex) => {
      if (wordIndex > 0) answer.push(SPACE);
      for (const byte of word) answer.push(byte);
    });
  });
  return Buffer.from(answer);
}

if (process.argv[1] === import.meta.filename && process.argv.length === 4) {
  writeFileSync(process.argv[3], reference(readFileSync(process.argv[2])));
}
