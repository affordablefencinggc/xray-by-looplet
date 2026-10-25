"""Focused contract tests for the automatic source-plan trace protocol."""
import base64
import hashlib
import unittest
from pathlib import Path
from unittest.mock import patch

from xray.plan_trace import PlanTraceError
from xray.plan_trace_protocol import NeedsScaleError, ProtocolError, _decode_request, _roof_spec, describe_no_walls, main, trace_request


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


class RoofNoteTests(unittest.TestCase):
    def test_reads_degree_and_ratio_pitch_notes_and_roof_form(self):
        with patch("xray.plan_trace_protocol._page_size", return_value=(800.0, 600.0)):
            degrees = _roof_spec({3: "roof pitch 22.5°; hip roof"}, Path("drawing.pdf"))
            ratio = _roof_spec({4: "roof pitch 5:12"}, Path("drawing.pdf"))
        self.assertEqual(degrees["pitchDeg"], 22.5)
        self.assertEqual(degrees["form"], "hip")
        self.assertEqual(degrees["pitchEvidence"], "dimensioned")
        self.assertEqual({note["kind"] for note in degrees["sourceNotes"]}, {"pitch", "form"})
        self.assertAlmostEqual(ratio["pitchDeg"], 22.6199, places=3)
        self.assertEqual(ratio["pitchRatio"], "5:12")

    def test_conflicting_pitch_notes_are_marked_ambiguous_for_estimate(self):
        with patch("xray.plan_trace_protocol._page_size", return_value=(800.0, 600.0)):
            spec = _roof_spec({2: "roof pitch 18°", 5: "roof pitch 30 degrees"}, Path("drawing.pdf"))
        self.assertEqual(spec["pitchEvidence"], "ambiguous")
        self.assertEqual(spec["pitchRatio"], "5:12")
        self.assertIn("Conflicting", spec["text"])

    def test_roof_notes_on_different_sheets_keep_both_source_links(self):
        with patch("xray.plan_trace_protocol._page_size", side_effect=[(900.0, 600.0), (800.0, 600.0)]):
            spec = _roof_spec({2: "roof pitch 6:12", 7: "gable roof"}, Path("drawing.pdf"))
        self.assertEqual([(note["page"], note["kind"]) for note in spec["sourceNotes"]],
                         [(2, "pitch"), (7, "form")])
        self.assertEqual(spec["page"], 2)


def page_with(page, *, stroked=0, dark=0, pale=0, white=0, images=0):
    paths = ([{"fill": False, "stroke": True, "fillColor": None, "commands": []}] * stroked
             + [{"fill": True, "stroke": False, "fillColor": [0, 0, 0, 255], "commands": []}] * dark
             + [{"fill": True, "stroke": False, "fillColor": [180, 180, 180, 255], "commands": []}] * pale
             + [{"fill": True, "stroke": False, "fillColor": [255, 255, 255, 255], "commands": []}] * white)
    return {"page": page, "paths": paths, "omissions": {"image": images}}


