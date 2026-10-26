"""Focused contract tests for the automatic source-plan trace protocol."""
import base64
import hashlib
import unittest
from pathlib import Path
from unittest.mock import patch

from xray.plan_trace import PlanTraceError
from xray.source_wireframe import WireframeError
from xray.plan_trace_protocol import (NeedsScaleError, NeedsWallThicknessError, ProtocolError, _decode_request, _roof_spec, _scene_for_page, _single_line_walls,
                                      _with_tilted_pages_straightened, describe_no_walls, main, trace_request)
from xray.test_plan_trace import MM_PER_PT, centrelines, extracted_for, filled_house, stroked_page, tilted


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
    """When a sheet has shapes but no walls, say what it has, what is read, what the next steps really are; never blame the scale, never call a thick stroke a band."""

    def test_stroked_lines_are_counted_and_even_thick_ones_are_called_single_lines(self):
        message = describe_no_walls({"pages": [page_with(1, stroked=8, white=40)]}, [1], "1:100")
        self.assertIn("A 1:100 scale was read", message)
        self.assertIn("8 stroked-line shapes", message)
        self.assertIn("0 dark filled shapes", message)
        self.assertIn("even thick ones, count as single lines", message)
        self.assertIn("filled bands 60 to 600 mm thick (dark, or tinted when a few share one tint)", message)
        self.assertIn("pairs of parallel lines", message)
        self.assertNotIn("No calibrated plan sheet", message)

    def test_the_next_steps_name_what_the_tools_really_do(self):
        message = describe_no_walls({"pages": [page_with(1, stroked=8)]}, [1], "1:100")
        self.assertIn("in Takeoff set the scale (enter 1:100)", message)
        self.assertIn("measure with Run", message)
        self.assertIn("makes no 3D model", message)
        self.assertIn("Design > Architectural workspace", message)
        self.assertIn("shows it in 3D", message)
        self.assertLess(len(message), 700)
        self.assertNotIn("2D source lines", message)

    def test_a_scale_that_is_not_a_ratio_is_not_turned_into_an_instruction(self):
        message = describe_no_walls({"pages": [page_with(1, stroked=2)]}, [1], "locked in Takeoff")
        self.assertIn("A locked in Takeoff scale was read", message)
        self.assertNotIn("(enter", message)
        self.assertIn("A scale was read", describe_no_walls({"pages": [page_with(1, stroked=2)]}, [1]))

    def test_the_cut_between_dark_and_pale_is_the_engines_own(self):
        from xray.plan_trace import FILL_LUMINANCE_MAX
        grey = int(255 * (FILL_LUMINANCE_MAX - 0.05))      # just darker than the engine's limit: it reads this as a wall fill
        lighter = int(255 * (FILL_LUMINANCE_MAX + 0.05))   # just lighter: it does not
        def fills(level):
            return {"page": 1, "paths": [{"fill": True, "stroke": False, "fillColor": [level, level, level, 255], "commands": []}] * 5, "omissions": {"image": 0}}
        self.assertIn("5 dark filled shapes", describe_no_walls({"pages": [fills(grey)]}, [1]))
        self.assertIn("5 pale or tinted filled shapes", describe_no_walls({"pages": [fills(lighter)]}, [1]))

    def test_dark_fills_that_are_not_wall_bands_say_so_instead_of_blaming_pale_fills(self):
        message = describe_no_walls({"pages": [page_with(2, dark=8)]}, [2])
        self.assertIn("8 dark filled shapes", message)
        self.assertIn("None of the dark filled shapes is a band 60 to 600 mm thick", message)
        self.assertIn("thicker or thinner walls are not read yet", message)
        pale = describe_no_walls({"pages": [page_with(2, pale=6)]}, [2])
        self.assertIn("lighter than mid-grey", pale)
        mixed = describe_no_walls({"pages": [page_with(2, pale=6, dark=2, stroked=1, white=200)]}, [2])
        self.assertIn("6 pale or tinted filled shapes", mixed)
        self.assertIn("2 dark filled shapes", mixed)

    def test_the_sheet_with_the_most_shapes_among_the_candidates_is_described(self):
        message = describe_no_walls({"pages": [page_with(1, stroked=2), page_with(5, stroked=30), page_with(9, stroked=4)]}, [1, 5, 9])
        self.assertIn("Page 5", message)
        self.assertIn("30 stroked-line shapes", message)
        self.assertNotIn("Page 1 ", message)

    def test_a_scan_and_an_empty_sheet_are_named_and_never_promise_2d_lines(self):
        scan = describe_no_walls({"pages": [page_with(1, images=1)]}, [1])
        self.assertIn("scanned picture", scan)
        empty = describe_no_walls({"pages": [page_with(1)]}, [1])
        self.assertIn("no drawing lines or shapes", empty)
        self.assertIn("Takeoff", empty)
        self.assertIn("no drawing lines or shapes", describe_no_walls({"pages": []}, [1]))
        for text in (scan, empty):
            self.assertNotIn("2D source lines", text)
            self.assertNotIn("scale was read", text)

    def test_pages_that_were_not_checked_are_not_described(self):
        message = describe_no_walls({"pages": [page_with(1, stroked=3), page_with(4, stroked=99)]}, [1])
        self.assertIn("Page 1", message)
        self.assertIn("3 stroked-line shapes", message)

    def trace(self, error, extracted):
        engine = {"document": {"sha256": DIGEST, "pages": [{"n": 1, "scale": {"verified": True, "mmPerPt": 1, "value": "1:100"}}]}}
        with patch("xray.plan_trace_protocol.extract_pdf", return_value=extracted),              patch("xray.plan_trace_protocol._page_text", return_value={1: "ground floor plan"}),              patch("xray.plan_trace_protocol.build_scene", side_effect=error):
            return trace_request(request(), engine_runner=lambda path: engine)

    def test_a_sheet_with_no_wall_bands_is_refused_with_the_explanation_and_its_scale(self):
        with self.assertRaises(ProtocolError) as caught:
            self.trace(PlanTraceError("No wall bands found on this page; no scene written."), {"pages": [page_with(1, stroked=8)]})
        text = str(caught.exception)
        self.assertIn("8 stroked-line shapes", text)
        self.assertIn("A 1:100 scale was read", text)
        self.assertIn("(enter 1:100)", text)

    def test_any_other_refusal_keeps_its_own_reason_and_is_not_blamed_on_the_drawing_style(self):
        with self.assertRaises(ProtocolError) as caught:
            self.trace(PlanTraceError("Wall band limit exceeded."), {"pages": [page_with(1, dark=900)]})
        text = str(caught.exception)
        self.assertIn("Wall band limit exceeded", text)
        self.assertNotIn("stroked-line shapes", text)


