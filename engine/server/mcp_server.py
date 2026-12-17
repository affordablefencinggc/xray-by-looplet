"""mcp_server.py — X-Ray by Looplet as an MCP server.

Copied from danielsivyer4567/xray-by-looplet/server/mcp_server.py.
Stdio transport. Tools: engine_info, list_disciplines, run_takeoff,
quote_draft, run_takeoff_calibrated, marked_pdf, wireframe_scene.
Presentation-only: solid_scene. Optional local routing: needle_assist.

Run from repo root:
  PYTHONPATH=engine/python:engine python -m server.mcp_server
"""
from __future__ import annotations

import logging
import math
import os
import sys
import tempfile
import threading
from collections import OrderedDict
from pathlib import Path

_ENGINE = Path(__file__).resolve().parents[1]
_PY = _ENGINE / "python"
for p in (_ENGINE, _PY):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from mcp.server.fastmcp import FastMCP
from pydantic import StrictFloat, StrictInt

from xray import ENGINE_NAME, __version__, engine
from xray.disciplines import list_disciplines as _list_disciplines
from xray.markup_writer import write_marked_pdf
from xray.presentation_model import build_presentation_model
from xray.wireframe import build_scene, roundtrip_check

from server.needle_router import propose_action
from server.quote_lines import build_quote_draft
from server.mcp_control_plane import CONTROL_PLANE

mcp = FastMCP("xray-by-looplet")

logger = logging.getLogger("server.mcp_server")

# --- per-plan takeoff cache -------------------------------------------------
# A full takeoff is the expensive part of every tool call, and an MCP client
# often calls marked_pdf / wireframe_scene back-to-back on the same plan. The
# cache is keyed by (resolved path, mtime, size): the key is re-statted on EVERY
# call, so an edited or re-saved plan produces a new key and a stale entry can
# never be served. Bounded to _CACHE_MAX entries; the oldest is evicted first.
_CACHE_MAX = 8
_TAKEOFF_CACHE: "OrderedDict[tuple, dict]" = OrderedDict()
_TAKEOFF_CACHE_LOCK = threading.Lock()


def _cache_key(pdf_path: str) -> tuple | None:
    """Cache key from the file's current identity, or None if it can't be
    statted (uncacheable — e.g. a bad path; engine.run will raise anyway)."""
    try:
        st = os.stat(pdf_path)
    except OSError:
        return None
    return (str(Path(pdf_path).resolve()), st.st_mtime_ns, st.st_size)


def _cached_takeoff(pdf_path: str) -> dict:
    """engine.run(pdf_path), memoized per (path, mtime, size).

    Thread-safe: every touch of the cache happens under the lock. Only a
    successful run is stored, and a hit is moved to the newest slot so the
    bound evicts the least recently used plan.
    """
    key = _cache_key(pdf_path)
    if key is not None:
        with _TAKEOFF_CACHE_LOCK:
            hit = _TAKEOFF_CACHE.get(key)
            if hit is not None:
                _TAKEOFF_CACHE.move_to_end(key)
                logger.debug("takeoff cache hit: %s", key[0])
                return hit
    result = engine.run(pdf_path)
    if key is not None:
        with _TAKEOFF_CACHE_LOCK:
            _TAKEOFF_CACHE[key] = result
            _TAKEOFF_CACHE.move_to_end(key)
            while len(_TAKEOFF_CACHE) > _CACHE_MAX:
                _TAKEOFF_CACHE.popitem(last=False)
    return result


@mcp.tool()
def bind_project_session(
    project_id: str,
    project_revision: StrictInt = 1,
    strict_gates: bool = True,
    survey_signed: bool = False,
    open_engineering_holds: StrictInt = 0,
    unresolved_scope_count: StrictInt = 0,
    locked_calibrations: StrictInt = 0,
    authored_walls: StrictInt = 0,
    recovery_blocked: bool = False,
) -> dict:
    """Bind this external MCP connection to a governed X-Ray project session,
    enabling G0-G5 readiness gates, stage scoping, revision checks, and audit logging."""
    return CONTROL_PLANE.bind_session(
        project_id=project_id,
        project_revision=project_revision,
        strict_gates=strict_gates,
        survey_signed=survey_signed,
        open_engineering_holds=open_engineering_holds,
        unresolved_scope_count=unresolved_scope_count,
        locked_calibrations=locked_calibrations,
        authored_walls=authored_walls,
        recovery_blocked=recovery_blocked,
    )