class NoWallExplanationTests(unittest.TestCase):
    """When a sheet has shapes but no walls, say what it has, what is read, and what to do; never name a scale problem."""

    def test_single_stroked_lines_are_counted_and_the_reading_rules_are_stated(self):
        message = describe_no_walls({"pages": [page_with(1, stroked=8, white=40)]}, [1])
        self.assertIn("scale was read", message)
        self.assertIn("8 stroked-line shapes", message)
        self.assertIn("0 dark filled shapes", message)
        self.assertIn("dark filled bands 60 to 400 mm", message)
        self.assertIn("pairs of parallel lines", message)
        self.assertIn("Takeoff", message)
        self.assertNotIn("No calibrated plan sheet", message)

    def test_pale_fills_and_dark_fills_are_told_apart_and_white_panels_are_ignored(self):
        message = describe_no_walls({"pages": [page_with(2, pale=6, dark=2, white=200)]}, [2])
        self.assertIn("6 pale or tinted filled shapes", message)
        self.assertIn("2 dark filled shapes", message)
        self.assertIn("0 stroked-line shapes", message)

    def test_the_sheet_with_the_most_shapes_among_the_candidates_is_described(self):
        message = describe_no_walls({"pages": [page_with(1, stroked=2), page_with(5, stroked=30), page_with(9, stroked=4)]}, [1, 5, 9])
        self.assertIn("page 5", message)
        self.assertIn("30 stroked-line shapes", message)
        self.assertNotIn("page 1)", message)

    def test_a_scan_and_an_empty_sheet_are_named_for_what_they_are(self):
        scan = describe_no_walls({"pages": [page_with(1, images=1)]}, [1])
        self.assertIn("scanned picture", scan)
        empty = describe_no_walls({"pages": [page_with(1)]}, [1])
        self.assertIn("no drawing lines or shapes", empty)
        self.assertIn("Takeoff", empty)
        self.assertIn("no drawing lines or shapes", describe_no_walls({"pages": []}, [1]))

    def test_pages_that_were_not_checked_are_not_described(self):
        message = describe_no_walls({"pages": [page_with(1, stroked=3), page_with(4, stroked=99)]}, [1])
        self.assertIn("page 1", message)
        self.assertIn("3 stroked-line shapes", message)

    def trace(self, error, extracted):
        engine = {"document": {"sha256": DIGEST, "pages": [{"n": 1, "scale": {"verified": True, "mmPerPt": 1, "value": "1:100"}}]}}
        with patch("xray.plan_trace_protocol.extract_pdf", return_value=extracted),              patch("xray.plan_trace_protocol._page_text", return_value={1: "ground floor plan"}),              patch("xray.plan_trace_protocol.build_scene", side_effect=error):
            return trace_request(request(), engine_runner=lambda path: engine)

    def test_a_sheet_with_no_wall_bands_is_refused_with_the_explanation(self):
        with self.assertRaises(ProtocolError) as caught:
            self.trace(PlanTraceError("No wall bands found on this page; no scene written."), {"pages": [page_with(1, stroked=8)]})
        self.assertIn("8 stroked-line shapes", str(caught.exception))
        self.assertIn("dark filled bands", str(caught.exception))

    def test_any_other_refusal_keeps_its_own_reason_and_is_not_blamed_on_the_drawing_style(self):
        with self.assertRaises(ProtocolError) as caught:
            self.trace(PlanTraceError("Wall band limit exceeded."), {"pages": [page_with(1, dark=900)]})
        text = str(caught.exception)
        self.assertIn("Wall band limit exceeded", text)
        self.assertNotIn("stroked-line shapes", text)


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


