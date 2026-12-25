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
3. **Four bytes a step.** Six operations mark every byte of a word that is 0x20 or less. If no
   two such bytes stand side by side and none is a tab, the word is stored as it is.
4. **Other words by pairs.** Tabs become spaces, then each half of the word is looked up in a
   table of 65,536 pairs. An entry holds the outcome for all three states (line start, after
   text, a space is owed); the state is a shift distance that picks one. The output is written
   first and the position moves by 0, 1 or 2, so nothing here branches on the data.
5. **Compiled before the first piece.** V8 compiles a hot loop on a second thread. With one
   CPU, going on in the interpreter only slows that down. So the loop runs a few times on a
   built-in kilobyte that takes both ways, then the program sleeps in steps of half a
   millisecond until a call runs at compiled speed. The result is one compilation and no
   deoptimisation, whatever the file holds.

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
- The mark for low bytes is exact, as no borrow crosses a byte: `(b | 0x80) - 0x21` stays
  positive. Bytes of 0x80 and more are never marked, so UTF-8 sequences are never touched and
  may be cut by a piece border.
- The output never passes the input, so working in place is safe.
- Each byte is handled a fixed number of times: long runs cost no more than text.

## Measured

Node 22.24.0, one CPU, milliseconds above a do-nothing `main.ts`, CPU / wall clock, medians of
17 rounds. The ten files are generated after the description of the hidden tests (43 MB, 4.9
million runs; the hidden ones hold 3.8 million). Set B was never tuned on.

| Kind | Set A: this | first version | regex | Set B: this | first version | regex |
|---|---:|---:|---:|---:|---:|---:|
| blank lines | 9.0 / 9.3 | 26.1 / 26.1 | 40.5 / 40.5 | 7.8 / 8.1 | 25.8 / 25.7 | 41.4 / 41.4 |
| clean text | 11.6 / 11.8 | 60.8 / 60.9 | 88.2 / 88.1 | 13.1 / 13.5 | 64.1 / 64.3 | 87.6 / 87.9 |
| code | 12.7 / 13.0 | 41.5 / 41.6 | 106.8 / 106.9 | 12.8 / 13.1 | 42.1 / 42.3 | 107.5 / 107.6 |
| empty | 3.7 / 4.3 | 11.2 / 11.9 | 9.6 / 9.7 | 3.4 / 2.8 | 12.0 / 11.3 | 10.3 / 9.7 |
| long lines | 10.2 / 10.6 | 47.4 / 47.8 | 58.7 / 58.8 | 11.2 / 11.2 | 47.7 / 48.1 | 57.8 / 57.7 |
| mixed | 14.9 / 16.1 | 62.0 / 63.2 | 141.9 / 142.0 | 13.9 / 14.2 | 60.6 / 60.7 | 180.4 / 180.4 |
| other scripts | 8.1 / 8.6 | 35.6 / 35.5 | 44.4 / 44.4 | 8.1 / 8.4 | 34.3 / 34.6 | 46.1 / 46.3 |
| short words | 10.2 / 11.0 | 33.3 / 33.5 | 129.4 / 129.5 | 8.0 / 8.2 | 31.2 / 31.3 | 130.7 / 130.8 |
| tables | 15.8 / 15.8 | 30.9 / 30.6 | 80.1 / 79.7 | 13.8 / 14.1 | 31.8 / 32.5 | 80.6 / 80.6 |
| tab-separated | 12.0 / 13.4 | 36.4 / 36.5 | 142.0 / 142.9 | 13.0 / 13.0 | 37.1 / 38.0 | 140.1 / 140.2 |
| **sum, median round** | **107.6 / 111.3** | 387.7 / 387.8 | 841.4 / 842.4 | **104.5 / 108.4** | 387.5 / 387.6 | 875.4 / 874.8 |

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
entry: every string up to length 7 over space, tab, LF and `a`, 24,000 random small files,
every event at every offset around the piece borders, and the public examples. `bench.py`
checks each program's answers against the generator's before it times them.

## Licence

MIT, see `LICENSE`.