@mcp.tool()
def update_session_gates(
    expected_revision: StrictInt | None = None,
    survey_signed: bool | None = None,
    open_engineering_holds: StrictInt | None = None,
    unresolved_scope_count: StrictInt | None = None,
    locked_calibrations: StrictInt | None = None,
    authored_walls: StrictInt | None = None,
    recovery_blocked: bool | None = None,
) -> dict:
    """Update governed session gate inputs (advances projectRevision atomically)."""
    return CONTROL_PLANE.update_gates(
        expected_revision=expected_revision,
        survey_signed=survey_signed,
        open_engineering_holds=open_engineering_holds,
        unresolved_scope_count=unresolved_scope_count,
        locked_calibrations=locked_calibrations,
        authored_walls=authored_walls,
        recovery_blocked=recovery_blocked,
    )


@mcp.tool()
def read_gate_status() -> dict:
    """Return the live G0-G5 readiness gate vector for the bound external MCP session."""
    return CONTROL_PLANE.evaluate_gates()


@mcp.tool()
def switch_stage(stage: str) -> dict:
    """Switch active external MCP workflow stage (all, core, site, design, takeoff, coord, cost, handover)."""
    return CONTROL_PLANE.switch_stage(stage)


@mcp.tool()
def read_audit_journal(limit: StrictInt = 25) -> dict:
    """Inspect the tamper-evident SHA-256 hash-chained audit journal of MCP calls."""
    return CONTROL_PLANE.journal.snapshot(limit=limit)


@mcp.tool()
def engine_info() -> dict:
    """Return the engine name and version."""
    CONTROL_PLANE.check_and_record("engine_info", {})
    return {"engine": ENGINE_NAME, "version": __version__, "host": "mcp", "controlPlane": "xray.gates/1"}


@mcp.tool()
def list_disciplines() -> list:
    """List the trade disciplines the engine can measure — one entry per pack:
    {id, label, audience, pack, detect_summary}. Lets a client present X-Ray to
    engineers, architects, draftsmen and builders without running a takeoff."""
    CONTROL_PLANE.check_and_record("list_disciplines", {})
    return _list_disciplines()


@mcp.tool()
def run_takeoff(pdf_path: str, expected_revision: StrictInt | None = None) -> dict:
    """Run a full takeoff on a plan PDF. Returns the structured takeoff result:
    entities, verification checks, and quantities with formulas, trust tiers
    (reconciled / single-source / needs-human) and evidence."""
    CONTROL_PLANE.check_and_record("run_takeoff", {"pdf_path": pdf_path}, expected_revision=expected_revision)
    return engine.run(pdf_path)


@mcp.tool()
def quote_draft(pdf_path: str, expected_revision: StrictInt | None = None) -> dict:
    """Run a takeoff and map it to draft quote lines — the Looplet-ready
    envelope: quote_lines (with basis, tier, review_required), flags, summary.
    rate/amount are left null for a downstream pricing step to fill."""
    CONTROL_PLANE.check_and_record("quote_draft", {"pdf_path": pdf_path}, expected_revision=expected_revision)
    return build_quote_draft(engine.run(pdf_path))


@mcp.tool()
def run_takeoff_calibrated(pdf_path: str, page: StrictInt,
                           p0: list[StrictFloat | StrictInt], p1: list[StrictFloat | StrictInt],
                           known_mm: StrictFloat | StrictInt,
                           expected_revision: StrictInt | None = None) -> dict:
    """Run a takeoff with a manual scale calibration on one page: two points in
    PDF coordinates ([x, y] each) and the real-world distance between them (mm).
    The calibrated scale overrides auto-detection for that page."""
    CONTROL_PLANE.check_and_record(
        "run_takeoff_calibrated",
        {"pdf_path": pdf_path, "page": page, "known_mm": known_mm},
        expected_revision=expected_revision,
    )
    if (type(page) is not int or page < 0 or len(p0) != 2 or len(p1) != 2
            or any(isinstance(v, bool) or not isinstance(v, (int,float)) or not math.isfinite(v) or abs(v)>1e9 for v in [*p0,*p1,known_mm])
            or known_mm <= 0 or p0 == p1):
        raise ValueError("Invalid calibration page, points or positive distance.")
    from xray.preflight import check_input
    import pypdfium2 as pdfium
    if check_input(pdf_path).name != "pdf":
        raise ValueError("Calibration requires a supported PDF source.")
    with pdfium.PdfDocument(pdf_path) as document:
        if page >= len(document):
            raise ValueError("Calibration page is outside the source.")
        width, height = document[page].get_size()
        if any(not 0 <= p[0] <= width or not 0 <= p[1] <= height for p in [p0,p1]):
            raise ValueError("Calibration points are outside the source page.")
    cal = {page: {"p0": list(p0), "p1": list(p1), "known_mm": float(known_mm)}}
    return engine.run(pdf_path, calibrations=cal)


