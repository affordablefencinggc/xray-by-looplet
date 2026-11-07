# C-13 extras, the DXF side read by a SECOND reader (ezdxf, already installed here; nothing was installed for this): the files the REAL "Export DXF" button downloaded in the browser journey
# (browser/c13-plot-scales.mjs saves them as runs/<viewport>/architect-design-declared.dxf, with cut outlines 0.5 mm, hatching 0.09 mm and dimensions 0.18 mm declared). Adapted from
# proof/growth/2026-11-08-c13-analysis/probe/ezdxf-read.py, which asked the same questions of files written by a node probe; here the files are the browser downloads. Read only: the files are not changed.
#
#   python -I ezdxf-read-downloads.py       writes ezdxf-read-downloads.out.txt next to this file
import hashlib
import sys
from collections import Counter
from pathlib import Path

import ezdxf

here = Path(__file__).resolve().parent
runs = here.parent / "runs"
lines = []


def say(text=""):
    lines.append(text)
    print(text)


say(f"ezdxf {ezdxf.__version__}, python {sys.version.split()[0]}")
files = sorted(runs.glob("*/architect-design-declared.dxf"))
if not files:
    raise SystemExit("no downloaded DXF under runs/")
for path in files:
    raw = path.read_bytes()
    doc = ezdxf.readfile(str(path))
    msp = doc.modelspace()
    kinds = Counter(e.dxftype() for e in msp)
    colour = sum(1 for e in msp if e.dxf.hasattr("color"))
    true_colour = sum(1 for e in msp if e.dxf.hasattr("true_color"))
    weight = sum(1 for e in msp if e.dxf.hasattr("lineweight"))
    linetype = sum(1 for e in msp if e.dxf.hasattr("linetype"))
    thickness = sum(1 for e in msp if e.dxf.hasattr("thickness"))
    say(f"=== {path.parent.name}/{path.name}: {len(raw)} bytes, sha256 {hashlib.sha256(raw).hexdigest()[:16]}, $ACADVER {doc.dxfversion}, {len(msp)} entities in the model space")
    say("  by type: " + ", ".join(f"{k} {v}" for k, v in sorted(kinds.items())))
    say(f"  entities that set a colour: {colour}, a true colour: {true_colour}, a lineweight: {weight}, a linetype: {linetype}, a thickness: {thickness}")
    say("  DIMENSION / HATCH / SOLID / MLEADER entities: " + ", ".join(f"{k} {kinds.get(k, 0)}" for k in ("DIMENSION", "HATCH", "SOLID", "MLEADER")))
    for layer in doc.layers:
        say(f"  layer {layer.dxf.name}: colour {layer.dxf.color}, linetype {layer.dxf.linetype}, lineweight {layer.dxf.get('lineweight', 'not set (the CAD default applies)')}")
    # The names the FILE declares (ezdxf adds the standard ones when it reads, so the table is also read as plain groups in the journey).
    say("  line types known to ezdxf after reading: " + ", ".join(sorted(t.dxf.name for t in doc.linetypes)))
    effective = Counter((e.dxf.layer, e.dxf.get("color", 256), e.dxf.get("lineweight", -1)) for e in msp)
    say("  what a plot would use, per (layer, colour, lineweight) where 256 = by layer and -1 = by layer/default: " + ", ".join(f"{k}: {v}" for k, v in sorted(effective.items(), key=lambda kv: str(kv[0]))))
    auditor = doc.audit()
    say(f"  ezdxf audit: {len(auditor.errors)} errors, {len(auditor.fixes)} fixes")
    # The table is declared in the design, so look for its three ink colours anywhere in the plain DXF groups outside the embedded-model comment lines.
    text = raw.decode("utf8")
    outside = "\n".join(row for row in text.splitlines() if not row.startswith("XRAY_MODEL:"))
    say("  the declared inks (#112233 #445566 #aa1100, or their AutoCAD true colours 1122867 4478310 11145216) outside the embedded model: " + str(any(s in outside.lower() for s in ("#112233", "#445566", "#aa1100")) or any(f"\n420\n{n}\n" in outside for n in ("1122867", "4478310", "11145216"))))
    say()

(here / "ezdxf-read-downloads.out.txt").write_text("\n".join(lines) + "\n", encoding="ascii", errors="replace")
