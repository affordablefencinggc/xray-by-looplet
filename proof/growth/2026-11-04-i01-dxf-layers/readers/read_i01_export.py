"""Independent read of the DXF that X-Ray exports for a layered design (I-01). The reader is ezdxf (not the app's dxf-parser, and not any code of this repository).

It is built on the earlier I-01 reader (verify/read_dxf.py: audit, units, entity types) and the C-06 reader (readers/ezdxf-read-c06.py: layer table, frozen and locked states), and adds what neither
read: author layers with their states, entity counts per layer, a polyline, a spline, an arc, a circle, text and block instances with their attributes, and every coordinate against the design.
The expectation file is written by the browser journey from the SAVED DESIGN (browser storage), never from the exported file. DXF points in it are (x, -y): the plan's y axis points down, DXF's up.

Usage: python -I read_i01_export.py <exported.dxf> <expected.json> <out.json>
       python -I read_i01_export.py --summary <file.dxf>      (prints the entity count by type, the layers and the units as one line of JSON)
Exit status 0 when every check holds. Each check has a stable id (the journey's expected-red runs name the ids that must fail).
"""
import json
import math
import sys

import ezdxf
from ezdxf import units

TOL = 1e-6  # millimetres


def summary(path):
    doc = ezdxf.readfile(path)
    kinds = {}
    for e in doc.modelspace():
        kinds[e.dxftype()] = kinds.get(e.dxftype(), 0) + 1
    auditor = doc.audit()
    return {"reader": "ezdxf " + ezdxf.__version__, "counts": kinds, "total": sum(kinds.values()), "auditErrors": len(auditor.errors), "insunits": doc.header.get("$INSUNITS"),
            "layers": sorted(layer.dxf.name for layer in doc.layers)}


if sys.argv[1] == "--summary":
    print(json.dumps(summary(sys.argv[2])))
    sys.exit(0)

dxf_path, expected_path, out_path = sys.argv[1:4]
want = json.load(open(expected_path, encoding="ascii"))
checks = []


def check(cid, name, ok, detail=None):
    checks.append({"id": cid, "name": name, "ok": bool(ok), **({"detail": detail} if detail is not None else {})})


def near(a, b, tol=TOL):
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(near(x, y, tol) for x, y in zip(a, b))
    return abs(a - b) <= tol


doc = ezdxf.readfile(dxf_path)
auditor = doc.audit()
msp = doc.modelspace()
factor = units.conversion_factor(doc.units, units.MM)  # what the file's own declared units make of one drawing unit, in millimetres (1 when the file says millimetres)
mm = lambda v: [c * factor for c in v]
ezdxf_own = ("0", "Defpoints")  # layers ezdxf adds to a file that does not list them

# ---- the file as a CAD reader opens it ------------------------------------------------------------------------------------------------------------
check("audit", "ezdxf opens the file and its audit finds no error", not auditor.errors, [str(e) for e in auditor.errors][:3])
check("version", "the file is DXF AC1027", doc.dxfversion == want["dxfversion"], doc.dxfversion)
check("units", "units are declared as millimetres ($INSUNITS 4, ezdxf reads MM)", doc.header.get("$INSUNITS") == 4 and doc.units == units.MM, [doc.header.get("$INSUNITS"), int(doc.units)])

# ---- the layer table: names, states -------------------------------------------------------------------------------------------------------------
table = {l.dxf.name: l for l in doc.layers if l.dxf.name not in ezdxf_own}
want_layers = want["layers"]
check("layer-table", "the layer table names exactly the design's layers (" + ", ".join(l["name"] for l in want_layers) + ") and no LEVEL_ layer", sorted(table) == sorted(l["name"] for l in want_layers), sorted(table))
for layer in want_layers:
    row = table.get(layer["name"])
    if layer["hidden"]:
        check("state-" + layer["name"], "layer " + layer["name"] + " is frozen (hidden in the design) and not locked", row is not None and row.is_frozen() and not row.is_locked(), None if row is None else [row.is_frozen(), row.is_locked()])
    elif layer["locked"]:
        check("state-" + layer["name"], "layer " + layer["name"] + " is locked and not frozen", row is not None and row.is_locked() and not row.is_frozen(), None if row is None else [row.is_locked(), row.is_frozen()])
    else:
        check("state-" + layer["name"], "layer " + layer["name"] + " is neither frozen nor locked", row is not None and not row.is_frozen() and not row.is_locked(), None if row is None else [row.is_frozen(), row.is_locked()])
