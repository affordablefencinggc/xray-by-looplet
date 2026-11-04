"""An independent read of the DXF files the editor-wave journeys exported (C-06 layers, C-05 coordinate systems, C-01 and C-02 polylines and splines).

ezdxf is a DXF reader that has nothing to do with this code. Each file is opened, audited and read the way a CAD application reads it: the layer table with each layer's frozen and locked state,
the UCS table, the entities with their layers and coordinates, the polyline's vertices and closed flag, the spline's degree, knots, control points and fit tolerance.

Usage: python -I ezdxf-read.py <layers.dxf> <world.dxf> <curves.dxf> <out.json>
Exit status 0 when every check holds.
"""
import json
import math
import sys

import ezdxf
import ezdxf.math

layers_path, world_path, curves_path, out_path = sys.argv[1:5]
checks = []


def check(name, ok, detail=None):
    checks.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None else {})})


def audited(path):
    doc = ezdxf.readfile(path)
    auditor = doc.audit()
    return doc, [str(e) for e in auditor.errors], [str(f) for f in auditor.fixes]


def close(a, b, tol):
    return all(abs(x - y) <= tol for x, y in zip(a, b)) and len(a) == len(b)


# ---- C-06: layers ---------------------------------------------------------------------------------------------------------------------------------
doc, errors, fixes = audited(layers_path)
check("C-06: ezdxf opens the layered DXF and its audit finds no error", not errors, errors[:3])
table = {l.dxf.name: l for l in doc.layers}
made = sorted(n for n in table if n not in ("0", "Defpoints"))  # ezdxf adds CAD's own layer 0 to a file that does not list it
check("C-06: the layer table names General, Existing and Proposed and nothing else", made == ["Existing", "General", "Proposed"], sorted(table))
check("C-06: Existing is frozen (the layer is hidden) and not locked", table["Existing"].is_frozen() and not table["Existing"].is_locked(), [table["Existing"].is_frozen(), table["Existing"].is_locked()])
check("C-06: Proposed is locked and not frozen", table["Proposed"].is_locked() and not table["Proposed"].is_frozen(), [table["Proposed"].is_locked(), table["Proposed"].is_frozen()])
check("C-06: General is neither frozen nor locked and is on", not table["General"].is_frozen() and not table["General"].is_locked() and table["General"].is_on(), None)
per_layer = {}
for e in doc.modelspace():
    per_layer[e.dxf.layer] = per_layer.get(e.dxf.layer, 0) + 1
check("C-06: every entity is on one of those layers, and what is on the hidden layer is still in the file", set(per_layer) <= {"General", "Existing", "Proposed"} and per_layer.get("Existing", 0) >= 2 and per_layer.get("Proposed", 0) >= 1, per_layer)
check("C-06: ezdxf resolves each entity's layer through the table (no entity names a layer that is not there)", all(doc.layers.has_entry(name) for name in per_layer), sorted(per_layer))

# ---- C-05: world coordinates and UCS ------------------------------------------------------------------------------------------------------------
doc, errors, fixes = audited(world_path)
check("C-05: ezdxf opens the DXF written in world coordinates and its audit finds no error", not errors, errors[:3])
check("C-05: the file declares millimetres ($INSUNITS 4)", doc.header.get("$INSUNITS") == 4, doc.header.get("$INSUNITS"))
section = [e for e in doc.modelspace().query("LINE") if abs(e.dxf.start.y - 6945118450.0) < 1e-6 and abs(e.dxf.end.y - 6945118450.0) < 1e-6 and abs(e.dxf.start.x - 503210500.0) < 1e-6 and abs(e.dxf.end.x - 503219500.0) < 1e-6]
check("C-05: the section line is where the world puts it: (503210500, 6945118450, 12500) to (503219500, 6945118450, 12500) mm", len(section) == 1 and abs(section[0].dxf.start.z - 12500.0) < 1e-6 and abs(section[0].dxf.end.z - 12500.0) < 1e-6, [str(section[0].dxf.start), str(section[0].dxf.end)] if section else None)
ucs = {u.dxf.name: u for u in doc.ucs}
check("C-05: the UCS table holds Grid A", "Grid A" in ucs, sorted(ucs))
if "Grid A" in ucs:
    u = ucs["Grid A"]
    origin = (u.dxf.origin.x, u.dxf.origin.y, u.dxf.origin.z)
    xaxis = (u.dxf.xaxis.x, u.dxf.xaxis.y, u.dxf.xaxis.z)
    yaxis = (u.dxf.yaxis.x, u.dxf.yaxis.y, u.dxf.yaxis.z)
    check("C-05: Grid A's origin is the design point (1200, 3400) in world millimetres: (503211700, 6945116850, 12500)", close(origin, (503211700.0, 6945116850.0, 12500.0), 1e-6), origin)
    check("C-05: its x axis is turned 30 degrees and its y axis is square to it", close(xaxis, (math.cos(math.pi / 6), 0.5, 0.0), 1e-12) and close(yaxis, (-0.5, math.cos(math.pi / 6), 0.0), 1e-12), [xaxis, yaxis])
    wcs = ezdxf.math.UCS(origin=origin, ux=xaxis, uz=(0, 0, 1)).to_wcs((1000.0, 0.0, 0.0))
    check("C-05: ezdxf's own UCS object turns the point u 1000, v 0 of Grid A into the world point the design says (866.0254 mm east and 500.0 mm north of its origin) to 1e-6 mm", close((wcs.x, wcs.y), (origin[0] + 1000.0 * math.cos(math.pi / 6), origin[1] + 500.0), 1e-6), [wcs.x, wcs.y])

