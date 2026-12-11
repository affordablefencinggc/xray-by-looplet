"""Bounded stdin/stdout bridge for automatic source-linked PDF plan tracing.

This adapter accepts document bytes, never a caller-selected filesystem path.
It uses the deterministic X-Ray page calibration and the existing plan tracer;
the resulting scene is presentation geometry and is not fed into takeoff.
"""
from __future__ import annotations

import base64
import binascii
from contextlib import redirect_stdout
import hashlib
import json
import math
import os
import re
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

from xray.opening_tags import extract_schedule_marks_from_pages, extract_schedule_totals_from_pages, read_wall_schedule
from xray.plan_trace import (FILL_LUMINANCE_MAX, MAX_SHAPES, MAX_WALLS, WALL_MAX_MM, WALL_MIN_MM, MIN_TILTED_WALL_RUNS, PlanTraceError, accept_straightened, angle_profile, build_scene,
                             build_scene_with_stroked_walls, stack_scenes, straighten_page, straightened_extraction, stroked_wall_runs, tilt_evidence, with_angled_walls)
from xray.source_wireframe import MAX_BYTES, MAX_PAGES, MAX_PATHS, MAX_SEGMENTS, WireframeError, extract_pdf

MAX_REQUEST_BYTES = 42 * 1024 * 1024
MAX_AUTO_CANDIDATES = 20
# A drawing set is checked sheet by sheet, the most plan-like first; once this many seconds have gone, the sheets not yet checked are left and counted (the server gives up at 120).
TRACE_BUDGET_SECONDS = 70.0
# A plan has at least four walls; fewer long straight lines than this are not offered as single-line walls.
MIN_STROKED_WALL_LINES = 4
MAX_TILTED_SINGLE_LINES = 150
# A sheet whose long lines are mostly off square, with no one tilt, is explained as a site plan or a building with wings at several angles.
MIN_SEVERAL_ANGLE_LINES = 10
SEVERAL_ANGLE_SHARE = 0.4
_PLAN_TERMS = (
    ("ground floor plan", 100), ("first floor plan", 100),
    ("upper floor plan", 95), ("floor plan", 90),
    ("proposed plan", 70), ("architectural plan", 60),
    ("ground floor", 50), ("first floor", 50), ("upper floor", 45),
    ("plan", 12),
)
_NON_PLAN_TERMS = (
    ("elevation", 80), ("section", 80), ("schedule", 55),
    ("details", 45), ("roof plan", 35), ("site plan", 30),
)


class ProtocolError(ValueError):
    """Invalid or unsupported request; no scene was produced."""


class NeedsScaleError(ProtocolError):
    """No page has a scale the engine verified or the person locked. Expected for a drawing nobody has scaled yet, not a fault."""

    code = "needs-scale"


class NeedsWallThicknessError(ProtocolError):
    """The sheet draws its walls as single lines, which carry no thickness. Expected for such a drawing, not a fault: the person is asked how thick the walls are."""

    code = "needs-wall-thickness"

    def __init__(self, message: str, *, stroked_lines: int, suggested_mm: int | None):
        super().__init__(message)
        self.stroked_lines = stroked_lines
        self.suggested_mm = suggested_mm


@contextmanager
def _workspace():
    """Use a server-owned temp folder when provided, otherwise clean our own."""
    parent = os.environ.get("XRAY_PLAN_TRACE_TMPDIR")
    if parent:
        root = Path(parent).resolve()
        if not root.is_dir() or not root.name.startswith("xray-plan-trace-"):
            raise ProtocolError("Temporary trace workspace is unavailable.")
        yield root
    else:
        with tempfile.TemporaryDirectory(prefix="xray-plan-trace-") as temp_dir:
            yield Path(temp_dir)


def _locked_scales(raw: object) -> dict[int, dict[str, object]]:
    """Scales the person locked in Takeoff, sent with the request. Nothing else is trusted from this field."""
    if raw is None:
        return {}
    if not isinstance(raw, list) or len(raw) > MAX_PAGES:
        raise ProtocolError("Invalid locked scale list.")
    scales: dict[int, dict[str, object]] = {}
    for item in raw:
        if not isinstance(item, dict) or set(item) - {"page", "mmPerPt", "value"}:
            raise ProtocolError("Invalid locked scale.")
        page, mm_per_pt, value = item.get("page"), item.get("mmPerPt"), item.get("value")
        if type(page) is not int or not 1 <= page <= MAX_PAGES:
            raise ProtocolError("A locked scale names an unsupported page.")
        if type(mm_per_pt) not in (int, float) or not 0.01 <= float(mm_per_pt) <= 5000 or float(mm_per_pt) != float(mm_per_pt):
            raise ProtocolError(f"The locked scale for page {page} is not a usable size.")
        if value is not None and (not isinstance(value, str) or len(value) > 80):
            raise ProtocolError("A locked scale label is invalid.")
        if page in scales:
            raise ProtocolError(f"Page {page} has more than one locked scale.")
        scales[page] = {
            "mmPerPt": float(mm_per_pt),
            "value": (value or "locked in Takeoff").strip() or "locked in Takeoff",
            "verified": True,
            "source": "takeoff-locked",
        }
    return scales


