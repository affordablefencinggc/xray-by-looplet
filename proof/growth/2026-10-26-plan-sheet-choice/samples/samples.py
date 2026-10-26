"""Topic 4: the plan trace on the public sample drawing sets in this repository (counts only). Run from the repository root:

    PYTHONPATH=engine/python python -B proof/growth/2026-10-26-plan-sheet-choice/samples/samples.py            (the sheet choice as it is now; writes samples.json)
    PYTHONPATH=engine/python python -B proof/growth/2026-10-26-plan-sheet-choice/samples/samples.py --old-score   (the sheet choice as it was before: raw counts and the title, no caps)

Each set goes through the same call the app makes (automatic mode, no page chosen). Only numbers are written, nothing from the drawings. The times are those of the machine it ran on.
"""
import base64
import hashlib
import json
import sys
import time
from pathlib import Path

from xray import plan_trace_protocol as proto

ROOT = Path(__file__).resolve().parents[4]
FILES = ["public/models/ruffles/source.pdf", "public/models/crown-wharf/source.pdf", "public/models/caroline/source.pdf"]


def old_score(scene, title_score):
    summary = scene["summary"]
    return int(summary["wallRuns"]) * 3 + int(summary["openings"]) * 5 + int(summary.get("ruleConfirmedWindows", 0)) * 3 + title_score


def main():
    old = "--old-score" in sys.argv
    if old:
        proto._scene_score = old_score
    rows = []
    for rel in FILES:
        data = (ROOT / rel).read_bytes()
        request = {"pdfBase64": base64.b64encode(data).decode(), "sha256": hashlib.sha256(data).hexdigest(), "name": Path(rel).name}
        started = time.time()
        try:
            result = proto.trace_request(request)
            summary, selection = result["scene"]["summary"], result["selection"]
            row = {"set": rel, "sheets": selection.get("sheets"), "withoutScale": selection.get("withoutScale"), "checked": selection["checkedPages"], "notChecked": selection.get("notChecked", 0),
                   "chosenPage": selection["page"], "walls": summary["wallRuns"], "openings": summary["openings"], "readMode": summary.get("readMode"), "seconds": round(time.time() - started, 1)}
        except Exception as error:  # a refusal is a result too
            row = {"set": rel, "refusal": f"{type(error).__name__}: {str(error)[:140]}", "seconds": round(time.time() - started, 1)}
        rows.append(row)
        print(json.dumps(row), flush=True)
    if not old:
        out = Path(__file__).resolve().parent / "samples.json"
        out.write_text(json.dumps({"schema": "xray.plan-sheet-choice-samples/v1", "rows": rows}, indent=2) + "\n", encoding="ascii")


if __name__ == "__main__":
    main()
