"""Read a DXF with ezdxf (a reader that is not X-Ray's) and print the blocks, the INSERTs with their attribute values, and the shapes of each INSERT as ezdxf itself places them."""
import json
import sys

import ezdxf


def r(v):
    return round(float(v), 4)


def shape(e):
    t = e.dxftype()
    if t == "LINE":
        return {"type": t, "start": [r(e.dxf.start.x), r(e.dxf.start.y)], "end": [r(e.dxf.end.x), r(e.dxf.end.y)]}
    if t == "CIRCLE":
        return {"type": t, "center": [r(e.dxf.center.x), r(e.dxf.center.y)], "radius": r(e.dxf.radius)}
    if t == "ARC":
        return {"type": t, "center": [r(e.dxf.center.x), r(e.dxf.center.y)], "radius": r(e.dxf.radius), "start": r(e.dxf.start_angle), "end": r(e.dxf.end_angle)}
    if t == "LWPOLYLINE":
        return {"type": t, "points": [[r(p[0]), r(p[1])] for p in e.get_points()], "closed": bool(e.closed)}
    return {"type": t}


doc = ezdxf.readfile(sys.argv[1])
auditor = doc.audit()
blocks = {}
for b in doc.blocks:
    if b.name.startswith("*") or b.name.upper() in ("$MODEL_SPACE", "$PAPER_SPACE"):
        continue
    blocks[b.name] = {
        "flags": b.block.dxf.flags,
        "attdefs": [{"tag": e.dxf.tag, "text": e.dxf.text} for e in b if e.dxftype() == "ATTDEF"],
        "shapes": [shape(e) for e in b if e.dxftype() != "ATTDEF"],
    }
inserts = []
for e in doc.modelspace().query("INSERT"):
    inserts.append({
        "name": e.dxf.name,
        "at": [r(e.dxf.insert.x), r(e.dxf.insert.y)],
        "scale": [r(e.dxf.xscale), r(e.dxf.yscale), r(e.dxf.zscale)],
        "rotation": r(e.dxf.rotation),
        "attribs": {a.dxf.tag: a.dxf.text for a in e.attribs},
        "placed": [shape(v) for v in e.virtual_entities() if v.dxftype() != "ATTRIB"],
    })
print(json.dumps({
    "reader": "ezdxf " + ezdxf.__version__,
    "auditErrors": len(auditor.errors),
    "blocks": blocks,
    "inserts": inserts,
    "modelspaceTypes": sorted({e.dxftype() for e in doc.modelspace()}),
}))