class TooDetailedRefusalTests(unittest.TestCase):
    """A sheet with more shapes than the trace can sort through is refused in words that say how many it has, what the limit is and what to do, never as a bare engine limit."""

    def refuse(self, error, pages, scales=(1,)):
        engine = {"document": {"sha256": DIGEST, "pages": [{"n": n, "scale": {"verified": True, "mmPerPt": 1, "value": "1:100"}} for n in scales]}}
        text = {n: "ground floor plan" for n in scales}
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": pages}), patch("xray.plan_trace_protocol._page_text", return_value=text), \
             patch("xray.plan_trace_protocol.build_scene", side_effect=error):
            with self.assertRaises(ProtocolError) as caught:
                trace_request(request(), engine_runner=lambda path: engine)
        return str(caught.exception)

    def test_too_many_shapes_says_how_many_the_sheet_has_and_the_most_the_trace_reads(self):
        text = self.refuse(PlanTraceError("Shape limit exceeded."), [dict(page_with(1, dark=10), paths=[{"commands": [["M", 0, 0], ["L", 1, 1]], "stroke": True}] * 61234)])
        self.assertIn("Page 1 is too detailed to read as a plan", text)
        self.assertIn("61,234 drawing shapes", text)
        self.assertIn("at most 60,000", text)
        self.assertIn("No 3D model was made and nothing was guessed", text)
        for what_to_do in ("on its own from the CAD program", "measure it in Takeoff", "Design > Architectural workspace", "The drawing itself still opens in Drawings"):
            self.assertIn(what_to_do, text)
        self.assertTrue(text.rstrip().endswith("(Shape limit exceeded.)"), "the engine's own reason is kept at the end")
        self.assertNotIn("2D source lines", text, "a sheet this heavy may not show as source lines either, so they are not promised")
        self.assertLessEqual(len(text), 1000)
        self.assertNotIn("scale", text.lower().replace("set the scale", ""), "the scale is not what is wrong")

    def test_a_sheet_that_reads_as_thousands_of_wall_bands_is_called_hatching_or_a_grid(self):
        text = self.refuse(PlanTraceError("Wall band limit exceeded."), [page_with(1, dark=900)])
        self.assertIn("Page 1 reads as more than 6,000 wall-like bands, which no floor plan has", text)
        self.assertIn("hatching, a grid or a pattern of parallel lines", text)
        self.assertNotIn("drawing shapes", text)
        self.assertNotIn("stroked-line shapes", text)

    def test_the_sheet_named_is_the_one_that_was_too_detailed_and_the_others_are_counted(self):
        pages = [page_with(1, dark=10), dict(page_with(2, dark=10), paths=[{"commands": [["M", 0, 0], ["L", 1, 1]], "stroke": True}] * 70000), dict(page_with(3, dark=10), paths=[{"commands": [["M", 0, 0], ["L", 1, 1]], "stroke": True}] * 65000)]
        text = self.refuse(PlanTraceError("Line limit exceeded."), pages, scales=(2, 3))
        self.assertIn("Page 2 is too detailed", text)
        self.assertIn("70,000 drawing shapes", text)
        self.assertIn("1 other sheet that was checked was too detailed too", text)

    def test_a_refusal_that_is_not_a_limit_is_left_in_its_own_words(self):
        text = self.refuse(PlanTraceError("Roof pitch note is invalid."), [page_with(1, dark=10)])
        self.assertIn("Roof pitch note is invalid", text)
        self.assertNotIn("too detailed", text)


