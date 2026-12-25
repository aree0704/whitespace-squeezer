#!/usr/bin/env python3
"""How long V8 compiles a program's loop: median over runs of the sum of its own figures.

python3 tests/compile.py .work/set-a/scripts.in 15 main.ts other/main.ts ...
"""
import os
import re
import statistics
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
case, runs, programs = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
results = {program: [] for program in programs}
for _ in range(runs):
    for program in programs:
        done = subprocess.run(
            [sys.executable, os.path.join(HERE, "once.py"), case, program, "--trace-opt", "--trace-deopt"],
            stdout=subprocess.PIPE, text=True, check=True)
        times = re.findall(r"took ([\d.]+), ([\d.]+), ([\d.]+) ms", done.stdout)
        results[program].append((sum(float(t) for three in times for t in three), len(times), done.stdout.count("bailout")))
for program, rows in results.items():
    print(f"{program:32} {statistics.median(r[0] for r in rows):6.3f} ms, "
          f"{statistics.median(r[1] for r in rows)} compilations, {statistics.median(r[2] for r in rows)} deopts")
