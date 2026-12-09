"""Regression tests for Fabel A-Z Audit Findings #11, #12, and #14.

Covers:
1. Stray dark-filled title-block / banner rectangles cannot hijack a 90 mm double-line CAD plan.
2. Mixed dark-poche exterior walls + neutral-grey internal 90 mm stud partitions are both recovered.
3. Multi-Bezier (two 45-degree cubic curves) and 4-point polyline door swing arcs classify openings as doors.
4. Cross-sheet Door & Window Schedules (e.g. Sheet 2 Schedule + Sheet 1 Floor Plan) and bare marks (D01/W01) classify openings.
5. Viewport-contained rectangular PDF clips no longer drop CAD plan walls.
6. Wall schedule text ('90 x 45 MGP10') is read into summary['wallSchedule'].
"""
from __future__ import annotations

import math
from pathlib import Path
import tempfile
import unittest

import pikepdf

from xray.opening_tags import extract_schedule_marks_from_pages, read_wall_schedule
from xray.plan_trace import build_scene, door_arcs
from xray.source_wireframe import extract_pdf


MM_PER_PT = 35.2777777778  # exact 1:100 scale (1 pt = 25.4/72 mm -> 35.278 mm at 1:100)


def _pt(mm: float) -> float:
    return mm / MM_PER_PT


def _double_line_wall_h(x0_mm, x1_mm, y_mm, thick_mm=90.0):
    """Two horizontal stroked lines separated by thick_mm, split into 2 separate paths per face like CAD exports."""
    half = thick_mm / 2.0
    xm = (x0_mm + x1_mm) / 2.0
    paths = []
    for y in (y_mm - half, y_mm + half):
        paths.append({'fill': False, 'stroke': True, 'fillColor': None, 'strokeWidth': 0.5,
                      'commands': [['M', _pt(x0_mm), _pt(y)], ['L', _pt(xm), _pt(y)]]})
        paths.append({'fill': False, 'stroke': True, 'fillColor': None, 'strokeWidth': 0.5,
                      'commands': [['M', _pt(xm), _pt(y)], ['L', _pt(x1_mm), _pt(y)]]})
    return paths


def _double_line_wall_v(x_mm, y0_mm, y1_mm, thick_mm=90.0):
    half = thick_mm / 2.0
    ym = (y0_mm + y1_mm) / 2.0
    paths = []
    for x in (x_mm - half, x_mm + half):
        paths.append({'fill': False, 'stroke': True, 'fillColor': None, 'strokeWidth': 0.5,
                      'commands': [['M', _pt(x), _pt(y0_mm)], ['L', _pt(x), _pt(ym)]]})
        paths.append({'fill': False, 'stroke': True, 'fillColor': None, 'strokeWidth': 0.5,
                      'commands': [['M', _pt(x), _pt(ym)], ['L', _pt(x), _pt(y1_mm)]]})
    return paths


def _two_cubic_quarter_arc(cx_mm, cy_mm, r_mm):
    """A 90-degree door swing arc drawn as TWO 45-degree cubic Beziers (standard Revit/Cairo export)."""
    cx, cy, r = _pt(cx_mm), _pt(cy_mm), _pt(r_mm)
    k = (4.0 / 3.0) * math.tan(math.pi / 16.0) * r  # exact Bezier tangent for 45 deg
    p0 = (cx + r, cy)
    p1 = (cx + r * math.cos(math.pi / 4), cy + r * math.sin(math.pi / 4))
    p2 = (cx, cy + r)
    c1 = (p0[0], p0[1] + k)
    c2 = (p1[0] + k * math.sin(math.pi / 4), p1[1] - k * math.cos(math.pi / 4))
    c3 = (p1[0] - k * math.sin(math.pi / 4), p1[1] + k * math.cos(math.pi / 4))
    c4 = (p2[0] + k, p2[1])
    return {
        'fill': False, 'stroke': True, 'fillColor': None, 'strokeWidth': 0.3,
        'commands': [['M', *p0], ['C', *c1, *c2, *p1], ['C', *c3, *c4, *p2]],
    }