class SheetChoiceTests(unittest.TestCase):
    """Which sheet of a set is the plan: a sheet that reads as hundreds of 'walls' in paired lines (roof sheeting, hatching) must not beat a floor plan, and sheets the set is too big to check are counted."""

    def scene(self, page, walls, openings, mode="poche"):
        scene = fake_scene(page, walls, openings)
        scene["summary"]["readMode"] = mode
        return scene

    def trace(self, texts, scenes, scales=(1, 2, 3), **patches):
        engine = {"document": {"sha256": DIGEST, "pages": [{"n": n, "scale": {"verified": True, "mmPerPt": 1, "value": "1:100"}} for n in scales]}}
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}), patch("xray.plan_trace_protocol._page_text", return_value=texts), \
             patch("xray.plan_trace_protocol.build_scene", side_effect=lambda extracted, page, mm, scale: scenes[page]):
            return trace_request(request(), engine_runner=lambda path: engine)

    def test_a_roof_sheet_read_as_hundreds_of_paired_line_walls_loses_to_the_floor_plan(self):
        result = self.trace({1: "demolition ground floor plan", 2: "proposed roof plan elevations", 3: "notes"},
                            {1: self.scene(1, 54, 11), 2: self.scene(2, 722, 43, "outline"), 3: self.scene(3, 2, 0)})
        self.assertEqual(result["selection"]["page"], 1)

    def test_a_plan_like_title_ranks_a_sheet_above_any_count_of_walls_on_a_sheet_without_one(self):
        result = self.trace({1: "ground floor plan", 2: "details", 3: "notes"}, {1: self.scene(1, 12, 2), 2: self.scene(2, 5000, 400), 3: self.scene(3, 40, 3)})
        self.assertEqual(result["selection"]["page"], 1)

    def test_without_a_plan_like_title_the_counts_still_decide_and_filled_walls_outweigh_paired_lines(self):
        texts = {1: "notes", 2: "notes", 3: "notes"}                # none of them reads like a plan, and none like anything else
        self.assertEqual(self.trace(texts, {1: self.scene(1, 30, 4), 2: self.scene(2, 20, 2), 3: self.scene(3, 5, 0)})["selection"]["page"], 1)
        self.assertEqual(self.trace(texts, {1: self.scene(1, 30, 0, "outline"), 2: self.scene(2, 20, 0), 3: self.scene(3, 5, 0)})["selection"]["page"], 2)

    def test_the_counts_a_sheet_scores_for_are_capped_at_what_a_floor_plan_can_hold(self):
        from xray.plan_trace_protocol import _scene_score
        self.assertEqual(_scene_score(self.scene(1, 150, 40), 0), _scene_score(self.scene(1, 9000, 9000), 0))
        self.assertGreater(_scene_score(self.scene(1, 40, 3), 252), _scene_score(self.scene(1, 9000, 9000, "outline"), -103))
        self.assertEqual(_scene_score(self.scene(1, 40, 3, "outline"), 0) * 2, _scene_score(self.scene(1, 40, 3), 0) - _scene_score(self.scene(1, 40, 3), 0) % 2)

    def test_every_sheet_with_a_scale_that_was_not_checked_is_counted_including_those_beyond_the_candidate_cap(self):
        scales = (1, 2, 3, 4, 5)
        with patch("xray.plan_trace_protocol.MAX_AUTO_CANDIDATES", 2):
            result = self.trace({n: "ground floor plan" for n in scales}, {n: self.scene(n, 10 + n, 2) for n in scales}, scales=scales)
        self.assertEqual((result["selection"]["checkedPages"], result["selection"]["notChecked"]), (2, 3))

    def test_a_page_the_person_chose_never_reports_sheets_not_checked(self):
        engine = {"document": {"sha256": DIGEST, "pages": [{"n": n, "scale": {"verified": True, "mmPerPt": 1, "value": "1:100"}} for n in (1, 2, 3)]}}
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}), patch("xray.plan_trace_protocol._page_text", return_value={1: "plan", 2: "plan", 3: "plan"}), \
             patch("xray.plan_trace_protocol.build_scene", side_effect=lambda extracted, page, mm, scale: self.scene(page, 9, 1)):
            result = trace_request(request(page=2), engine_runner=lambda path: engine)
        self.assertNotIn("notChecked", result["selection"])


