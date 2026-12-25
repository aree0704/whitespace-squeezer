#!/usr/bin/env python3
"""One run of one program on one case, with extra flags for Node (to trace compiling).

python3 tests/once.py .work/set-a/tables.in lab/03-word32.cjs --trace-opt --trace-deopt
"""
import os
import shutil
import subprocess
import sys

case, program, flags = sys.argv[1], os.path.abspath(sys.argv[2]), sys.argv[3:]
work = os.path.join(os.path.dirname(os.path.abspath(case)), "once")
source = os.path.join(work, "in")
target = os.path.join(work, "out")
for directory in (source, target):
    os.makedirs(directory, exist_ok=True)
for old in os.listdir(source):
    os.remove(os.path.join(source, old))
shutil.copy(case, source)
if program.endswith(".cjs"):
    launcher = os.path.join(work, "main.ts")
    with open(launcher, "w") as file:
        file.write(f"require('{program}');\n")
    program = launcher
os.sched_setaffinity(0, {3})
environment = {"PATH": os.environ["PATH"], "MAKEFUN_INPUT_DIR": source, "MAKEFUN_OUTPUT_DIR": target}
result = subprocess.run(["node", *flags, program], env=environment, timeout=30)
print("exit code", result.returncode)
