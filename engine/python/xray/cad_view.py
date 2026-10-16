"""cad_view — stdin/stdout bridge that draws a DXF as a vector PDF view.

Request  (one JSON object on stdin):
    {"dxfBase64": "<bytes>", "sha256": "<hex of the decoded bytes>"}

Response (one JSON object on stdout):
    {"schema": "xray.cad-view/v1", "sourceSha256": "...", "map": {...},
     "pdfBase64": "...", "pdfSha256": "...",
     "takeoff": {...} | null, "takeoffError": "..." | null,
     "presentationModel": {...} | null, "presentationModelError": "..." | null}
    or {"error": "<user-safe message>"}

The PDF is a *view*: it lets the studio show, measure on and cite a CAD sheet.
Quantities never come from it; they come from the native file via engine.run,
and are returned beside the view because their evidence is entity handles that
the view's map resolves to boxes on the sheet. The takeoff is optional: if the
engine cannot read quantities the sheet is still returned, with the reason.
See viewpdf.py for the scale and handle-map contract.

Same discipline as assistant_geometry: bounded input, hash-bound request and
result, no parser traceback ever reaches the caller.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import sys
import tempfile
from pathlib import Path

SCHEMA = "xray.cad-view/v1"
MAX_REQUEST = 42 * 1024 * 1024
MAX_DXF = 30 * 1024 * 1024
MAX_RESPONSE = 26 * 1024 * 1024


class CadViewError(Exception):
    """An error whose message is safe to show the user."""


def _decode(request: dict) -> tuple[bytes, str]:
    if not isinstance(request, dict) or set(request) != {"dxfBase64", "sha256"}:
        raise CadViewError("Invalid CAD view request.")
    encoded, claimed = request["dxfBase64"], request["sha256"]
    if not isinstance(encoded, str) or not isinstance(claimed, str):
        raise CadViewError("Invalid CAD view request.")
    try:
        content = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as error:
        raise CadViewError("The CAD file could not be decoded.") from error
    if not content:
        raise CadViewError("The CAD file is empty.")
    if len(content) > MAX_DXF:
        raise CadViewError("The CAD file is too large to draw.")
    digest = hashlib.sha256(content).hexdigest()
    if digest != claimed.lower():
        raise CadViewError("The CAD file does not match its recorded hash.")
    return content, digest


def _takeoff(source: Path, source_digest: str) -> tuple[dict | None, str | None, dict | None, str | None]:
    """Run the deterministic takeoff on the original DXF.

    Returns (result, None) or (None, user-safe reason). Never raises: a takeoff
    problem must not take the sheet down with it.
    """
    try:
        from xray import engine

        result = engine.run(str(source))
    except Exception:  # noqa: BLE001 - mapped to a safe message
        reason = "The engine could not read quantities from this drawing."
        return None, reason, None, "The presentation model could not be created."
    document = dict(result.get("document") or {})
    document["path"] = "source.dxf"  # never leak the temporary path
    kept = {key: result[key] for key in ("engine", "quantities", "checks", "review") if key in result}
    kept["document"] = document
    # CAD evidence is entity handles, resolved through the sheet map, not text boxes.
    kept["entities"] = []

    # The model consumes the same source symbols as the takeoff. It remains a
    # presentation artifact and never becomes an input to quantity derivation.
    presentation_model = None
    model_error = None
    try:
        from xray.presentation_model import build_presentation_model

        model_input = {**result, "document": document}
        presentation_model = build_presentation_model(model_input)
        if presentation_model["source"]["sha256"] != source_digest:
            raise ValueError("model source binding mismatch")
    except Exception:  # noqa: BLE001 - model failure must not hide the sheet or takeoff
        presentation_model = None
        model_error = "The source-linked presentation model could not be created."
    return kept, None, presentation_model, model_error


def inspect(request: dict) -> dict:
    """Draw one DXF and return the view result (pure; no network, no globals)."""
    from xray.viewpdf import ViewError, convert_cad_to_view_pdf

    content, digest = _decode(request)
    with tempfile.TemporaryDirectory(prefix="xray-cadview-") as folder:
        src = Path(folder) / "source.dxf"
        out = Path(folder) / "view.pdf"
        src.write_bytes(content)
        linework: dict = {}
        try:
            view_map = convert_cad_to_view_pdf(src, out, linework_out=linework)
        except ViewError as error:
            raise CadViewError(f"This drawing cannot be shown: {error}.") from error
        except Exception as error:  # a malformed file must not leak a traceback
            raise CadViewError("This file could not be read as a DXF drawing.") from error
        pdf = out.read_bytes()
        takeoff, takeoff_error, presentation_model, presentation_model_error = _takeoff(src, digest)
    view_map["source"] = "source.dxf"
    return {
        "schema": SCHEMA,
        "sourceSha256": digest,
        "map": view_map,
        "linework": linework,
        "pdfBase64": base64.b64encode(pdf).decode("ascii"),
        "pdfSha256": hashlib.sha256(pdf).hexdigest(),
        "takeoff": takeoff,
        "takeoffError": takeoff_error,
        "presentationModel": presentation_model,
        "presentationModelError": presentation_model_error,
    }


def encode_response(result: dict) -> bytes:
    """Serialize one bounded response, shedding only optional geometry first."""
    encoded = json.dumps(result, separators=(",", ":"), allow_nan=False).encode("utf-8")
    if len(encoded) > MAX_RESPONSE and result.get("linework"):
        result["linework"] = {"lines": [], "points": [], "truncated": True}
        encoded = json.dumps(result, separators=(",", ":"), allow_nan=False).encode("utf-8")
    if len(encoded) > MAX_RESPONSE and result.get("presentationModel"):
        result["presentationModel"] = None
        result["presentationModelError"] = "The presentation model exceeds the response size limit."
        encoded = json.dumps(result, separators=(",", ":"), allow_nan=False).encode("utf-8")
    if len(encoded) > MAX_RESPONSE:
        raise CadViewError("This drawing is too large to draw as a single sheet.")
    return encoded


def main() -> int:
    try:
        raw = sys.stdin.buffer.read(MAX_REQUEST + 1)
        if len(raw) > MAX_REQUEST:
            raise CadViewError("Request too large.")
        try:
            request = json.loads(raw)
        except ValueError as error:
            raise CadViewError("Invalid CAD view request.") from error
        result = inspect(request)
        print(encode_response(result).decode("utf-8"))
    except Exception as error:  # noqa: BLE001 - mapped to a safe message
        message = str(error) if isinstance(error, CadViewError) else "The CAD view could not be created."
        print(json.dumps({"error": message}))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
