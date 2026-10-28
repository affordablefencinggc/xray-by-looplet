"""Break each review fix on purpose, one change at a time, run the tests that guard it, and restore the committed file with git. Prints RED (with the failing tests) or GREEN.

Run from the repository root on a clean tree:  python proof/growth/2026-10-28-plan-shorthand-fixes/analysis/breaks.py
"""
import os
import re
import subprocess

OT = "engine/python/xray/opening_tags.py"
PT = "engine/python/xray/plan_trace.py"
NOTES = "src/studio/planTraceNotes.ts"
SCHEMA = "src/studio/sourceBuilding.ts"
PY_TESTS = ["xray.test_opening_tags", "xray.test_plan_trace"]
TS_TESTS = ["src/studio/planTraceNotes.test.ts", "src/lib/planTrace.server.test.ts"]
BREAKS = [
    ("shorthand read before the schedule again", OT,
     "    marked = _read_marks(textpage, pieces, flats, view, transform)\n    if marked:\n        return marked\n    return _read_shorthand(textpage, pieces, flats, box_of, view, transform)",
     "    short = _read_shorthand(textpage, pieces, flats, box_of, view, transform)\n    if short:\n        return short\n    return _read_marks(textpage, pieces, flats, view, transform)"),
    ("turned-text runs joined from the raw lines again", OT,
     "[flats[i] for i in run], [pieces[i].start() + pieces[i].group(0).index(flats[i]) for i in run]",
     "[pieces[i].group(0) for i in run], [pieces[i].start() for i in run]"),
    ("any tag near an opening is beside, whatever its width", PT,
     "beside_tags = [tag for tag in unmatched_tags if near(tag) and not any(width_fits(tag, gap) for gap in near(tag))]",
     "beside_tags = [tag for tag in unmatched_tags if near(tag)]"),
    ("no tag is ever beside", PT,
     "beside_tags = [tag for tag in unmatched_tags if near(tag) and not any(width_fits(tag, gap) for gap in near(tag))]",
     "beside_tags = []"),
    ("tags beside are still called missing", PT,
     "away_tags = [tag for tag in unmatched_tags if not any(tag is other for other in beside_tags)]",
     "away_tags = list(unmatched_tags)"),
    ("the summary drops the beside counts", PT,
     "**({'besideWindows': beside_windows} if beside_windows else {}), **({'besideDoors': beside_doors} if beside_doors else {}),",
     ""),
    ("stacking drops the beside counts", PT,
     "                                  **({'besideWindows': sum(t.get('besideWindows', 0) for t in tags)} if any(t.get('besideWindows') for t in tags) else {}),\n",
     ""),
    ("the note states the code's type as fact again", PT,
     '(a {tag["kind"]} by its code "{tag["code"]}", which usually means a {tag["type"]}; the sheet prints no legend; \'',
     '({tag["type"]}; \''),
    ("the assumptions call SD a sectional door again", PT,
     'reads as a door 2100 high and 2400 wide)',
     'is a sectional door 2100 high and 2400 wide)'),
    ("the view's beside sentence is never said", NOTES, "(beside > 0 ? ` ${beside}", "(false ? ` ${beside}"),
    ("the view counts beside tags as missing", NOTES, "const lost = missingWindows + missingDoors;", "const lost = tags.unmatchedWindows + tags.unmatchedDoors;"),
    ("the schema refuses the beside counts", SCHEMA, "          besideDoors: z.number().int().positive().optional(),\n", ""),
]


def run_tests(rel):
    if rel.endswith(".py"):
        result = subprocess.run(["python", "-B", "-m", "unittest", *PY_TESTS], cwd="engine/python", capture_output=True, text=True, timeout=900,
                                env={**os.environ, "PYTHONPATH": "."})
        return re.findall(r"^(?:FAIL|ERROR): (\w+)", result.stderr, re.M) + (["(import failed)"] if "SyntaxError" in result.stderr else [])
    result = subprocess.run(["node", "--experimental-strip-types", "--test", "--test-reporter=tap", *TS_TESTS], capture_output=True, text=True, encoding="utf-8", timeout=900)
    return sorted(set(re.findall(r"^not ok \d+ - (.+)$", result.stdout, re.M)))


for name, rel, old, new in BREAKS:
    text = open(rel, newline="").read()
    crlf = "\r\n" in text
    text = text.replace("\r\n", "\n")
    if text.count(old) != 1:
        print(f"!! {name}: the line to break was found {text.count(old)} times")
        continue
    broken = text.replace(old, new)
    open(rel, "w", newline="").write(broken.replace("\n", "\r\n") if crlf else broken)
    try:
        red = run_tests(rel)
        print(("RED  " if red else "GREEN"), name, "->", red[:5], "..." if len(red) > 5 else "", flush=True)
    finally:
        subprocess.run(["git", "checkout", "--", rel])
