"""Regression checks for authored (never measured) reference geometry."""
import math
import unittest
from collections import Counter

from .facade_study import BuildingError, Study, build_study
from .study_landscape import grade


def points(part):
    xyz = part["positions"]
    return list(zip(xyz[::3], xyz[1::3], xyz[2::3]))


def extent(part, axis):
    values = part["positions"][axis::3]
    return min(values), max(values)


class FacadeStudyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scene = build_study(Study(backdrop="none"))
        cls.parts = {p["id"]: p for p in cls.scene["objects"]}

    def test_inferred_only_and_deterministic(self):
        self.assertEqual(self.scene, build_study(Study(backdrop="none")))
        self.assertNotIn("calibration", self.scene["summary"])
        self.assertFalse(any(key.startswith("site-") for key in self.parts))
        for part in self.parts.values():
            self.assertEqual(part["evidenceState"], "inferred")
            for ref in part["sourceRefs"]:
                self.assertNotIn("dimension", ref)
                self.assertEqual(ref["evidenceState"], "inferred")
                l, t, r, b = ref["region"]
                self.assertTrue(0 <= l < r <= 1191 and 0 <= t < b <= 842)

    def test_solid_winding_after_quantization(self):
        for name, part in self.parts.items():
            p = points(part)
            idx = part["indices"]
            edges = Counter()
            volume = 0
            for i, j, k in zip(idx[::3], idx[1::3], idx[2::3]):
                a, b, c = p[i], p[j], p[k]
                u = [q-r for q, r in zip(b, a)]
                v = [q-r for q, r in zip(c, a)]
                n = [u[t-2]*v[t-1] - u[t-1]*v[t-2] for t in range(3)]
                self.assertGreater(math.hypot(*n), 1e-10, name)
                volume += sum(m*x for m, x in zip(n, a))/6
                edges.update(((i, j), (j, k), (k, i)))
            self.assertGreater(volume, 0, name)
            self.assertTrue(all(count == edges[b, a] == 1 for (a, b), count in edges.items()), name)

    def test_window_centres_clear_of_facade_solids(self):
        windows = [p for p in self.parts.values() if p["category"] == "window"]
        self.assertEqual(len(windows), self.scene["summary"]["windows"])
        for window in windows:
            centre = [sum(extent(window, i))/2 for i in range(3)]
            # A front-facing ray through the pane must miss all masonry between it and the street.
            for part in self.parts.values():
                if part["category"] != "wall":
                    continue
                coords = points(part)
                idx = part["indices"]
                for tri in zip(idx[::3], idx[1::3], idx[2::3]):
                    a, b, c = (coords[i] for i in tri)
                    if min(a[2], b[2], c[2]) < centre[2]:
                        continue
                    signs = [(q[0]-p[0])*(centre[1]-p[1])-(q[1]-p[1])*(centre[0]-p[0])
                             for p, q in ((a,b), (b,c), (c,a))]
                    if max(signs) > min(signs):
                        self.assertTrue(min(signs) < 0 < max(signs), window["id"])

    def test_variants_meet_their_own_grade(self):
        for slope, depth in ((0, 6), (.168, 9), (.2, 12)):
            scene = build_study(Study(slope=slope, depth=depth, backdrop="street"))
            parts = {p["id"]: p for p in scene["objects"]}
            treads = [parts[k] for k in sorted(parts) if k.startswith("tread-")]
            heights = [grade(-6.5, 1.52, slope)] + [extent(p, 1)[1] for p in treads]
            self.assertEqual(heights[-1], 0)
            self.assertTrue(all(0 < b-a <= .17701 for a, b in zip(heights, heights[1:])))
            self.assertEqual(extent(parts["upper-rear"], 2)[0], -depth)
            self.assertEqual(extent(parts["garage-battens"], 1)[0], round(grade(-8.75, 1.65, slope), 5))
            self.assertTrue(all(p == self.parts[p["id"]] for p in scene["objects"]
                                if p["id"] in ("west-sun-fins", "clerestory", "canopy")))

    def test_screen_returns_around_the_planter_with_open_cells(self):
        rows = [part for key, part in self.parts.items() if key.startswith("breeze-course-")]
        self.assertEqual(extent(rows[-1], 1)[1], extent(self.parts["planter"], 1)[0])
        for row in rows:
            self.assertEqual(extent(row, 2), (0, 1.62))
            self.assertLess(extent(row, 0)[1], extent(self.parts["planter"], 0)[1])
            # The front piers stop and restart. Upper vertices continue
            # around the arc and along the return at a constant radius.
            top = [(x, z) for x, y, z in points(row) if y == extent(row, 1)[1]]
            front = sorted({x for x, z in top if z == 1.62})
            self.assertGreaterEqual(len(front), 10)
            self.assertTrue(all(.09 < b-a < .13 or i == 0
                                for i, (a, b) in enumerate(zip(front, front[1:]))))
            arc = [math.hypot(x+7.83, z-.87) for x, z in top if x > -7.83 and z > .87]
            self.assertGreater(len(arc), 16)
            self.assertTrue(all(min(abs(r-.75), abs(r-.645)) < .00002 for r in arc))

    def test_added_details_stay_behind_the_correct_openings(self):
        for name in ("living-west", "terrace", "east-suite", "west-suite", "clerestory"):
            detail = self.parts["pendant" if name == "clerestory" else name+"-drape"]
            pane = self.parts[name]
            self.assertLess(extent(detail, 2)[1], extent(pane, 2)[0])
            self.assertGreater(extent(detail, 2)[0], extent(self.parts[name+"-return"], 2)[1])
            self.assertGreaterEqual(extent(detail, 0)[0], extent(pane, 0)[0])
            self.assertLessEqual(extent(detail, 0)[1], extent(pane, 0)[1])
        self.assertEqual(extent(self.parts["roof-soffit"], 1)[1], extent(self.parts["roof-band"], 1)[0])
        self.assertEqual(extent(self.parts["roof-band"], 1)[1], extent(self.parts["coping"], 1)[0])

    def test_western_corner_is_an_open_terrace(self):
        for name, band in (("ground-west", "terrace-deck"), ("upper-west", "roof-band")):
            self.assertGreater(extent(self.parts[name], 0)[0] - extent(self.parts[band], 0)[0], 1.3)
        self.assertEqual(extent(self.parts["balcony-end"], 0)[1], extent(self.parts["upper-west"], 0)[0])
        self.assertEqual(extent(self.parts["balcony-end"], 2)[0], extent(self.parts["upper-rear"], 2)[0])

    def test_letterbox_keeps_drive_clear(self):
        self.assertNotIn("site-letterbox", self.parts)
        for slope in (0, .168, .2):
            model = build_study(Study(slope=slope, backdrop="street"))
            parts = {p["id"]: p for p in model["objects"]}
            post = parts["site-letterbox"]
            self.assertLess(extent(post, 0)[1], extent(parts["site-drive"], 0)[0])
            self.assertLess(extent(post, 1)[0], grade(-10.98, 3.1, slope))
            self.assertEqual(extent(post, 2)[1], extent(parts["site-slot"], 2)[0])

    def test_verge_interpolates_between_the_site_and_street_grades(self):
        for slope in (.0, .168, .2):
            def rise(z):
                return grade(1, z, slope) - grade(0, z, slope)
            self.assertAlmostEqual(rise(1.65), slope)
            self.assertAlmostEqual(rise(6.2), .66*slope)
            self.assertAlmostEqual(rise(3.925), .83*slope)

    def test_entry_landing_is_guarded_across_full_width_into_brick_pier(self):
        pier = self.parts["entry-pier"]
        rail = self.parts["stair-rail"]
        pickets = self.parts["landing-pickets"]
        door = self.parts["entrance"]
        # Brick cheek pier sits cleanly beside the door and rises to the canopy lining.
        self.assertGreater(extent(pier, 0)[0], extent(door, 0)[1])
        self.assertEqual(extent(pier, 1)[1], extent(self.parts["canopy-lining"], 1)[0])
        # Handrail and landing balusters span all the way to the pier with <= 125 mm clear gaps.
        self.assertGreaterEqual(extent(rail, 0)[1], extent(pier, 0)[0])
        self.assertGreaterEqual(extent(pickets, 0)[1], extent(pier, 0)[0] - .001)
        xs = sorted({round(x, 4) for x, y, _ in points(pickets) if y > .5})
        # Pair left/right faces of each picket and verify every clear gap <= 0.125 m.
        gaps = [xs[i + 1] - xs[i] for i in range(1, len(xs) - 1, 2)]
        self.assertGreaterEqual(len(gaps), 10)
        self.assertTrue(all(0.05 < g <= 0.125 for g in gaps), gaps)

    def test_limits_and_effects(self):
        for invalid in (dict(corner_radius=0), dict(depth=math.inf), dict(slope=math.nan),
                        dict(seed=False), dict(fin_pitch=0), dict(backdrop="unknown"),
                        dict(clump_spread=0), dict(overhang=3), dict(seed_density=-1)):
            with self.assertRaises(BuildingError):
                Study(**invalid)
        changed = build_study(Study(fin_pitch=.26, corner_radius=1.8, backdrop="none"))
        self.assertNotEqual(changed["source"]["sha256"], self.scene["source"]["sha256"])
        fins = next(o for o in changed["objects"] if o["id"] == "east-sun-fins")
        self.assertLess(len(fins["indices"]), len(self.parts[fins["id"]]["indices"]))
