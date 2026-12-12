"""Ordered service pins, collision checks and compatibility with ordinary routes."""
from copy import deepcopy
import json
import unittest
from unittest.mock import patch

from xray.service_protocol import respond
from xray.service_router import ViaBudget
from xray.services import coordinate


class ViaTests(unittest.TestCase):
    def setUp(self):
        self.pipe = dict(id="P", trade="plumbing", start=[100, 100, 100],
                         end=[900, 100, 100], size=[40, 40, 40])
        self.spec = dict(schema="xray.services/v1", units="mm", clearance=10, bendCost=100,
                         bounds=[[0, 0, 0], [1000, 1000, 1000]], obstacles=[], services=[self.pipe])

    def row(self):
        return coordinate(self.spec)[0]["services"][0]

    def test_empty_via_is_equivalent_and_validation_is_strict(self):
        previous = coordinate(self.spec)
        self.pipe["via"] = []
        self.assertEqual(coordinate(self.spec), previous)
        p = [200, 100, 100]
        for invalid in (None, "xyz", [p, p], [self.pipe["start"]], [self.pipe["end"]],
                        [[True, 0, 0]], [[2.5, 1, 1]], [[1, 1]], [None], [[0, 0, 10_000_001]],
                        [[x, 0, 0] for x in range(9)]):
            with self.subTest(invalid=invalid):
                self.pipe["via"] = invalid
                with self.assertRaises(ValueError):
                    self.row()
        self.pipe.update(via=[p], unknown=1)
        with self.assertRaises(ValueError):
            self.row()

    def test_straight_pins_are_preserved_but_are_not_bends(self):
        self.pipe["via"] = [[x, 100, 100] for x in range(150, 900, 100)]
        before = deepcopy(self.spec)
        row = json.loads(respond(json.dumps({"request": self.spec}).encode()))["report"]["services"][0]
        self.assertEqual(row["points"], [self.pipe["start"], *self.pipe["via"], self.pipe["end"]])
        self.assertEqual(row["via"], self.pipe["via"])
        self.assertEqual((row["bends"], row["lengthMm"], row["detourMm"]), (0, 800, 0))
        self.assertEqual(self.spec, before)

    def test_incoming_direction_crosses_pin_for_fewest_turns(self):
        self.pipe.update(end=[900, 700, 100], via=[[500, 700, 100]])
        for bend in (0, 100):
            self.spec["bendCost"] = bend
            row = self.row()
            self.assertEqual(row["points"], [(100, 100, 100), (100, 700, 100),
                                             (500, 700, 100), (900, 700, 100)])
            self.assertEqual((row["bends"], row["lengthMm"]), (1, 1400))

    def test_3d_detour_and_obstacle_clearance_preserve_order(self):
        self.pipe.update(via=[[100, 100, 500], [200, 700, 500], [850, 700, 500]])
        self.spec["obstacles"] = [dict(id="beam", box=[[300, 500, 300], [700, 900, 700]])]
        row = self.row()
        self.assertEqual(row, self.row())
        self.assertEqual(row["status"], "routed")
        positions = [row["points"].index(tuple(p)) for p in self.pipe["via"]]
        self.assertEqual(positions, sorted(positions))
        self.assertEqual(row["lengthMm"] - row["detourMm"], 800)
        self.assertGreaterEqual(row["nearestPrevious"]["gapMm"], 10)

    def test_unreachable_via_has_no_quantity_or_partial_reservation(self):
        self.pipe.update(via=[[400, 100, 100], [400, 700, 100]])
        self.spec["obstacles"] = [dict(id="wall", box=[[0, 400, 0], [1000, 500, 1000]])]
        self.spec["services"].append(dict(self.pipe, id="F", via=[], trade="fire"))
        report, items = coordinate(self.spec)
        first, second = report["services"]
        self.assertEqual(first["status"], "blocked")
        self.assertIn("waypoint", first["reason"].lower())
        self.assertIsNone(first["lengthMm"])
        self.assertIsNone(first["bends"])
        self.assertNotIn("points", first)
        self.assertNotIn("P", [item["id"] for item in items])
        self.assertEqual(second["lengthMm"], 800)
        self.assertEqual(report["routedLengthMmByTrade"], {"fire": 800})

    def test_via_must_fit_and_respect_prior_envelopes_including_odd_sizes(self):
        self.pipe.update(via=[[20, 400, 100]], size=[41, 40, 40])
        self.assertEqual(self.row()["status"], "blocked")
        self.pipe.update(via=[[500, 149, 100]])
        self.spec["services"].insert(0, dict(self.pipe, id="D", trade="hvac", via=[]))
        self.pipe.update(start=[100, 300, 100], end=[900, 300, 100])
        row = coordinate(self.spec)[0]["services"][1]
        self.assertEqual(row["status"], "blocked")
        self.assertIn("1", row["reason"])
        self.assertEqual(row["terminalBlockers"], [])
        self.pipe["via"] = [[500, 150, 100]]
        self.assertEqual(coordinate(self.spec)[0]["services"][1]["status"], "routed")

    def test_no_out_of_order_crossing_backtracking_or_nonadjacent_envelope_overlap(self):
        self.spec["bounds"] = [[0, 80, 80], [1000, 120, 120]]
        self.pipe["via"] = [[650, 100, 100], [350, 100, 100]]
        self.assertEqual(self.row()["status"], "blocked")
        self.spec["bounds"] = [[0, 0, 80], [1000, 1000, 120]]
        self.pipe.update(via=[[500, 100, 100], [500, 149, 100]], end=[100, 149, 100])
        self.assertEqual(self.row()["status"], "blocked")
        self.pipe.update(via=[[500, 100, 100], [500, 150, 100]], end=[100, 150, 100])
        row = self.row()
        self.assertEqual((row["lengthMm"], row["bends"]), (850, 2))

    def test_independent_checks_reject_missing_pin_backtracking_and_crossing(self):
        self.pipe.update(via=[[500, 100, 100]])
        a, pin, b = (100, 100, 100), (500, 100, 100), (900, 100, 100)
        for bad, reason in [
            ([a, b], "waypoints"),
            ([a, pin, (200, 100, 100), b], "backtracks"),
            ([a, pin, (500, 300, 100), (300, 300, 100), (300, 50, 100),
              (900, 50, 100), b], "crosses"),
        ]:
            with patch("xray.services.route_via", return_value=bad):
                with self.assertRaisesRegex(ValueError, reason):
                    self.row()

    def test_request_wide_waypoint_limit_is_an_input_error_not_a_blocked_quantity(self):
        self.pipe["via"] = [[300, 100, 100]]
        budget = ViaBudget()
        budget.grid_points = 1
        with patch("xray.services.ViaBudget", return_value=budget):
            with self.assertRaisesRegex(ValueError, "work limit"):
                self.row()
