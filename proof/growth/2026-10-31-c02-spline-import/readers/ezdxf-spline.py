"""Read a DXF with ezdxf (a reader that is not X-Ray's) and print every SPLINE: degree, control points, knots, fit tolerance, layer, whether it is closed, periodic or rational, the audit errors of the file,
and ezdxf's own flattening of the curve (points at most 0.05 drawing units from it), so a caller can measure a curve it did not evaluate itself.

Usage: python -I ezdxf-spline.py <file.dxf>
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
    if e.dxftype() != "SPLINE":
        continue
    out.append(
        {
            "layer": e.dxf.layer,
            "degree": int(e.dxf.degree),
            "closed": bool(e.closed),
            "periodic": bool(e.dxf.flags & 2),
            "rational": bool(e.dxf.flags & 4),
            "controlPoints": [[r(p[0]), r(p[1])] for p in e.control_points],
            "knots": [r(k) for k in e.knots],
            "fitTolerance": r(e.dxf.fit_tolerance) if e.dxf.hasattr("fit_tolerance") else None,
            "flattened": [[r(p.x), r(p.y)] for p in e.flattening(0.05)],
        }
    )
print(json.dumps({"auditErrors": len(auditor.errors), "splines": out}))