class LargeSetTests(unittest.TestCase):
    """A drawing set too big to read at once is read as far as it can be: the most plan-like sheets first, the rest counted, and the person told which were not checked and why."""

    def setUp(self):
        from xray.test_plan_trace import page_with as walls_page, rect_path
        house = filled_house(212)
        self.pages = {n: dict(house, page=n) for n in (1, 2, 3, 4)}
        self.blank = walls_page([rect_path(100, 100, 130, 106)], number=5)
        self.pages[5] = self.blank
        self.engine = {"document": {"sha256": DIGEST, "pages": [{"n": n, "scale": {"verified": True, "mmPerPt": MM_PER_PT, "value": "1:100"}} for n in self.pages]}}
        self.texts = {1: "ground floor plan", 2: "first floor plan", 3: "floor plan", 4: "proposed plan", 5: "notes"}
        self.asked = []

    def extract(self, limit_pages):
        def fake(path, pages):
            self.asked.append(list(pages))
            if len(pages) > limit_pages:
                raise WireframeError("Path or segment limit exceeded.")
            return {"source": {"name": "set.pdf", "sha256": "a" * 64, "pageCount": 5}, "pages": [self.pages[n] for n in pages]}
        return fake

    def trace(self, limit_pages=99, **changes):
        with patch("xray.plan_trace_protocol.extract_pdf", side_effect=self.extract(limit_pages)), patch("xray.plan_trace_protocol._page_text", return_value=self.texts):
            return trace_request(request(**changes), engine_runner=lambda path: self.engine)

    def test_a_set_the_extractor_cannot_hold_is_read_from_its_most_plan_like_sheets(self):
        result = self.trace(limit_pages=2)
        self.assertEqual(self.asked, [[1, 2, 3, 4, 5], [1, 2]])           # best first, halved until it fits
        self.assertEqual((result["selection"]["checkedPages"], result["selection"]["notChecked"]), (2, 3))
        self.assertEqual(result["selection"]["page"], 1)

    def test_a_set_that_only_one_sheet_fits_is_halved_down_to_that_sheet(self):
        result = self.trace(limit_pages=1)
        self.assertEqual(self.asked, [[1, 2, 3, 4, 5], [1, 2], [1]])
        self.assertEqual((result["selection"]["checkedPages"], result["selection"]["notChecked"]), (1, 4))

    def test_a_set_that_fits_says_nothing_about_sheets_not_checked(self):
        result = self.trace()
        self.assertNotIn("notChecked", result["selection"])
        self.assertEqual(self.asked, [[1, 2, 3, 4, 5]])

    def test_a_chosen_page_that_is_too_heavy_is_refused_in_words_and_not_retried(self):
        with self.assertRaises(ProtocolError) as caught:
            self.trace(limit_pages=0, page=2)
        text = str(caught.exception)
        self.assertEqual(self.asked, [[2]])
        self.assertIn("Page 2 is too detailed to read as a plan", text)
        self.assertIn("more than 200,000 drawing shapes", text)
        self.assertIn("measure it in Takeoff", text)
        self.assertNotIn("WireframeError", text)
        self.assertNotIn("2D source lines", text)

    def test_the_floors_asked_for_are_all_needed_so_a_heavy_set_of_floors_is_refused_naming_them(self):
        with self.assertRaises(ProtocolError) as caught:
            self.trace(limit_pages=1, storeyPages=[1, 2])
        self.assertIn("Pages 1 and 2 are too detailed to read as plans together", str(caught.exception))
        self.assertEqual(self.asked, [[1, 2]])

    def test_a_single_best_sheet_that_is_still_too_heavy_is_refused_in_words(self):
        with self.assertRaises(ProtocolError) as caught:
            self.trace(limit_pages=0)
        self.assertEqual(self.asked[-1], [1])
        self.assertIn("Page 1 is too detailed to read as a plan", str(caught.exception))

    def test_sheets_left_when_the_time_is_up_are_counted_and_the_ones_read_are_kept(self):
        with patch("xray.plan_trace_protocol.TRACE_BUDGET_SECONDS", 0.0):
            result = self.trace()
        self.assertEqual((result["selection"]["checkedPages"], result["selection"]["notChecked"]), (1, 4))
        self.assertEqual(result["scene"]["summary"]["wallRuns"], 8)

    def test_the_time_budget_never_applies_to_floors_the_person_asked_for(self):
        with patch("xray.plan_trace_protocol.TRACE_BUDGET_SECONDS", 0.0):
            result = self.trace(storeyPages=[1, 2])
        self.assertEqual(result["selection"]["mode"], "stacked")
        self.assertNotIn("notChecked", result["selection"])

    def test_a_pdf_with_more_pages_than_the_limit_says_what_to_do(self):
        with patch("xray.plan_trace_protocol.MAX_PAGES", 3), patch("xray.plan_trace_protocol.extract_pdf", side_effect=self.extract(99)):
            with patch("pypdfium2.PdfDocument") as document:
                document.return_value.__enter__.return_value = [None] * 4
                with self.assertRaises(ProtocolError) as caught:
                    from xray.plan_trace_protocol import _page_text
                    _page_text(Path("x.pdf"))
        self.assertIn("more than 3 pages", str(caught.exception))
        self.assertIn("plan sheets", str(caught.exception))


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
        self.assertEqual(result["selection"], {"mode": "automatic", "page": 2, "checkedPages": 3, "traceablePages": 3, "failedPages": 0, "sheets": 3, "withoutScale": 0,
                                               "planSheets": [{"page": 2, "wallRuns": 20}]})
        self.assertEqual(result["scene"]["source"]["name"], "test-plan.pdf")

    def test_the_sheets_that_were_not_read_for_want_of_a_scale_are_counted(self):
        engine = {"document": {"sha256": DIGEST, "pages": [
            {"n": 1, "scale": {"verified": False, "mmPerPt": 1}},
            {"n": 2, "scale": {"verified": True, "mmPerPt": 1, "value": "1:50"}},
            {"n": 3, "scale": {"verified": False, "mmPerPt": 1}},
            {"n": 4, "scale": {"verified": True, "mmPerPt": 1, "value": "1:50"}},
            {"n": 5},
        ]}}
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}),              patch("xray.plan_trace_protocol._page_text", return_value={2: "ground floor plan", 4: "elevation"}),              patch("xray.plan_trace_protocol.build_scene", side_effect=lambda extracted, page, mm, scale: fake_scene(page, 20, 8)):
            selection = trace_request(request(), engine_runner=lambda path: engine)["selection"]
        self.assertEqual((selection["sheets"], selection["checkedPages"], selection["withoutScale"]), (5, 2, 3))
        # a scale the person locked in Takeoff makes a sheet readable, so it is no longer counted as unread
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}),              patch("xray.plan_trace_protocol._page_text", return_value={2: "ground floor plan", 3: "plan", 4: "elevation"}),              patch("xray.plan_trace_protocol.build_scene", side_effect=lambda extracted, page, mm, scale: fake_scene(page, 20, 8)):
            locked = trace_request(request(scales=[{"page": 3, "mmPerPt": 1.0, "value": "1:50"}]), engine_runner=lambda path: engine)["selection"]
        self.assertEqual((locked["sheets"], locked["checkedPages"], locked["withoutScale"]), (5, 3, 2))

    def test_a_sheet_read_after_being_turned_is_not_offered_as_a_floor(self):
        # sheet 2 reads, but only after being turned back to square: its frame is its own, so it cannot be lined up with another floor
        def scene(extracted, page, mm, scale):
            made = fake_scene(page, 20, 8)
            if page == 2:
                made["summary"]["tiltDeg"] = 30.0
            return made
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}),              patch("xray.plan_trace_protocol._page_text", return_value={1: "ground floor plan", 2: "first floor plan", 3: "elevation"}),              patch("xray.plan_trace_protocol.build_scene", side_effect=scene):
            result = trace_request(request(), engine_runner=lambda path: self.engine)
        self.assertEqual([sheet["page"] for sheet in result["selection"]["planSheets"]], [1])      # sheet 3 reads walls but is an elevation, sheet 2 is tilted

    def test_only_sheets_whose_text_reads_like_a_plan_are_offered_as_floors(self):
        with patch("xray.plan_trace_protocol.extract_pdf", return_value={"pages": []}),              patch("xray.plan_trace_protocol._page_text", return_value={1: "ground floor plan", 2: "first floor plan", 3: "front elevation", }),              patch("xray.plan_trace_protocol.build_scene", side_effect=lambda extracted, page, mm, scale: fake_scene(page, 20, 8)):
            result = trace_request(request(), engine_runner=lambda path: self.engine)
        self.assertEqual([sheet["page"] for sheet in result["selection"]["planSheets"]], [1, 2])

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


