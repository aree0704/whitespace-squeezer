#!/usr/bin/env python3
"""Whole-process timing: CPU (user + system, from wait4) and wall clock.

python3 tests/bench.py --set .work/set-a --seconds 60 [--cases clean,code] name=path/main.ts ...

Every round runs each case with each program once, in random order, on one CPU.
A do-nothing program (tests/nothing.ts) runs beside them and is taken off.
The first program is the one the others are compared with (paired by round).
"""
import argparse
import os
import random
import statistics
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))


def run(command, environment, cpu):
    started = time.perf_counter()
    process = subprocess.Popen(
        command,
        env=environment,
        cwd="/",
        preexec_fn=lambda: os.sched_setaffinity(0, {cpu}),
        stdout=subprocess.DEVNULL,
    )
    _, status, usage = os.wait4(process.pid, 0)
    wall = time.perf_counter() - started
    process.returncode = os.waitstatus_to_exitcode(status)
    return process.returncode, (usage.ru_utime + usage.ru_stime) * 1000, wall * 1000


def interval(differences):
    """Median and a bootstrap 95% interval of it."""
    draw = random.Random(7)
    count = len(differences)
    medians = sorted(
        statistics.median(draw.choices(differences, k=count)) for _ in range(2000)
    )
    return statistics.median(differences), medians[50], medians[1949]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--set", required=True, help="directory with <case>.in and <case>.out")
    parser.add_argument("--seconds", type=float, default=60)
    parser.add_argument("--cases", default="")
    parser.add_argument("--cpu", type=int, default=3)
    parser.add_argument("--node", default="node")
    parser.add_argument("--unchecked", action="store_true", help="for start-up experiments that write nothing")
    parser.add_argument("programs", nargs="+")
    options = parser.parse_args()

    directory = os.path.abspath(options.set)
    cases = sorted(f[:-3] for f in os.listdir(directory) if f.endswith(".in"))
    if options.cases:
        cases = [case for case in cases if case in options.cases.split(",")]
    programs = {"nothing": os.path.join(HERE, "nothing.ts")}
    for item in options.programs:
        name, path = item.split("=", 1)
        programs[name] = os.path.abspath(path)

    work = os.path.join(directory, "bench")
    for name, path in programs.items():
        if path.endswith(".cjs"):  # a design of the lab: start it as an entry is started
            os.makedirs(os.path.join(work, "start", name), exist_ok=True)
            programs[name] = os.path.join(work, "start", name, "main.ts")
            with open(programs[name], "w") as launcher:
                launcher.write(f"require('{path}');\n")
    for case in cases:
        os.makedirs(os.path.join(work, "in", case), exist_ok=True)
        link = os.path.join(work, "in", case, case + ".in")
        if os.path.exists(link):
            os.remove(link)
        os.link(os.path.join(directory, case + ".in"), link)
    output = os.path.join(work, "out")
    os.makedirs(output, exist_ok=True)
    answers = {case: open(os.path.join(directory, case + ".out"), "rb").read() for case in cases}

    cpu_times = {(p, c): [] for p in programs for c in cases}
    wall_times = {(p, c): [] for p in programs for c in cases}
    began = time.time()
    rounds = 0
    while rounds < 3 or time.time() - began < options.seconds:
        jobs = [(p, c) for c in cases for p in programs]
        random.shuffle(jobs)
        for program, case in jobs:
            target = os.path.join(output, case + ".out")
            if os.path.exists(target):
                os.remove(target)
            environment = {
                "PATH": os.environ["PATH"],
                "MAKEFUN_INPUT_DIR": os.path.join(work, "in", case),
                "MAKEFUN_OUTPUT_DIR": output,
            }
            code, cpu, wall = run([options.node, programs[program]], environment, options.cpu)
            if code != 0:
                sys.exit(f"{program} on {case}: exit code {code}")
            if program != "nothing" and rounds == 0 and not options.unchecked:
                with open(target, "rb") as written:
                    if written.read() != answers[case]:
                        sys.exit(f"{program} on {case}: wrong answer")
            cpu_times[program, case].append(cpu)
            wall_times[program, case].append(wall)
        rounds += 1

    names = [p for p in programs if p != "nothing"]
    print(f"{rounds} rounds, ms above do-nothing, cpu/wall (medians)")
    print("case".ljust(12) + "".join(n.rjust(17) for n in ["(nothing)"] + names))
    for case in cases:
        zero_cpu = statistics.median(cpu_times["nothing", case])
        zero_wall = statistics.median(wall_times["nothing", case])
        line = case.ljust(12) + f"{zero_cpu:9.1f}/{zero_wall:6.1f}".rjust(17)
        for name in names:
            cpu = statistics.median(cpu_times[name, case]) - zero_cpu
            wall = statistics.median(wall_times[name, case]) - zero_wall
            line += f"{cpu:9.1f}/{wall:6.1f}".rjust(17)
        print(line)

    def totals(table, name):
        return [sum(table[name, case][r] for case in cases) for r in range(rounds)]

    base = {}
    print("sum over the cases:")
    for name in names:
        texts = []
        for label, table in (("cpu", cpu_times), ("wall", wall_times)):
            zero = totals(table, "nothing")
            own = totals(table, name)
            net = [a - b for a, b in zip(own, zero)]
            base.setdefault(label, own)
            middle, low, high = interval(net)
            text = f"{label} {middle:7.1f} [{low:.1f}, {high:.1f}]"
            if name != names[0]:
                middle, low, high = interval([a - b for a, b in zip(own, base[label])])
                text += f"  vs {names[0]} {middle:+.1f} [{low:+.1f}, {high:+.1f}]"
            texts.append(text)
        print("  " + name.ljust(12) + "   ".join(texts))


main()
