"""Display-only coastal street and garden geometry checks."""
import math
import unittest

from xray.study_landscape import MATERIALS, build_landscape, grade


def scene(**kwargs):
    parts = {}

    def add(key, category, label, vertices, indices, material, level="ground"):
        assert key not in parts and key.startswith("site-")
        assert material in MATERIALS and category in ("fixture", "trim")
        assert level == "ground" and label
        parts[key] = vertices, indices, material

    build_landscape(add, **kwargs)
    return parts


def face_normal(a, b, c):
    x, y, z = (p - q for p, q in zip(b, a))
    u, v, w = (p - q for p, q in zip(c, a))
    return y*w - z*v, z*u - x*w, x*v - y*u


class StudyLandscapeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.full = scene()
        cls.plain = scene(garden=False)

    def test_geometry_and_site_surface_winding(self):
        self.assertLess(len(self.full), 110)
        self.assertLess(sum(len(f) for _, f, _ in self.full.values()), 155_000 * 3)
        for key, (points, faces, _) in self.full.items():
            self.assertTrue(points and faces and len(faces) % 3 == 0)
            self.assertLess(len(points) * 3, 600_000)
            self.assertLess(len(faces), 600_000)
            self.assertGreaterEqual(min(faces), 0)
            self.assertLess(max(faces), len(points))
            self.assertTrue(all(math.isfinite(c) for p in points for c in p))
            # Use serialized precision to catch collapsed triangles.
            points = [tuple(round(c, 5) for c in p) for p in points]
            for t in range(0, len(faces), 3):
                n = face_normal(*(points[i] for i in faces[t:t+3]))
                self.assertGreater(math.hypot(*n), 1e-7, key)
                if key in self.plain or key == "site-mulch":
                    self.assertGreater(n[1], 0, key)

    def test_closed_stems_have_outward_normals(self):
        # Each ten-vertex stem has five side quads and two triangulated caps.
        for key in ("site-gum", "site-bark"):
            points, faces, _ = self.full[key]
            for t in range(0, len(faces), 48):
                start = min(faces[t:t+48])
                centre = [sum(axis) / 10 for axis in zip(*points[start:start+10])]
                for i in range(t, t+48, 3):
                    a, b, c = (points[j] for j in faces[i:i+3])
                    n = face_normal(a, b, c)
                    self.assertGreater(sum(d*(v-u) for d, u, v in zip(n, centre, a)), 0, key)

    def test_ground_clearance_tracks_house_depth_and_stair_start(self):
        for depth in (6, 9, 12):
            lawn = scene(depth=depth, garden=False)["site-lawn"][0]
            self.assertFalse(any(-10 < x < 10 and -depth < z < 0 for x, _, z in lawn))
            self.assertIn((0, grade(0, -depth), -depth), lawn)
            # Along this edge the mesh interpolates between the two grade samples.
            for z in (1.4, 1.65):
                self.assertIn((-6.5, grade(-6.5, z), z), lawn)

    def test_driveway_matches_level_threshold_and_sloping_kerb(self):
        self.assertAlmostEqual(grade(-8.75, 1.65), -2.2223)
        for slope in (0, 0.168):
            parts = scene(slope=slope, garden=False)
            drive = parts["site-drive"][0]
            start = [(x, y) for x, y, z in drive if z == 1.65]
            self.assertEqual((min(x for x, _ in start), max(x for x, _ in start)), (-10.5, -7))
            for _, y in start:
                self.assertAlmostEqual(y, grade(-8.75, 1.65, slope))
            self.assertTrue(any(z == 6.2 for x, y, z in drive))
            for pt in drive:
                if pt[2] == 6.2:
                    self.assertIn(pt, parts["site-path"][0])

    def test_seed_changes_only_planting_and_keeps_vehicle_access(self):
        self.assertEqual(self.full, scene(seed=42))
        other = scene(seed=54)
        self.assertNotEqual(self.full, other)
        for key, (points, faces, mat) in self.full.items():
            if key in self.plain:
                self.assertEqual(other[key], self.plain[key])
            elif mat.startswith("garden-"):
                self.assertFalse(any(-10 < x < 10 and -12 < z < 0 and y < 6 for x, y, z in points), key)
                self.assertFalse(any(-10.45 < x < -7.05 and 1.85 < z < 6.2
                                     and grade(x, z) < y < grade(x, z) + 2.1
                                     for x, y, z in points), key)

    def test_planter_has_a_tapered_skirt_clear_of_the_drive(self):
        for parts in (self.full, scene(seed=7)):
            tips = [(x, y, z) for points, _, mat in parts.values()
                    if mat.startswith("garden-") for x, y, z in points
                    if -10.65 < x < -6.9 and 1.72 < z < 2.25 and .01 < y < .42]
            self.assertGreater(len(tips), 200)
            self.assertLess(max(z for _, _, z in tips), 1.85)
            self.assertTrue(any(y < .20 and x > -8.5 for x, y, _ in tips))
            self.assertTrue(any(y > .33 and x < -9 for x, y, _ in tips))
            curve = [(x, y, z) for points, _, mat in parts.values()
                     if mat.startswith("garden-") for x, y, z in points
                     if -7.83 < x < -6.75 and .85 < z < 2.25 and .01 < y < .42
                     and math.hypot(x + 7.83, z - .87) > .85]
            self.assertGreater(len(curve), 150)
            self.assertLess(max(z for _, _, z in curve), 1.85)
            heads = parts["site-straw"][0]
            self.assertGreater(max(y for _, y, _ in heads), 1.15)
            self.assertNotIn("site-straw", self.plain)

    def test_planter_controls_preserve_trees_and_street(self):
        wider = scene(clump_spread=1.25, overhang=1.2, seed_density=1.2)
        self.assertNotEqual(wider["site-straw"], self.full["site-straw"])
        self.assertGreater(len(wider["site-straw"][1]), len(self.full["site-straw"][1]))
        for key in ("site-street", "site-drive", "site-lawn", "site-kerb",
                    "site-path", "site-mulch", "site-canopy", "site-bark", "site-gum"):
            self.assertEqual(wider[key], self.full[key], key)

    def test_crowned_road_covers_portrait_and_landscape_view(self):
        road = self.plain["site-street"][0]
        centre = {z: y for x, y, z in road if x == 0}
        self.assertGreaterEqual(max(centre), 55)
        self.assertGreater(centre[11.5], centre[7.04])
        self.assertLess(centre[55], centre[11.5])
        # At each aspect the road must reach beyond the most distant camera.
        for w, h in ((390, 844), (820, 1180), (1440, 900)):
            camera_z = max(31, 1.6 * 12.3 * h / w)
            self.assertGreater(max(centre), camera_z)
            self.assertGreater(max(abs(x) for x, y, z in road), 12.3)

    def test_planted_borders_are_layered_and_do_not_cover_treads(self):
        samples = [0] * 11
        for key, (points, _, mat) in self.full.items():
            if not mat.startswith("garden-") or key == "site-mulch":
                continue
            for x, y, z in points:
                if -6.5 < x < -1.86 and 0.09 < z < 1.52 and y < 0.6:
                    self.fail(f"{key} enters the entry stair")
                if -1 < x < 10 and 0 < z < 1.7 and y > grade(x,z) + 0.07:
                    samples[math.floor(x)+1] += 1
        self.assertGreater(min(samples), 1000)

    def test_invalid_parameters_rejected_before_geometry(self):
        for bad in (float("nan"), float("inf"), True):
            with self.assertRaises(ValueError):
                scene(slope=bad)
            with self.assertRaises(ValueError):
                scene(clump_spread=bad)
            with self.assertRaises(ValueError):
                scene(overhang=bad)
            with self.assertRaises(ValueError):
                scene(seed_density=bad)
        for bad_kw in (dict(clump_spread=0.2), dict(overhang=2.0), dict(seed_density=-0.1)):
            with self.assertRaises(ValueError):
                scene(**bad_kw)
        with self.assertRaises(ValueError):
            scene(seed=None)
