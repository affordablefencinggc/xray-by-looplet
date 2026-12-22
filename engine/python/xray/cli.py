"""cli.py — python -m xray run <plan.pdf> [--out DIR] [--result-name NAME]

Writes the takeoff JSON + <plan>.marked.pdf (default: alongside the input)
and prints a one-screen summary. Exit code 0 on success.

Result-file contract: the takeoff JSON is named `<pdf stem>.xray.json` by
default, but hosts (engine/host Rust crate, frozen xray-engine sidecar)
pass `--result-name result.json` so the result lands on a fixed filename
the host reads directly. Any other files in --out are host-irrelevant.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import tempfile
from pathlib import Path

from xray import ENGINE_NAME, __version__


class _SafeArgumentParser(argparse.ArgumentParser):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **{**kwargs, "allow_abbrev": False})

    def error(self, message):
        # Argument values can contain private paths or request fragments.
        self.exit(2, "error: Invalid command or arguments.\n")


def _presentation_height(value: str) -> float:
    """Parse a positive, finite display height without leaking argument text."""
    try:
        height = float(value)
    except (TypeError, ValueError, OverflowError) as error:
        raise argparse.ArgumentTypeError("must be a number") from error
    if not math.isfinite(height) or height <= 0 or height > 1e12:
        raise argparse.ArgumentTypeError("must be finite, positive, and bounded")
    return height

#: Fixed result filename hosts use (engine/host/src/lib.rs RESULT_FILE_NAME).
HOST_RESULT_NAME = "result.json"


def _build_parser() -> argparse.ArgumentParser:
    ap = _SafeArgumentParser(
        prog="xray",
        description="X-Ray by Looplet - sees through plans. PDF in, quantities out.",
    )
    ap.add_argument("--version", action="version",
                    version=f"{ENGINE_NAME} {__version__}")
    sub = ap.add_subparsers(dest="cmd", required=True)
    status_p = sub.add_parser("contract-status", help="report the implemented frozen BOM contract")
    status_p.add_argument("--json", action="store_true", required=True,
                          help="emit the machine-readable compatibility status")
    bom_p = sub.add_parser("job-to-bom", help="evaluate the frozen fencing compatibility request")
    bom_p.add_argument("--request-stdin", action="store_true", required=True,
                       help="read one bounded UTF-8 JSON request from stdin")
    bom_p.add_argument("--result", required=True, metavar="PATH",
                       help="absent result file in the host working directory")
    view_p = sub.add_parser("read-view", help="draw a hash-bound DXF sheet for the desktop viewer")
    view_p.add_argument("--request-stdin", action="store_true", required=True,
                        help="read one bounded CAD view request from stdin")
    view_p.add_argument("--result", required=True, metavar="PATH",
                        help="absent result file in the host working directory")
    coord = sub.add_parser("coordinate", help="route service envelopes and export a draft DXF, GLB, sheet and schedule")
    coord.add_argument("request", help="xray.services/v1 JSON in millimetres")
    coord.add_argument("--design", help="optional xray.architect/v1 JSON matching the request")
    coord.add_argument("--out", required=True, help="new output directory")
    coord_batch = sub.add_parser("coordinate-batch", help="coordinate ordered local service zones on a shared XYZ millimetre datum")
    coord_batch.add_argument("--project", required=True, metavar="PATH", help="xray.service-batch/v1 JSON in millimetres")
    coord_batch.add_argument("--design", default=None, metavar="PATH", help="optional xray.architect/v1 JSON matching the project")
    coord_batch.add_argument("--compare", default=None, metavar="PATH", help="optional earlier batch report.json for the same project")
    coord_batch.add_argument("--out", required=True, metavar="DIR", help="new output directory")
    proto_p = sub.add_parser("service-protocol", help="evaluate one bounded service-routing or batch JSON request on stdin")
    proto_p.add_argument("--batch", action="store_true", help="handle a multi-zone xray.service-batch/v1 request")
    sub.add_parser("plan-trace", help="trace one bounded PDF plan request JSON on stdin into a 3D source scene")
    sub.add_parser("source-geometry", help="extract bounded 2D source lines or region inspection JSON from a PDF on stdin")
    run_p = sub.add_parser("run", help="run a takeoff on a plan PDF")
    run_p.add_argument("pdf", help="path to the plan PDF")
    run_p.add_argument("--out", default=None, metavar="DIR",
                       help="output directory (default: next to the PDF)")
    run_p.add_argument("--result-name", default=None, metavar="NAME",
                       help="filename for the takeoff JSON inside --out "
                            "(default: <pdf stem>.xray.json; programmatic "
                            "hosts pass '%s' for a fixed contract)"
                            % HOST_RESULT_NAME)
    run_p.add_argument("--report", action="store_true",
                       help="also write a deterministic HTML quote (no LLM)")
    run_p.add_argument("--ocr", action="store_true",
                       help="OCR raster/scanned pages (needs an OCR engine "
                            "installed, e.g. pytesseract + tesseract)")
    run_p.add_argument("--view", action="store_true",
                       help="for a CAD source (DXF/DWG), also write a vector PDF "
                            "view (<name>.view.pdf) and its handle map "
                            "(<name>.view.json) so the sheet can be shown, "
                            "measured on and cited. Never changes the takeoff.")
    run_p.add_argument("--model", action="store_true",
                       help="also write a source-linked presentation model JSON")
    run_p.add_argument("--model-height", type=_presentation_height, default=None,
                       metavar="UNITS",
                       help="fallback display height for components without a "
                            "source height; these heights remain marked as assumptions")
    return ap


def _summary(result: dict) -> str:
    checks = result["checks"]
    quants = result["quantities"]
    n_pass = sum(1 for c in checks if c["status"] == "pass")
    n_flag = len(checks) - n_pass
    lines = [
        f"{ENGINE_NAME} {__version__}",
        f"document : {result['document']['path']} "
        f"({len(result['document']['pages'])} pages)",
        f"entities : {len(result['entities'])}",
        f"checks   : {n_pass} pass, {n_flag} flag",
    ]
    cov = result.get("document", {}).get("coverage")
    if cov:
        low = cov.get("lowPages") or []
        low_txt = f"; low pages: {', '.join(map(str, low))}" if low else ""
        lines.append(
            f"coverage : {cov.get('overallRatio', 0) * 100:.0f}% of readable "
            f"text structured{low_txt}")
    lines.append(f"quantities ({len(quants)}):")
    for q in quants:
        lines.append(f"  [{q['tier']:>13}] {q['item']:<28} "
                     f"{q['qty']:>8g} {q['unit']:<3} = {q['formula']}")
    review = result.get("review") or []
    if review:
        lines.append(f"review ({len(review)}):")
        for r in review:
            lines.append(f"  - {r['ref']}: {r['reason'][:100]}")
    return "\n".join(lines)


def main(argv=None) -> int:
    args = _build_parser().parse_args(argv)
    if args.cmd == "coordinate":
        from xray.services import run
        return run(args.request, args.out, args.design)
    if args.cmd == "coordinate-batch":
        from xray.service_batch import main as run_batch
        batch_argv = [args.project, "--out", args.out]
        if args.design is not None:
            batch_argv.extend(["--design", args.design])
        if args.compare is not None:
            batch_argv.extend(["--compare", args.compare])
        return run_batch(batch_argv)
    if args.cmd == "service-protocol":
        from xray.service_batch import MAX_OUTPUT as BATCH_CLI_MAX_OUTPUT
        from xray.service_protocol import MAX_BODY, respond, respond_batch
        raw = sys.stdin.buffer.read(MAX_BODY + 1)
        output = respond_batch(raw, max_output=BATCH_CLI_MAX_OUTPUT) if args.batch else respond(raw)
        sys.stdout.buffer.write(output)
        return 0
    if args.cmd == "plan-trace":
        from xray.plan_trace_protocol import main as plan_trace_main
        return plan_trace_main()
    if args.cmd == "source-geometry":
        from xray.assistant_geometry import main as source_geometry_main
        return source_geometry_main()
    if args.cmd == "contract-status":
        from xray.bom_protocol import ProtocolError, contract_status
        try:
            print(json.dumps(contract_status(), separators=(",", ":")))
            return 0
        except ProtocolError as error:
            print(f"error: {error}", file=sys.stderr)
            return 2
    if args.cmd == "job-to-bom":
        from xray.bom_protocol import run_job_to_bom
        return run_job_to_bom(sys.stdin.buffer, args.result)
    if args.cmd == "read-view":
        return _read_view(sys.stdin.buffer, Path(args.result))
    if args.cmd != "run":  # pragma: no cover - argparse enforces this
        return 2
    if args.model_height is not None and not args.model:
        _build_parser().error("--model-height requires --model")

    pdf = Path(args.pdf)
    if not pdf.is_file():
        print(f"error: no such file: {pdf}", file=sys.stderr)
        return 1
    # Contract/status commands do not need optional PDF/CAD/OCR imports.
    from xray import engine
    from xray.markup_writer import write_marked_pdf
    out_dir = Path(args.out) if args.out else pdf.parent
    out_dir.mkdir(parents=True, exist_ok=True)

    from xray.preflight import InputError
    try:
        result = engine.run(str(pdf), ocr=args.ocr or None)
    except InputError as e:
        # a clear, one-line reason — never a parser traceback
        print(f"error: {e.detail}", file=sys.stderr)
        return 1 if e.kind == "not-found" else 2
    except RuntimeError as e:  # e.g. --ocr but no engine installed
        print(f"error: {e}", file=sys.stderr)
        return 2

    result_name = args.result_name or f"{pdf.stem}.xray.json"
    json_path = out_dir / result_name
    json_path.write_text(json.dumps(result, indent=2), encoding="utf-8")

    # The marked-up copy overlays evidence boxes on the ORIGINAL PDF pages, so it
    # only exists for a PDF source. A CAD source (DXF/SVG) has no PDF to draw on —
    # its evidence is the entity ids in the takeoff JSON — so the markup step is
    # skipped rather than crashing the whole run on a non-PDF input.
    marked_path = out_dir / f"{pdf.stem}.marked.pdf"
    is_pdf = pdf.suffix.lower() == ".pdf"
    if is_pdf:
        write_marked_pdf(str(pdf), str(marked_path), result)

    model_path = None
    model_note = None
    if args.model:
        from xray.presentation_model import build_presentation_model
        model_path = out_dir / f"{pdf.stem}.model.json"
        temporary_model = model_path.with_name(model_path.name + ".tmp")
        try:
            model = build_presentation_model(
                result, default_height=args.model_height)
            temporary_model.write_text(
                json.dumps(model, indent=2, allow_nan=False), encoding="utf-8")
            temporary_model.replace(model_path)
        except Exception as error:  # optional view artifact; takeoff remains valid
            temporary_model.unlink(missing_ok=True)
            model_path.unlink(missing_ok=True)
            model_note = (
                f"note     : presentation model skipped ({type(error).__name__})")

    view_note = None
    if args.view and pdf.suffix.lower() in (".dxf", ".dwg"):
        # A view is a convenience on top of the takeoff: if it cannot be drawn
        # the takeoff above still stands, so this never fails the run.
        view_pdf = out_dir / f"{pdf.stem}.view.pdf"
        view_json = out_dir / f"{pdf.stem}.view.json"
        try:
            from xray.viewpdf import convert_cad_to_view_pdf
            view_map = convert_cad_to_view_pdf(str(pdf), str(view_pdf))
            view_json.write_text(json.dumps(view_map, indent=2), encoding="utf-8")
            view_note = f"wrote    : {view_pdf}"
        except Exception as e:  # noqa: BLE001 - reported, never fatal
            view_pdf.unlink(missing_ok=True)
            view_json.unlink(missing_ok=True)
            view_note = f"note     : PDF view skipped ({type(e).__name__}: {e})"

    print(_summary(result))
    from xray.advisor import assess_input
    adv = assess_input(result)
    print(f"input    : [{adv['grade']}] {adv['verdict']}")
    print(f"           {adv['guidance']}")
    print(f"wrote    : {json_path}")
    if is_pdf:
        print(f"wrote    : {marked_path}")
    else:
        print(f"note     : marked-up PDF skipped ({pdf.suffix} source has no PDF "
              f"pages; evidence is the entity ids in the takeoff JSON)")
    if model_path and model_note is None:
        print(f"wrote    : {model_path}")
    if model_note:
        print(model_note)
    if view_note:
        print(view_note)

    if args.report:
        from xray.report import render_quote_html
        report_path = out_dir / f"{pdf.stem}.quote.html"
        report_path.write_text(render_quote_html(result), encoding="utf-8")
        print(f"wrote    : {report_path}")
    return 0


def _read_view(stdin, result_path: Path) -> int:
    """Desktop sidecar entry for the read-only, source-bound CAD view."""
    from xray.cad_view import CadViewError, MAX_REQUEST, encode_response, inspect

    try:
        raw = stdin.read(MAX_REQUEST + 1)
        if len(raw) > MAX_REQUEST:
            raise CadViewError("Request too large.")
        try:
            request = json.loads(raw)
        except (TypeError, ValueError) as error:
            raise CadViewError("Invalid CAD view request.") from error
        result = inspect(request)
        encoded = encode_response(result)
        # The host owns this private scratch directory and expects a bounded,
        # single result file. Write through a sibling temp file, then replace.
        result_path.parent.mkdir(parents=True, exist_ok=True)
        fd, temporary = tempfile.mkstemp(prefix="xray-view-", suffix=".tmp", dir=result_path.parent)
        try:
            with os.fdopen(fd, "wb") as stream:
                stream.write(encoded)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, result_path)
        finally:
            Path(temporary).unlink(missing_ok=True)
        return 0
    except Exception as error:  # noqa: BLE001 - never leak parser paths or tracebacks
        message = str(error) if isinstance(error, CadViewError) else "The CAD view could not be created."
        print(f"error: {message}", file=sys.stderr)
        return 1
