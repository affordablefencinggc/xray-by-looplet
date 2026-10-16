"""Snap geometry captured while drawing a CAD view."""
from __future__ import annotations

import base64
import hashlib
import io
import math

import ezdxf

from xray import cad_view, viewpdf
from xray.viewpdf import convert_cad_to_view_pdf


def _segments(lw):
    flat = lw["lines"]
    return [tuple(flat[i:i + 4]) for i in range(0, len(flat), 4)]


def _house(tmp_path, name="house.dxf"):
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    outline = msp.add_lwpolyline([(0, 0), (10000, 0), (10000, 6000), (0, 6000)], close=True)
    wall = msp.add_line((5000, 0), (5000, 6000))
    path = tmp_path / name
    doc.saveas(path)
    return path, outline, wall


def _convert(path, tmp_path):
    lw: dict = {}
    view = convert_cad_to_view_pdf(path, tmp_path / "v.pdf", linework_out=lw)
    return view, lw


def test_straight_pieces_are_real_segments_in_the_map_space(tmp_path):
    src, outline, wall = _house(tmp_path)
    view, lw = _convert(src, tmp_path)
    segs = _segments(lw)
    assert len(segs) == 5, "four outline sides and one wall"
    box = view["handles"][outline.dxf.handle]
    xs = [v for s in segs for v in (s[0], s[2])]
    ys = [v for s in segs for v in (s[1], s[3])]
    # The drawing's own extent equals the outline's box in the same units.
    assert math.isclose(min(xs), box[0], abs_tol=0.02) and math.isclose(max(xs), box[2], abs_tol=0.02)
    assert math.isclose(min(ys), box[1], abs_tol=0.02) and math.isclose(max(ys), box[3], abs_tol=0.02)
    assert not lw["truncated"]


def test_y_axis_is_top_left_like_the_map(tmp_path):
    """DXF y grows upward; the sheet and the map grow downward."""
    src, _, wall = _house(tmp_path)
    view, lw = _convert(src, tmp_path)
    box = view["handles"][wall.dxf.handle]
    seg = next(s for s in _segments(lw) if abs(s[0] - s[2]) < 1e-6 and abs(s[0] - box[0]) < 0.02)
    assert math.isclose(min(seg[1], seg[3]), box[1], abs_tol=0.02)
    assert math.isclose(max(seg[1], seg[3]), box[3], abs_tol=0.02)


def test_an_unrequested_run_is_unaffected(tmp_path):
    src, *_ = _house(tmp_path)
    view = convert_cad_to_view_pdf(src, tmp_path / "v.pdf")
    assert view["schema"] == viewpdf.SCHEMA


def test_a_dashed_line_is_one_segment_not_thousands_of_dashes(tmp_path):
    doc = ezdxf.new("R2018", setup=True)
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    msp.add_lwpolyline([(0, 0), (8000, 0), (8000, 5000)], dxfattribs={"linetype": "DASHED", "ltscale": 20})
    msp.add_line((0, 1000), (8000, 1000))
    path = tmp_path / "dashed.dxf"
    doc.saveas(path)
    _, lw = _convert(path, tmp_path)
    segs = _segments(lw)
    lengths = sorted(math.hypot(s[2] - s[0], s[3] - s[1]) for s in segs)
    assert len(segs) <= 4, f"dashes were not merged: {len(segs)} segments"
    assert lengths[-1] > 100, "the long runs are whole lines"


def test_a_corner_in_a_dashed_polyline_starts_a_new_segment(tmp_path):
    doc = ezdxf.new("R2018", setup=True)
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    msp.add_lwpolyline([(0, 0), (8000, 0), (8000, 5000)], dxfattribs={"linetype": "DASHED", "ltscale": 20})
    path = tmp_path / "corner.dxf"
    doc.saveas(path)
    _, lw = _convert(path, tmp_path)
    horizontal = [s for s in _segments(lw) if abs(s[1] - s[3]) < 0.01]
    vertical = [s for s in _segments(lw) if abs(s[0] - s[2]) < 0.01]
    assert len(horizontal) == 1 and len(vertical) == 1


