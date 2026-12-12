"""Synthetic geometry and wire contract for the local site preview."""
from copy import deepcopy
import json
import math
import unittest

from xray.site_context import MAX_BODY, MAX_BOXES, generate, respond


def feature(kind="fence", **changes):
    return dict(dict(kind=kind, x1=-1200.25, y1=200, x2=1800, y2=-3800, width=85, height=1750), **changes)


class SiteContext(unittest.TestCase):
    def boxes(self, *features):
        data = {"features": list(features)}
        original = deepcopy(data)
        result = generate(data)
        self.assertEqual(original, data)
        self.assertEqual(set(result), {"boxes"})
        self.assertEqual(json.loads(respond(json.dumps(data).encode())), result)
        return result["boxes"]

    def check_strip(self, item, boxes):
        dx, dy = item["x2"]-item["x1"], item["y2"]-item["y1"]
        length = math.hypot(dx, dy)
        starts, ends, bottoms, tops = [], [], [], []
        for b in boxes:
            self.assertEqual(set(b), {"kind", "x", "y", "z", "length", "width", "height", "angle"})
            self.assertAlmostEqual(b["angle"], math.atan2(dy, dx))
            x, y = b["x"]-item["x1"], b["y"]-item["y1"]
            u, v = (dx*x+dy*y)/length, (dx*y-dy*x)/length
            self.assertGreater(min(b["length"], b["width"], b["height"]), 0)
            self.assertLessEqual(abs(v)+b["width"]/2, item["width"]/2+1e-7)
            starts.append(u-b["length"]/2)
            ends.append(u+b["length"]/2)
            bottoms.append(b["z"]-b["height"]/2)
            tops.append(b["z"]+b["height"]/2)
        self.assertAlmostEqual(min(starts), 0)
        self.assertAlmostEqual(max(ends), length)
        self.assertAlmostEqual(min(bottoms), 0)
        self.assertAlmostEqual(max(tops), item["height"])
        self.assertAlmostEqual(max(b["width"] for b in boxes), item["width"])

    def test_no_features_means_no_context_and_order_is_stable(self):
        self.assertEqual(self.boxes(), [])
        a, b = feature(), feature("path")
        self.assertEqual(self.boxes(a, b), self.boxes(a)+self.boxes(b))
        wire = json.dumps({"features": [a, b]}).encode()
        self.assertEqual(respond(wire), respond(wire))

    def test_fence_stays_within_the_drawn_limits_even_on_short_or_reversed_lines(self):
        for item in (feature(), feature(x1=3000, x2=-3000, y1=0, y2=0),
                     feature(x1=0, x2=0, y1=0, y2=1, height=1, width=600)):
            boxes = self.boxes(item)
            self.check_strip(item, boxes)
            self.assertEqual({b["kind"] for b in boxes}, {"post", "panel", "rail"})
            self.assertGreaterEqual(sum(b["kind"] == "post" for b in boxes), 2)
        self.assertEqual(sum(b["kind"] == "post" for b in self.boxes(feature())), 4)

    def test_path_follows_drawing_angle_and_preserves_full_envelope(self):
        for item in (feature("path", width=1250.5, height=46.25),
                     feature("path", x1=-800, x2=-800, y1=60, y2=0)):
            boxes = self.boxes(item)
            self.check_strip(item, boxes)
            self.assertEqual({b["kind"] for b in boxes}, {"paving"})

    def test_building_keeps_exact_corners_and_ignores_requested_width(self):
        a = feature("building", width=0)
        boxes = self.boxes(a)
        self.assertEqual(boxes, self.boxes(dict(a, x1=a["x2"], x2=a["x1"], y1=a["y2"], y2=a["y1"], width=761)))
        self.assertEqual({b["kind"] for b in boxes}, {"wall", "cap"})
        for axis, extent, start, end in (("x", "length", a["x1"], a["x2"]), ("y", "width", a["y2"], a["y1"]),
                                         ("z", "height", 0, a["height"])):
            self.assertAlmostEqual(min(b[axis]-b[extent]/2 for b in boxes), start)
            self.assertAlmostEqual(max(b[axis]+b[extent]/2 for b in boxes), end)
        self.assertTrue(all(b["angle"] == 0 for b in boxes))

    def test_long_features_preserve_extents_within_the_stored_box_limit(self):
        path = feature("path", x1=-1_000_000, x2=1_000_000, y1=0, y2=100_000)
        paving = self.boxes(path)
        self.check_strip(path, paving)
        site = self.boxes(feature("building", x1=10_000_000, x2=-10_000_000, y1=-5_000_000, y2=5_000_000))
        for b in site+paving:
            self.assertLessEqual(b["length"], 30_000_000)
            self.assertLessEqual(b["width"], 20_000_000)
            self.assertLessEqual(b["height"], 1_000_000)
        self.assertAlmostEqual(sum(b["length"]*b["width"] for b in site if b["kind"] == "wall"), 2e14)

    def test_malformed_feature_fails_the_whole_request(self):
        for item in (None, {}, feature("unknown"), feature(kind=[]), feature(x1=True), feature(width="88"),
                     feature(extra=1), feature(y1=float("nan")), feature(x2=float("inf")), feature(width=0),
                     feature("path", height=-1), feature("building", x1=1800), feature(x1=1800, y1=-3800),
                     feature(y2=10_000_001), feature(height=1_000_001)):
            with self.subTest(item=item), self.assertRaises(ValueError):
                generate({"features": [feature(), item]})

    def test_limits_and_malformed_wire_return_no_partial_geometry(self):
        for data in (None, {}, {"features": [], "filename": "private"}, {"features": 1},
                     {"features": [feature()] * 257},
                     {"features": [feature("path", x1=-10_000_000, x2=10_000_000)]},
                     {"features": [feature("building"), feature(x1=-10_000_000, x2=10_000_000)]}):
            with self.assertRaises(ValueError):
                generate(data)
        for wire in (b"\xff", b"{", b'{"features":[],"features":[]}', b" "*(MAX_BODY+1),
                     b'{"private":true}', b"["*4096+b"]"*4096):
            result = json.loads(respond(wire))
            self.assertEqual(set(result), {"error"})
            self.assertNotIn("private", result["error"])
        self.assertLessEqual(len(self.boxes(*([feature("building")]*256))), MAX_BOXES)

    def test_box_budget_is_shared_across_features(self):
        run = feature("path", x1=-6_000_000, x2=6_286_500, y1=0, y2=0)
        self.assertEqual(len(self.boxes(run)), MAX_BOXES)
        for features in ([run, feature("building")], [feature(), run], [run, run]):
            result = respond(json.dumps({"features": features}).encode())
            self.assertEqual(json.loads(result), {"error": "detail-limit"})
