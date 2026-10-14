"""Tests for viewpdf: the PDF view of a CAD source."""
from __future__ import annotations

import ezdxf
import pypdfium2 as pdfium
import pytest

from xray.viewpdf import MM_PER_PT, SCHEMA, ViewError, convert_cad_to_view_pdf


def _doc(units=ezdxf.units.M):
    doc = ezdxf.new("R2018", setup=True)
    doc.units = units
    doc.layers.add("A-WALL", color=1)
    doc.layers.add("A-DOOR", color=3)
    return doc


def _plan(tmp_path, units=ezdxf.units.M):
    """A 12 x 8 plan: wall outline, a partition, three door inserts, a dim."""
    doc = _doc(units)
    msp = doc.modelspace()
    outline = msp.add_lwpolyline(
        [(0, 0), (12, 0), (12, 8), (0, 8)], close=True, dxfattribs={"layer": "A-WALL"})
    partition = msp.add_line((6, 0), (6, 8), dxfattribs={"layer": "A-WALL"})
    door = doc.blocks.new("DOOR_900")
    door.add_line((0, 0), (0.9, 0))
    door.add_arc((0, 0), 0.9, 0, 90)
    inserts = [
        msp.add_blockref("DOOR_900", (2, 0), dxfattribs={"layer": "A-DOOR"}),
        msp.add_blockref("DOOR_900", (9, 8), dxfattribs={"layer": "A-DOOR", "rotation": 180}),
        msp.add_blockref("DOOR_900", (6, 2), dxfattribs={"layer": "A-DOOR", "rotation": 90}),
    ]
    dim = msp.add_linear_dim(base=(0, -1.5), p1=(0, 0), p2=(12, 0))
    dim.render()
    path = tmp_path / "plan.dxf"
    doc.saveas(path)
    return path, outline, partition, inserts


def test_view_pdf_is_one_page_with_exact_scale(tmp_path):
    src, *_ = _plan(tmp_path)
    out = tmp_path / "plan.view.pdf"
    view = convert_cad_to_view_pdf(src, out)

    assert view["schema"] == SCHEMA
    assert len(view["pages"]) == 1
    page = view["pages"][0]
    pdf = pdfium.PdfDocument(str(out))
    assert len(pdf) == 1
    w, h = pdf[0].get_size()
    assert w == pytest.approx(page["widthPt"], abs=0.01)
    assert h == pytest.approx(page["heightPt"], abs=0.01)

    # 12 m wide -> smallest standard ratio that fits A1 with margins is 1:20
    assert page["ratio"] == "1:20"
    assert page["mmPerPt"] == pytest.approx(MM_PER_PT * 20)
    assert page["unit"] == "m"


def test_a_known_length_measures_correctly_on_the_page(tmp_path):
    """The point of an exact scale: 12 m of wall spans 12 m on the page."""
    src, outline, partition, _ = _plan(tmp_path)
    view = convert_cad_to_view_pdf(src, tmp_path / "v.pdf")
    page = view["pages"][0]
    x0, y0, x1, y1 = view["handles"][partition.dxf.handle]
    # the partition is the 8 m vertical line
    metres = (y1 - y0) * page["mmPerPt"] / 1000.0
    assert metres == pytest.approx(8.0, abs=0.01)
    ox0, oy0, ox1, oy1 = view["handles"][outline.dxf.handle]
    assert (ox1 - ox0) * page["mmPerPt"] / 1000.0 == pytest.approx(12.0, abs=0.01)
    assert (oy1 - oy0) * page["mmPerPt"] / 1000.0 == pytest.approx(8.0, abs=0.01)


def test_every_top_level_entity_is_boxed_for_evidence(tmp_path):
    src, outline, partition, inserts = _plan(tmp_path)
    view = convert_cad_to_view_pdf(src, tmp_path / "v.pdf")
    handles = view["handles"]
    for entity in (outline, partition, *inserts):
        assert entity.dxf.handle in handles, entity.dxftype()
    # boxes are top-left origin and inside the page
    page = view["pages"][0]
    for x0, y0, x1, y1 in handles.values():
        assert 0 <= x0 <= x1 <= page["widthPt"] + 0.01
        assert 0 <= y0 <= y1 <= page["heightPt"] + 0.01


def test_nested_geometry_is_credited_to_its_root_insert(tmp_path):
    src, _, _, inserts = _plan(tmp_path)
    view = convert_cad_to_view_pdf(src, tmp_path / "v.pdf")
    page = view["pages"][0]
    x0, y0, x1, y1 = view["handles"][inserts[0].dxf.handle]
    # a 0.9 m door leaf + swing: roughly 0.9 m square on the page
    assert (x1 - x0) * page["mmPerPt"] / 1000.0 == pytest.approx(0.9, abs=0.05)
    assert (y1 - y0) * page["mmPerPt"] / 1000.0 == pytest.approx(0.9, abs=0.05)


def test_the_page_actually_draws_something(tmp_path):
    src, *_ = _plan(tmp_path)
    out = tmp_path / "v.pdf"
    convert_cad_to_view_pdf(src, out)
    bitmap = pdfium.PdfDocument(str(out))[0].render(scale=0.5)
    dark = sum(1 for byte in bytes(bitmap.buffer) if byte < 128)
    assert dark > 200, "the rendered page is blank"


def test_output_is_deterministic(tmp_path):
    src, *_ = _plan(tmp_path)
    a, b = tmp_path / "a.pdf", tmp_path / "b.pdf"
    view_a = convert_cad_to_view_pdf(src, a)
    view_b = convert_cad_to_view_pdf(src, b)
    assert a.read_bytes() == b.read_bytes()
    assert view_a == view_b


def test_unitless_drawing_states_no_scale(tmp_path):
    """No unit evidence -> no scale claim. The user calibrates by hand."""
    doc = ezdxf.new("R2018")
    doc.header["$INSUNITS"] = 0   # unitless
    doc.modelspace().add_line((0, 0), (500, 300))
    path = tmp_path / "u.dxf"
    doc.saveas(path)
    view = convert_cad_to_view_pdf(path, tmp_path / "u.pdf")
    page = view["pages"][0]
    assert page["unit"] == ""
    assert page["mmPerPt"] is None
    assert page["ratio"] is None


def test_millimetre_drawing_picks_a_sensible_ratio(tmp_path):
    doc = ezdxf.new("R2018")
    doc.units = ezdxf.units.MM
    doc.modelspace().add_lwpolyline([(0, 0), (6000, 0), (6000, 4000), (0, 4000)], close=True)
    path = tmp_path / "mm.dxf"
    doc.saveas(path)
    page = convert_cad_to_view_pdf(path, tmp_path / "mm.pdf")["pages"][0]
    assert page["unit"] == "mm"
    assert page["ratio"] == "1:10"          # 6 m @ 1:10 = 600 mm: smallest ratio that fits A1
    assert page["mmPerPt"] == pytest.approx(MM_PER_PT * 10)


def test_empty_drawing_is_a_clear_error(tmp_path):
    doc = ezdxf.new("R2018")
    path = tmp_path / "empty.dxf"
    doc.saveas(path)
    with pytest.raises(ViewError):
        convert_cad_to_view_pdf(path, tmp_path / "e.pdf")
