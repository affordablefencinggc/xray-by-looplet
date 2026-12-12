"""Regression checks for the offline file command and local stdin transport."""
import base64
import contextlib
import csv
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from xray.cli import main
from xray.services import coordinate, package
from xray.service_protocol import respond

FIXTURE = Path(__file__).parents[2] / "fixtures" / "cad" / "service-room.json"


class ServicesTest(unittest.TestCase):
    def setUp(self):
        self.example = json.loads(FIXTURE.read_bytes())
        self.request = {
            "schema": "xray.services/v1", "units": "mm", "bounds": [[0, 0, 0], [3000, 2000, 1000]],
            "clearance": 50, "obstacles": [], "services": [
                {"id": "P1", "trade": "plumbing", "start": [100, 1000, 500],
                 "end": [2900, 1000, 500], "size": [100, 100, 100]}]}

    def test_two_runs_same_outputs_with_no_external_services(self):
        with patch("socket.socket", side_effect=AssertionError("network request")), \
             patch("subprocess.Popen", side_effect=AssertionError("subprocess")):
            report, files = package(FIXTURE)
            self.assertEqual((report, files), package(FIXTURE))
        self.assertEqual(report["routedLengthMmByTrade"], {
            "hvac": 1950, "plumbing": 2240, "electrical": 2100, "fire": 2080})
        self.assertEqual(report["routedLengthMm"], 8370)
        self.assertEqual(report["inputSha256"], hashlib.sha256(FIXTURE.read_bytes()).hexdigest())
        for name, digest in report["sha256"].items():
            self.assertEqual(hashlib.sha256(files[name]).hexdigest(), digest)
        self.assertEqual(json.loads(files["report.json"])["blocked"], [])
        self.assertEqual(sum(int(row["centreline_mm"]) for row in
                             csv.DictReader(io.StringIO(files["schedule.csv"].decode()))), 8370)

    def test_postcheck_catches_a_bad_route_even_if_solver_claims_success(self):
        self.request["obstacles"] = [{"id": "beam", "box": [[1400, 800, 200], [1600, 1200, 800]]}]
        with patch("xray.services.route", side_effect=lambda a, b, *args: [a, b]):
            with self.assertRaisesRegex(ValueError, "recheck"):
                coordinate(self.request)

    def test_route_around_objects_with_model_binding(self):
        self.request["design"] = {"id": "A", "revision": 12}
        design = {"schema": "xray.architect/v1", "id": "A", "revision": 12, "units": "mm",
                  "levels": [{"id": "ground", "elevation": 0}],
                  "columns": [{"id": "column1", "levelId": "ground", "center": [1500, 1000],
                               "shape": "square", "widthMm": 200, "depthMm": 200, "heightMm": 2400}],
                  "stairs": [{"id": "not-imported"}]}
        payload = {"request": self.request, "design": design}
        answer = json.loads(respond(json.dumps(payload).encode()))
        report = answer["report"]
        self.assertEqual(report["services"][0]["lengthMm"], 3200)
        self.assertEqual(report["services"][0]["nearestPrevious"]["gapMm"], 50)
        self.assertEqual(report["obstacles"][0]["source"]["id"], "column1")
        self.assertEqual(report["unmodelledLists"], {"stairs": 1})
        for name, digest in report["sha256"].items():
            self.assertEqual(hashlib.sha256(base64.b64decode(answer["files"][name])).hexdigest(), digest)
        design["revision"] = 13
        self.assertIn("Stale", json.loads(respond(json.dumps(payload).encode()))["error"])
        self.assertIn("error", json.loads(respond(json.dumps({"request": self.request}).encode())))

    def test_priority_order_and_incomplete_outputs_exclude_unrouted_work(self):
        first = self.request["services"][0]
        second = dict(first, trade="fire", id="F2")
        self.request["services"].append(second)
        for a, b in ((first, second), (second, first)):
            self.request["services"] = [a, b]
            answer = json.loads(respond(json.dumps({"request": self.request}).encode()))
            report = answer["report"]
            self.assertEqual(report["status"], "incomplete")
            self.assertEqual(report["blocked"], [b["id"]])
            self.assertEqual(report["services"][1]["terminalBlockers"], [a["id"]])
            self.assertEqual(report["routedLengthMmByTrade"], {a["trade"]: 2800})
            self.assertIsNone(report["services"][1]["lengthMm"])
            self.assertNotIn(b["id"].encode(), base64.b64decode(answer["files"]["coordination.dxf"]))
            self.assertIn(b["id"] + "," + b["trade"] + ",blocked,,,,", base64.b64decode(answer["files"]["schedule.csv"]).decode())

    def test_no_route_with_sealed_partition_and_no_clear_terminal(self):
        self.request["obstacles"] = [{"id": "seal", "box": [[1200, 0, 0], [1300, 2000, 1000]]}]
        report, _ = coordinate(self.request)
        self.assertEqual(report["blocked"], ["P1"])
        self.assertEqual(report["routedLengthMmByTrade"], {})
        self.assertIsNone(report["routedLengthMm"])
        self.request["obstacles"].clear()
        self.request["services"][0]["start"][0] = 0
        answer = json.loads(respond(json.dumps({"request": self.request}).encode()))
        self.assertEqual(set(answer["files"]), {"report.json", "schedule.csv", "sheet.svg"})

    def test_strict_protocol_and_limits(self):
        for payload in (b"{", b'{"request":{},"request":{}}', b'{"request":{},"file":"x"}',
                        b"[]", b'{"request":null}', b'{"request":{"schema":"xray.services/v1"}}'):
            self.assertEqual(list(json.loads(respond(payload))), ["error"])
        for bad in ({"units": "m"}, {"services": []}, {"clearance": True}, {"clearance": -1},
                    {"services": self.request["services"] * 2}, {"obstacles": [{"id": "P1", "box": self.request["bounds"]}]},
                    {"bounds": [[1, 1, 1], [2, 2, -1]]}, {"obstacles": [] , "write": "no"}):
            value = json.dumps({"request": {**self.request, **bad}}).encode()
            self.assertEqual(list(json.loads(respond(value))), ["error"])

    def test_cli_is_create_only_and_reports_errors(self):
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            root = Path(tmp)
            output = root / "out"
            def command(source, dest):
                return main(["coordinate", str(source), "--out", str(dest)])
            self.assertEqual(command(FIXTURE, output), 0)
            output_paths = {p.name: p.read_bytes() for p in output.iterdir()}
            self.assertEqual(command(FIXTURE, output), 2)
            self.assertEqual(output_paths, {p.name: p.read_bytes() for p in output.iterdir()})
            spec = root / "in.json"
            spec.write_text("[]")
            self.assertEqual(command(spec, root / "bad"), 2)
            self.assertFalse((root / "bad").exists())
            self.request["services"][0]["start"][0] = 0
            spec.write_text(json.dumps(self.request))
            self.assertEqual(command(spec, root / "blocked"), 3)
            self.assertFalse((root / "blocked" / "coordination.dxf").exists())