check("switched-on", "every layer is switched on (the design's hidden layer is frozen, not switched off)", all(l.is_on() for l in table.values()), sorted(n for n, l in table.items() if not l.is_on()))

# ---- entities: layers and counts per layer --------------------------------------------------------------------------------------------------------
per_layer = {}
for e in msp:
    per_layer.setdefault(e.dxf.layer, {})
    per_layer[e.dxf.layer][e.dxftype()] = per_layer[e.dxf.layer].get(e.dxftype(), 0) + 1
check("entity-layers", "every entity is on a layer of the table (ezdxf resolves each entity's layer through it)", all(doc.layers.has_entry(n) and n in table for n in per_layer), sorted(per_layer))
for name, counts in want["perLayer"].items():
    check("count-" + name, "layer " + name + " holds exactly " + ", ".join(str(v) + " " + k for k, v in sorted(counts.items())) + " (the design's own objects on it)", per_layer.get(name, {}) == counts, per_layer.get(name))
check("count-General", "layer General holds what the untouched demonstration holds, by type (the objects moved off it are on their own layers)", per_layer.get("General", {}) == want["generalCounts"], per_layer.get("General"))
check("count-total", "the whole file holds General's entities plus the author layers' entities and nothing else", sum(sum(c.values()) for c in per_layer.values()) == sum(want["generalCounts"].values()) + sum(sum(c.values()) for c in want["perLayer"].values()), {k: sum(v.values()) for k, v in per_layer.items()})


def on_layer(kind, layer):
    return [e for e in msp.query(kind) if e.dxf.layer == layer]


# ---- polyline (on the hidden layer: still in the file) ---------------------------------------------------------------------------------------------
p = want["polyline"]
polys = on_layer("LWPOLYLINE", p["layer"])
check("polyline-one", "the polyline is one LWPOLYLINE on " + p["layer"] + ", the hidden layer (hiding is a view: it is still in the file)", len(polys) == 1, len(polys))
if polys:
    got = [mm(v) for v in polys[0].get_points("xy")]
    check("polyline-vertices", "its " + str(len(p["points"])) + " vertices are the design's, to the digit, in millimetres: " + json.dumps(p["points"]), len(got) == len(p["points"]) and all(near(a, b, 1e-9) for a, b in zip(got, p["points"])), got)
    check("polyline-closed", "ezdxf reads it as " + ("closed" if p["closed"] else "open"), bool(polys[0].closed) == p["closed"], polys[0].closed)

# ---- spline -----------------------------------------------------------------------------------------------------------------------------------------
s = want["spline"]
splines = on_layer("SPLINE", s["layer"])
check("spline-one", "the spline is one SPLINE on " + s["layer"], len(splines) == 1, len(splines))
if splines:
    sp = splines[0]
    cps = [mm((c[0], c[1])) for c in sp.control_points]
    check("spline-points", "degree " + str(s["degree"]) + " and " + str(len(s["controlPoints"])) + " control points exactly as the design has them", sp.dxf.degree == s["degree"] and len(cps) == len(s["controlPoints"]) and all(near(a, b, 1e-9) for a, b in zip(cps, s["controlPoints"])), cps)
    check("spline-knots", "the clamped uniform knots " + " ".join(str(k) for k in s["knots"]), [float(k) for k in sp.knots] == [float(k) for k in s["knots"]], list(sp.knots))
    check("spline-tolerance", "the tolerance " + str(s["tolerance"]) + " mm is the fit tolerance", abs(sp.dxf.fit_tolerance * factor - s["tolerance"]) < 1e-12, sp.dxf.fit_tolerance)

