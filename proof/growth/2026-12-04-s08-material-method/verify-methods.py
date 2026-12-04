"""Independently recompute capacity and utilization with exact Python fractions."""

from fractions import Fraction
import json
from math import isclose
from pathlib import Path
import subprocess


def case(material, quantity, unit, demand, capacity, factor):
    method = f"Synthetic {material} benchmark"
    row = dict(memberId="Member M", loadCase="Case C", condition=f"Supplied {material} condition",
               method=method, methodIssuer="Synthetic issuer", methodRevision="A", methodSource=f"{method}, sheet 1",
               limitations=f"{material} condition only. Assembly A under case C.",
               equation="Direct supplied capacity" if factor is None else "Capacity times supplied factor",
               quantity=quantity, demand=demand, demandUnit=unit, demandSource="Force sheet",
               capacity=capacity, capacityUnit=unit, capacitySource="Capacity sheet",
               factor=factor or "", factorSource="" if factor is None else "Factor table 1", calculated=True)
    return dict(material=material, records={material: row})


cases = [case("Timber", "Force", "kN", "6", "12", "0.75"),
         case("Masonry", "Stress", "MPa", "7.5", "6", None),
         case("Composite", "Moment", "kip ft", "18", "15", "1.2")]
for material in ["Timber", "Masonry", "Composite"]:
    for quantity, unit in [("Force", "lbf"), ("Moment", "kN m"), ("Stress", "psi")]:
        for demand in ["0", "1.005", "24.625"]:
            for factor in [None, ".815"]:
                cases.append(case(material, quantity, unit, demand, "18.735", factor))

program = """
import fs from 'node:fs';
import { evaluateMaterialMethodCheck } from './src/studio/industries/structural/materialMethodCheck.ts';
process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')).map(evaluateMaterialMethodCheck)));
"""
root = Path(__file__).resolve().parents[3]
run = subprocess.run(["node", "--experimental-strip-types", "--input-type=module", "-e", program],
                     input=json.dumps(cases), cwd=root, capture_output=True, text=True, check=True)
results = json.loads(run.stdout)
for source, result in zip(cases, results, strict=True):
    row = source["records"][source["material"]]
    assert result["status"] == "draft-unverified" and source["material"] == result["material"]
    effective = Fraction(row["capacity"])
    if row["factor"]:
        effective *= Fraction(row["factor"])
        assert result["factor"] == {"value": row["factor"], "source": row["factorSource"]}
    else:
        assert result["factor"] is None
    ratio = Fraction(row["demand"]) / effective
    assert isclose(result["effectiveCapacity"], float(effective), rel_tol=1e-15, abs_tol=0)
    assert isclose(result["utilization"], float(ratio), rel_tol=1e-15, abs_tol=0)
    assert result["relation"] == ("above" if ratio > 1 else "below" if ratio < 1 else "at")
    for key in ("limitations", "method", "methodIssuer", "methodRevision", "methodSource", "condition", "equation"):
        assert result[key] == row[key]
print(f"{len(results)} material records matched exact capacity, utilization, comparison and declared scope.")
