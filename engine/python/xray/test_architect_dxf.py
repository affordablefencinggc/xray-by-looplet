"""Tests for server-side ezdxf DXF generation (Finding #92)."""
from __future__ import annotations

import io
import json
import unittest

import ezdxf

from xray.architect_dxf import REQUIRED_ARCH_LAYERS, build_architect_dxf


class ArchitectDxfTests(unittest.TestCase):
    def _sample_spec(self) -> dict:
        return {
            "project": {"schema": "xray.architect/v1", "id": "dxf-test", "name": "Test"},
            "layers": [
                {"name": "0", "flags": 0, "colour": 7},
                {"name": "Existing", "flags": 1, "colour": 7},
                {"name": "Proposed", "flags": 4, "colour": 7},
                *[{"name": name, "flags": 0, "colour": 7} for name in REQUIRED_ARCH_LAYERS],
            ],
            "ucs": [
                {
                    "name": "LocalGrid",
                    "origin": [1000.0, -2000.0, 0.0],
                    "xaxis": [1.0, 0.0, 0.0],
                    "yaxis": [0.0, 1.0, 0.0],
                }
            ],
            "blocks": [
                {
                    "name": "TagBlock",
                    "entities": [
                        {"kind": "line", "layer": "0", "a": [0.0, 0.0, 0.0], "b": [300.0, 0.0, 0.0]},
                        {"kind": "circle", "layer": "0", "center": [150.0, -150.0, 0.0], "radius": 80.0},
                    ],
                    "attdefs": [
                        {"tag": "MARK", "defaultValue": "M1", "at": [0.0, -160.0, 0.0], "height": 130.0}
                    ],
                }
            ],
            "entities": [
                {
                    "kind": "lwpolyline",
                    "layer": "A-WALL",
                    "points": [[0.0, 0.0], [9000.0, 0.0], [9000.0, -160.0], [0.0, -160.0]],
                    "closed": True,
                    "elevation": 0.0,
                },
                {
                    "kind": "line",
                    "layer": "A-DOOR",
                    "a": [1000.0, 0.0, 0.0],
                    "b": [1000.0, -900.0, 0.0],
                },
                {
                    "kind": "arc",
                    "layer": "A-DOOR",
                    "center": [1000.0, 0.0, 0.0],
                    "radius": 900.0,
                    "startAngleDeg": 270.0,
                    "endAngleDeg": 360.0,
                },
                {
                    "kind": "line",
                    "layer": "A-GLAZ",
                    "a": [3000.0, -80.0, 0.0],
                    "b": [4800.0, -80.0, 0.0],
                },
                {
                    "kind": "text",
                    "layer": "A-ANNO-TEXT",
                    "insert": [3000.0, -3000.0, 0.0],
                    "height": 190.0,
                    "text": "LIVING",
                },
                {
                    "kind": "line",
                    "layer": "A-ANNO-DIMS",
                    "a": [0.0, 500.0, 0.0],
                    "b": [9000.0, 500.0, 0.0],
                },
                {
                    "kind": "lwpolyline",
                    "layer": "A-AREA",
                    "points": [[0.0, 0.0], [9000.0, 0.0], [9000.0, -6000.0], [0.0, -6000.0]],
                    "closed": True,
                    "elevation": 0.0,
                },
                {
                    "kind": "lwpolyline",
                    "layer": "Existing",
                    "points": [[100.0, -100.0], [400.0, -100.0], [400.0, -400.0]],
                    "closed": False,
                    "elevation": 0.0,
                    "xrayMark": True,
                },
                {
                    "kind": "spline",
                    "layer": "Proposed",
                    "degree": 3,
                    "knots": [0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0],
                    "controlPoints": [[0.0, 0.0, 0.0], [100.0, 200.0, 0.0], [200.0, -100.0, 0.0], [300.0, 0.0, 0.0]],
                    "tolerance": 0.5,
                },
                {
                    "kind": "insert",
                    "layer": "A-WALL",
                    "name": "TagBlock",
                    "at": [5000.0, -1000.0, 0.0],
                    "scale": 1.0,
                    "rotation": 90.0,
                    "attribs": [
                        {"tag": "MARK", "value": "M9", "at": [5000.0, -1160.0, 0.0], "height": 130.0}
                    ],
                },
            ],
        }

    def test_ezdxf_output_audits_zero_errors_zero_fixes_and_has_all_tables_blocks_and_layers(self) -> None:
        result = build_architect_dxf(self._sample_spec())
        self.assertEqual(result["auditErrors"], 0)
        self.assertEqual(result["auditFixes"], 0)
        dxf_text = result["dxf"]
        self.assertIn("XRAY_MODEL:0:", dxf_text)

        doc = ezdxf.read(io.StringIO(dxf_text))
        audit = doc.audit()
        self.assertEqual(len(audit.errors), 0)
        self.assertEqual(len(audit.fixes), 0)

        for table_name in ("BLOCK_RECORD", "VPORT", "STYLE", "APPID", "DIMSTYLE", "LTYPE", "LAYER"):
            self.assertIn(f"\n  2\n{table_name}\n", dxf_text)

        self.assertIn("*Model_Space", doc.blocks)
        self.assertIn("*Paper_Space", doc.blocks)
        self.assertIn("TagBlock", doc.blocks)

        layer_names = {layer.dxf.name for layer in doc.layers}
        for arch_layer in REQUIRED_ARCH_LAYERS:
            self.assertIn(arch_layer, layer_names)

        self.assertTrue(doc.layers.get("Existing").is_frozen())
        self.assertTrue(doc.layers.get("Proposed").is_locked())

        entity_layers = {entity.dxf.layer for entity in doc.modelspace()}
        for arch_layer in REQUIRED_ARCH_LAYERS:
            self.assertIn(arch_layer, entity_layers)

        handles = [entity.dxf.handle for entity in doc.modelspace()]
        self.assertEqual(len(handles), len(set(handles)))
        self.assertTrue(all(bool(entity.dxf.owner) for entity in doc.modelspace()))

        # Embedded payload parses cleanly
        line = next(l for l in dxf_text.splitlines() if l.startswith("XRAY_MODEL:0:"))
        self.assertTrue(len(line.split(":", 3)[3]) > 10)
        self.assertIsInstance(json.dumps(result), str)