# ---- circle -----------------------------------------------------------------------------------------------------------------------------------------
c = want["circle"]
circles = on_layer("CIRCLE", c["layer"])
check("circle-one", "the circle is one CIRCLE on " + c["layer"], len(circles) == 1, len(circles))
if circles:
    e = circles[0]
    check("circle-geometry", "its centre and radius are the design's (mm)", near(mm((e.dxf.center.x, e.dxf.center.y)), c["centre"]) and abs(e.dxf.radius * factor - c["radius"]) <= TOL, [e.dxf.center.x, e.dxf.center.y, e.dxf.radius])

# ---- lines and the arc (the fillet: the arc meets both lines) -----------------------------------------------------------------------------------
lines = on_layer("LINE", want["lines"][0]["layer"])
got_lines = sorted([sorted([mm((e.dxf.start.x, e.dxf.start.y)), mm((e.dxf.end.x, e.dxf.end.y))]) for e in lines])
want_lines = sorted([sorted([l["a"], l["b"]]) for l in want["lines"]])
check("lines", "the " + str(len(want["lines"])) + " lines are the design's, both ends of each, in millimetres", len(got_lines) == len(want_lines) and all(near(a[0], b[0]) and near(a[1], b[1]) for a, b in zip(got_lines, want_lines)), got_lines)
a = want["arc"]
arcs = on_layer("ARC", a["layer"])
check("arc-one", "the arc is one ARC on " + a["layer"], len(arcs) == 1, len(arcs))
if arcs:
    e = arcs[0]
    sp_, ep_ = e.start_point, e.end_point
    ends = sorted([mm((sp_.x, sp_.y)), mm((ep_.x, ep_.y))])
    want_ends = sorted([a["endA"], a["endB"]])
    sweep = (e.dxf.end_angle - e.dxf.start_angle) % 360
    mid_angle = math.radians(e.dxf.start_angle + sweep / 2)
    mid = mm((e.dxf.center.x + e.dxf.radius * math.cos(mid_angle), e.dxf.center.y + e.dxf.radius * math.sin(mid_angle)))
    check("arc-centre-radius", "the arc's centre and radius are the design's", near(mm((e.dxf.center.x, e.dxf.center.y)), a["centre"]) and abs(e.dxf.radius * factor - a["radius"]) <= TOL, [e.dxf.center.x, e.dxf.center.y, e.dxf.radius])
    check("arc-ends", "the arc's two ends, as ezdxf computes them from its angles, are the design's two ends", near(ends[0], want_ends[0]) and near(ends[1], want_ends[1]), ends)
    check("arc-bulge", "the arc bulges the way the design's does (its middle, counter-clockwise from the DXF start angle, is the design's middle)", near(mid, a["mid"]), mid)
    ends_on_lines = [min(math.dist(end, p_) for l in got_lines for p_ in l) for end in ends]
    check("arc-meets-lines", "each end of the arc is the end of one of the two lines (the fillet is closed: nothing is open at a corner)", all(d <= TOL for d in ends_on_lines), ends_on_lines)

# ---- text -------------------------------------------------------------------------------------------------------------------------------------------
for i, t in enumerate(want["texts"]):
    found = [e for e in on_layer("TEXT", t["layer"]) if e.dxf.text == t["text"]]
    check("text-one-" + str(i), "the text \"" + t["text"] + "\" is one TEXT on " + t["layer"], len(found) == 1, [e.dxf.text for e in on_layer("TEXT", t["layer"])])
    if found:
        e = found[0]
        check("text-place-" + str(i), "\"" + t["text"] + "\" is at the design's point and as high as paper height times the sheet scale makes it", near(mm((e.dxf.insert.x, e.dxf.insert.y)), t["at"]) and abs(e.dxf.height * factor - t["height"]) <= TOL, [e.dxf.insert.x, e.dxf.insert.y, e.dxf.height, t["height"]])

