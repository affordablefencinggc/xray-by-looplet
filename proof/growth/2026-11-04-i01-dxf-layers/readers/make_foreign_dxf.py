"""Author a FOREIGN DXF with ezdxf (a writer that is not X-Ray's) and compute, independently, what X-Ray must make of it.

The file is in INCHES ($INSUNITS 1), with layers (one frozen, one switched off, one locked), a closed and an open LWPOLYLINE, a LINE, a CIRCLE, an ARC, a TEXT and an INSERT of a block.
Nothing here reads X-Ray's own output or code. The expected values are computed two ways that must agree: from the inch numbers written below by hand (times 25.4 mm), and from the file
read back by ezdxf with ezdxf's own unit conversion (ezdxf.units.conversion_factor). The plan's y axis points down and DXF's points up, so every expected design point is (x, -y).

Usage: python -I make_foreign_dxf.py <main|edge-no-units|edge-text-only|edge-names> <out.dxf> <out-expected.json>
Exit status 0 when the file was made and the two ways of computing the expectation agree.
"""
import json
import math
import sys

import ezdxf
from ezdxf import units

kind, dxf_path, out_path = sys.argv[1:4]
IN = 25.4  # millimetres in an inch, written here by hand; compared with ezdxf's own factor below


def new_doc():
    doc = ezdxf.new("R2013", setup=False)  # AC1027
    doc.units = units.IN
    doc.header["$MEASUREMENT"] = 0
    return doc


def design(pt_in):
    """A DXF point in inches as a design point in millimetres: x, then y negated (the plan's y axis points down)."""
    return [round(pt_in[0] * IN, 9), round(-pt_in[1] * IN, 9) + 0.0]


