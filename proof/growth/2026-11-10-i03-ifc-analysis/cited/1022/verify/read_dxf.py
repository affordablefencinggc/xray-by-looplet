"""Independent DXF reader for the I-01 proof. Reads a file with ezdxf (not the application's dxf-parser) and prints JSON facts."""
import json, sys
import ezdxf
from ezdxf import bbox

doc = ezdxf.readfile(sys.argv[1])
msp = doc.modelspace()
kinds = {}
for e in msp:
    kinds[e.dxftype()] = kinds.get(e.dxftype(), 0) + 1
extents = bbox.extents(msp)
auditor = doc.audit()
texts = [e.dxf.text for e in msp if e.dxftype() == "TEXT"]
lines = [[list(e.dxf.start)[:2], list(e.dxf.end)[:2]] for e in msp if e.dxftype() == "LINE"]
polys = [[[p[0], p[1]] for p in e.get_points("xy")] for e in msp if e.dxftype() == "LWPOLYLINE"]
print(json.dumps({
    "reader": "ezdxf " + ezdxf.__version__,
    "dxfversion": doc.dxfversion,
    "insunits": doc.header.get("$INSUNITS"),
    "layers": sorted(layer.dxf.name for layer in doc.layers),
    "entityLayers": sorted({e.dxf.layer for e in msp}),
    "entityTypes": kinds,
    "extents": {"min": list(extents.extmin)[:2], "max": list(extents.extmax)[:2]} if extents.has_data else None,
    "auditErrors": len(auditor.errors),
    "auditFixes": len(auditor.fixes),
    "texts": texts,
    "lineCount": len(lines),
    "polylines": polys,
    "lines": lines,
}))
