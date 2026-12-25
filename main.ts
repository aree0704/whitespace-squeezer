// Whitespace squeezer: reads the one file /input/<id>.in, writes /output/<id>.out.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const inputDirectory: string = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDirectory: string = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name: string = readdirSync(inputDirectory).find(entry => entry.endsWith('.in'))!;

const input: Buffer = readFileSync(join(inputDirectory, name));
const output: Buffer = Buffer.allocUnsafe(input.length);

let length = 0;
let blankWaits = false; // a run was seen after text of this line
let lineHasText = false;
for (let i = 0; i < input.length; i++) {
  const byte = input[i];
  if (byte === 0x20 || byte === 0x09) {
    blankWaits = lineHasText;
  } else if (byte === 0x0a) {
    output[length++] = byte;
    blankWaits = false;
    lineHasText = false;
  } else {
    if (blankWaits) output[length++] = 0x20;
    output[length++] = byte;
    blankWaits = false;
    lineHasText = true;
  }
}
writeFileSync(join(outputDirectory, name.slice(0, -3) + '.out'), output.subarray(0, length));
