# Notes: every idea and what it measured

All figures: Node 22.24.0, one CPU (`taskset`-like affinity), milliseconds above a do-nothing
`main.ts`. "Set" is the sum over the ten generated files (43 MB, `tests/generate.ts`).
"Loop" is the steady speed of the loop alone for the same files (`tests/kernel.ts`), without
start, files and compiling. Whole-run figures come from `tests/bench.py` (wait4), and runs on
different occasions differ by a few milliseconds; differences are paired within one occasion.

## Start and end of a run

| Idea | CPU | Wall clock | Kept? | Why |
|---|---|---|---|---|
| `import ... from 'node:fs'` in main.ts | 8.0 a run | 7.8 | no | loads the ES module loader |
| `require('fs')` in main.ts | 1.4 a run | 1.3 | no | code in main.ts must be type-stripped |
| `require('./squeeze.cjs')` from a one-line main.ts | 1.3 a run | 1.2 | **yes** | neither cost |
| Whole program in main.ts, no import | +4.4 a run | +4.4 | no | stripping 8 KB of source |
| `createRequire`, `getBuiltinModule` to hand over | +0.3 [-0.4, +0.7] | +0.2 | no | no difference |
| Comments in main.ts removed | 0.0 [-0.4, +0.5] | 0.0 | no | no difference |
| `process.exit(0)` when all is written | -0.5 a run [-1.0, 0.0] | -0.5 | **yes** | skips the tear-down; documented |
| Table of pairs filled by JavaScript | about 20 a run | same | no | replaced by the next row |
| Table of pairs from nine outcomes, `fill` + `copyWithin` | about 0.1 a run | same | **yes** | C++ does the bulk |

## Getting the loop compiled

| Idea | CPU | Wall clock | Kept? | Why |
|---|---|---|---|---|
| `v8.setFlagsFromString('--no-concurrent-recompilation')` | +2.5 a run | +2.5 | no | loading `v8` costs that; the flag comes too late anyway |
| that, no OSR, eager feedback, warm-up | +3.4 a run | +3.4 | no | same |
| Short real pieces first, no rest | +1.3 a run | +1.3 | no | compiler and interpreter share the CPU |
| Sample calls, then a fixed rest of 2 ms | -3.1 a run [-4.1, -1.7] | -2.7 | as below | one compilation, no deopt, CPU left to the compiler |
| The same, rest until a call is fast | like the fixed rest | same | **yes** | fits a slower machine |
| Sample of mostly clean words | -0.2 a run, not certain | -0.3 | **yes** | V8 counts rounds; clean rounds take half the time |

## The loop

| Idea (file in `lab/`) | Loop | Set, CPU | Set, wall | Kept? | Why |
|---|---:|---:|---:|---|---|
| 01 byte table automaton | 87 | 201 | 204 | no | one table load per byte waits for the last |
| 02 table of pairs, three states | 54 | 354 | 354 | no | building the table |
| 03 word check through a DataView | 95 | 206 | 211 | no | tagged loop variables, slow way byte by byte |
| 04 speculative space, by comparison | 126 | 225 | 225 | no | branches on every blank |
| 05 automaton as a shift | 96 | 212 | 212 | no | array checks cost more than the chain |
| 06 pair table, constant globals, cheap build | 56 | 150 | 149 | no | still waits for each load |
| 08 clean words whole, others packed | 52 | 165 | 163 | no | more code to compile |
| 09 clean words whole, others by pair outcomes | 46 | 121 | 125 | **yes** | little code, fast both ways |
| 10 the same as two inner loops | 45 | worse by 17 in 3 files | +46 | no | twice the code, hot later; saves 5, costs 9 |
| 11 windows of 64 bits (BigInt) | 487 | | | no | V8 allocates the BigInts |
| 12 `indexOf` and `copyWithin` | 319 | 478 | 481 | no | something changes every few bytes |
| latin1 string and regular expressions (`tests/regex.ts`) | | 841 | 842 | no | |

Smaller trials on design 09, all dropped: state kept in a register through a table (47.5 loop),
the two pairs as an inner loop (52.2; +1.7 in three files), skipping words of four spaces
(46.0; +1.5 [-1.1, +3.3]), sending every word of a dense piece through the pairs (54.0).

What made the loop fast was mostly what V8 made of it:

- `x | 0` on parameters and sums: untagged integers, no overflow checks (clean text 7.5 -> 5.5);
- typed arrays as globals set once: address and length become constants (7.9 -> 5.9);
- a literal in the loop instead of a module-level constant, which is read each time.

## Memory and files

| Idea | CPU | Kept? | Why |
|---|---|---|---|
| Whole file, two buffers (first entry) | see README | no | page faults of fresh memory |
| One buffer, in place | | **yes** | the output never passes the input |
| Separate input and output areas in one buffer | loop +2 | no | more cache for nothing |
| Pieces of 32 KiB | +1.7 in 3 files [+0.1, +4.0] | no | more system calls |
| 64, 128, 512 KiB, 1 MiB against 256 KiB | no difference seen | 256 KiB | few calls, fits the cache |

Reading 8.7 MB costs about 1.2 ms and writing it 2.5 ms: the floor for files.
