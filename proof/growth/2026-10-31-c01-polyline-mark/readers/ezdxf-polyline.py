"""Read a DXF with ezdxf (a reader that is not X-Ray's) and print every LWPOLYLINE: layer, vertices (x, y), closed flag, bulges, and the extended data of the application XRAY (the mark X-Ray writes on its own
polylines), plus the audit errors of the file and whether the application XRAY is registered in the APPID table.

Usage: python -I ezdxf-polyline.py <file.dxf>
"""
import json
import sys

import ezdxf


def r(v):
    return round(float(v), 6)


doc = ezdxf.readfile(sys.argv[1])
auditor = doc.audit()
out = []
for e in doc.modelspace():
    if e.dxftype() != "LWPOLYLINE":
        continue
    tags = e.get_xdata("XRAY") if e.has_xdata("XRAY") else []
    out.append(
        {
            "layer": e.dxf.layer,
            "closed": bool(e.closed),
            "vertices": [[r(p[0]), r(p[1])] for p in e.get_points("xy")],
            "bulges": [r(p[4]) for p in e.get_points("xyseb")],
            "xray": [str(t.value) for t in tags],
        }
    )
print(json.dumps({"auditErrors": len(auditor.errors), "appidRegistered": "XRAY" in doc.appids, "polylines": out}))
