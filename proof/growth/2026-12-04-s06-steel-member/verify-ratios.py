"""Compare the TypeScript member results with independent exact Python fractions."""

import json
import math
from fractions import Fraction
from pathlib import Path
from random import Random
import subprocess


def check(name, action, demand, capacity, unit):
    return dict(name=name, action=action, demand=demand, capacity=capacity,
                demandUnit=unit, capacityUnit=unit,
                demandSource="Synthetic load sheet 1", capacitySource="Synthetic test table 2")


def member(rows, family="Hot-rolled steel"):
    return dict(memberId="Benchmark M", section="Synthetic profile", family=family,
                loadCase="Benchmark case", method="Synthetic capacity reference",
                methodRevision="A", checks=rows, calculated=True)


fixtures = [
    member([check("Tie", "Axial tension", "60", "120", "kN"),
            check("Web", "Shear", "54", "60", "kN"),
            check("Major-axis flexure", "Bending", "12", "8", "kN m")]),
    member([check("Compression", "Axial compression", "1200", "1600", "lbf"),
            check("Torsion", "Torsion", "0", "20", "lbf ft"),
            check("Shear", "Shear", "720", "960", "lbf")], "Cold-formed steel"),
    member([check("Exactly one", "Shear", "1", "1", "N"),
            check("Fractionally above", "Shear", "10000000000000001", "10000000000000000", "N")]),
]

rng = Random(601)
pairs = [("Axial tension", "N"), ("Axial compression", "kip"), ("Shear", "kN"),
         ("Bending", "N mm"), ("Torsion", "kip ft")]
for index in range(32):
    rows = []
    for action, unit in pairs:
        demand = f"{rng.randrange(1000)}.{rng.randrange(10000):04}"
        capacity = f"{rng.randrange(1, 1000)}.{rng.randrange(10000):04}"
        rows.append(check(action, action, demand, capacity, unit))
    fixtures.append(member(rows, ["Hot-rolled steel", "Cold-formed steel"][index % 2]))

program = """
import fs from 'node:fs';
import { evaluateSteelMemberCheck } from './src/studio/industries/structural/steelMemberCheck.ts';
const cases = JSON.parse(fs.readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(cases.map(evaluateSteelMemberCheck)));
"""
root = Path(__file__).resolve().parents[3]
run = subprocess.run(["node", "--experimental-strip-types", "--input-type=module", "-e", program],
                     cwd=root, input=json.dumps(fixtures), capture_output=True, text=True, check=True)
results = json.loads(run.stdout)
count = 0
for fixture, result in zip(fixtures, results, strict=True):
    assert result["status"] == "draft-unverified"
    expected = [Fraction(row["demand"]) / Fraction(row["capacity"]) for row in fixture["checks"]]
    peak = max(expected)
    governing = [row["name"] for row, ratio in zip(fixture["checks"], expected) if ratio == peak]
    assert result["governingChecks"] == governing
    for row, ratio in zip(result["checks"], expected, strict=True):
        assert math.isclose(row["utilization"], float(ratio), rel_tol=1e-15, abs_tol=0)
        assert row["governing"] == (ratio == peak)
        assert row["relation"] == ("below" if ratio < 1 else "above" if ratio > 1 else "at")
        count += 1
print(f"{len(results)} benchmark members, {count} ratios, relations and governing flags matched Python Fraction.")
