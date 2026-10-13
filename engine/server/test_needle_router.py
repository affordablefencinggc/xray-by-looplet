import os
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from server.needle_router import propose_action


class NeedleRouterTests(unittest.TestCase):
    def test_rejects_a_missing_local_plan_before_model_access(self):
        with patch.dict(os.environ, {"XRAY_NEEDLE_WEIGHTS": ""}):
            result = propose_action("run the takeoff", "missing-plan.pdf")
        self.assertFalse(result["available"])
        self.assertIn("local file", result["error"])

    def test_reports_missing_local_weights_without_fetching_anything(self):
        with tempfile.TemporaryDirectory() as tmp:
            plan = Path(tmp) / "plan.pdf"
            plan.write_bytes(b"%PDF-1.4")
            with patch.dict(os.environ, {"XRAY_NEEDLE_WEIGHTS": str(Path(tmp) / "not-installed.cact")}):
                result = propose_action("run the takeoff", str(plan))
        self.assertFalse(result["available"])
        self.assertIn("already-installed", result["error"])

    def test_returns_an_allowlisted_proposal_without_running_the_tool(self):
        calls = []

        class FakeAgent:
            def __init__(self, **kwargs):
                self.kwargs = kwargs

            def complete(self, query, max_new_tokens):
                calls.append(("complete", query, max_new_tokens))
                return {"function_calls": [{"name": "run_takeoff", "arguments": {}}], "confidence": 0.82}

            def close(self):
                calls.append(("close",))

        fake = types.SimpleNamespace(Needle=FakeAgent)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            plan = root / "plan.pdf"
            weights = root / "needle.cact"
            plan.write_bytes(b"%PDF-1.4")
            weights.write_bytes(b"local test weights")
            with patch.dict(os.environ, {"XRAY_NEEDLE_WEIGHTS": str(weights)}), patch.dict(sys.modules, {"needle": fake}):
                result = propose_action("run the quantities", str(plan))

        self.assertEqual(result["proposal"]["action"], "run_takeoff")
        self.assertTrue(result["needsConfirmation"])
        self.assertEqual(calls[0], ("complete", "run the quantities", 128))
        self.assertEqual(calls[1], ("close",))
        self.assertEqual(len(calls), 2)


if __name__ == "__main__":
    unittest.main()