def test_an_arc_keeps_only_its_true_ends_as_points(tmp_path):
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    msp.add_arc((0, 0), 1000, 0, 90)
    msp.add_line((-2000, -2000), (3000, -2000))
    path = tmp_path / "arc.dxf"
    doc.saveas(path)
    _, lw = _convert(path, tmp_path)
    assert len(_segments(lw)) == 1, "the arc's flattened pieces are not segments"
    pts = lw["points"]
    assert len(pts) >= 4 and len(pts) % 2 == 0
    ends = {(round(pts[i], 1), round(pts[i + 1], 1)) for i in range(0, len(pts), 2)}
    assert len(ends) == 2, "start and end of the arc"


def test_a_block_insert_contributes_its_geometry_in_place(tmp_path):
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    block = doc.blocks.new("TICK")
    block.add_line((0, 0), (900, 0))
    ref = msp.add_blockref("TICK", (1000, 0))
    msp.add_line((0, 0), (0, 3000))
    path = tmp_path / "ins.dxf"
    doc.saveas(path)
    view, lw = _convert(path, tmp_path)
    box = view["handles"][ref.dxf.handle]
    inside = [s for s in _segments(lw) if min(s[0], s[2]) >= box[0] - 0.02 and max(s[0], s[2]) <= box[2] + 0.02
              and abs(s[1] - s[3]) < 0.01]
    assert len(inside) == 1
    assert math.isclose(abs(inside[0][2] - inside[0][0]), box[2] - box[0], abs_tol=0.02)


def test_the_cap_marks_the_result_as_partial(tmp_path, monkeypatch):
    monkeypatch.setattr(viewpdf, "MAX_LINEWORK_SEGMENTS", 3)
    src, *_ = _house(tmp_path)
    _, lw = _convert(src, tmp_path)
    assert len(_segments(lw)) == 3
    assert lw["truncated"] is True


def test_text_and_fills_add_no_snap_points(tmp_path):
    doc = ezdxf.new("R2018", setup=True)
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    msp.add_line((0, 0), (4000, 0))
    msp.add_text("FENCE LINE 72 m", dxfattribs={"height": 300}).set_placement((100, 500))
    hatch = msp.add_hatch(color=2)
    hatch.paths.add_polyline_path([(0, 1000), (2000, 1000), (2000, 2000), (0, 2000)], is_closed=True)
    path = tmp_path / "text.dxf"
    doc.saveas(path)
    _, lw = _convert(path, tmp_path)
    assert len(_segments(lw)) == 1, "only the line; glyph outlines and fills are not linework"


def test_the_bridge_returns_linework_beside_the_sheet(tmp_path):
    src, *_ = _house(tmp_path)
    content = src.read_bytes()
    result = cad_view.inspect({
        "dxfBase64": base64.b64encode(content).decode("ascii"),
        "sha256": hashlib.sha256(content).hexdigest(),
    })
    lw = result["linework"]
    assert set(lw) == {"lines", "points", "truncated"}
    assert len(lw["lines"]) == 5 * 4
    assert all(isinstance(v, float) for v in lw["lines"])
    assert "linework" not in result["map"], "the map stays the small, strict structure the client expects"


# -- regressions found by independent review -----------------------------------

def test_an_opening_between_two_collinear_walls_is_not_bridged(tmp_path):
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    msp.add_line((0, 0), (3000, 0))
    msp.add_line((4000, 0), (7000, 0))   # a 1 m door opening between two wall pieces
    path = tmp_path / "opening.dxf"
    doc.saveas(path)
    _, lw = _convert(path, tmp_path)
    segs = sorted(_segments(lw))
    assert len(segs) == 2, "the opening must stay open"
    assert segs[0][2] < segs[1][0] - 1, "a real gap between the two pieces"