class LockedScaleTests(unittest.TestCase):
    """A scale the person locked in Takeoff must reach the tracer; the engine's own verified scale still wins."""

    def setUp(self):
        self.unverified = {"document": {"sha256": DIGEST, "pages": [
            {"n": 1, "scale": {"verified": False, "mmPerPt": 1, "value": "?"}},
            {"n": 3, "scale": {"verified": False, "mmPerPt": 1, "value": "?"}},
        ]}}
        self.verified = {"document": {"sha256": DIGEST, "pages": [
            {"n": 3, "scale": {"verified": True, "mmPerPt": 1, "value": "1:50"}},
        ]}}

    def trace(self, engine, **changes):
        seen = {}

        def build(extracted, page, mm, scale, **kwargs):
            seen.update(page=page, mm=mm, scale=scale)
            return fake_scene(page, 10, 2)

        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}),              patch("xray.plan_trace_protocol._page_text", return_value={1: "title", 3: "ground floor plan"}),              patch("xray.plan_trace_protocol.build_scene", side_effect=build):
            result = trace_request(request(**changes), engine_runner=lambda path: engine)
        return result, seen

    def test_a_scale_locked_in_takeoff_lets_a_page_the_engine_could_not_verify_trace(self):
        result, seen = self.trace(self.unverified, page=3, scales=[{"page": 3, "mmPerPt": 8.8, "value": "locked 1:25"}])
        self.assertEqual(result["selection"]["page"], 3)
        self.assertEqual(seen["mm"], 8.8)
        self.assertEqual(seen["scale"]["source"], "takeoff-locked")
        self.assertTrue(seen["scale"]["verified"])

    def test_automatic_discovery_also_uses_a_locked_scale(self):
        result, seen = self.trace(self.unverified, scales=[{"page": 3, "mmPerPt": 8.8}])
        self.assertEqual(result["selection"]["mode"], "automatic")
        self.assertEqual(seen["page"], 3)

    def test_the_engines_own_verified_scale_wins_over_a_locked_one(self):
        _, seen = self.trace(self.verified, page=3, scales=[{"page": 3, "mmPerPt": 8.8}])
        self.assertEqual(seen["mm"], 1.0)
        self.assertEqual(seen["scale"]["source"], "xray-engine")

    def test_without_an_engine_scale_or_a_locked_one_the_page_is_still_refused(self):
        with self.assertRaisesRegex(ProtocolError, "no verified drawing scale"):
            self.trace(self.unverified, page=3, scales=[{"page": 1, "mmPerPt": 8.8}])
        with self.assertRaisesRegex(ProtocolError, "no verified drawing scale"):
            self.trace(self.unverified, page=3)

    def test_unusable_locked_scales_are_rejected_not_guessed(self):
        for bad in ([{"page": 3, "mmPerPt": 0}], [{"page": 3, "mmPerPt": -2}], [{"page": 3, "mmPerPt": 1e9}],
                    [{"page": 3, "mmPerPt": True}], [{"page": 3, "mmPerPt": "8"}], [{"page": 0, "mmPerPt": 8}],
                    [{"page": 3, "mmPerPt": 8, "extra": 1}], [{"page": 3, "mmPerPt": 8}, {"page": 3, "mmPerPt": 9}],
                    "8", [{"page": 3}]):
            with self.assertRaises(ProtocolError, msg=repr(bad)):
                _decode_request(request(scales=bad))


class NeedsScaleAnswerTests(unittest.TestCase):
    """A drawing nobody has scaled is an expected state: the tracer says so with a code, so the server can answer without an HTTP error."""

    UNVERIFIED = {"document": {"sha256": DIGEST, "pages": [{"n": 1, "scale": {"verified": False, "mmPerPt": 1, "value": "?"}}]}}

    def test_no_scale_anywhere_raises_the_needs_scale_error_for_both_refusals(self):
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}),              patch("xray.plan_trace_protocol._page_text", return_value={1: "plan"}):
            with self.assertRaises(NeedsScaleError):
                trace_request(request(), engine_runner=lambda path: self.UNVERIFIED)
            with self.assertRaises(NeedsScaleError):
                trace_request(request(page=1), engine_runner=lambda path: self.UNVERIFIED)

    def test_the_command_line_marks_only_that_refusal_with_a_code(self):
        import io, json, sys
        from unittest.mock import MagicMock

        def run(error):
            stdin = MagicMock()
            stdin.buffer.read.return_value = b"{}"
            out = io.StringIO()
            with patch.object(sys, "stdin", stdin), patch.object(sys, "stdout", out),                  patch("xray.plan_trace_protocol.trace_request", side_effect=error):
                code = main()
            return code, json.loads(out.getvalue())

        code, payload = run(NeedsScaleError("No page has a verified drawing scale."))
        self.assertEqual(code, 1)
        self.assertEqual(payload["code"], "needs-scale")
        code, payload = run(ProtocolError("Unsupported PDF data; no model was generated."))
        self.assertEqual(code, 1)
        self.assertNotIn("code", payload)


if __name__ == "__main__":
    unittest.main()