class StrokedWallRequestTests(unittest.TestCase):
    """Single-line walls: the engine asks for a thickness, offers the drawn line weight as a suggestion only, and uses nothing the person did not supply."""

    ENGINE = {"document": {"sha256": DIGEST, "pages": [{"n": 1, "scale": {"verified": True, "mmPerPt": MM_PER_PT, "value": "1:100"}}]}}

    def trace(self, extracted, **changes):
        with patch("xray.plan_trace_protocol.extract_pdf", return_value=extracted), \
             patch("xray.plan_trace_protocol._page_text", return_value={1: "ground floor plan"}), \
             patch("xray.plan_trace_protocol._roof_spec", return_value=None):
            return trace_request(request(**changes), engine_runner=lambda path: self.ENGINE)

    def test_the_thickness_is_a_number_the_reader_can_use(self):
        self.assertEqual(_decode_request(request(wallThicknessMm=212))[5], 212.0)
        self.assertEqual(_decode_request(request(wallThicknessMm=60.0))[5], 60.0)
        self.assertEqual(_decode_request(request(wallThicknessMm=400))[5], 400.0)
        self.assertIsNone(_decode_request(request())[5])
        for bad in (0, 59.9, 400.1, -1, True, "212", [212], float("nan")):
            with self.assertRaisesRegex(ProtocolError, "wall thickness"):
                _decode_request(request(wallThicknessMm=bad))

    def test_single_lines_without_a_thickness_ask_for_one_and_never_guess(self):
        extracted = extracted_for(stroked_page(centrelines(), 6.0))
        with self.assertRaises(NeedsWallThicknessError) as caught:
            self.trace(extracted)
        error = caught.exception
        self.assertEqual(error.code, "needs-wall-thickness")
        self.assertEqual(error.stroked_lines, 8)
        self.assertEqual(error.suggested_mm, 212, "6 pt at 1:100 is 211.7 mm: offered as a suggestion for the person to confirm")
        self.assertIn("single lines", str(error))
        self.assertIn("none was guessed", str(error))

    def test_a_hairline_or_a_very_thick_line_is_not_offered_as_a_wall_thickness(self):
        for width in (0.25, 0.5, 12.0):
            with self.assertRaises(NeedsWallThicknessError) as caught:
                self.trace(extracted_for(stroked_page(centrelines(), width)))
            self.assertIsNone(caught.exception.suggested_mm, width)
            self.assertEqual(caught.exception.stroked_lines, 8)

    def test_with_a_thickness_the_single_lines_become_a_model_that_says_so(self):
        for width in (0.5, 6.0):
            result = self.trace(extracted_for(stroked_page(centrelines(), width)), wallThicknessMm=212)
            summary = result["scene"]["summary"]
            self.assertEqual((summary["wallRuns"], summary["openings"], summary["readMode"]), (8, 3, "stroke"))
            self.assertEqual(result["selection"]["page"], 1)

    def test_a_thickness_the_reader_cannot_use_is_refused_before_any_tracing(self):
        with self.assertRaisesRegex(ProtocolError, "wall thickness"):
            self.trace(extracted_for(stroked_page(centrelines(), 6.0)), wallThicknessMm=30)

    def test_too_few_lines_are_not_a_plan_and_keep_the_ordinary_refusal(self):
        extracted = extracted_for(stroked_page(centrelines()[:3], 6.0))
        with self.assertRaises(ProtocolError) as caught:
            self.trace(extracted)
        self.assertNotIsInstance(caught.exception, NeedsWallThicknessError)
        self.assertIn("no walls were found", str(caught.exception))

    def test_a_sheet_that_has_no_long_lines_stays_refused_even_with_a_thickness(self):
        with self.assertRaises(ProtocolError) as caught:
            self.trace(extracted_for(stroked_page([[["M", 10, 10], ["L", 20, 10]]] * 6, 6.0)), wallThicknessMm=212)
        self.assertNotIsInstance(caught.exception, NeedsWallThicknessError)

    def test_the_command_line_marks_the_thickness_request_with_a_code_and_its_figures(self):
        import io, json, sys
        from unittest.mock import MagicMock
        stdin = MagicMock()
        stdin.buffer.read.return_value = b"{}"
        out = io.StringIO()
        error = NeedsWallThicknessError("This sheet draws its walls as single lines.", stroked_lines=8, suggested_mm=212)
        with patch.object(sys, "stdin", stdin), patch.object(sys, "stdout", out), patch("xray.plan_trace_protocol.trace_request", side_effect=error):
            code = main()
        payload = json.loads(out.getvalue())
        self.assertEqual(code, 1)
        self.assertEqual((payload["code"], payload["strokedLines"], payload["suggestedThicknessMm"]), ("needs-wall-thickness", 8, 212))


