"""Source binding and sane-scale checks for the interactive Wardoo reconstruction."""
import copy
from pathlib import Path
import unittest

from xray.source_building import BuildingError
from xray.wardoo_building import build_scene, load_trace, validate_scene

ROOT = Path(__file__).resolve().parents[3]
TRACE_PATH = ROOT / "engine" / "fixtures" / "wardoo-source-trace.json"
SOURCE_SHA256 = "79126aaa2a59dfb835d840e9cbfb97225b2d905046ed6505db27aaabc191f59a"


class WardooBuildingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.trace = load_trace(TRACE_PATH)
        cls.scene = build_scene(cls.trace, SOURCE_SHA256)

    def test_exact_source_and_interactive_house_geometry(self):
        self.assertEqual(self.scene["source"]["sha256"], SOURCE_SHA256)
        self.assertEqual(self.scene["summary"]["floors"], 1)
        self.assertEqual(self.scene["summary"]["wallRuns"], 25)
        self.assertEqual(self.scene["summary"]["openings"], 12)
        self.assertGreaterEqual(self.scene["summary"]["roofFaces"], 8)
        self.assertGreaterEqual(self.scene["summary"]["visibleNamedRooms"], 7)
        self.assertGreaterEqual(self.scene["summary"]["objects"], 100)
        self.assertIn("window", {item["category"] for item in self.scene["objects"]})
        self.assertIn("roof", {item["category"] for item in self.scene["objects"]})

    def test_source_bound_meshes_have_finite_non_degenerate_triangles(self):
        validate_scene(self.scene)
        for item in self.scene["objects"]:
            points = item["positions"]
            for index in range(0, len(item["indices"]), 3):
                a, b, c = [points[j * 3:j * 3 + 3] for j in item["indices"][index:index + 3]]
                ab = [b[i] - a[i] for i in range(3)]
                ac = [c[i] - a[i] for i in range(3)]
                cross = [ab[1] * ac[2] - ab[2] * ac[1],
                         ab[2] * ac[0] - ab[0] * ac[2],
                         ab[0] * ac[1] - ab[1] * ac[0]]
                self.assertGreater(sum(value * value for value in cross), 1e-14, item["id"])

    def test_thickness_is_applied_once_and_source_pages_stay_attached_to_project(self):
        bounds = self.scene["bounds"]
        self.assertLess(bounds["max"][0] - bounds["min"][0], 17.0)
        self.assertLess(bounds["max"][2] - bounds["min"][2], 9.0)
        self.assertLess(bounds["max"][1] - bounds["min"][1], 4.5)
        self.assertTrue(all("image" not in sheet for sheet in self.scene["sourceSheets"]))

    def test_exterior_cladding_sits_outside_walls_as_full_height_courses(self):
        scale = self.trace["calibration"]["mmPerPoint"] / 1000
        objects = {part["id"]: part for part in self.scene["objects"]}
        for wall in (item for item in self.trace["walls"] if item["exterior"]):
            outline = wall["outline"]
            xs = [point[0] for point in outline]
            zs = [point[1] for point in outline]
            center_x, center_z = sum(xs) / 4, sum(zs) / 4
            boards = [objects[f"{wall['id']}-cladding-{index}"]
                      for index in range(1, 17)
                      if f"{wall['id']}-cladding-{index}" in objects]
            self.assertTrue(boards, wall["id"])
            first_positions = boards[0]["positions"]
            self.assertAlmostEqual(max(first_positions[1::3]) - min(first_positions[1::3]), 0.166, places=5)
            for board in boards:
                positions = board["positions"]
                board_x = [positions[index] / scale for index in range(0, len(positions), 3)]
                board_z = [positions[index] / scale for index in range(2, len(positions), 3)]
                if max(xs) - min(xs) >= max(zs) - min(zs):
                    if center_z < 372:
                        self.assertLessEqual(max(board_z), min(zs) + 0.02, wall["id"])
                    else:
                        self.assertGreaterEqual(min(board_z), max(zs) - 0.02, wall["id"])
                elif center_x < 574:
                    self.assertLessEqual(max(board_x), min(xs) + 0.02, wall["id"])
                else:
                    self.assertGreaterEqual(min(board_x), max(xs) - 0.02, wall["id"])

    def test_a_different_pdf_cannot_reuse_the_wardoo_trace(self):
        with self.assertRaisesRegex(BuildingError, "SHA-256 mismatch"):
            build_scene(self.trace, "0" * 64)

    def test_malformed_mesh_is_rejected(self):
        altered = copy.deepcopy(self.scene)
        altered["objects"][0]["indices"][0] = 999999
        with self.assertRaisesRegex(BuildingError, "indices"):
            validate_scene(altered)


if __name__ == "__main__":
    unittest.main()