class PlanTraceOutlineAndToleranceTests(unittest.TestCase):
    def test_relaxed_tolerances_corner_snap_and_outside_face_outline_check(self) -> None:
        import math
        from xray.plan_trace import (
            AXIS_TOL_DEG,
            COLLINEAR_TOL_MM,
            CORNER_SNAP_TOL_MM,
            build_scene,
        )

        self.assertEqual(AXIS_TOL_DEG, 3.0)
        self.assertEqual(COLLINEAR_TOL_MM, 45.0)
        self.assertEqual(CORNER_SNAP_TOL_MM, 25.0)

        # Build a 6000 x 4000 mm (outside face) rectangle with 200 mm thick walls, mm_per_pt=10:
        # top wall 2.2 deg tilt? Or slightly rotated rectangle?
        # Here test: a) 2.2 deg tilted wall band, b) 15 mm corner gap on horizontal wall end,
        # c) collinear continuation band shifted 38 mm perpendicular.
        mm_per_pt = 10.0
        # Horizontal top wall: x 0..298.5 (leaving 15 mm gap before 300), y 0..20
        # Collinear continuation top-right: x 298.5..600, y 3.8..23.8 (38 mm offset, overlaps slightly at 298.5)
        # Right vertical wall: x 580..600, y 20..400
        # Bottom wall tilted ~2.0 deg across 600 pt: x 0..600, y0=380..400, tilted slightly
        dy = 600.0 * math.tan(math.radians(2.0))
        def rect_cmd(x0: float, y0: float, x1: float, y1: float) -> list:
            return [["M", x0, y0], ["L", x1, y0], ["L", x1, y1], ["L", x0, y1], ["Z"]]

        # Tilted wall quad (2.0 deg across 200 pt -> bounding box stays under WALL_MAX_MM)
        dy = 200.0 * math.tan(math.radians(2.0))
        tilted_bot = [
            ["M", 20.0, 380.0],
            ["L", 220.0, 380.0 + dy],
            ["L", 220.0, 400.0 + dy],
            ["L", 20.0, 400.0],
            ["Z"],
        ]
        # Left wall leaves a 15 mm gap at top (starts at y=21.5, 1.5 pt = 15 mm shy of top wall inner face y=20)
        paths = [
            {"commands": rect_cmd(0.0, 0.0, 320.0, 20.0), "fill": True, "fillColor": [0, 0, 0, 255]},
            {"commands": rect_cmd(310.0, 3.8, 600.0, 23.8), "fill": True, "fillColor": [0, 0, 0, 255]},
            {"commands": rect_cmd(580.0, 20.0, 600.0, 400.0), "fill": True, "fillColor": [0, 0, 0, 255]},
            {"commands": tilted_bot, "fill": True, "fillColor": [0, 0, 0, 255]},
            {"commands": rect_cmd(210.0, 380.0, 580.0, 400.0), "fill": True, "fillColor": [0, 0, 0, 255]},
            {"commands": rect_cmd(0.0, 21.5, 20.0, 380.0), "fill": True, "fillColor": [0, 0, 0, 255]},
        ]
        extracted = {
            "source": {"name": "tol-check.pdf", "sha256": "b" * 64, "pageCount": 1},
            "pages": [{"page": 1, "widthPt": 842.0, "heightPt": 595.0, "paths": paths, "texts": []}],
        }
        scene = build_scene(extracted, 1, mm_per_pt)
        outline = scene["diagnostics"]["outlineCheck"]
        self.assertEqual(outline["outlineBasis"], "outside-face")
        self.assertEqual(outline["tolerancesUsed"]["axisTolDeg"], 3.0)
        self.assertEqual(outline["tolerancesUsed"]["collinearTolMm"], 45.0)
        self.assertEqual(outline["tolerancesUsed"]["cornerSnapTolMm"], 25.0)
        # Outside size captures the outer face of the wall band (~6000 x ~3981 mm after 38 mm collinear average)
        self.assertGreaterEqual(outline["outsideSizeMm"]["width"], 5990.0)
        self.assertGreaterEqual(outline["outsideSizeMm"]["depth"], 3975.0)
        self.assertGreater(outline["outsideSizeMm"]["depth"], outline["centrelineSizeMm"]["depth"] + 150.0)
        # Collinear top wall pieces (38 mm offset) merged, tilted bottom wall kept, and left wall snapped to 4 runs total
        self.assertEqual(scene["summary"]["wallRuns"], 4)

    def test_bold_clad_wall_trims_outer_cladding_to_structural_frame_and_uses_main_rect(self) -> None:
        from xray.plan_trace import build_scene

        mm_per_pt = 25.4 / 72.0 * 100.0  # 1:100
        pt = lambda mm: mm / mm_per_pt
        paths = []

        def add_line(x0_mm: float, y0_mm: float, x1_mm: float, y1_mm: float, sw: float) -> None:
            paths.append({
                "fill": False,
                "stroke": True,
                "strokeWidth": sw,
                "commands": [["M", pt(x0_mm), pt(y0_mm)], ["L", pt(x1_mm), pt(y1_mm)]],
            })

        # 14510 x 8410 structural frame (x: 1000..15510, y: 1000..9410) with 90 mm stud + 10 mm drywall + 35 mm outer cladding
        # Split perimeter walls into segments (>= 20 bold paths) like a real CAD sheet with openings
        def add_seg_pair(x0: float, y0: float, x1: float, y1: float, pieces: int, sw: float) -> None:
            for k in range(pieces):
                t0, t1 = k / pieces, (k + 1) / pieces
                add_line(x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0, x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1, sw)

        add_seg_pair(965, 965, 965, 9445, 3, 0.96)
        add_seg_pair(1100, 1100, 1100, 9310, 3, 0.96)
        add_seg_pair(15545, 965, 15545, 9445, 3, 0.96)
        add_seg_pair(15410, 1100, 15410, 9310, 3, 0.96)
        add_seg_pair(965, 965, 15545, 965, 3, 0.96)
        add_seg_pair(1100, 1100, 15410, 1100, 3, 0.96)
        add_seg_pair(965, 9445, 15545, 9445, 3, 0.96)
        add_seg_pair(1100, 9310, 15410, 9310, 3, 0.96)
        # Projecting porch wing stub extending 1500 mm beyond top wall (must not inflate main_rect / outlineCheck depth)
        add_line(965, 0, 965, 965, 0.96)
        add_line(1100, 0, 1100, 965, 0.96)

        # Thin 0.24 pt structural stud lines inside the bold walls (+35 mm cladding inset, 90 mm stud width)
        for sw in (0.24,):
            add_line(1000, 1000, 1000, 9410, sw)
            add_line(1090, 1090, 1090, 9320, sw)
            add_line(15510, 1000, 15510, 9410, sw)
            add_line(15420, 1090, 15420, 9320, sw)
            add_line(1000, 1000, 15510, 1000, sw)
            add_line(1090, 1090, 15420, 1090, sw)
            add_line(1000, 9410, 15510, 9410, sw)
            add_line(1090, 9320, 15420, 9320, sw)

        # Add >120 short thin hatch lines so bold_wall_mode heuristic activates
        for i in range(130):
            add_line(2000 + i * 80, 2000, 2000 + i * 80, 2300, 0.24)

        extracted = {
            "source": {"name": "bold-clad.pdf", "sha256": "c" * 64, "pageCount": 1},
            "pages": [{
                "page": 1,
                "widthPt": 1191.0,
                "heightPt": 842.0,
                "paths": paths,
                "texts": [],
                "dimensionStrings": [
                    {"text": "14510", "valueMm": 14510, "x": pt(8255), "y": pt(500), "box": [pt(8000), pt(450), pt(8500), pt(550)]},
                    {"text": "8410", "valueMm": 8410, "x": pt(500), "y": pt(5205), "box": [pt(450), pt(5000), pt(550), pt(5400)]},
                ],
            }],
        }
        scene = build_scene(extracted, 1, mm_per_pt)
        outline = scene["diagnostics"]["outlineCheck"]
        self.assertAlmostEqual(outline["outsideSizeMm"]["width"], 14510.0, delta=5.0)
        self.assertAlmostEqual(outline["outsideSizeMm"]["depth"], 8410.0, delta=5.0)
        agree = {e["axis"]: e for e in scene["summary"]["dimensionCheck"]["agree"]}
        self.assertLessEqual(abs(agree["width"]["modelMm"] - 14510), 10)
        self.assertLessEqual(abs(agree["depth"]["modelMm"] - 8410), 10)


if __name__ == "__main__":
    unittest.main()