def angled_page(angles_deg, per_angle=6):
    """A page of long straight lines at the given angles (degrees), `per_angle` of each, plus a few curves."""
    import math
    paths = []
    for angle in angles_deg:
        for index in range(per_angle):
            x, y = 100 + 90 * index, 100 + 40 * index
            paths.append({"fill": False, "stroke": True, "fillColor": None,
                          "commands": [["M", x, y], ["L", x + 200 * math.cos(math.radians(angle)), y + 200 * math.sin(math.radians(angle))]]})
    paths.append({"fill": False, "stroke": True, "fillColor": None, "commands": [["M", 10, 10], ["C", 20, 10, 30, 20, 30, 30]]})
    return {"page": 1, "widthPt": 1191.0, "heightPt": 842.0, "paths": paths, "omissions": {"image": 0}}


class StackedFloorsTests(unittest.TestCase):
    """The person says which sheets are floors; the protocol reads each on its own and stacks them. Nothing is stacked without that."""

    def setUp(self):
        from xray.test_plan_trace import page_with, rect_path
        ground = filled_house(212)
        first = page_with([rect_path(x, y, x + w, y + h) for x, y, w, h in [(260, 200, 300, 6), (260, 500, 300, 6), (260, 200, 6, 300), (554, 200, 6, 306)]], number=2,
                          paint=[{"fill": True, "fillColor": [0, 0, 0, 255]}] * 4)
        self.blank = page_with([rect_path(100, 100, 130, 106)], number=3)
        self.extracted = {"source": {"name": "set.pdf", "sha256": "a" * 64, "pageCount": 3}, "pages": [ground, first, self.blank]}
        self.engine = {"document": {"sha256": DIGEST, "pages": [{"n": n, "scale": {"verified": True, "mmPerPt": MM_PER_PT, "value": "1:100"}} for n in (1, 2, 3)]}}

    def trace(self, **changes):
        with patch("xray.plan_trace_protocol.extract_pdf", return_value=self.extracted),              patch("xray.plan_trace_protocol._page_text", return_value={1: "ground floor plan", 2: "first floor plan", 3: "notes"}):
            return trace_request(request(**changes), engine_runner=lambda path: self.engine)

    def test_two_pages_in_floor_order_are_stacked_and_the_selection_says_so(self):
        result = self.trace(storeyPages=[1, 2])
        self.assertEqual(result["selection"]["mode"], "stacked")
        self.assertEqual((result["selection"]["page"], result["selection"]["storeyPages"]), (1, [1, 2]))
        self.assertEqual([storey["label"] for storey in result["scene"]["storeys"]], ["Ground floor", "First floor"])
        self.assertEqual(result["scene"]["summary"]["floors"], 2)

    def test_a_page_with_no_scale_or_no_walls_is_named_and_nothing_is_stacked(self):
        self.engine["document"]["pages"][1] = {"n": 2, "scale": {"verified": False, "mmPerPt": 1}}
        with self.assertRaises(NeedsScaleError) as caught:
            self.trace(storeyPages=[1, 2])
        self.assertIn("Page 2", str(caught.exception))
        self.engine["document"]["pages"][1] = {"n": 2, "scale": {"verified": True, "mmPerPt": MM_PER_PT, "value": "1:100"}}
        with self.assertRaisesRegex(ProtocolError, "Page 3 reads only 1 wall, too few for a floor plan"):
            self.trace(storeyPages=[1, 3])

    def test_the_floor_list_must_be_two_to_four_different_pages(self):
        for bad in ([1], [1, 1], [1, 2, 3, 4, 5], [1, "2"], [0, 1], "12", {"1": 2}):
            with self.assertRaises(ProtocolError, msg=str(bad)):
                self.trace(storeyPages=bad)