@mcp.tool()
def marked_pdf(pdf_path: str, out_path: str, expected_revision: StrictInt | None = None) -> dict:
    """Run a takeoff and write a marked-up PDF (standard annotations + embedded
    takeoff.json) to out_path. Returns the path and quantity count."""
    CONTROL_PLANE.check_and_record(
        "marked_pdf",
        {"pdf_path": pdf_path, "out_path": out_path},
        expected_revision=expected_revision,
    )
    target = Path(out_path)
    if (not target.is_absolute() or target.suffix.lower() != ".pdf"
            or target.exists() or target.is_symlink() or not target.parent.is_dir()
            or target.parent.resolve() != target.parent):
        raise ValueError("Marked PDF requires an absent absolute output in an existing directory.")
    result = _cached_takeoff(pdf_path)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(prefix=".xray-marked-", suffix=".pdf", dir=target.parent, delete=False) as handle:
            temporary = Path(handle.name)
        write_marked_pdf(pdf_path, str(temporary), result)
        import pikepdf
        with pikepdf.open(temporary) as output:
            if len(output.pages) != len(result["document"]["pages"]):
                raise ValueError("Marked PDF page inventory mismatch.")
        with temporary.open("r+b") as handle:
            os.fsync(handle.fileno())
        os.link(temporary, target)  # atomic publication; an existing target wins
    except Exception as error:
        raise ValueError("Marked PDF publication failed; no success recorded.") from error
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return {"marked_pdf": out_path,
            "quantities": len(result.get("quantities", [])),
            "checks": len(result.get("checks", []))}


@mcp.tool()
def wireframe_scene(pdf_path: str, height: float | None = None, expected_revision: StrictInt | None = None) -> dict:
    """Run a takeoff and extrude it into a 3D wireframe scene (presentation only;
    height is assumed unless supplied — never a quantity)."""
    CONTROL_PLANE.check_and_record("wireframe_scene", {"pdf_path": pdf_path, "height": height}, expected_revision=expected_revision)
    tk = _cached_takeoff(pdf_path)
    scene = build_scene(tk, default_height=height)
    check = roundtrip_check(scene, tk)
    return {"scene": scene, "roundtrip": check}


@mcp.tool()
def solid_scene(pdf_path: str, height: float | None = None, expected_revision: StrictInt | None = None) -> dict:
    """Return source-linked CAD/IFC component boxes for display only.

    Assumed heights are presentation metadata and never alter takeoff quantities.
    """
    CONTROL_PLANE.check_and_record("solid_scene", {"pdf_path": pdf_path, "height": height}, expected_revision=expected_revision)
    takeoff = _cached_takeoff(pdf_path)
    return build_presentation_model(takeoff, default_height=height)


@mcp.tool()
def needle_assist(query: str, pdf_path: str, expected_revision: StrictInt | None = None) -> dict:
    """Ask local Needle to propose one supported X-Ray operation.

    This tool returns a suggestion only. Call run_takeoff, quote_draft, or
    solid_scene separately to execute an operation.
    """
    CONTROL_PLANE.check_and_record("needle_assist", {"query": query, "pdf_path": pdf_path}, expected_revision=expected_revision)
    return propose_action(query, pdf_path)


if __name__ == "__main__":
    # On Windows, first-loading NumPy/ezdxf after AnyIO starts its stdio
    # worker threads can stall native extension initialization. Load an
    # installed CAD runtime before those threads exist, without requiring it
    # for PDF-only installations or changing the ordinary CLI protocol.
    import importlib.util
    if importlib.util.find_spec("ezdxf") is not None:
        import ezdxf  # noqa: F401
    mcp.run()
