# C-13 analysis, the DXF side read by a SECOND reader (ezdxf, installed here; nothing was installed for this): what does a CAD library see of the plot styles in the DXF files
# the app's own exporter wrote (dxf-style-carry.mjs writes them into probe/dxf/ with all ten roles declared)? For every entity of the model space: is a colour, a true
# colour or a lineweight set on the entity itself, and what are the layers' colour, linetype and lineweight. Read only: the files are not changed.
#
#   python -I ezdxf-read.py       writes ezdxf-read.out.txt next to this file
import sys
from collections import Counter
from pathlib import Path

import ezdxf

here = Path(__file__).resolve().parent
lines = []


def say(text=""):
    lines.append(text)
    print(text)


say(f"ezdxf {ezdxf.__version__}, python {sys.version.split()[0]}")
for path in sorted((here / "dxf").glob("*.dxf")):
    doc = ezdxf.readfile(str(path))
    msp = doc.modelspace()
    kinds = Counter(e.dxftype() for e in msp)
    colour = sum(1 for e in msp if e.dxf.hasattr("color"))
    true_colour = sum(1 for e in msp if e.dxf.hasattr("true_color"))
    weight = sum(1 for e in msp if e.dxf.hasattr("lineweight"))
    linetype = sum(1 for e in msp if e.dxf.hasattr("linetype"))
    thickness = sum(1 for e in msp if e.dxf.hasattr("thickness"))
    say(f"=== {path.name}: $ACADVER {doc.dxfversion}, {len(msp)} entities in the model space")
    say("  by type: " + ", ".join(f"{k} {v}" for k, v in sorted(kinds.items())))
    say(f"  entities that set a colour: {colour}, a true colour: {true_colour}, a lineweight: {weight}, a linetype: {linetype}, a thickness: {thickness}")
    for layer in doc.layers:
        say(f"  layer {layer.dxf.name}: colour {layer.dxf.color}, linetype {layer.dxf.linetype}, lineweight {layer.dxf.get('lineweight', 'not set (the CAD default applies)')}")
    effective = Counter((e.dxf.layer, e.dxf.get("color", 256), e.dxf.get("lineweight", -1)) for e in msp)
    say("  what a plot would use, per (layer, colour, lineweight) where 256 = by layer and -1 = by layer/default: " + ", ".join(f"{k}: {v}" for k, v in sorted(effective.items(), key=lambda kv: str(kv[0]))))
    auditor = doc.audit()
    say(f"  ezdxf audit: {len(auditor.errors)} errors, {len(auditor.fixes)} fixes")
    say()

(here / "ezdxf-read.out.txt").write_text("\n".join(lines) + "\n", encoding="ascii", errors="replace")
