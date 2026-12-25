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
| No table for an empty file; `process.reallyExit` | no difference | | no | too little to see |
| A `package.json` beside main.ts (ends the search for one) | +0.1 a run [-0.3, +0.5] | +0.3 | no | no difference |

The whole of it, on an empty file: first entry 11.5 ms, now 2.2 ms (227 rounds).

## Getting the loop compiled

| Idea | CPU | Wall clock | Kept? | Why |
|---|---|---|---|---|
| `v8.setFlagsFromString('--no-concurrent-recompilation')` | +2.5 a run | +2.5 | no | loading `v8` costs that; the flag comes too late anyway |
| that, no OSR, eager feedback, warm-up | +3.4 a run | +3.4 | no | same |
| Short real pieces first, no rest | +1.3 a run | +1.3 | no | compiler and interpreter share the CPU |
| Sample calls, then a fixed rest of 2 ms | -3.1 a run [-4.1, -1.7] | -2.7 | as below | one compilation, no deopt, CPU left to the compiler |
| The same, rest until a call is fast | like the fixed rest | same | **yes** | fits a slower machine |
| Sample of mostly clean words | -0.2 a run, not certain | -0.3 | **yes** | V8 counts rounds; clean rounds take half the time |
| First rest of 1.5 ms, then steps of 0.5 | small, measured only together with another change | | **yes** | fewer wake-ups while the compiler works |
| First rest of 1.0 or 2.5 ms | +0.05 or -0.09 a run | +0.06 or +0.35 | no | 1.5 is the balance |
| Sample of 512 bytes, 2 KiB, 4 KiB instead of 1 KiB | +0.2, +0.3, +1.7 a run | +8.9, +0.2, +12.3 | no | with 512 bytes and 4 KiB all 30 calls seem to be used up; not looked into |
| Function parsed at once (in brackets) | -0.06 a run | -0.05 | no | not worth the odd form |
| **No peeling** of the long loop, by a short loop inside it | -4.0 the set [-9.9, -1.3] | -4.0 [-6.6, -0.2] | **yes** | compiling 1.87 -> 1.75 ms, and the loop itself is faster. Set B, 59 rounds: -2.6 [-5.1, +1.6]; a third, new set, 124 rounds: -4.6 [-7.0, -2.0] |
| Seven compiler passes and peeling off by flags, through `require('v8')` | +0.9 a run | +1.0 | no | compiling 1.88 -> 1.16 ms, but loading `v8` costs 2.1 |
| The same flags through `process.binding('v8')` | -0.9 a run [-1.5, -0.4] | -0.8 | **no** | not a built-in module but a deprecated way to Node's internals, and its warning would have to be silenced; measured before the row "no peeling", which takes part of the same gain |
| Smaller forms of the same code (five tried) | compiling 1.73 to 1.97 ms | | no | no gain |

Checked besides: no garbage collection happens in a run, and `squeezeWords` is the only function
that V8 optimises.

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
| 09 clean words whole, others by pair outcomes | 46, later 44 | 121 | 125 | base of 10 | little code, fast both ways |
| two inner loops, one for each kind of word | 45 | worse by 17 in 3 files | +46 | no | twice the code, hot later; saves 5, costs 9 |
| inner loop over clean words, tabs behind the end | 43.9 | -0.9 [-6.3, +1.6] | -0.8 | replaced | the next row is simpler and faster |
| 10 one loop with a short one inside (the entry) | 42.1 | 105 | 110 | **yes** | no peeling, no end check for clean words |
| clean words two at a time | 44.0, against 44.7 | +30 | +102 | no | compiling +0.54 ms a run, and hot too late |
| one loop over both pairs, state in a register | 53.8 | | | no | the chain gets longer |
| design 10, the table knows tabs, lookups before the conversion | 43.4 and 43.9, against 43.2 and 42.5 | | | no | the conversion was not what the loop waits for |
| design 10, the way of the clean words first in the code | 42.6 and 43.0, against 42.3 and 42.6 | | | no | no gain |
| 11 windows of 64 bits (BigInt) | 487 | | | no | V8 allocates the BigInts |
| 12 `indexOf` and `copyWithin` | 319 | 478 | 481 | no | something changes every few bytes |
| latin1 string and regular expressions (`tests/regex.ts`) | | 841 | 842 | no | |

Smaller trials on design 09, all dropped: state kept in a register through a table (47.5 loop),
the two pairs as an inner loop (52.2; +1.7 in three files), skipping words of four spaces
(46.0; +1.5 [-1.1, +3.3]; in design 10, with another form of the loop, the same skip pays),
sending every word of a dense piece through the pairs (54.0), a way of its own for a lone tab
(45.3). Kept: a shorter test for tabs (-0.8) and one mask for "clean" (-1.5).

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
| 64, 128, 512 KiB again, in a warm process | +2.0, -0.5, +2.0 the set, all within the noise | 256 KiB | |
| Write whole pages only, the rest carried over | +6 the set, warm (writes alone: -1) | no | the source of each write is then at an odd address |
| The same with source and target both on a page border | +3 the set, warm | no | cause not found |
| Piece read to a cache-line or page border | +1.9, +1.5, within the noise | no | |

Reading 8.7 MB costs about 1.2 ms and writing it 2.5 ms: the floor for files.
