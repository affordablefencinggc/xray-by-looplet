"""The converter must survive what real drawings contain.

Each case builds a DXF with ezdxf that uses a feature real CAD output is full of
and asserts the view is produced, drawn (not blank), bounded in time, and — where
it matters — that scale and positions stay exact.
"""
from __future__ import annotations

import time

import ezdxf
import pypdfium2 as pdfium
import pytest

from xray.viewpdf import MM_PER_PT, convert_cad_to_view_pdf


def _doc(units=ezdxf.units.MM):
    doc = ezdxf.new("R2018", setup=True)
    doc.units = units
    return doc


def _convert(doc, tmp_path, name="d"):
    dxf = tmp_path / f"{name}.dxf"
    out = tmp_path / f"{name}.pdf"
    doc.saveas(dxf)
    started = time.perf_counter()
    view = convert_cad_to_view_pdf(dxf, out)
    return view, out, time.perf_counter() - started


def _dark_pixels(pdf_path) -> int:
    bitmap = pdfium.PdfDocument(str(pdf_path))[0].render(scale=0.5)
    return sum(1 for byte in bytes(bitmap.buffer) if byte < 100)


def test_curves_hatches_text_and_leaders_all_draw(tmp_path):
    doc = _doc()
    msp = doc.modelspace()
    msp.add_circle((2000, 2000), 800)
    msp.add_arc((6000, 2000), 900, 20, 250)
    msp.add_ellipse((2000, 6000), major_axis=(1200, 0, 0), ratio=0.5)
    msp.add_spline([(4000, 5000), (4800, 6200), (5600, 5200), (6400, 6400)])
    pl = msp.add_lwpolyline([(0, 0), (1000, 0), (1000, 800), (0, 800)], format="xyb", close=True)
    pl[1] = (1000, 0, 0.5)  # a bulged (arc) segment
    hatch = msp.add_hatch(color=2)
    hatch.paths.add_polyline_path([(7000, 0), (8000, 0), (8000, 900), (7000, 900)], is_closed=True)
    pattern = msp.add_hatch()
    pattern.set_pattern_fill("ANSI31", scale=40)
    pattern.paths.add_polyline_path([(7000, 1500), (8200, 1500), (8200, 2600), (7000, 2600)], is_closed=True)
    msp.add_text("ROTATED NOTE", height=250, rotation=35, dxfattribs={"insert": (500, 3000)})
    msp.add_mtext("{\\C1;RED}\\PSecond line", dxfattribs={"insert": (500, 4500), "char_height": 220})
    msp.add_leader([(0, 0), (900, 900), (1600, 900)], dxfattribs={"dimstyle": "EZDXF"})
    view, out, seconds = _convert(doc, tmp_path)
    assert view["pages"][0]["unit"] == "mm"
    assert _dark_pixels(out) > 400, "the page is effectively blank"
    assert seconds < 20


def test_a_far_origin_survey_coordinate_drawing_keeps_exact_geometry(tmp_path):
    """Survey sheets sit millions of units from the origin; precision must hold."""
    doc = _doc(ezdxf.units.M)
    msp = doc.modelspace()
    e0, n0 = 331_250.0, 6_128_900.0
    line = msp.add_line((e0, n0), (e0 + 100.0, n0))
    msp.add_line((e0, n0), (e0, n0 + 60.0))
    view, out, _ = _convert(doc, tmp_path)
    page = view["pages"][0]
    x0, y0, x1, y1 = view["handles"][line.dxf.handle]
    metres = (x1 - x0) * page["mmPerPt"] / 1000.0
    assert metres == pytest.approx(100.0, abs=0.05)
    assert 0 <= x0 <= x1 <= page["widthPt"] + 0.01


def test_nested_blocks_attributes_and_a_missing_xref_do_not_fail(tmp_path):
    doc = _doc()
    leaf = doc.blocks.new("LEAF")
    leaf.add_circle((0, 0), 100)
    mid = doc.blocks.new("MID")
    mid.add_blockref("LEAF", (0, 0))
    mid.add_blockref("LEAF", (300, 0))
    top = doc.blocks.new("TOP")
    top.add_blockref("MID", (0, 0))
    top.add_blockref("MID", (0, 400))
    tagged = doc.blocks.new("TAGGED")
    tagged.add_attdef("MARK", (0, 0), height=80)
    tagged.add_line((0, 0), (500, 0))
    msp = doc.modelspace()
    msp.add_blockref("TOP", (1000, 1000))
    msp.add_blockref("TAGGED", (3000, 1000)).add_auto_attribs({"MARK": "A-17"})
    doc.add_xref_def(filename="not-on-this-machine.dxf", name="SITE")
    msp.add_blockref("SITE", (0, 0))
    view, out, _ = _convert(doc, tmp_path)
    assert view["handles"], "placed blocks are boxed"
    assert _dark_pixels(out) > 100