def _wall_thickness(raw: object) -> float | None:
    """The wall thickness the person supplied for walls drawn as single lines, or None. Nothing about it is guessed or defaulted."""
    if raw is None:
        return None
    if type(raw) not in (int, float) or not math.isfinite(raw) or not WALL_MIN_MM <= float(raw) <= WALL_MAX_MM:
        raise ProtocolError(f"A wall thickness must be a number between {WALL_MIN_MM:g} and {WALL_MAX_MM:g} mm.")
    return float(raw)


MAX_STOREYS = 4
# A sheet is offered as a possible floor only if its own text reads like a plan (a floor plan, a proposed plan): sheets of a drawing set that merely contain walls, such as
# elevations, sections, schedules or site and roof plans, are not.
MIN_FLOOR_TEXT_SCORE = 45


def _storey_pages(raw: object) -> list[int] | None:
    """The pages the person said are floors, ground first: two to four different pages. Nothing is stacked without this field."""
    if raw is None:
        return None
    if (not isinstance(raw, list) or not 2 <= len(raw) <= MAX_STOREYS or len(set(map(str, raw))) != len(raw)
            or any(type(page) is not int or not 1 <= page <= MAX_PAGES for page in raw)):
        raise ProtocolError(f"Choose two to {MAX_STOREYS} different pages (1-{MAX_PAGES}) for the floors, ground floor first.")
    return list(raw)


