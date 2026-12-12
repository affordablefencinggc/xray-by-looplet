"""Synthetic multi-zone coordination. No account, design files or network required."""
import csv
import hashlib
import itertools
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from xray.service_batch import build_batch
from xray.service_batch_fixture import review_bytes
from xray.service_batch_office import office


def check_geometry(test, report):
    """Reconstruct the reserved volumes independently of the router's intersection helpers."""
    occupied = [(list(zip(*obj["box"])), 0, obj["id"]) for obj in report["obstacles"]]
    zones = {z["id"]: z for z in report["zones"]}
    for row in report["services"]:
        if row["status"] != "routed":
            test.assertIsNone(row["lengthMm"])
            continue
        points = row["points"]
        test.assertEqual(points[0], row["start"])
        test.assertEqual(points[-1], row["end"])
        zone = zones[row["zone"]]
        clearance = zone["clearance"]
        length = 0
        for p, q in itertools.pairwise(points):
            test.assertEqual(sum(a != b for a, b in zip(p, q)), 1)
            length += sum(abs(a-b) for a, b in zip(p, q))
            box = [(min(a,b)-(d+1)//2, max(a,b)+(d+1)//2) for a,b,d in zip(p, q, row["size"])]
            for (lo, hi), minimum, maximum in zip(box, *zone["bounds"]):
                test.assertTrue(minimum <= lo < hi <= maximum)
            for other, margin, name in occupied:
                if row["label"] == name:
                    continue
                gap = max(max(a-d, c-b) for (a,b),(c,d) in zip(box, other))
                test.assertGreaterEqual(gap, max(clearance, margin), (row["label"], name))
            occupied.append((box, clearance, row["label"]))
        test.assertEqual(length, row["lengthMm"])


class ServiceBatchTests(unittest.TestCase):
    def test_portable_review_matches_fresh_engine_output(self):
        path = Path(__file__).resolve().parents[2] / "fixtures" / "cad" / "office-review.json"
        data = review_bytes()
        self.assertEqual(data, path.read_bytes())
        review = json.loads(data)
        self.assertEqual(set(review), {"before", "after"})
        self.assertEqual(review["before"]["bounds"], [[0, 0, 0], [12000, 8000, 28800]])
        self.assertEqual(review["before"]["obstacles"], [])
        self.assertEqual([r["id"] for r in review["after"]["obstacles"]], ["L04-E/Beam", "L07-E/TerminalBlock"])
        self.assertEqual(review["after"]["comparison"]["comparableDeltaMm"], 1190)
        for report in review.values():
            self.assertNotIn("sha256", report)
            self.assertEqual(len(report["services"]), 33)
            self.assertTrue(all("bounds" in z and "report" not in z for z in report["zones"]))
            check_geometry(self, report)

    def test_eight_storeys_reserve_prior_runs_and_serialize_identically(self):
        project = office()
        first, files = build_batch(project)
        self.assertEqual(first["status"], "routed")
        self.assertEqual(len(first["zones"]), 17)
        self.assertEqual(first["routedCount"], 33)
        self.assertEqual(first["routedLengthMm"], 266920)
        self.assertEqual(first["routedLengthMmByTrade"], {
            "hvac": 62480, "plumbing": 90040, "electrical": 56000, "fire": 58400})
        self.assertEqual(project, office())
        self.assertEqual(build_batch(project)[1], files)
        self.assertEqual(first["sha256"], {k: hashlib.sha256(data).hexdigest()
                                          for k, data in files.items() if k != "report.json"})
        self.assertIn("Shaft/R1#1", first["zones"][1]["obstacleReferences"].values())
        self.assertEqual(first["services"][1]["detourMm"], 810)
        self.assertEqual(first["services"][3]["detourMm"], 430)
        check_geometry(self, first)
        self.assertEqual(files["coordination.glb"][:4], b"glTF")
        self.assertIn(b"L08-W_D1", files["coordination.dxf"])

    def test_revision_reports_changed_geometry_and_blocked_separately(self):
        previous = json.loads(build_batch(office())[1]["report.json"])
        new, files = build_batch(office(2), previous=previous)
        check_geometry(self, new)
        self.assertEqual(new["blocked"], ["L07-E/F1"])
        self.assertEqual(new["routedCount"], 32)
        self.assertEqual(new["routedLengthMm"], 260810)
        self.assertEqual(new["comparison"]["comparableCount"], 32)
        self.assertEqual(new["comparison"]["comparableDeltaMm"], 1190)
        changes = {row["label"]: row for row in csv.DictReader(files["delta.csv"].decode().splitlines())}
        self.assertEqual(changes["L04-W/D1"]["deltaMm"], "1190")
        self.assertEqual(changes["L07-E/F1"]["after"], "blocked")
        self.assertEqual(changes["L07-E/F1"]["deltaMm"], "")
        self.assertNotIn(b"L07-E_F1", files["coordination.dxf"])
        self.assertEqual(sum(r["change"] == "unchanged" for r in changes.values()), 31)
        self.assertIn("L04-E/Beam", new["zones"][7]["obstacleReferences"].values())

    def test_same_length_move_is_changed_and_removed_is_not_zero(self):
        p = office()
        p["zones"] = p["zones"][1:2]
        first = build_batch(p)[0]
        p["revision"] += 1
        runs = p["zones"][0]["request"]["services"]
        runs.pop()
        for key in ("start", "end"):
            runs[0][key][1] += 150
        changes = build_batch(p, previous=first)[0]["comparison"]["changes"]
        self.assertEqual([(r["change"], r["deltaMm"]) for r in changes], [("changed", 0), ("removed", None)])

    def test_comparison_rejects_reversed_legs_and_inconsistent_rollups(self):
        p = office()
        p["zones"] = p["zones"][:1]
        old = json.loads(build_batch(p)[1]["report.json"])
        p["revision"] += 1
        p["zones"][0]["request"]["clearance"] += 1
        self.assertEqual(build_batch(p, previous=old)[0]["comparison"]["changes"][0]["change"], "unchanged")
        for patch in [{"routedCount":0}, {"routedLengthMm":1}, {"routedLengthMmByTrade":{}},
                      {"blocked":["Shaft/R1"]}, {"failed":["Shaft/R1"]}, {"status":"failed"}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                build_batch(p, previous={**old, **patch})
        row = old["services"][0]
        row["points"] *= 2
        row["lengthMm"] *= 3
        with self.assertRaises(ValueError):
            build_batch(p, previous=old)
        old.update(routedLengthMm=row["lengthMm"], routedLengthMmByTrade={"plumbing":row["lengthMm"]})
        with self.assertRaises(ValueError):
            build_batch(p, previous=old)

    def test_prior_blocker_is_named_and_blocked_route_does_not_reserve_space(self):
        p = office()
        p["zones"] = p["zones"][:3]
        west, east = [zone["request"] for zone in p["zones"][1:]]
        west["services"][0]["start"] = [3200, 3000, 2900]  # In the shaft.
        west["services"].pop()
        east["services"].pop()
        r, _ = build_batch(p)
        self.assertEqual(r["blocked"], ["L01-W/D1"])
        self.assertEqual(r["services"][1]["terminalBlockers"], ["Shaft/R1#1"])
        self.assertEqual(r["services"][2]["detourMm"], 0)

    def test_odd_sizes_and_stricter_clearance_apply_in_both_orders(self):
        p = office()
        p["zones"] = p["zones"][1:3]
        for y, status in [(662, "routed"), (661, "incomplete")]:
            for zone, clearance, line in zip(p["zones"], (60, 10), (500, y)):
                zone["request"].update(bounds=[[0,0,0], [5000,1500,700]], clearance=clearance,
                                       services=[dict(id="R", trade="plumbing", start=[100,line,250],
                                                      end=[4900,line,250], size=[101,101,101])])
            for order in (p["zones"], p["zones"][::-1]):
                report, _ = build_batch(dict(p, zones=order))
                self.assertEqual(report["status"], status)
                check_geometry(self, report)
                if status == "incomplete":
                    self.assertEqual(report["blocked"], [order[1]["id"]+"/R"])

    def test_waypoint_explains_which_earlier_service_blocks_it_even_without_alias_map(self):
        p = office()
        p["zones"] = p["zones"][:2]
        p["zones"][1]["request"]["services"][0]["via"] = [[3200, 3000, 2900]]
        report, files = build_batch(p)
        self.assertEqual(report["blocked"], ["L01-W/D1"])
        row = report["services"][1]
        self.assertEqual(row["terminalBlockers"], [])
        self.assertEqual(row["reason"], "Waypoint 1 lacks clearance from Shaft/R1#1.")
        self.assertIn(row["reason"].encode(), files["schedule.csv"])
        self.assertEqual(json.loads(files["report.json"])["services"][1]["reason"], row["reason"])

    def test_added_padding_is_clipped_only_at_absolute_coordinate_limits(self):
        for sign in (-1, 1):
            p = office()
            p["zones"] = p["zones"][1:3]
            for zone, clearance, y in zip(p["zones"], [100, 10], [200, 800]):
                bounds = [[9990000,0,0], [10000000,2000,2000]] if sign == 1 else [[-10000000,0,0], [-9990000,2000,2000]]
                zone["request"].update(bounds=bounds, clearance=clearance, services=[
                    dict(id="R", trade="plumbing", start=[9990200*sign,y,200],
                         end=[9999950*sign,y,200], size=[100]*3)])
            report, files = build_batch(p)
            self.assertEqual(report["status"], "routed")
            check_geometry(self, report)
            box = json.loads(files["zone-L01-E/request.json"])["obstacles"][0]["box"]
            self.assertEqual(box[1 if sign == 1 else 0][0], 10000000*sign)
            self.assertEqual([corner[1] for corner in box], [60, 340])

    def test_matching_design_is_checked_before_routing_and_stale_zones_fail(self):
        p = office()
        p["zones"] = p["zones"][:1]
        p["zones"][0]["request"]["design"] = dict(id="Synthetic", revision=1)
        slab = dict(id="s", levelId="ground", offset=3300, thickness=200,
                    points=[[0,0], [10000,0], [10000,8000], [0,8000]])
        design = dict(id="Synthetic", revision=1, schema="xray.architect/v1", units="mm",
                      levels=[dict(id="ground", elevation=0)], slabs=[slab], roofs=[{"id": "Roof"}])
        report, _ = build_batch(p, design)
        self.assertEqual(report["design"], {"id": "Synthetic", "revision": 1})
        self.assertEqual(report["unmodelledLists"], {"roofs": 1})
        self.assertIn("roofs and stairs are excluded", report["scope"])
        self.assertEqual(report["blocked"], ["Shaft/R1"])
        self.assertIsNone(report["routedLengthMm"])
        self.assertEqual(report["obstacles"][0]["source"]["id"], "s")
        design["revision"] = 2
        failed, files = build_batch(p, design)
        self.assertEqual(failed["failed"], ["Shaft/R1"])
        self.assertIn("Stale", failed["zones"][0]["reason"])
        self.assertNotIn("coordination.glb", files)

    def test_failed_zone_is_not_blocked_or_included_in_quantities(self):
        p = office()
        p["zones"] = p["zones"][:2]
        p["zones"][0]["request"]["services"][0]["size"][0] = -2
        r, files = build_batch(p)
        self.assertEqual((r["status"], r["failed"], r["blocked"]), ("failed", ["Shaft/R1"], []))
        self.assertEqual(r["routedLengthMm"], 14000)
        self.assertNotIn("zone-Shaft/report.json", files)
        self.assertTrue(r["zones"][0]["reason"])
        self.assertIsNone(r["services"][0]["lengthMm"])

    def test_rejects_invalid_shared_obstacle_duplicate_or_unsafe_label_and_wrong_baseline(self):
        p = office()
        p["zones"] = p["zones"][:2]
        r = build_batch(p)[0]
        for previous in (r, dict(r, id="wrong")):
            with self.assertRaises(ValueError):
                build_batch(p, previous=previous)
        for bad in ("shaft", "../bad", "A\nB", "XR-1"):
            p["zones"][1]["id"] = bad
            with self.assertRaises(ValueError):
                build_batch(p)
        p["zones"][1]["id"] = "Zone"
        p["zones"][1]["request"]["obstacles"] = [{"id":"Bad", "box":[[0,0,0], [0,1,2]]}]
        with self.assertRaises(ValueError):
            build_batch(p)

    def test_cli_generates_compares_and_preserves_existing_files(self):
        root = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            directory = Path(tmp)

            def call(expected, module, *args):
                result = subprocess.run([sys.executable, "-B", "-m", "xray."+module, *args],
                                        cwd=root, capture_output=True, text=True, timeout=25)
                self.assertEqual(result.returncode, expected, (result.stdout, result.stderr))

            inputs, a, b = (directory / name for name in ("input", "a", "b"))
            call(0, "service_batch_office", "--out", inputs)
            call(0, "service_batch", inputs/"office-A.json", "--out", a)
            baseline = (a/"report.json").read_bytes()
            call(3, "service_batch", inputs/"office-B.json", "--out", b, "--compare", a/"report.json")
            self.assertEqual(json.loads((b/"report.json").read_bytes())["comparison"]["comparableDeltaMm"], 1190)
            call(2, "service_batch", inputs/"office-B.json", "--out", a)
            self.assertEqual((a/"report.json").read_bytes(), baseline)
