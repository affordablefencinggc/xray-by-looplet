"""Offline service drawing regressions. No renderer or external files needed."""
import unittest
import xml.etree.ElementTree as ET

from xray.service_sheet import export_sheet


class ServiceSheetTests(unittest.TestCase):
    bounds = [[-500, -500, -500], [500, 500, 500]]
    route = {"id": "pipe<&>", "trade": "plumbing", "points": [[-250, 0, 0], [250, 0, 0], [250, 0, 400]], "size": [100, 80, 60]}

    def test_repeatable_and_escaped(self):
        result = export_sheet([self.route], self.bounds, ["<script>"])
        self.assertEqual(result, export_sheet([self.route], self.bounds, ["<script>"]))
        self.assertNotIn(b"<script>", result)
        text = " ".join(ET.fromstring(result).itertext())
        for part in ("pipe<&>", "<script>", "Plan XY", "Elevation XZ", "schedule.csv", "-500"):
            self.assertIn(part, text)

    def test_leg_envelopes_project_to_scale_and_clip_all_axes(self):
        boxes = [{"id": "beam", "trade": "obstacle", "box": [[-800, -500, -500], [0, 0, 0]]},
                 {"id": "outside", "trade": "obstacle", "box": [[0, 0, 501], [10, 10, 800]]}]
        root = ET.fromstring(export_sheet([self.route, *boxes], self.bounds, []))
        for key, height in (("xy", 80), ("xz", 60)):
            group = root.find(f".//*[@id='{key}']")
            rects = group.findall("./{*}rect")
            self.assertEqual(len(rects), 3)  # clipped beam, horizontal leg and riser
            beam, leg, _ = rects
            scale = float(beam.get("width")) / 500
            self.assertAlmostEqual(float(leg.get("width")), 600 * scale, delta=.02)
            self.assertAlmostEqual(float(leg.get("height")), height * scale, delta=.02)
            self.assertAlmostEqual(float(leg.get("x")) - float(beam.get("x")), 200 * scale, delta=.02)

    def test_long_room_and_bounded_schedule(self):
        items = [dict(self.route, id=f"pipe-{n:02d}") for n in range(32)]
        text = " ".join(ET.fromstring(export_sheet(items, [[-500, -900, -500], [500, 900, 500]], [f"block-{n:02d}" for n in range(20)])).itertext())
        for part in ("Elevation YZ", "pipe-00", "block-00", "24 more", "14 more"):
            self.assertIn(part, text)
        self.assertNotIn("pipe-31", text)
        self.assertNotIn("block-19", text)

    def test_blocked_route_is_never_drawn_and_obstacles_are_not_truncated(self):
        boxes = [{"id": f"box{i}", "trade": "obstacle", "box": [[0, 0, 0], [100, 100, 100]]}
                 for i in range(256)]
        root = ET.fromstring(export_sheet([self.route, *boxes], self.bounds, [self.route["id"]]))
        self.assertIn("0 routes    ·    256 obstacles    ·    1 blocked", " ".join(root.itertext()))
        for key in ("xy", "xz"):
            self.assertEqual(len(root.find(f".//*[@id='{key}']").findall("./{*}rect")), 256)
