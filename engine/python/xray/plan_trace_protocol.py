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
import os
import re
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

from xray.plan_trace import PlanTraceError, build_scene
from xray.source_wireframe import MAX_BYTES, MAX_PAGES, extract_pdf

MAX_REQUEST_BYTES = 42 * 1024 * 1024
MAX_AUTO_CANDIDATES = 20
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


def _decode_request(raw: object) -> tuple[bytes, str, str, int | None]:
    if not isinstance(raw, dict) or set(raw) - {"pdfBase64", "sha256", "name", "page"}:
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
        raise ProtocolError("Choose a supported source page (1–100).")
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
    return content, digest, safe_name, page


def _page_text(pdf_path: Path) -> dict[int, str]:
    import pypdfium2 as pdfium

    result: dict[int, str] = {}
    with pdfium.PdfDocument(str(pdf_path)) as document:
        if not 0 < len(document) <= MAX_PAGES:
            raise ProtocolError("PDF page limit exceeded.")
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


def _scene_score(scene: dict, title_score: int) -> int:
    summary = scene["summary"]
    return (int(summary["wallRuns"]) * 3 + int(summary["openings"]) * 5
            + int(summary.get("ruleConfirmedWindows", 0)) * 3 + title_score)


def trace_request(raw: object, *, engine_runner=None) -> dict:
    """Run the deterministic calibration and select or discover a plan sheet."""
    content, digest, name, requested_page = _decode_request(raw)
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
        if requested_page is not None:
            if requested_page not in scales:
                raise ProtocolError(f"Page {requested_page} has no verified drawing scale; the 3D model was not guessed.")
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
                raise ProtocolError("No page has a verified drawing scale, so a measured 3D plan cannot be produced yet.")
            mode = "automatic"

        with redirect_stdout(sys.stderr):
            extracted = extract_pdf(str(pdf_path), candidates)
            scenes: list[tuple[int, int, dict]] = []
            failures = 0
            for page in candidates:
                scale = scales.get(page)
                if not scale:
                    failures += 1
                    continue
                try:
                    scene = build_scene(extracted, page, float(scale["mmPerPt"]), scale=scale)
                    scene["source"]["name"] = name
                    scenes.append((_scene_score(scene, _text_score(texts.get(page, ""))), page, scene))
                except (PlanTraceError, KeyError, TypeError, ValueError):
                    failures += 1
        if not scenes:
            raise ProtocolError("No calibrated plan sheet produced traceable wall geometry. The 2D source drawing remains available.")
        _, selected_page, scene = max(scenes, key=lambda result: (result[0], -result[1]))
        return {
            "schema": "xray.plan-trace-result/v1",
            "selection": {
                "mode": mode,
                "page": selected_page,
                "checkedPages": len(candidates),
                "traceablePages": len(scenes),
                "failedPages": failures,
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
    except (ProtocolError, PlanTraceError, json.JSONDecodeError) as error:
        sys.stdout.write(json.dumps({"error": str(error)[:1000]}, separators=(",", ":")))
        return 1
    except Exception as error:  # fail closed; details stay out of the response
        sys.stdout.write(json.dumps({"error": f"Plan tracing failed ({type(error).__name__}); no model was generated."}, separators=(",", ":")))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
