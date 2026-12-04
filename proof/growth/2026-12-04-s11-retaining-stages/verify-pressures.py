"""Recompute stage-specific heads, pressures and signed differences with exact fractions."""

from copy import deepcopy
from decimal import Decimal
from fractions import Fraction
import json
from math import isclose
from pathlib import Path
import subprocess


folder = Path(__file__).resolve().parent
fixture = json.loads((folder / "fixture.json").read_text(encoding="utf-8"))
forms = [fixture]
for system in ["Metric", "Imperial"]:
    for point in ["-4.125", "0", "100000000000000000.0001"]:
        for left_head in ["-2.5", "0", ".875"]:
            for right_head in ["-1", "0", "1.375"]:
                case = deepcopy(fixture["stages"][0])
                case["stageId"] = f"Independent {len(forms)}"
                case["units"] = system
                case["pointElevation"] = point
                for side, head, weight in [("retained", left_head, "10.125"), ("excavation", right_head, "11.75")]:
                    case[side].update(stageId=case["stageId"], units=system,
                                      waterElevation=format(Decimal(point) + Decimal(head), "f"), unitWeight=weight)
                forms.append(dict(stages=[case], calculated=True))

program = """
import fs from 'node:fs';
import { evaluateRetainingStages } from './src/studio/industries/structural/retainingStages.ts';
process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')).map(evaluateRetainingStages)));
"""
run = subprocess.run(["node", "--experimental-strip-types", "--input-type=module", "-e", program], cwd=folder.parents[2],
                     input=json.dumps(forms), text=True, capture_output=True, check=True)
count = 0
for supplied, result in zip(forms, json.loads(run.stdout), strict=True):
    assert result["status"] == "draft-unverified"
    for original, calculated in zip(supplied["stages"], result["stages"], strict=True):
        pressures = {}
        for side in ["retained", "excavation"]:
            reading = original[side]
            head = max(Fraction(0), Fraction(reading["waterElevation"]) - Fraction(original["pointElevation"]))
            pressures[side] = Fraction(reading["unitWeight"]) * head
            assert isclose(calculated[side]["head"], float(head), rel_tol=1e-15)
            assert isclose(calculated[side]["pressure"], float(pressures[side]), rel_tol=1e-15)
            for key in reading:
                assert calculated[side][key] == reading[key]
        difference = pressures["retained"] - pressures["excavation"]
        assert isclose(calculated["differential"], float(difference), rel_tol=1e-15)
        assert calculated["higherSide"] == ("retained" if difference > 0 else "excavation" if difference < 0 else "equal")
        assert calculated["physicalUnits"]["pressure"] == {"Metric": "kPa", "Imperial": "psf"}[original["units"]]
        count += 1
print(f"{count} stages, {count*5} head/pressure/difference values and {count} higher-side results matched Python Fraction.")