def test_pattern_hatch_strokes_are_not_linework(tmp_path):
    doc = ezdxf.new("R2018", setup=True)
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    msp.add_lwpolyline([(0, 0), (5000, 0), (5000, 3000), (0, 3000)], close=True)
    hatch = msp.add_hatch()
    hatch.set_pattern_fill("ANSI31", scale=50)
    hatch.paths.add_polyline_path([(0, 0), (5000, 0), (5000, 3000), (0, 3000)], is_closed=True)
    path = tmp_path / "hatch.dxf"
    doc.saveas(path)
    _, lw = _convert(path, tmp_path)
    assert len(_segments(lw)) == 4, "only the outline, not the hatch pattern"


def test_a_sheet_with_a_pattern_hatch_draws_identically_every_time(tmp_path):
    doc = ezdxf.new("R2018", setup=True)
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()
    msp.add_lwpolyline([(0, 0), (5000, 0), (5000, 3000), (0, 3000)], close=True)
    hatch = msp.add_hatch()
    hatch.set_pattern_fill("ANSI31", scale=50)
    hatch.paths.add_polyline_path([(0, 0), (5000, 0), (5000, 3000), (0, 3000)], is_closed=True)
    path = tmp_path / "hatch2.dxf"
    doc.saveas(path)
    first = (tmp_path / "a.pdf"); second = (tmp_path / "b.pdf")
    convert_cad_to_view_pdf(path, first)
    convert_cad_to_view_pdf(path, second)
    assert first.read_bytes() == second.read_bytes()


def test_a_long_arc_keeps_only_its_two_real_ends(tmp_path):
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    doc.modelspace().add_arc((0, 0), 500, 0, 270)
    path = tmp_path / "long-arc.dxf"
    doc.saveas(path)
    _, lw = _convert(path, tmp_path)
    pts = lw["points"]
    ends = {(round(pts[i], 1), round(pts[i + 1], 1)) for i in range(0, len(pts), 2)}
    assert len(ends) == 2, f"interior bezier joints leaked: {ends}"


def test_a_vertex_where_two_arcs_meet_at_a_corner_is_kept(tmp_path):
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    # a bulging polyline whose two arc pieces meet at a visible kink
    doc.modelspace().add_lwpolyline([(0, 0, 0, 0, 0.5), (1000, 0, 0, 0, 0.5), (2000, 0, 0, 0, 0)], format="xyseb")
    path = tmp_path / "two-arcs.dxf"
    doc.saveas(path)
    view, lw = _convert(path, tmp_path)
    pts = lw["points"]
    xs = sorted({round(pts[i], 0) for i in range(0, len(pts), 2)})
    # three distinct x positions: both outer ends and the shared middle vertex
    assert len(xs) >= 3, xs


def test_an_oversized_response_sheds_linework_before_failing(tmp_path, monkeypatch):
    src, *_ = _house(tmp_path)
    content = src.read_bytes()
    request = {"dxfBase64": base64.b64encode(content).decode("ascii"),
               "sha256": hashlib.sha256(content).hexdigest()}
    full = len(__import__("json").dumps(cad_view.inspect(request), separators=(",", ":")))
    import json, sys
    monkeypatch.setattr(cad_view, "MAX_RESPONSE", full - 100)
    monkeypatch.setattr(sys, "stdin", type("S", (), {"buffer": io.BytesIO(json.dumps(request).encode())})())
    out = io.StringIO()
    monkeypatch.setattr(sys, "stdout", out)
    assert cad_view.main() == 0
    result = json.loads(out.getvalue())
    assert "error" not in result
    assert result["linework"] == {"lines": [], "points": [], "truncated": True}
    assert result["pdfBase64"], "the sheet itself is still delivered"


def test_an_s_curve_has_no_point_at_its_smooth_joint(tmp_path):
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    doc.modelspace().add_lwpolyline([(0, 0, 0, 0, 0.5), (1000, 0, 0, 0, -0.5), (2000, 0, 0, 0, 0)], format="xyseb")
    path = tmp_path / "s.dxf"
    doc.saveas(path)
    _, lw = _convert(path, tmp_path)
    pts = lw["points"]
    xs = sorted({round(pts[i], 0) for i in range(0, len(pts), 2)})
    assert len(xs) == 2, xs
