# Whitespace squeezer: four bytes a step, compiled before the first piece

[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/aree0704/whitespace-squeezer/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/leaderboard)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/aree0704/whitespace-squeezer/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)

`node main.ts` reads the one file `/input/<id>.in` and writes `/output/<id>.out`. Runs of
spaces and tabs inside a line become one space, runs at the start or end of a line go, line
feeds and every other byte stay. `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` replace the two
directories. It uses Node's built-in `fs` and nothing else.

## How it works

1. **A cheap start.** `main.ts` is one line that hands over to `squeeze.cjs`. An `import`
   would load the ES module loader (about 7 ms a run), and code in `main.ts` itself would have
   to go through type stripping (about 4 ms).
2. **One buffer.** The file is read in pieces of 256 KiB into the same buffer, squeezed in
   place and written.
3. **Four bytes a step.** Five operations mark every byte of a word that is 0x20 or less. If no
   two such bytes stand side by side and none is a tab, the word is stored as it is. A word of
   tabs stands behind the last word: it is never clean, so clean words need no end check.
4. **Other words by pairs.** Tabs become spaces, then each half of the word is looked up in a
   table of 65,536 pairs. An entry holds the outcome for all three states (line start, after
   text, a space is owed); the state is a shift distance that picks one. The output is written
   first and the position moves by 0, 1 or 2, so nothing here branches on the data.
5. **Words of four spaces are skipped** when the word before was four spaces too. The short
   loop that does it also keeps V8 from compiling the first round of the long loop apart,
   which it does only for loops without a loop inside: less to compile in every run.
6. **Compiled before the first piece.** V8 compiles a hot loop on a second thread. With one
   CPU, going on in the interpreter only slows that down. So the loop runs a few times on a
   built-in kilobyte that takes every way, then the program sleeps for 1.5 ms and on in steps
   of half a millisecond until a call runs at compiled speed. In every run looked at, that was
   one compilation and no deoptimisation.

## Why it is right

- The state after any byte depends only on the byte written last: an LF means line start, a
  space means a space is owed, anything else means text. A space is never written at a line
  start, so a space there can only be an owed one.
- An owed space is written at once and overwritten if an LF follows. At the end of a piece it
  is held back and carried over; at the end of the file it is dropped.
- A clean word needs no change: each blank in it is a single space with text on both sides
  (the neighbour in the next word is checked there), and each LF has text before it.
  Characters such as VT, FF or 0x01 count as "low" too; that only sends a word through the
  table, where they are text like any other.
- After a word of four spaces a space is owed or we are at a line start; four more spaces
  change neither.
- The mark for low bytes is exact, as no borrow crosses a byte: `(b | 0x80) - 0x21` stays
  positive. Bytes of 0x80 and more are never marked, so UTF-8 sequences are never touched and
  may be cut by a piece border.
- The output never passes the input, so working in place is safe.
- Each byte is handled a fixed number of times: long runs cost no more than text.

## Measured

Node 22.24.0, one CPU, milliseconds above a do-nothing `main.ts`, CPU / wall clock, medians of
22 rounds (set A) and 21 (set B). The ten files are generated after the description of the
hidden tests (43 MB). The design was tuned on set A; set B only served as a check.

| Kind | Set A: this | first version | regex | Set B: this | first version | regex |
|---|---:|---:|---:|---:|---:|---:|
| blank lines | 7.8 / 8.6 | 25.7 / 25.6 | 40.0 / 40.0 | 8.9 / 9.1 | 26.3 / 25.9 | 40.7 / 40.4 |
| clean text | 12.8 / 12.9 | 61.7 / 61.4 | 89.3 / 89.2 | 12.1 / 12.9 | 62.7 / 62.9 | 88.3 / 88.8 |
| code | 13.0 / 13.6 | 43.4 / 43.5 | 107.5 / 107.5 | 12.4 / 13.5 | 42.9 / 42.7 | 106.7 / 106.7 |
| empty | 3.2 / 2.9 | 11.2 / 10.9 | 9.3 / 9.1 | 1.8 / 1.7 | 11.4 / 11.6 | 9.9 / 9.8 |
| long lines | 8.0 / 8.6 | 47.1 / 46.8 | 56.4 / 56.2 | 9.2 / 9.7 | 46.4 / 46.6 | 57.3 / 57.5 |
| mixed | 14.8 / 15.4 | 61.6 / 61.6 | 142.5 / 142.4 | 15.4 / 16.5 | 62.4 / 62.5 | 181.7 / 182.1 |
| other scripts | 8.8 / 8.8 | 34.4 / 34.5 | 45.1 / 45.4 | 9.6 / 9.3 | 35.8 / 35.3 | 45.7 / 45.4 |
| short words | 10.6 / 11.2 | 32.6 / 32.6 | 131.5 / 131.5 | 9.5 / 9.5 | 32.9 / 32.4 | 133.1 / 133.2 |
| tables | 12.9 / 13.3 | 31.6 / 31.7 | 79.6 / 79.7 | 14.3 / 14.7 | 31.3 / 31.7 | 80.0 / 80.5 |
| tab-separated | 11.8 / 12.0 | 37.9 / 37.8 | 138.6 / 138.9 | 13.4 / 13.7 | 37.5 / 37.9 | 137.6 / 137.9 |
| **sum, median round** | **105.0 / 109.6** | 389.8 / 388.4 | 847.0 / 847.1 | **106.9 / 110.5** | 385.9 / 382.6 | 888.6 / 888.5 |

The cost of a run before any work, measured apart on the empty file over 227 rounds: 2.2 ms,
against 11.5 ms for the first version. A single figure in the table moves by a millisecond or
two from one occasion to the next.

`NOTES.md` lists every idea that was tried, with its figures; `lab/` holds the loop designs.

## Run the tests

```
node tests/generate.ts .work/set-a 101
node tests/verify.ts small
node tests/verify.ts borders
node tests/verify.ts examples <directory of the kit>
python3 tests/bench.py --set .work/set-a --seconds 60 entry=main.ts regex=tests/regex.ts
```

`verify.ts` compares with `tests/reference.ts`, a slow program that shares no code with the
entry: every string up to length 7 over space, tab, LF and `a`, 24,000 random small files, runs
of 1 to 40 spaces at every place in a word, every event at every offset around the borders of
pieces and pages, and the public examples. `bench.py`
checks each program's answers against the generator's before it times them.

## Licence

MIT, see `LICENSE`.