def test_paper_space_viewports_and_frozen_layers_do_not_corrupt_the_sheet(tmp_path):
    doc = _doc()
    doc.layers.add("HIDDEN", color=1).freeze()
    doc.layers.add("OFF", color=2).off()
    msp = doc.modelspace()
    visible = msp.add_line((0, 0), (5000, 0))
    msp.add_line((0, 100), (9_000_000, 100), dxfattribs={"layer": "HIDDEN"})  # would wreck the extents
    msp.add_line((0, 200), (8_000_000, 200), dxfattribs={"layer": "OFF"})
    layout = doc.layouts.new("A1 PLOT")
    layout.add_line((0, 0), (841, 594))
    view, out, _ = _convert(doc, tmp_path)
    page = view["pages"][0]
    x0, _, x1, _ = view["handles"][visible.dxf.handle]
    assert (x1 - x0) * page["mmPerPt"] == pytest.approx(5000.0, rel=0.01)
    assert page["widthPt"] < 3000, "hidden layers must not stretch the page"


def test_a_tiny_and_a_huge_drawing_both_get_a_usable_page(tmp_path):
    tiny = _doc()
    tiny.modelspace().add_lwpolyline([(0, 0), (12, 0), (12, 8), (0, 8)], close=True)  # a 12 mm part
    view, out, _ = _convert(tiny, tmp_path, "tiny")
    assert view["pages"][0]["mmPerPt"] >= 1.0, "never finer than 1 mm per point"
    assert _dark_pixels(out) > 0

    huge = _doc(ezdxf.units.M)
    huge.modelspace().add_lwpolyline([(0, 0), (40_000, 0), (40_000, 25_000), (0, 25_000)], close=True)  # a 40 km site
    view, out, _ = _convert(huge, tmp_path, "huge")
    page = view["pages"][0]
    assert page["widthPt"] <= 14400 and page["heightPt"] <= 14400, "within the PDF page limit"
    assert page["mmPerPt"] == pytest.approx(MM_PER_PT * int(page["ratio"].split(":")[1]))


def test_many_entities_convert_in_reasonable_time(tmp_path):
    doc = _doc()
    msp = doc.modelspace()
    for row in range(150):
        for col in range(150):
            msp.add_line((col * 100, row * 100), (col * 100 + 60, row * 100 + 40))
    view, out, seconds = _convert(doc, tmp_path)
    assert len(view["handles"]) == 22_500
    assert seconds < 60, f"22,500 lines took {seconds:.1f}s"


def test_a_missing_linetype_style_or_image_does_not_fail(tmp_path):
    doc = _doc()
    msp = doc.modelspace()
    msp.add_line((0, 0), (3000, 0), dxfattribs={"linetype": "DASHED"})
    msp.add_line((0, 100), (3000, 100), dxfattribs={"linetype": "NOT_A_REAL_LINETYPE"})
    msp.add_text("STYLED", height=200, dxfattribs={"insert": (0, 500), "style": "NOT_A_REAL_STYLE"})
    image_def = doc.add_image_def(filename="missing-photo.png", size_in_pixel=(800, 600))
    msp.add_image(image_def, insert=(0, 1000), size_in_units=(2000, 1500))
    view, out, _ = _convert(doc, tmp_path)
    assert _dark_pixels(out) > 50


def test_dimensions_of_several_kinds_draw(tmp_path):
    doc = _doc()
    msp = doc.modelspace()
    style = {"dimscale": 100, "dimtxt": 2.5, "dimasz": 2.0}
    msp.add_linear_dim(base=(0, -600), p1=(0, 0), p2=(5000, 0), override=style).render()
    msp.add_aligned_dim(p1=(0, 0), p2=(3000, 2000), distance=500, override=style).render()
    msp.add_radius_dim(center=(8000, 1000), radius=700, angle=45, override=style).render()
    msp.add_circle((8000, 1000), 700)
    msp.add_angular_dim_2l(base=(1200, 4500), line1=((0, 4000), (1500, 4000)), line2=((0, 4000), (900, 5200)), override=style).render()
    view, out, _ = _convert(doc, tmp_path)
    assert len(view["handles"]) >= 5
    assert _dark_pixels(out) > 300