def _rect_filled(x0_mm, y0_mm, x1_mm, y1_mm, rgb):
    x0, y0, x1, y1 = _pt(x0_mm), _pt(y0_mm), _pt(x1_mm), _pt(y1_mm)
    return {
        'fill': True, 'stroke': False, 'fillColor': [*rgb, 255], 'strokeWidth': None,
        'commands': [['M', x0, y0], ['L', x1, y0], ['L', x1, y1], ['L', x0, y1], ['Z']],
    }


class AuditRegressionTests(unittest.TestCase):
    def test_stray_dark_title_block_bars_do_not_hijack_90mm_double_line_floor_plan(self):
        """Finding #11: 6 dark title-block rectangles beside a 90 mm residential double-line plan must not yield only 6 wall runs."""
        paths = []
        # 6 dark title-block / legend banner rectangles along the right edge of an A3 sheet
        for i in range(6):
            paths.append(_rect_filled(34000, 2000 + i * 1600, 39000, 2120 + i * 1600, (0, 0, 0)))

        # 14.5 m x 8.4 m residential house in 90 mm double-line walls with door/window gaps
        ox, oy = 4000.0, 4000.0
        # North wall (with 2 window gaps W01=1800, W02=1500)
        paths += _double_line_wall_h(ox, ox + 3000, oy)
        paths += _double_line_wall_h(ox + 4800, ox + 9000, oy)
        paths += _double_line_wall_h(ox + 10500, ox + 14500, oy)
        # South wall (with 1 door gap D01=920 and 1 slider D02=2400)
        paths += _double_line_wall_h(ox, ox + 3000, oy + 8400)
        paths += _double_line_wall_h(ox + 3920, ox + 9000, oy + 8400)
        paths += _double_line_wall_h(ox + 11400, ox + 14500, oy + 8400)
        # West & East perimeter walls
        paths += _double_line_wall_v(ox, oy, oy + 3200)
        paths += _double_line_wall_v(ox, oy + 4400, oy + 8400)
        paths += _double_line_wall_v(ox + 14500, oy, oy + 3500)
        paths += _double_line_wall_v(ox + 14500, oy + 5000, oy + 8400)
        # Internal 90 mm stud partitions (bedrooms, hallway, bathroom, kitchen)
        paths += _double_line_wall_h(ox + 90, oy + 4200, ox + 5500)  # horizontal partition? fix args:
        paths = paths[:-4]
        paths += _double_line_wall_h(ox + 90, ox + 5000, oy + 4200)
        paths += _double_line_wall_h(ox + 5900, ox + 10200, oy + 4200)
        paths += _double_line_wall_v(ox + 4500, oy + 90, oy + 4100)
        paths += _double_line_wall_v(ox + 9500, oy + 90, oy + 4100)
        paths += _double_line_wall_v(ox + 7000, oy + 4300, oy + 8300)

        # Multi-Bezier door swing arc on D01 (south wall gap ox+3000..ox+3920)
        paths.append(_two_cubic_quarter_arc(ox + 3000, oy + 8400, 900))
        # Bare architectural marks beside openings
        bare_marks = [
            {'kind': 'window', 'widthMm': None, 'heightMm': None, 'code': 'W01', 'text': 'W01', 'bareMark': True,
             'x': _pt(ox + 3900), 'y': _pt(oy - 300), 'box': [_pt(ox + 3700), _pt(oy - 450), _pt(ox + 4100), _pt(oy - 150)]},
            {'kind': 'window', 'widthMm': None, 'heightMm': None, 'code': 'W02', 'text': 'W02', 'bareMark': True,
             'x': _pt(ox + 9750), 'y': _pt(oy - 300), 'box': [_pt(ox + 9550), _pt(oy - 450), _pt(ox + 9950), _pt(oy - 150)]},
            {'kind': 'door', 'widthMm': None, 'heightMm': None, 'code': 'D02', 'text': 'D02', 'bareMark': True,
             'x': _pt(ox + 10200), 'y': _pt(oy + 8700), 'box': [_pt(ox + 10000), _pt(oy + 8550), _pt(ox + 10400), _pt(oy + 8850)]},
        ]

        page = {
            'page': 1, 'widthPt': 1191.0, 'heightPt': 842.0,
            'paths': paths, 'openingTags': [], 'bareMarks': bare_marks,
            'wallSchedule': {'studSize': '90x45', 'thicknessMm': 90, 'text': '90 x 45 MGP10', 'page': 1},
        }
        extracted = {'source': {'name': 'ebden-synthetic.pdf', 'sha256': 'a' * 64, 'pageCount': 1}, 'pages': [page]}
        scene = build_scene(extracted, 1, MM_PER_PT)
        summary = scene['summary']
        self.assertGreaterEqual(summary['wallRuns'], 12, f'Expected full 90mm house walls, got {summary}')
        self.assertAlmostEqual(summary['thicknessMm']['median'], 90.0, delta=5.0)
        self.assertGreaterEqual(summary['doors'], 2, f'Expected swing-arc + marked doors, got {summary}')
        self.assertGreaterEqual(summary['windows'], 2, f'Expected marked windows, got {summary}')
        self.assertEqual(summary['wallSchedule'], {'studSize': '90x45', 'thicknessMm': 90, 'text': '90 x 45 MGP10', 'page': 1})

    def test_mixed_dark_external_and_neutral_grey_internal_walls_are_both_traced(self):
        """Dark external walls + neutral-grey 90 mm internal stud walls must both be kept while cyan window pans stay dropped."""
        paths = [
            # 4 dark external walls
            _rect_filled(2000, 2000, 14000, 2140, (0, 0, 0)),
            _rect_filled(2000, 9860, 14000, 10000, (0, 0, 0)),
            _rect_filled(2000, 2000, 2140, 10000, (0, 0, 0)),
            _rect_filled(13860, 2000, 14000, 10000, (0, 0, 0)),
            # 4 neutral-grey 90 mm internal stud partitions inside footprint
            _rect_filled(2140, 5955, 8000, 6045, (165, 165, 165)),
            _rect_filled(9000, 5955, 13860, 6045, (165, 165, 165)),
            _rect_filled(6000, 2140, 6090, 5955, (165, 165, 165)),
            _rect_filled(10000, 6045, 10090, 9860, (165, 165, 165)),
            # 1 cyan window pan (must NOT become a wall)
            _rect_filled(4000, 2020, 5500, 2120, (0, 215, 225)),
        ]
        page = {'page': 1, 'widthPt': 1191.0, 'heightPt': 842.0, 'paths': paths}
        extracted = {'source': {'name': 'mixed.pdf', 'sha256': 'b' * 64, 'pageCount': 1}, 'pages': [page]}
        scene = build_scene(extracted, 1, MM_PER_PT)
        self.assertEqual(scene['summary']['wallRuns'], 8)

    def test_two_bezier_quarter_circle_is_detected_as_door_swing_arc(self):
        arc_path = _two_cubic_quarter_arc(5000, 5000, 820)
        arcs = door_arcs({'paths': [arc_path]}, MM_PER_PT)
        self.assertEqual(len(arcs), 1)
        self.assertAlmostEqual(arcs[0]['r'] * MM_PER_PT, 820.0, delta=25.0)

    def test_cross_sheet_schedule_and_wall_schedule_parsing(self):
        texts = {
            8: "FLOOR PLAN\nWALL SCHEDULE: 90 x 45 MGP10 STUD @ 600 CTS\nD01 D02 W01 W02\n",
            9: "DOOR SCHEDULE\nD01 ENTRY HINGED 920 x 2040\nD02 STACKER SLIDER 3000 x 2100\nWINDOW SCHEDULE\nW01 SLIDING 1800 x 1200\nW02 AWNING 900 x 1200\n",
        }
        marks = extract_schedule_marks_from_pages(texts)
        self.assertEqual(marks['D01']['kind'], 'door')
        self.assertEqual(marks['D01']['widthMm'], 920.0)
        self.assertEqual(marks['D02']['widthMm'], 3000.0)
        self.assertEqual(marks['W01']['kind'], 'window')
        self.assertEqual(marks['W01']['widthMm'], 1800.0)
        ws = read_wall_schedule(texts[8], page=8)
        self.assertEqual(ws, {'studSize': '90x45', 'thicknessMm': 90, 'text': '90 x 45 MGP10', 'page': 8})

    def test_viewport_contained_clip_rectangle_preserves_plan_paths(self):
        """A PDF viewport clip rectangle that completely contains a wall path must not omit it."""
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'viewport-clip.pdf'
            pdf = pikepdf.Pdf.new()
            page = pdf.add_blank_page(page_size=(842, 595))
            # Large viewport clip [40..800, 40..555] completely containing wall box [100..500, 100..110],
            # PLUS a tight clip [600..610, 400..410] that genuinely truncates line (590,390)-(630,430).
            page.Contents = pdf.make_stream(
                b'q 40 40 760 515 re W n 0 0 0 rg 100 100 400 10 re f Q '
                b'q 600 400 10 10 re W n 590 390 m 630 430 l S Q'
            )
            pdf.save(path)
            data = extract_pdf(path)['pages'][0]
            self.assertEqual(data['pathCount'], 1, 'Viewport-contained wall path must be preserved')
            self.assertEqual(data['omissions']['clippedObjects'], 1, 'Truly clipped line must still be omitted')

    def test_skillion_5o_pitch_and_mesh_and_single_plate_framing(self):
        """Lowercase '5o PITCH' reads as 5.0 deg dimensioned skillion roof and single-plate 90x45 framing reconciles."""
        from xray.plan_trace import _roof_mesh
        from xray.plan_trace_protocol import _roof_spec
        from xray.wall_framing_protocol import parse_request, work_out

        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'roof.pdf'
            pdf = pikepdf.Pdf.new()
            pdf.add_blank_page(page_size=(842, 595))
            pdf.save(path)
            spec = _roof_spec({1: 'proposed roof plan\nroof sheeting at 5o pitch\n'}, path)
            self.assertIsNotNone(spec)
            self.assertEqual(spec['pitchDeg'], 5.0)
            self.assertEqual(spec['pitchEvidence'], 'dimensioned')
            self.assertEqual(spec['form'], 'skillion')

        mesh = _roof_mesh((0.0, 0.0, 411.0, 238.0), MM_PER_PT, 2.7, 5.0, form='skillion')
        self.assertIsNotNone(mesh)
        self.assertEqual(mesh['faces'], 4)

        walls, height, cfg = parse_request({
            'schema': 'xray.wall-framing-request/v2',
            'walls': [{'id': 'w1', 'label': 'Schedule wall', 'lengthM': 6.0, 'frameDepthM': 0.09, 'corners': ['start']}],
            'heightM': 2.565,
            'studSize': '90x45',
            'plateStyle': 'single',
            'doubleTopPlate': True,
            'staggerStuds': False,
            'staggerNoggings': True,
            'noggingRows': 1,
            'kerfM': 0.0,
        })
        framed = work_out(walls, height, cfg)
        self.assertEqual(framed['recipe']['plateStyle'], 'single')
        self.assertEqual(framed['recipe']['staggerStuds'], False)
        self.assertEqual(framed['walls'][0]['frameDepthM'], 0.09)
        self.assertTrue(any(row['item'] == 'wall plates 90x45' for row in framed['totals']))


if __name__ == '__main__':
    unittest.main()
