"""Focused contract tests for the automatic source-plan trace protocol."""
import base64
import hashlib
import unittest
from unittest.mock import patch

from xray.plan_trace_protocol import ProtocolError, _decode_request, trace_request


PDF = b"%PDF-protocol-test"
DIGEST = hashlib.sha256(PDF).hexdigest()


def request(**changes):
    value = {"pdfBase64": base64.b64encode(PDF).decode("ascii"), "sha256": DIGEST, "name": "test-plan.pdf"}
    value.update(changes)
    return value


def fake_scene(page, walls, openings):
    return {
        "source": {"sha256": DIGEST, "name": "source.pdf", "pageCount": 3},
        "sourceSheets": [{"page": page, "title": f"Page {page}", "role": "plan"}],
        "objects": [],
        "summary": {"wallRuns": walls, "openings": openings, "ruleConfirmedWindows": 0, "objects": walls + openings,
                    "calibration": {"value": "1:50"}},
    }


class RequestTests(unittest.TestCase):
    def test_rejects_wrong_source_hash_and_unsupported_pdf(self):
        with self.assertRaisesRegex(ProtocolError, "identity"):
            _decode_request(request(sha256="0" * 64))
        bad = base64.b64encode(b"not a PDF").decode("ascii")
        with self.assertRaisesRegex(ProtocolError, "Unsupported PDF"):
            _decode_request(request(pdfBase64=bad, sha256=hashlib.sha256(b"not a PDF").hexdigest()))

    def test_rejects_paths_and_invalid_page_values(self):
        with self.assertRaisesRegex(ProtocolError, "page"):
            _decode_request(request(page=True))
        with self.assertRaisesRegex(ProtocolError, "request"):
            _decode_request(request(path="C:/private/drawing.pdf"))


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.engine = {"document": {"sha256": DIGEST, "pages": [
            {"n": 1, "scale": {"verified": True, "mmPerPt": 1, "value": "1:50"}},
            {"n": 2, "scale": {"verified": True, "mmPerPt": 1, "value": "1:50"}},
            {"n": 3, "scale": {"verified": True, "mmPerPt": 1, "value": "1:50"}},
        ]}}

    def test_auto_selects_the_most_plan_like_trace_and_records_candidate_counts(self):
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}), \
             patch("xray.plan_trace_protocol._page_text", return_value={
                 1: "title sheet contents ground floor plan",
                 2: "ground floor plan",
                 3: "front elevation and section",
             }), \
             patch("xray.plan_trace_protocol.build_scene", side_effect=lambda extracted, page, mm, scale: {
                 1: fake_scene(1, 0, 0), 2: fake_scene(2, 20, 8), 3: fake_scene(3, 25, 12),
             }[page]):
            result = trace_request(request(), engine_runner=lambda path: self.engine)
        self.assertEqual(result["selection"], {"mode": "automatic", "page": 2, "checkedPages": 3, "traceablePages": 3, "failedPages": 0})
        self.assertEqual(result["scene"]["source"]["name"], "test-plan.pdf")

    def test_explicit_page_is_kept_and_requires_verified_calibration(self):
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}), \
             patch("xray.plan_trace_protocol._page_text", return_value={1: "title", 2: "ground floor plan", 3: "elevation"}), \
             patch("xray.plan_trace_protocol.build_scene", side_effect=lambda extracted, page, mm, scale: fake_scene(page, 10, 2)):
            result = trace_request(request(page=3), engine_runner=lambda path: self.engine)
        self.assertEqual(result["selection"]["mode"], "selected")
        self.assertEqual(result["selection"]["page"], 3)

        unverified = {"document": {"sha256": DIGEST, "pages": [{"n": 3, "scale": {"verified": False, "mmPerPt": 1}}]}}
        with self.assertRaisesRegex(ProtocolError, "no verified drawing scale"):
            trace_request(request(page=3), engine_runner=lambda path: unverified)


if __name__ == "__main__":
    unittest.main()