class AngledWallsRequestTests(unittest.TestCase):
    """A block drawn at another angle than the plan's own is added to the page that was chosen, and to each floor that is stacked; pages that were only candidates are not changed."""

    def setUp(self):
        from xray.test_plan_trace import house_with_wing, page_with, rect_path, wing_paths
        ground = house_with_wing(30)
        first = page_with([rect_path(x, y, x + w, y + h) for x, y, w, h in [(260, 200, 300, 6), (260, 500, 300, 6), (260, 200, 6, 300), (554, 200, 6, 306)]] + wing_paths(30), number=2,
                          paint=[{"fill": True, "fillColor": [0, 0, 0, 255]}] * 8)
        self.extracted = {"source": {"name": "set.pdf", "sha256": "a" * 64, "pageCount": 2}, "pages": [ground, first]}
        self.engine = {"document": {"sha256": DIGEST, "pages": [{"n": n, "scale": {"verified": True, "mmPerPt": MM_PER_PT, "value": "1:100"}} for n in (1, 2)]}}

    def trace(self, **changes):
        with patch("xray.plan_trace_protocol.extract_pdf", return_value=self.extracted), patch("xray.plan_trace_protocol._page_text", return_value={1: "ground floor plan", 2: "first floor plan"}):
            return trace_request(request(**changes), engine_runner=lambda path: self.engine)

    def test_the_chosen_page_gets_the_walls_of_the_block_and_says_so(self):
        result = self.trace(page=1)
        summary = result["scene"]["summary"]
        self.assertEqual((summary["wallRuns"], summary["angledWalls"], len(summary["angles"])), (12, 4, 1))
        self.assertEqual(sum(1 for obj in result["scene"]["objects"] if "angleDeg" in obj), 4)
        self.assertEqual(result["selection"]["page"], 1)

    def test_each_stacked_floor_keeps_its_angled_walls_under_its_own_ids(self):
        result = self.trace(storeyPages=[1, 2])
        summary = result["scene"]["summary"]
        self.assertEqual((summary["floors"], summary["angledWalls"]), (2, 8))
        ids = [obj["id"] for obj in result["scene"]["objects"] if "angleDeg" in obj]
        self.assertEqual(sorted({id.split("-")[0] + "-" + id.split("-")[1] for id in ids}), ["floor1-angled1", "floor2-angled1"])
        self.assertTrue(all(obj["storey"] == ("floor1" if obj["id"].startswith("floor1") else "floor2") for obj in result["scene"]["objects"] if "angleDeg" in obj))

    def test_a_page_that_was_only_a_candidate_is_left_as_it_was(self):
        from xray.plan_trace import with_angled_walls as real
        pages = []

        def recording(extracted, page, mm_per_pt, scene, options):
            pages.append(page)
            return real(extracted, page, mm_per_pt, scene, options)

        with patch("xray.plan_trace_protocol.with_angled_walls", side_effect=recording), \
             patch("xray.plan_trace_protocol.extract_pdf", return_value=self.extracted), patch("xray.plan_trace_protocol._page_text", return_value={1: "ground floor plan", 2: "notes"}):
            result = trace_request(request(), engine_runner=lambda path: self.engine)
        self.assertEqual(result["selection"]["checkedPages"], 2)           # both pages were read as candidates
        self.assertEqual(pages, [result["selection"]["page"]])            # only the one that was chosen was looked at for angled walls

    def test_a_block_that_cannot_be_read_never_stops_the_model(self):
        with patch("xray.plan_trace_protocol.with_angled_walls", side_effect=PlanTraceError("Line limit exceeded.")):
            result = self.trace(page=1)
        self.assertEqual(result["scene"]["summary"]["wallRuns"], 8)
        self.assertNotIn("angledWalls", result["scene"]["summary"])