# ---- blocks -----------------------------------------------------------------------------------------------------------------------------------------
b = want["blockDefinition"]
check("block-defined", "the BLOCKS section holds the block " + b["name"], b["name"] in doc.blocks, [x.name for x in doc.blocks])
if b["name"] in doc.blocks:
    blk = doc.blocks[b["name"]]
    kinds = {}
    for e in blk:
        kinds[e.dxftype()] = kinds.get(e.dxftype(), 0) + 1
    attdefs = [(e.dxf.tag, e.dxf.text) for e in blk if e.dxftype() == "ATTDEF"]
    check("block-shapes", "the block is " + str(b["lines"]) + " lines, " + str(b["circles"]) + " circle and the attribute definition " + json.dumps(b["attributes"]), kinds.get("LINE") == b["lines"] and kinds.get("CIRCLE") == b["circles"] and attdefs == [(x["tag"], x["default"]) for x in b["attributes"]], [kinds, attdefs])
for i, want_i in enumerate(want["inserts"]):
    inserts = [e for e in on_layer("INSERT", want_i["layer"]) if e.dxf.name == want_i["name"] and near(mm((e.dxf.insert.x, e.dxf.insert.y)), want_i["at"])]
    label = "the INSERT of " + want_i["name"] + " number " + str(i + 1) + " (scale " + str(want_i["scale"]) + ")"
    check("insert-one-" + str(i), label + " is one INSERT on " + want_i["layer"] + " at the design's point", len(inserts) == 1, len(inserts))
    if inserts:
        e = inserts[0]
        attribs = {x.dxf.tag: x.dxf.text for x in e.attribs}
        check("insert-attrib-" + str(i), label + " carries the attribute values " + json.dumps(want_i["attrib"]) + " and its scale is " + str(want_i["scale"]) + " in x, y and z", attribs == want_i["attrib"] and all(abs(v - want_i["scale"]) <= 1e-12 for v in (e.dxf.xscale, e.dxf.yscale, e.dxf.zscale)), [attribs, e.dxf.xscale, e.dxf.yscale, e.dxf.zscale])
        shapes = list(e.virtual_entities())
        got_lines_i = sorted([sorted([mm((x.dxf.start.x, x.dxf.start.y)), mm((x.dxf.end.x, x.dxf.end.y))]) for x in shapes if x.dxftype() == "LINE"])
        want_lines_i = sorted([sorted(l) for l in want_i["placed"]["lines"]])
        ok_lines = len(got_lines_i) == len(want_lines_i) and all(near(g, w) for g, w in zip(got_lines_i, want_lines_i))
        circle = next((x for x in shapes if x.dxftype() == "CIRCLE"), None)
        ok_circle = circle is not None and near(mm((circle.dxf.center.x, circle.dxf.center.y)), want_i["placed"]["circle"]["centre"]) and abs(circle.dxf.radius * factor - want_i["placed"]["circle"]["radius"]) <= TOL
        check("insert-placed-" + str(i), label + " puts the block's shapes where the design puts them (ezdxf places them: turn and scale applied)", ok_lines and ok_circle, got_lines_i)

with open(out_path, "w", encoding="ascii") as handle:
    json.dump({"ezdxf": ezdxf.__version__, "file": dxf_path.replace("\\", "/").split("/")[-1], "perLayer": per_layer, "checks": checks, "result": "PASS" if all(c_["ok"] for c_ in checks) else "FAIL"}, handle, indent=2, ensure_ascii=True)
    handle.write("\n")
for c_ in checks:
    print(("ok   " if c_["ok"] else "FAIL ") + c_["id"] + ": " + c_["name"])
sys.exit(0 if all(c_["ok"] for c_ in checks) else 1)