expected = {"kind": kind}
if kind == "main":
    doc = new_doc()
    layers = doc.layers
    layers.add("A-WALL", color=1)
    layers.add("A-DIM", color=3).freeze()  # frozen: group 70 = 1
    layers.add("S-BEAM", color=5).lock()  # locked: group 70 = 4
    layers.add("A-OFF", color=2).off()  # switched off: a negative colour in group 62
    layers.add("A-FURN", color=6)
    layers.add("A-TEXT", color=7)
    msp = doc.modelspace()
    # A-WALL: a closed LWPOLYLINE 20 x 10 in (four lines).
    msp.add_lwpolyline([(0, 0), (20, 0), (20, 10), (0, 10)], close=True, dxfattribs={"layer": "A-WALL"})
    # A-DIM (frozen): one LINE.
    msp.add_line((0, -2), (20, -2), dxfattribs={"layer": "A-DIM"})
    # S-BEAM (locked): an open LWPOLYLINE of three vertices (two lines).
    msp.add_lwpolyline([(0, 12), (8, 12), (8, 16)], dxfattribs={"layer": "S-BEAM"})
    # A-OFF: a CIRCLE.
    msp.add_circle((12, 5), 3, dxfattribs={"layer": "A-OFF"})
    # A-FURN: an ARC 30 to 120 degrees (counter-clockwise, y up), and an INSERT of BOLT turned 90 degrees and scaled 2.
    msp.add_arc((5, 5), 2, 30, 120, dxfattribs={"layer": "A-FURN"})
    bolt = doc.blocks.new("BOLT", base_point=(0, 0))
    bolt.add_line((0, 0), (1, 0), dxfattribs={"layer": "0"})
    bolt.add_circle((0.5, 0.5), 0.25, dxfattribs={"layer": "0"})
    msp.add_blockref("BOLT", (15, 12), dxfattribs={"layer": "A-FURN", "xscale": 2, "yscale": 2, "zscale": 2, "rotation": 90})
    # A-TEXT: a TEXT (X-Ray skips text in a foreign file and says so).
    msp.add_text("NOTE IN INCHES", height=0.5, dxfattribs={"layer": "A-TEXT", "insert": (1, 18)})
    # Layer 0: one LINE (layer 0 is the default layer, General here).
    msp.add_line((0, 0), (0, -4), dxfattribs={"layer": "0"})
    doc.saveas(dxf_path)

    # ---- the expectation, by hand (inches times 25.4) ------------------------------------------------------------------------------------------------
    by_hand = {
        "wall_lines": [[design(a), design(b)] for a, b in [((0, 0), (20, 0)), ((20, 0), (20, 10)), ((20, 10), (0, 10)), ((0, 10), (0, 0))]],
        "dim_lines": [[design((0, -2)), design((20, -2))]],
        "beam_lines": [[design((0, 12)), design((8, 12))], [design((8, 12)), design((8, 16))]],
        "zero_lines": [[design((0, 0)), design((0, -4))]],
        "circle": {"centre": design((12, 5)), "radius": 3 * IN},
        "arc": {"centre": design((5, 5)), "radius": 2 * IN,
                "end_a": design((5 + 2 * math.cos(math.radians(30)), 5 + 2 * math.sin(math.radians(30)))),
                "end_b": design((5 + 2 * math.cos(math.radians(120)), 5 + 2 * math.sin(math.radians(120)))),
                "mid": design((5 + 2 * math.cos(math.radians(75)), 5 + 2 * math.sin(math.radians(75))))},
    }
    # BOLT's shapes as a CAD places them for the INSERT at (15, 12), scale 2, turn 90 degrees counter-clockwise (y up): point = at + 2 * R(90) * (member point).
    def placed(px, py):
        c, s = math.cos(math.radians(90)), math.sin(math.radians(90))
        return (15 + 2 * (c * px - s * py), 12 + 2 * (s * px + c * py))
    by_hand["insert"] = {
        "definition": "BOLT",
        "members": {"line": [design((0, 0)), design((1, 0))], "circle": {"centre": design((0.5, 0.5)), "radius": 0.25 * IN}},
        "placed": {"line": [design(placed(0, 0)), design(placed(1, 0))], "circle": {"centre": design(placed(0.5, 0.5)), "radius": 2 * 0.25 * IN}},
        "scale": 2,
        "at": design((15, 12)),
    }

    # ---- the expectation, from the file read back by ezdxf with ezdxf's own unit factor ----------------------------------------------------------------
    back = ezdxf.readfile(dxf_path)
    factor = units.conversion_factor(back.units, units.MM)
    assert back.units == units.IN and back.header["$INSUNITS"] == 1, "the file declares inches"
    # ezdxf's factor is 25.400000000101603 (it goes through a metre of 39.3701 in), within 4e-12 of the exact international inch; the tolerance below is 1e-9 mm per mm.
    assert abs(factor - IN) < 1e-9, "ezdxf's own inch-to-millimetre factor is 25.4 to nine places"
    mm = lambda x, y: [round(x * factor, 9), round(-y * factor, 9) + 0.0]
    read = {"lines_by_layer": {}, "circle": None, "arc": None, "insert": None, "layer_table": []}
    for e in back.modelspace():
        t = e.dxftype()
        layer = e.dxf.layer
        if t == "LWPOLYLINE":
            pts = [(p[0], p[1]) for p in e.get_points("xy")]
            n = len(pts)
            segs = [[mm(*pts[i]), mm(*pts[(i + 1) % n])] for i in range(n if e.closed else n - 1)]
            read["lines_by_layer"].setdefault(layer, []).extend(segs)
        elif t == "LINE":
            read["lines_by_layer"].setdefault(layer, []).append([mm(e.dxf.start.x, e.dxf.start.y), mm(e.dxf.end.x, e.dxf.end.y)])
        elif t == "CIRCLE":
            read["circle"] = {"layer": layer, "centre": mm(e.dxf.center.x, e.dxf.center.y), "radius": e.dxf.radius * factor}
        elif t == "ARC":
            sp, ep = e.start_point, e.end_point
            sweep = (e.dxf.end_angle - e.dxf.start_angle) % 360
            mid_angle = math.radians(e.dxf.start_angle + sweep / 2)
            mid = (e.dxf.center.x + e.dxf.radius * math.cos(mid_angle), e.dxf.center.y + e.dxf.radius * math.sin(mid_angle))
            read["arc"] = {"layer": layer, "centre": mm(e.dxf.center.x, e.dxf.center.y), "radius": e.dxf.radius * factor, "end_a": mm(sp.x, sp.y), "end_b": mm(ep.x, ep.y), "mid": mm(*mid), "sweep": sweep}
        elif t == "INSERT":
            shapes = list(e.virtual_entities())
            line = next(s for s in shapes if s.dxftype() == "LINE")
            circle = next(s for s in shapes if s.dxftype() == "CIRCLE")
            read["insert"] = {"layer": layer, "name": e.dxf.name, "at": mm(e.dxf.insert.x, e.dxf.insert.y), "scale": e.dxf.xscale,
                              "placed": {"line": [mm(line.dxf.start.x, line.dxf.start.y), mm(line.dxf.end.x, line.dxf.end.y)], "circle": {"centre": mm(circle.dxf.center.x, circle.dxf.center.y), "radius": circle.dxf.radius * factor}}}
    read["layer_table"] = [{"name": l.dxf.name, "frozen": l.is_frozen(), "locked": l.is_locked(), "off": not l.is_on()} for l in back.layers]

    def close(a, b, tol=1e-6):
        if isinstance(a, dict):
            return all(close(a[k], b[k], tol) for k in a if k in b and k not in ("layer", "name", "definition"))
        if isinstance(a, (list, tuple)):
            return len(a) == len(b) and all(close(x, y, tol) for x, y in zip(a, b))
        if isinstance(a, (int, float)):
            return abs(a - b) <= tol
        return a == b

    agree = {
        "wall lines": close(by_hand["wall_lines"], read["lines_by_layer"]["A-WALL"]),
        "dimension line": close(by_hand["dim_lines"], read["lines_by_layer"]["A-DIM"]),
        "beam lines": close(by_hand["beam_lines"], read["lines_by_layer"]["S-BEAM"]),
        "layer 0 line": close(by_hand["zero_lines"], read["lines_by_layer"]["0"]),
        "circle": close(by_hand["circle"], read["circle"]),
        "arc": close(by_hand["arc"], {k: read["arc"][k] for k in ("centre", "radius", "end_a", "end_b", "mid")}),
        "insert": close(by_hand["insert"]["placed"], read["insert"]["placed"]) and close(by_hand["insert"]["at"], read["insert"]["at"]),
    }
    # the ARC's two ends may be read in either order by a different reader: the sets agree
    assert all(agree.values()), agree
    # Layers the objects use, in the file's layer table order; the TEXT-only layer A-TEXT holds nothing that is imported.
    used = ["A-WALL", "A-DIM", "S-BEAM", "A-OFF", "A-FURN"]
    table_order = [r["name"] for r in read["layer_table"] if r["name"] in used]
    state = {r["name"]: r for r in read["layer_table"]}
    expected.update({
        "factor": factor,
        "by_hand": by_hand,
        "agree_by_hand_and_by_ezdxf": agree,
        "layers": [{"name": n, "hidden": state[n]["frozen"] or state[n]["off"], "locked": state[n]["locked"]} for n in table_order],
        "layer_of": {"wall_lines": "A-WALL", "dim_lines": "A-DIM", "beam_lines": "S-BEAM", "zero_lines": "0", "circle": "A-OFF", "arc": "A-FURN", "insert": "A-FURN"},
        "line_count": sum(len(v) for v in read["lines_by_layer"].values()),
        "skipped_types": ["TEXT"],
        "no_layer_for": ["A-TEXT"],
        "read_back": read,
    })