# ---- C-01 and C-02: polyline and spline ---------------------------------------------------------------------------------------------------------
doc, errors, fixes = audited(curves_path)
check("C-01, C-02: ezdxf opens the DXF with a polyline and a spline and its audit finds no error", not errors, errors[:3])
polylines = list(doc.modelspace().query("LWPOLYLINE"))
# Found by where it starts, within a millimetre, so that a vertex written a little out is judged by the exact-vertex check below and not lost here.
closed = [p for p in polylines if len(p) == 4 and abs(p.get_points("xy")[0][0] - 500.5) < 1.0 and abs(p.get_points("xy")[0][1] - 1100.25) < 1.0]
check("C-01: the closed polyline is one LWPOLYLINE of four vertices", len(closed) == 1, len(polylines))
if closed:
    p = closed[0]
    points = [tuple(v) for v in p.get_points("xy")]
    check("C-01: ezdxf reads its vertices exactly: (500.5, 1100.25), (3500, 1100.25), (3500, 400.5), (500.5, 400.5)", points == [(500.5, 1100.25), (3500.0, 1100.25), (3500.0, 400.5), (500.5, 400.5)], points)
    check("C-01: ezdxf reads it as closed", bool(p.closed), p.closed)
splines = list(doc.modelspace().query("SPLINE"))
check("C-02: there is one SPLINE", len(splines) == 1, len(splines))
if splines:
    s = splines[0]
    cps = [(float(c[0]), float(c[1])) for c in s.control_points]
    expected = [(12000.0, -2500.0), (13000.0, -1700.0), (14300.0, -2900.0), (15700.0, -1800.0), (17100.0, -2800.0), (18500.0, -2000.0)]
    check("C-02: ezdxf reads degree 3", s.dxf.degree == 3, s.dxf.degree)
    check("C-02: ezdxf reads the six control points exactly (north up: the design's y negated)", cps == expected, cps)
    check("C-02: ezdxf reads the clamped uniform knots 0 0 0 0 1 2 3 3 3 3", list(s.knots) == [0, 0, 0, 0, 1, 2, 3, 3, 3, 3], list(s.knots))
    check("C-02: ezdxf reads the tolerance, 0.25 mm, as the fit tolerance", abs(s.dxf.fit_tolerance - 0.25) < 1e-12, s.dxf.fit_tolerance)
    tool = s.construction_tool()
    flat = list(tool.flattening(0.25))
    check("C-02: ezdxf draws the curve itself from those numbers: it starts at the first control point and ends at the last", close((flat[0].x, flat[0].y), expected[0], 1e-9) and close((flat[-1].x, flat[-1].y), expected[-1], 1e-9), [str(flat[0]), str(flat[-1])])
    length = sum(math.dist((a.x, a.y), (b.x, b.y)) for a, b in zip(flat, flat[1:]))
    check("C-02: and the length ezdxf measures along it is a curve length between the control polygon's chord and its perimeter", math.dist(expected[0], expected[-1]) < length < sum(math.dist(a, b) for a, b in zip(expected, expected[1:])), length)

with open(out_path, "w", encoding="ascii") as handle:
    json.dump({"ezdxf": ezdxf.__version__, "files": [layers_path, world_path, curves_path], "checks": checks, "result": "PASS" if all(c["ok"] for c in checks) else "FAIL"}, handle, indent=2, ensure_ascii=True)
    handle.write("\n")
for c in checks:
    print(("ok   " if c["ok"] else "FAIL ") + c["name"])
sys.exit(0 if all(c["ok"] for c in checks) else 1)