def _decode_request(raw: object) -> tuple[bytes, str, str, int | None, dict[int, dict[str, object]], float | None]:
    if not isinstance(raw, dict) or set(raw) - {"pdfBase64", "sha256", "name", "page", "scales", "wallThicknessMm", "storeyPages"}:
        raise ProtocolError("Invalid plan trace request.")
    encoded, digest, name, page = raw.get("pdfBase64"), raw.get("sha256"), raw.get("name"), raw.get("page")
    if not isinstance(encoded, str) or not 4 <= len(encoded) <= ((MAX_BYTES + 2) // 3) * 4:
        raise ProtocolError("PDF data is missing or exceeds the 30 MB limit.")
    if not re.fullmatch(r"[A-Za-z0-9+/]*={0,2}", encoded):
        raise ProtocolError("PDF data is not valid base64.")
    if not isinstance(digest, str) or not re.fullmatch(r"[a-f0-9]{64}", digest):
        raise ProtocolError("Source identity is invalid.")
    if not isinstance(name, str) or not name.strip() or len(name) > 300:
        raise ProtocolError("Source name is invalid.")
    if page is not None and (type(page) is not int or not 1 <= page <= MAX_PAGES):
        raise ProtocolError(f"Choose a supported source page (1–{MAX_PAGES}).")
    try:
        content = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as error:
        raise ProtocolError("PDF data is not valid base64.") from error
    if not 0 < len(content) <= MAX_BYTES or not content.startswith(b"%PDF-"):
        raise ProtocolError("Unsupported PDF data; no model was generated.")
    if hashlib.sha256(content).hexdigest() != digest:
        raise ProtocolError("PDF bytes do not match the active source identity.")
    safe_name = Path(name.replace("\\", "/")).name
    safe_name = re.sub(r"[^\w.() -]", "_", safe_name, flags=re.UNICODE).strip(" .")[:240] or "source.pdf"
    return content, digest, safe_name, page, _locked_scales(raw.get("scales")), _wall_thickness(raw.get("wallThicknessMm"))


def _page_text(pdf_path: Path) -> dict[int, str]:
    import pypdfium2 as pdfium

    result: dict[int, str] = {}
    with pdfium.PdfDocument(str(pdf_path)) as document:
        if not 0 < len(document) <= MAX_PAGES:
            raise ProtocolError(f"This PDF has more than {MAX_PAGES} pages, more than the plan trace reads. Save just the plan sheets as a PDF of their own (a few pages) and open that one.")
        for index in range(len(document)):
            page = document[index]
            text_page = None
            try:
                text_page = page.get_textpage()
                result[index + 1] = text_page.get_text_range()[:200_000].casefold()
            finally:
                if text_page is not None:
                    text_page.close()
                page.close()
    return result


def _page_size(pdf_path: Path, page_number: int) -> tuple[float, float]:
    """Return a source page's point dimensions for a cross-sheet evidence link."""
    import pypdfium2 as pdfium

    with pdfium.PdfDocument(str(pdf_path)) as document:
        if not 1 <= page_number <= len(document):
            raise ProtocolError('Roof note source page is unavailable.')
        page = document[page_number - 1]
        try:
            width, height = page.get_size()
            return float(width), float(height)
        finally:
            page.close()


def _roof_spec(texts: dict[int, str], pdf_path: Path) -> dict | None:
    """Read explicit roof pitch/form notes; otherwise leave the pitch inferred."""
    notes = []
    forms = []
    degree = re.compile(
        r'\b(?:roof\s+(?:pitch|slope)|pitch|slope)\s*(?:is|of|=|:)?\s*'
        r'(\d{1,2}(?:\.\d+)?)\s*(?:[°º](?![\w])|o(?![\w])|deg(?:ree)?s?\b)')
    ratio = re.compile(
        r'\b(?:roof\s+(?:pitch|slope)|pitch|slope)\s*(?:is|of|=|:)?\s*'
        r'(\d{1,2}(?:\.\d+)?)\s*:\s*12\b')
    reverse = re.compile(
        r'\b(\d{1,2}(?:\.\d+)?)\s*(?:[°º](?![\w])|o(?=\s+(?:roof\s+)?(?:pitch|slope)\b)|deg(?:ree)?s?\b)\s*'
        r'(?:roof\s+)?(?:pitch|slope)\b')
    for page, text in sorted(texts.items()):
        if re.search(r'\bhip(?:ped)?\s+roof\b', text):
            forms.append(('hip', page, 'hip roof'))
        if re.search(r'\bgable\s+roof\b', text):
            forms.append(('gable', page, 'gable roof'))
        if re.search(r'\b(?:skillion|mono[\s-]?pitch)\s+roof\b', text):
            forms.append(('skillion', page, 'skillion roof'))
        for pattern, is_degree in ((degree, True), (ratio, False), (reverse, True)):
            for match in pattern.finditer(text):
                value = float(match.group(1))
                pitch_ratio = None if is_degree else f'{value:g}:12'
                pitch = value if is_degree else math.degrees(math.atan(value / 12.0))
                if 5.0 <= pitch <= 60.0:
                    notes.append((round(pitch, 4), page, match.group(0), pitch_ratio))
    if not notes and not forms:
        return None
    unique = sorted({note[0] for note in notes})
    spec = {'pitchEvidence': 'inferred', 'formEvidence': 'inferred'}
    source_notes = []
    if notes:
        if len(unique) == 1:
            pitch, page, text, pitch_ratio = next((note for note in notes if note[3]), notes[0])
            spec.update({'pitchDeg': pitch, 'pitchEvidence': 'dimensioned'})
            if pitch_ratio:
                spec['pitchRatio'] = pitch_ratio
            source_notes.append({'page': page, 'kind': 'pitch', 'text': text})
        else:
            unique_notes = {}
            for note in notes:
                unique_notes.setdefault(note[1], note)
            pages = sorted(unique_notes)
            spec.update({'pitchEvidence': 'ambiguous',
                         'pitchRatio': '5:12',
                         'text': 'Conflicting roof pitch notes on source sheets ' + ', '.join(map(str, pages))})
            source_notes.extend({'page': page, 'kind': 'pitch', 'text': note[2]}
                                for page, note in sorted(unique_notes.items()))
    form_types = {form[0] for form in forms}
    if len(form_types) == 1:
        form, page, text = sorted(forms, key=lambda item: item[1])[0]
        spec.update({'form': form, 'formEvidence': 'dimensioned'})
        source_notes.append({'page': page, 'kind': 'form', 'text': text})
    elif forms:
        spec.update({'form': 'hip', 'formEvidence': 'ambiguous'})
        unique_forms = {}
        for form in forms:
            unique_forms.setdefault(form[1], form)
        source_notes.extend({'page': page, 'kind': 'form', 'text': form[2]}
                            for page, form in sorted(unique_forms.items()))
        spec['text'] = (str(spec.get('text') or '') + '; conflicting roof-form notes; hip form assumed').strip('; ')
    elif spec.get('pitchEvidence') == 'dimensioned' and float(spec.get('pitchDeg', 99.0)) <= 10.0:
        # Low-pitch metal sheeting roofs (<= 10 deg, e.g. 5 deg) with no hip/gable note are monopitch skillion roofs.
        spec.update({'form': 'skillion', 'formEvidence': 'inferred'})
    for source_note in source_notes:
        source_note['pageSizePt'] = list(_page_size(pdf_path, int(source_note['page'])))
    if source_notes:
        spec['sourceNotes'] = source_notes[:20]
        spec['page'] = source_notes[0]['page']
        spec['pageSizePt'] = source_notes[0]['pageSizePt']
    return spec


def _text_score(text: str) -> int:
    score = sum(weight for term, weight in _PLAN_TERMS if term in text)
    score -= sum(weight for term, weight in _NON_PLAN_TERMS if term in text)
    return score


def _calibration_pages(engine_result: object) -> dict[int, dict[str, object]]:
    document = engine_result.get("document") if isinstance(engine_result, dict) else None
    pages = document.get("pages") if isinstance(document, dict) else None
    if not isinstance(pages, list):
        raise ProtocolError("The drawing scale check did not return page results.")
    scales: dict[int, dict[str, object]] = {}
    for item in pages:
        if not isinstance(item, dict):
            continue
        number = item.get("n")
        scale = item.get("scale")
        if type(number) is not int or not 1 <= number <= MAX_PAGES or not isinstance(scale, dict):
            continue
        try:
            mm_per_pt = float(scale.get("mmPerPt"))
        except (TypeError, ValueError):
            continue
        if scale.get("verified") is True and mm_per_pt > 0:
            scales[number] = {
                "mmPerPt": mm_per_pt,
                "value": str(scale.get("value") or "verified scale"),
                "verified": True,
                "source": "xray-engine",
            }
    return scales


# Which sheet of a set is the plan. A sheet whose text reads like a plan ranks above any sheet that does not: the counts only decide among sheets of the same kind. The counts are capped at what
# a floor plan can hold, because a roof plan or a sheet of hatching read as paired lines can come out as hundreds of 'walls' and must not win by number; walls read from paired lines, outlines or
# single lines count for half of walls read as filled bands, which a sheet of hatching does not produce.
PLAUSIBLE_WALLS = 150
PLAUSIBLE_OPENINGS = 40
PLAN_TITLE_BONUS = 1000
WEAK_READ_MODES = ("outline", "shape", "stroke")


def _scene_score(scene: dict, title_score: int) -> int:
    summary = scene["summary"]
    counts = (min(int(summary["wallRuns"]), PLAUSIBLE_WALLS) * 3 + min(int(summary["openings"]), PLAUSIBLE_OPENINGS) * 5
              + min(int(summary.get("ruleConfirmedWindows", 0)), PLAUSIBLE_OPENINGS) * 3)
    if summary.get("readMode") in WEAK_READ_MODES:
        counts //= 2
    return counts + title_score + (PLAN_TITLE_BONUS if title_score >= MIN_FLOOR_TEXT_SCORE else 0)


def _fill_luminance(colour) -> float | None:
    if not isinstance(colour, (list, tuple)) or len(colour) < 3:
        return None
    red, green, blue = (int(value) / 255.0 for value in colour[:3])
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def describe_no_walls(extracted: dict, candidates: list[int], scale_value: str | None = None) -> str:
    """Say what the checked sheet does contain when no wall shapes were read, so the person can tell why and what to do.

    Walls are read from filled bands the engine counts as dark (luminance under FILL_LUMINANCE_MAX) and from pairs of parallel lines, both 60 to 400 mm.
    Stroked lines count as single lines at any width. A scanned sheet has pictures and no vector shapes at all.
    """
    best = None
    for page in (extracted.get("pages") or []) if isinstance(extracted, dict) else []:
        if page.get("page") not in candidates:
            continue
        counts = {"stroked": 0, "dark": 0, "pale": 0}
        for path in page.get("paths") or []:
            if path.get("fill"):
                luminance = _fill_luminance(path.get("fillColor"))
                if luminance is None:
                    continue
                if luminance < FILL_LUMINANCE_MAX:
                    counts["dark"] += 1
                elif luminance < 0.9:
                    counts["pale"] += 1
                # near-white fills are the background panels behind text, not drawing content
            elif path.get("stroke"):
                counts["stroked"] += 1
        images = int((page.get("omissions") or {}).get("image", 0))
        total = sum(counts.values())
        if best is None or (total, images) > (best["total"], best["images"]):
            share, long_lines, curves = angle_profile(page)
            best = {"page": page.get("page"), "total": total, "images": images, "offSquare": share if tilt_evidence(page)[0] is None else 0.0, "longLines": long_lines, "curves": curves, **counts}
    reads = "Walls are read as filled bands 60 to 600 mm thick (dark, or tinted when a few share one tint), or as pairs of parallel lines 60 to 400 mm apart."
    if best is None or best["total"] == 0:
        what = ("This sheet looks like a scanned picture, with no drawing lines to read." if best is not None and best["images"] > 0
                else "This sheet has no drawing lines or shapes to read.")
        return f"No walls were found. {what} {reads} To go on, measure the plan in Takeoff, or draw the building in Design > Architectural workspace, which shows it in 3D."
    if best["stroked"] and not best["dark"] and not best["pale"]:
        why = "Stroked lines, even thick ones, count as single lines and are not read as walls yet."
    elif best["pale"] and not best["dark"] and not best["stroked"]:
        why = "Fills lighter than mid-grey are read as walls only when at least four wall-like bands share one tint and are not almost white; these did not."
    elif best["dark"] and not best["stroked"] and not best["pale"]:
        why = "None of the dark filled shapes is a band 60 to 600 mm thick with a wall's length, or too few of them were: thicker or thinner walls are not read yet."
    else:
        why = "None of these shapes reads as a wall; single lines, light fills and walls outside 60 to 600 mm are not read yet."
    head = f"A {scale_value} scale was read, but no walls were found." if scale_value else "A scale was read, but no walls were found."
    angles = ""
    if best["longLines"] >= MIN_SEVERAL_ANGLE_LINES and best["offSquare"] >= SEVERAL_ANGLE_SHARE:
        curves = best["curves"]
        with_curves = f", and it has {curves} curved segment{'s' if curves != 1 else ''}" if curves else ""
        angles = (f" Most of the long lines on it ({round(best['offSquare'] * 100)} percent of their length) run at angles that are neither square to the page nor all tilted the same way{with_curves}: "
                  "it looks like a site or survey plan, or a building with wings at several angles, and those are not read as a building yet. "
                  "The 2D source lines show everything on the sheet, and a boundary or a fence line can be measured on it in Takeoff.")
    ratio = f" (enter {scale_value})" if scale_value and re.fullmatch(r"1\s*:\s*\d{1,5}", scale_value.strip()) else ""
    return (f"{head} {reads} Page {best['page']} has {best['stroked']} stroked-line shapes, {best['dark']} dark filled shapes and {best['pale']} pale or tinted filled shapes. {why}{angles} "
            f"To go on, in Takeoff set the scale{ratio} and measure with Run (that prices the work but makes no 3D model), or draw the building in Design > Architectural workspace, which shows it in 3D.")


def _single_line_walls(extracted: dict, candidates: list[int], scales: dict[int, dict[str, object]]) -> dict | None:
    """When a checked sheet draws long straight single lines and no wall could be read, say so and what the drawn line weight comes to.

    The suggestion is the median drawn line weight at the sheet's scale, offered only when it is a thickness the reader can use; a hairline or a
    very heavy line gives none. It is something for the person to confirm, never a value the engine applies.
    """
    best = None
    for page in (extracted.get("pages") or []) if isinstance(extracted, dict) else []:
        scale = scales.get(page.get("page"))
        if page.get("page") not in candidates or not scale:
            continue
        mm_per_pt = float(scale["mmPerPt"])
        runs = stroked_wall_runs(page, mm_per_pt)
        if len(runs) < MIN_STROKED_WALL_LINES or (best is not None and len(runs) <= best["lines"]):
            continue
        widths = sorted(float(path["strokeWidth"]) for path in page.get("paths") or []
                        if path.get("fill") is not True and type(path.get("strokeWidth")) in (int, float) and path["strokeWidth"] > 0)
        median = widths[len(widths) // 2] if widths else None
        suggested = round(median * mm_per_pt) if median is not None else None
        best = {"page": page["page"], "lines": len(runs),
                "suggestedMm": suggested if suggested is not None and WALL_MIN_MM <= suggested <= WALL_MAX_MM else None}
    if best is None:
        return None
    best["message"] = (f"This sheet draws its walls as single lines, which carry no thickness, so none was guessed. Page {best['page']} has {best['lines']} long straight lines. "
                       "Tell X-Ray how thick the walls are and it will build the 3D model from those lines.")
    return best


def _scene_for_page(extracted: dict, page: int, mm_per_pt: float, wall_thickness_mm: float | None, options: dict) -> dict:
    """One page's scene. A sheet that reads as drawn is read exactly as before. One that reads no walls but is drawn tilted on the sheet is turned back to square and read again.

    When the person said how thick single-line walls are, that thickness is used only for a sheet that has no walls of its own.
    """
    def build(source: dict) -> dict:
        if wall_thickness_mm is None:
            return build_scene(source, page, mm_per_pt, **options)
        return build_scene_with_stroked_walls(source, page, mm_per_pt, wall_thickness_mm, **options)

    try:
        return build(extracted)
    except PlanTraceError as error:
        if not str(error).startswith("No wall bands found"):
            raise
        turned = straightened_extraction(extracted, page)
        if turned is None:
            raise
        return accept_straightened(build(turned))


def _pages_text(pages: list[int]) -> str:
    """"Page 2", "Pages 1 and 2", "Pages 1, 2 and 3"."""
    if len(pages) == 1:
        return f"Page {pages[0]}"
    return f"Pages {', '.join(str(page) for page in pages[:-1])} and {pages[-1]}"


def _extract_within_limits(pdf_path: Path, candidates: list[int], mode: str, extra_schedule_marks=None) -> tuple[dict, list[int]]:
    """The extraction of the candidate sheets, and the sheets it was made of.

    The extractor holds a bounded number of drawing shapes in all. A set of heavy sheets can be over it: when the sheets were not asked for one by one (automatic mode), the most plan-like half
    is tried, and half of that, down to one sheet; sheets the person chose (a page, or floors) are never swapped for others, so those are refused in words.
    """
    attempt = list(candidates)
    while True:
        try:
            if extra_schedule_marks:
                return extract_pdf(str(pdf_path), attempt, extra_schedule_marks=extra_schedule_marks), attempt
            return extract_pdf(str(pdf_path), attempt), attempt
        except WireframeError as error:
            if "limit" not in str(error) and "exceeded" not in str(error):
                raise
            if mode == "automatic" and len(attempt) > 1:
                attempt = attempt[:max(1, len(attempt) // 2)]
                continue
            together = " between them" if len(attempt) > 1 else ""
            subject = f"{_pages_text(attempt)} {'are' if len(attempt) > 1 else 'is'} too detailed to read as {'plans together' if len(attempt) > 1 else 'a plan'}"
            raise ProtocolError(f"{subject}: {'they hold' if len(attempt) > 1 else 'it holds'} more than {MAX_PATHS:,} drawing shapes{together} (or more than {MAX_SEGMENTS:,} line segments), which is more than the 3D trace reads. "
                                "No 3D model was made and nothing was guessed. To go on: open or print that plan sheet on its own from the CAD program with only the walls, openings and a few notes "
                                "(no hatching, furniture or terrain layers), or measure it in Takeoff (set the scale, then Run), or draw the building in Design > Architectural workspace, which shows it in 3D. "
                                "The drawing itself still opens in Drawings.") from error


def describe_too_detailed(extracted: dict, page_reasons: dict[int, str]) -> str | None:
    """The words for a sheet the trace gave up on because it holds more than the trace can sort through (any refusal that is a limit), or None when no refusal was a limit.

    Says which sheet, how many shapes it has and the most the trace reads, that nothing was guessed, and what to do; never blames the scale, which has nothing to do with it.
    """
    limited = [(page, reason.strip()) for page, reason in sorted(page_reasons.items()) if reason.strip().rstrip(".").endswith("limit exceeded")]
    if not limited:
        return None
    number, reason = limited[0]
    sheet = next((page for page in (extracted.get("pages") or []) if page.get("page") == number), None) if isinstance(extracted, dict) else None
    shapes = len(sheet.get("paths") or []) if sheet else 0
    if reason.startswith("Wall band"):
        what = (f"Page {number} reads as more than {MAX_WALLS:,} wall-like bands, which no floor plan has: hatching, a grid or a pattern of parallel lines is the usual reason.")
    else:
        count = f"it has {shapes:,} drawing shapes and the 3D trace reads at most {MAX_SHAPES:,} on one sheet" if shapes else f"the 3D trace reads at most {MAX_SHAPES:,} drawing shapes on one sheet"
        what = f"Page {number} is too detailed to read as a plan: {count}."
    more = len(limited) - 1
    others = f" {more} other sheet{'s' if more != 1 else ''} that {'was' if more == 1 else 'were'} checked {'was' if more == 1 else 'were'} too detailed too." if more else ""
    return (f"{what}{others} No 3D model was made and nothing was guessed. To go on: open or print that plan sheet on its own from the CAD program with only the walls, openings and a few notes "
            "(no hatching, furniture or terrain layers), or measure it in Takeoff (set the scale, then Run), or draw the building in Design > Architectural workspace, which shows it in 3D. "
            f"The drawing itself still opens in Drawings. ({reason})")


def _with_angled_walls(extracted: dict, page: int, scale: dict, roof_spec: dict | None, scene: dict) -> dict:
    """`scene` with the walls drawn at other angles than the plan's own added; the scene as it was when there are none or they cannot be read."""
    options = {"scale": scale} if roof_spec is None else {"scale": scale, "roof_spec": roof_spec}
    try:
        return with_angled_walls(extracted, page, float(scale["mmPerPt"]), scene, options)
    except (PlanTraceError, KeyError, TypeError, ValueError):
        return scene


def _with_tilted_pages_straightened(extracted: dict, candidates: list[int]) -> dict:
    """The extraction with each checked page that is drawn tilted on the sheet turned back to square, so single lines on it can be counted and offered as walls."""
    pages = []
    for page in extracted.get("pages") or []:
        tilt, lines = tilt_evidence(page) if page.get("page") in candidates else (None, 0)
        # Hatching shares one tilt too, in hundreds of close parallel lines; a plan drawn in single lines has far fewer, so many more is not offered as walls.
        pages.append(straighten_page(page, tilt) if tilt is not None and lines <= MAX_TILTED_SINGLE_LINES else page)
    return {**extracted, "pages": pages}


def trace_request(raw: object, *, engine_runner=None) -> dict:
    """Run the deterministic calibration and select or discover a plan sheet."""
    content, digest, name, requested_page, locked_scales, wall_thickness_mm = _decode_request(raw)
    with _workspace() as work_dir:
        pdf_path = work_dir / "source.pdf"
        pdf_path.write_bytes(content)
        if engine_runner is None:
            from xray.engine import run as engine_runner
        # The engine may report diagnostics. Keep stdout exclusively for the
        # machine-readable protocol response.
        with redirect_stdout(sys.stderr):
            engine_result = engine_runner(str(pdf_path))
        document = engine_result.get("document", {}) if isinstance(engine_result, dict) else {}
        if document.get("sha256") != digest:
            raise ProtocolError("Calibration result does not match this source PDF.")
        scales = _calibration_pages(engine_result)
        sheet_count = len(document["pages"]) if isinstance(document.get("pages"), list) else len(scales)
        # A scale the person locked in Takeoff fills any page the engine could not verify itself. The engine's own verified scale wins where it has one.
        for locked_page, locked in locked_scales.items():
            scales.setdefault(locked_page, locked)
        storey_pages = _storey_pages(raw.get("storeyPages")) if isinstance(raw, dict) else None
        if storey_pages is not None:
            for floor_page in storey_pages:
                if floor_page not in scales:
                    raise NeedsScaleError(f"Page {floor_page} has no verified drawing scale; it cannot be stacked as a floor, and the 3D model was not guessed.")
            texts = _page_text(pdf_path)
            candidates = list(storey_pages)
            mode = "stacked"
        elif requested_page is not None:
            if requested_page not in scales:
                raise NeedsScaleError(f"Page {requested_page} has no verified drawing scale; the 3D model was not guessed.")
            texts = _page_text(pdf_path)
            candidates = [requested_page]
            mode = "selected"
        else:
            texts = _page_text(pdf_path)
            candidates = sorted(
                scales,
                key=lambda page: (-_text_score(texts.get(page, "")), page),
            )[:MAX_AUTO_CANDIDATES]
            if not candidates:
                raise NeedsScaleError("No page has a verified drawing scale, so a measured 3D plan cannot be produced yet.")
            mode = "automatic"

        roof_spec = _roof_spec(texts, pdf_path)
        extra_schedule_marks = extract_schedule_marks_from_pages(texts)
        opening_schedule_totals = extract_schedule_totals_from_pages(texts)
        doc_wall_schedule = None
        for page_num, page_txt in sorted(texts.items()):
            found_ws = read_wall_schedule(page_txt, page=page_num)
            if found_ws is not None:
                doc_wall_schedule = found_ws
                break

        started = time.monotonic()
        with redirect_stdout(sys.stderr):
            extracted, candidates = _extract_within_limits(pdf_path, candidates, mode, extra_schedule_marks=extra_schedule_marks or None)
            for p_rec in extracted.get("pages") or []:
                if doc_wall_schedule is not None and "wallSchedule" not in p_rec:
                    p_rec["wallSchedule"] = doc_wall_schedule
                if opening_schedule_totals is not None and "openingSchedule" not in p_rec:
                    p_rec["openingSchedule"] = opening_schedule_totals
            scenes: list[tuple[int, int, dict]] = []
            failures = 0
            checked = 0
            reasons: list[str] = []
            page_reasons: dict[int, str] = {}
            for page in candidates:
                # Once the time is up, the sheets still to check are left (and counted), but never before one sheet has been read; floors the person asked for are all needed.
                if mode == "automatic" and scenes and time.monotonic() - started >= TRACE_BUDGET_SECONDS:
                    break
                checked += 1
                scale = scales.get(page)
                if not scale:
                    failures += 1
                    continue
                try:
                    options = {"scale": scale} if roof_spec is None else {"scale": scale, "roof_spec": roof_spec}
                    scene = _scene_for_page(extracted, page, float(scale["mmPerPt"]), wall_thickness_mm, options)
                    scene["source"]["name"] = name
                    scenes.append((_scene_score(scene, _text_score(texts.get(page, ""))), page, scene))
                except (PlanTraceError, KeyError, TypeError, ValueError) as error:
                    failures += 1
                    reasons.append(str(error))
                    page_reasons[page] = str(error)
        if storey_pages is not None:
            by_page = {page: scene for _, page, scene in scenes}
            for floor_page in storey_pages:
                if floor_page not in by_page:
                    raise ProtocolError(f"Page {floor_page} reads no walls ({page_reasons.get(floor_page, 'no scene').rstrip('.')}), so it cannot be stacked as a floor. Nothing was stacked.")
                walls = int(by_page[floor_page]["summary"]["wallRuns"])
                if walls < MIN_TILTED_WALL_RUNS:
                    raise ProtocolError(f"Page {floor_page} reads only {walls} wall{'s' if walls != 1 else ''}, too few for a floor plan, so it cannot be stacked as a floor. Nothing was stacked.")
            try:
                with redirect_stdout(sys.stderr):
                    floors = [_with_angled_walls(extracted, floor_page, scales[floor_page], roof_spec, by_page[floor_page]) for floor_page in storey_pages]
                stacked = stack_scenes(floors)
            except PlanTraceError as error:
                raise ProtocolError(str(error)) from error
            return {"schema": "xray.plan-trace-result/v1",
                    "selection": {"mode": "stacked", "page": storey_pages[0], "checkedPages": len(storey_pages), "traceablePages": len(storey_pages), "failedPages": 0,
                                  "sheets": sheet_count, "withoutScale": max(0, sheet_count - len(scales)), "storeyPages": storey_pages},
                    "scene": stacked}
        if not scenes:
            # Only the plain "no wall bands" outcome is explained as a drawing-style problem; any other refusal (a limit, a bad roof note) keeps its own reason.
            others = [reason for reason in reasons if not reason.startswith("No wall bands found")]
            if others:
                raise ProtocolError(describe_too_detailed(extracted, page_reasons)
                                    or f"No calibrated plan sheet produced traceable wall geometry ({others[0].rstrip('.')}). The 2D source drawing remains available.")
            checked = [scales.get(page) for page in candidates if scales.get(page)]
            scale_value = str(checked[0].get("value") or "") if checked else ""
            if wall_thickness_mm is None:
                ask = _single_line_walls(_with_tilted_pages_straightened(extracted, candidates), candidates, scales)
                if ask:
                    raise NeedsWallThicknessError(ask["message"], stroked_lines=ask["lines"], suggested_mm=ask["suggestedMm"])
            raise ProtocolError(describe_no_walls(extracted, candidates, scale_value or None))
        _, selected_page, scene = max(scenes, key=lambda result: (result[0], -result[1]))
        with redirect_stdout(sys.stderr):
            scene = _with_angled_walls(extracted, selected_page, scales[selected_page], roof_spec, scene)
        return {
            "schema": "xray.plan-trace-result/v1",
            "selection": {
                "mode": mode,
                "page": selected_page,
                "checkedPages": checked,
                "traceablePages": len(scenes),
                "failedPages": failures,
                # How much of the drawing this model is of: every sheet the scale check saw, and those it could not read for want of a verified or locked scale.
                "sheets": sheet_count,
                "withoutScale": max(0, sheet_count - len(scales)),
                # Sheets with a scale that were not checked: the set was too big to read at once, or the time ran out. The most plan-like sheets are checked first.
                **({"notChecked": len(scales) - checked} if mode == "automatic" and len(scales) - checked > 0 else {}),
                # The sheets that read as plans (and can be stacked as floors if the person says which are which), in page order.
                "planSheets": [{"page": page, "wallRuns": int(found["summary"]["wallRuns"])} for _, page, found in sorted(scenes, key=lambda item: item[1])
                               if int(found["summary"]["wallRuns"]) >= MIN_TILTED_WALL_RUNS and "tiltDeg" not in found["summary"]
                               and _text_score(texts.get(page, "")) >= MIN_FLOOR_TEXT_SCORE][:8],
            },
            "scene": scene,
        }


def main() -> int:
    try:
        raw = sys.stdin.buffer.read(MAX_REQUEST_BYTES + 1)
        if len(raw) > MAX_REQUEST_BYTES:
            raise ProtocolError("Plan trace request exceeds its size limit.")
        request = json.loads(raw)
        response = trace_request(request)
        sys.stdout.write(json.dumps(response, separators=(",", ":"), allow_nan=False))
        return 0
    except NeedsScaleError as error:
        sys.stdout.write(json.dumps({"error": str(error)[:1000], "code": error.code}, separators=(",", ":")))
        return 1
    except NeedsWallThicknessError as error:
        sys.stdout.write(json.dumps({"error": str(error)[:1000], "code": error.code, "strokedLines": error.stroked_lines,
                                     "suggestedThicknessMm": error.suggested_mm}, separators=(",", ":")))
        return 1
    except (ProtocolError, PlanTraceError, WireframeError, json.JSONDecodeError) as error:
        sys.stdout.write(json.dumps({"error": str(error)[:1000]}, separators=(",", ":")))
        return 1
    except Exception as error:  # fail closed; #255: no library or class name in the answer, which goes to a screen
        sys.stdout.write(json.dumps({
            "error": "This drawing could not be traced automatically, and no model was made. Measure it in Takeoff, or choose one plan sheet in Source page.",
            # Kept for the server log only; the server never returns it to a browser.
            "errorClass": type(error).__name__,
        }, separators=(",", ":")))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