elif kind == "edge-no-units":
    doc = new_doc()
    doc.header["$INSUNITS"] = 0  # unitless
    doc.modelspace().add_line((0, 0), (5, 0))
    doc.saveas(dxf_path)
    back = ezdxf.readfile(dxf_path)
    expected.update({"insunits": back.header["$INSUNITS"]})
elif kind == "edge-text-only":
    doc = new_doc()
    doc.layers.add("A-TEXT", color=7)
    doc.modelspace().add_text("ONLY TEXT", height=0.5, dxfattribs={"layer": "A-TEXT", "insert": (1, 1)})
    doc.saveas(dxf_path)
    back = ezdxf.readfile(dxf_path)
    expected.update({"types": sorted({e.dxftype() for e in back.modelspace()})})
elif kind == "edge-names":
    # A 70-character layer name (X-Ray keeps names to 60) and one layer named in two cases by two objects.
    long_name = "A-" + "LONG-LAYER-NAME-" * 4 + "END"  # 2 + 64 + 3 = 69 characters
    doc = new_doc()
    doc.layers.add(long_name, color=4)
    doc.layers.add("Walls", color=1)
    msp = doc.modelspace()
    msp.add_line((0, 0), (10, 0), dxfattribs={"layer": long_name})
    msp.add_line((0, 2), (10, 2), dxfattribs={"layer": "Walls"})
    msp.add_line((0, 4), (10, 4), dxfattribs={"layer": "WALLS"})  # the same layer in another case
    doc.saveas(dxf_path)
    expected.update({"long_name": long_name, "long_name_length": len(long_name), "shortened_to": long_name[:60].strip(), "line_count": 3,
                     "layers": [long_name[:60].strip(), "Walls"], "walls_lines": 2})
else:
    raise SystemExit("unknown kind " + kind)

with open(out_path, "w", encoding="ascii") as handle:
    json.dump(expected, handle, indent=2, ensure_ascii=True)
    handle.write("\n")
print("made " + kind + " with ezdxf " + ezdxf.__version__)