class SiteSheetRefusalTests(unittest.TestCase):
    """A sheet whose long lines run at several different angles (a site plan, a building with wings) is refused in words that say so, and what to do."""

    def test_lines_at_several_angles_are_called_a_site_or_survey_plan_with_next_steps(self):
        message = describe_no_walls({"pages": [angled_page([0, 37, 52, 128, 90])]}, [1], "1:250")
        self.assertIn("run at angles that are neither square to the page nor all tilted the same way", message)
        self.assertIn("and it has 1 curved segment:", message)
        self.assertIn("site or survey plan", message)
        self.assertIn("The 2D source lines show everything on the sheet", message)
        self.assertIn("measured on it in Takeoff", message)
        self.assertIn("A 1:250 scale was read, but no walls were found.", message)          # the usual explanation is still there

    def test_a_square_sheet_and_a_sheet_with_one_tilt_do_not_get_the_sentence(self):
        for angles in ([0, 90], [30, 120]):                                                  # square lines; every line at one tilt
            self.assertNotIn("neither square to the page", describe_no_walls({"pages": [angled_page(angles)]}, [1], "1:100"))

    def test_a_few_long_lines_are_not_enough_to_say_anything_about_angles(self):
        self.assertNotIn("neither square to the page", describe_no_walls({"pages": [angled_page([37, 52], per_angle=2)]}, [1], "1:100"))


class TiltedSheetTests(unittest.TestCase):
    """A sheet drawn tilted on the page reads no walls as drawn; the protocol turns it back to square, and only then, and still asks for a thickness for single lines."""

    def test_a_tilted_sheet_is_turned_back_and_read_and_a_square_one_is_left_alone(self):
        scene = _scene_for_page(extracted_for(tilted(filled_house(212), 30.0)), 1, MM_PER_PT, None, {})
        self.assertAlmostEqual(scene["summary"]["tiltDeg"], 30.0, delta=0.3)
        self.assertEqual(scene["summary"]["wallRuns"], 8)
        square = _scene_for_page(extracted_for(filled_house(212)), 1, MM_PER_PT, None, {})
        self.assertNotIn("tiltDeg", square["summary"])

    def test_a_sheet_with_no_walls_and_no_tilt_keeps_its_refusal(self):
        aimless = {"page": 1, "widthPt": 1191.0, "heightPt": 842.0, "paths": [{"commands": [["M", 100 + 37 * i % 900, 90 + 53 * i % 600], ["L", 130 + 71 * i % 900, 200 + 29 * i % 600]]} for i in range(60)]}
        with self.assertRaisesRegex(PlanTraceError, "No wall bands found"):
            _scene_for_page(extracted_for(aimless), 1, MM_PER_PT, None, {})

    def test_tilted_single_lines_are_counted_for_the_thickness_question_and_read_with_the_answer(self):
        extracted = extracted_for(tilted(stroked_page(centrelines()), 20.0))
        self.assertIsNone(_single_line_walls(extracted, [1], {1: {"mmPerPt": MM_PER_PT}}))
        ask = _single_line_walls(_with_tilted_pages_straightened(extracted, [1]), [1], {1: {"mmPerPt": MM_PER_PT}})
        self.assertEqual(ask["lines"], 8)
        scene = _scene_for_page(extracted, 1, MM_PER_PT, 212.0, {})
        self.assertEqual((scene["summary"]["readMode"], scene["summary"]["wallRuns"]), ("stroke", 8))


    def test_hatching_that_shares_one_tilt_is_not_offered_as_walls(self):
        hatch = {"page": 1, "widthPt": 1191.0, "heightPt": 842.0, "paths": [{"fill": False, "stroke": True, "strokeWidth": 0.5, "commands": [["M", 100 + 4 * i, 100], ["L", 400 + 4 * i, 400]]} for i in range(200)]}
        extracted = extracted_for(hatch)
        self.assertIs(_with_tilted_pages_straightened(extracted, [1])["pages"][0], hatch)
        self.assertIsNone(_single_line_walls(_with_tilted_pages_straightened(extracted, [1]), [1], {1: {"mmPerPt": MM_PER_PT}}))

if __name__ == "__main__":
    unittest.main()
