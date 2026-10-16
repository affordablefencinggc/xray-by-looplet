"""Write the fixtures the browser checks click against, from the real engine.

    python scripts/browser-checks/prepare.py

Output (default test-results/browser-checks/fixtures, or $XRAY_FIXTURES):
    dh/demo-house.view.json   the sheet map of the demo house (page size, scale, handle boxes)
    dh/lw.json                the snap geometry the engine reports for it
    dh-lw.pdf                 the demo house drawn as a vector PDF (the "plain PDF" case)
    door-boxes.json           where the engine says the 5 doors are, and how many it counted

Everything here comes from the engine, so a check that clicks on a door is clicking where the
engine says the door is.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "engine" / "python"))

from xray import engine  # noqa: E402
from xray.viewpdf import convert_cad_to_view_pdf  # noqa: E402

DXF = ROOT / "engine" / "fixtures" / "cad" / "demo-house.dxf"
OUT = Path(os.environ.get("XRAY_FIXTURES") or ROOT / "test-results" / "browser-checks" / "fixtures")


def main() -> int:
    (OUT / "dh").mkdir(parents=True, exist_ok=True)
    linework: dict = {}
    view = convert_cad_to_view_pdf(DXF, OUT / "dh-lw.pdf", linework_out=linework)
    (OUT / "dh" / "demo-house.view.json").write_text(json.dumps(view, indent=2), encoding="utf-8")
    (OUT / "dh" / "lw.json").write_text(json.dumps(linework), encoding="utf-8")

    result = engine.run(str(DXF))
    doors = next(q for q in result["quantities"] if q["item"] == "DOOR_900MM")
    boxes = {h: view["handles"][h.split("/")[0]] for h in doors["evidence"]}
    (OUT / "door-boxes.json").write_text(json.dumps({"qty": doors["qty"], "boxes": boxes}), encoding="utf-8")
    print(f"wrote fixtures to {OUT}: {len(linework['lines']) // 4} snap lines, {doors['qty']:g} doors, {len(boxes)} door boxes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
