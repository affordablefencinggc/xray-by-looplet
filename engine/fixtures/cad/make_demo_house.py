"""Generate demo-house.dxf: a small residential plan for demos and tests.

A 14 x 9 m single-storey house drawn in millimetres, the way an Australian CAD
office does: named blocks that state their own size (so the drawing unit can be
confirmed from the geometry, not just the header), walls as thick closed
polylines on trade layers, dimensions that measure the geometry, and a fence
run on its own layer.

    python engine/fixtures/cad/make_demo_house.py [out.dxf]
"""
from __future__ import annotations

import sys
from pathlib import Path

import ezdxf

M = 1000.0  # the drawing is in millimetres; coordinates below are metres * M


def p(x: float, y: float) -> tuple[float, float]:
    return (x * M, y * M)


def build():
    doc = ezdxf.new("R2018", setup=True)
    doc.units = ezdxf.units.MM
    for name, color in [
        ("A-WALL", 7), ("A-DOOR", 3), ("A-GLAZ", 5), ("A-ANNO", 8),
        ("A-DIMS", 1), ("A-FENCE", 30),
    ]:
        doc.layers.add(name, color=color)
    msp = doc.modelspace()

    # --- blocks that state their own size --------------------------------------
    door = doc.blocks.new("DOOR_900MM")
    door.add_line((0, 0), (900, 0))
    door.add_arc((0, 0), 900, 0, 90)
    win = doc.blocks.new("WIN_1200MM")
    win.add_lwpolyline([(0, 0), (1200, 0), (1200, 200), (0, 200)], close=True)
    win.add_line((0, 100), (1200, 100))

    # --- walls: outer shell + partitions, 200 mm thick -------------------------
    wall = {"layer": "A-WALL", "lineweight": 35}
    msp.add_lwpolyline([p(0, 0), p(14, 0), p(14, 9), p(0, 9)], close=True, dxfattribs=wall)
    msp.add_lwpolyline([p(0.2, 0.2), p(13.8, 0.2), p(13.8, 8.8), p(0.2, 8.8)], close=True, dxfattribs=wall)
    for rect in [
        [p(5.9, 0.2), p(6.1, 0.2), p(6.1, 8.8), p(5.9, 8.8)],      # living | bedrooms
        [p(0.2, 4.4), p(5.9, 4.4), p(5.9, 4.6), p(0.2, 4.6)],      # kitchen | living
        [p(10.0, 4.4), p(13.8, 4.4), p(13.8, 4.6), p(10.0, 4.6)],  # bed 2 | ensuite
        [p(9.9, 4.6), p(10.1, 4.6), p(10.1, 8.8), p(9.9, 8.8)],    # bed 1 | bath
    ]:
        msp.add_lwpolyline(rect, close=True, dxfattribs=wall)

    # --- openings ---------------------------------------------------------------
    d = {"layer": "A-DOOR"}
    for x, y, rot in [(3.0, 0.0, 0), (6.0, 2.0, 90), (2.0, 4.6, 0), (12.0, 4.6, 0), (10.1, 6.5, 90)]:
        msp.add_blockref("DOOR_900MM", p(x, y), dxfattribs={**d, "rotation": rot})
    g = {"layer": "A-GLAZ"}
    for x in (1.0, 8.0, 11.5):
        msp.add_blockref("WIN_1200MM", p(x, 0.0), dxfattribs=g)
    for x in (2.0, 7.5, 11.5):
        msp.add_blockref("WIN_1200MM", p(x, 8.8), dxfattribs=g)
    for y in (1.5, 6.0):
        msp.add_blockref("WIN_1200MM", p(0.2, y), dxfattribs={**g, "rotation": 90})

    # --- annotation -------------------------------------------------------------
    a = {"layer": "A-ANNO"}
    for text, x, y in [
        ("LIVING / DINING", 1.6, 6.6), ("KITCHEN", 1.6, 2.2),
        ("BED 1", 7.0, 6.6), ("BED 2", 7.0, 2.2),
        ("BATH", 11.0, 6.6), ("ENSUITE", 11.0, 2.2),
    ]:
        msp.add_text(text, height=300, dxfattribs={**a, "insert": p(x, y)})

    # --- dimensions (override text states the same number the geometry gives) ---
    style = {"dimscale": 1000, "dimtxt": 0.25, "dimasz": 0.18, "dimexe": 0.1, "dimexo": 0.05, "dimgap": 0.08}
    dims = {"layer": "A-DIMS"}
    msp.add_linear_dim(base=p(0, -1.6), p1=p(0, 0), p2=p(14, 0), text="14000",
                       override=style, dxfattribs=dims).render()
    msp.add_linear_dim(base=p(15.6, 0), p1=p(14, 0), p2=p(14, 9), angle=90, text="9000",
                       override=style, dxfattribs=dims).render()

    # --- site fence on its own layer -------------------------------------------
    msp.add_lwpolyline([p(-3, -3.5), p(17, -3.5), p(17, 12.5), p(-3, 12.5)], close=True,
                       dxfattribs={"layer": "A-FENCE", "linetype": "DASHED"})
    return doc


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("demo-house.dxf")
    build().saveas(out)
    print(out)
