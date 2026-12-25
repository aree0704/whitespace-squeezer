#!/usr/bin/env python3
"""Where the CPU time of a run goes: medians of the CPU time (all threads) between marks.

python3 tests/stages.py .work/set-a clean,tabs 20 lab/08-word-pack.cjs ...
Works with programs that call globalThis.mark(stage), as lab/frame.cjs does.
"""
import json
import os
import statistics
import subprocess
import sys

data, cases, runs, programs = sys.argv[1], sys.argv[2].split(","), int(sys.argv[3]), sys.argv[4:]
data = os.path.abspath(data)
work = os.path.join(data, "stages")
os.makedirs(os.path.join(work, "out"), exist_ok=True)
os.sched_setaffinity(0, {3})

LAUNCHER = """
const table = {};
let then = process.cpuUsage();
globalThis.mark = stage => {
  const now = process.cpuUsage();
  table[stage] = (table[stage] || 0) + now.user + now.system - then.user - then.system;
  if (stage === 'end') console.error(JSON.stringify(table));
  then = process.cpuUsage();
};
require('PROGRAM');
"""

for case in cases:
    source = os.path.join(work, case)
    os.makedirs(source, exist_ok=True)
    link = os.path.join(source, case + ".in")
    if not os.path.exists(link):
        os.link(os.path.join(data, case + ".in"), link)
results = {}
for run in range(runs):
    for case in cases:
        for program in programs:
            launcher = os.path.join(work, "main.ts")
            with open(launcher, "w") as file:
                file.write(LAUNCHER.replace("PROGRAM", os.path.abspath(program)))
            environment = {
                "PATH": os.environ["PATH"],
                "MAKEFUN_INPUT_DIR": os.path.join(work, case),
                "MAKEFUN_OUTPUT_DIR": os.path.join(work, "out"),
            }
            done = subprocess.run(["node", launcher], env=environment, stderr=subprocess.PIPE, check=True)
            results.setdefault((case, program), []).append(json.loads(done.stderr))
for (case, program), tables in results.items():
    stages = list(tables[0])
    parts = [f"{stage} {statistics.median(t.get(stage, 0) for t in tables) / 1000:.2f}" for stage in stages]
    total = statistics.median(sum(t.values()) for t in tables) / 1000
    print(f"{case:11}{os.path.basename(program):22} total {total:6.2f} | " + ", ".join(parts))
