"""MCP server smoke tests. Skips cleanly if `mcp` isn't installed."""
import asyncio
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
for p in (ROOT, ROOT / "python"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

pytest.importorskip("mcp", reason="mcp not installed")
from server.mcp_server import (mcp, engine_info, quote_draft, run_takeoff,  # noqa: E402
                               list_disciplines)

FIXTURES = ROOT / "fixtures"


def test_tools_registered():
    names = {t.name for t in asyncio.run(mcp.list_tools())}
    assert {"run_takeoff", "quote_draft", "marked_pdf",
            "run_takeoff_calibrated", "engine_info", "wireframe_scene",
            "solid_scene", "needle_assist", "list_disciplines"} <= names


def test_list_disciplines_tool_runs():
    ds = list_disciplines()
    assert len(ds) == 6
    assert {d["id"] for d in ds} == {
        "fencing", "electrical", "structural", "civil", "architecture", "building"}
    for d in ds:
        assert d["label"] and d["audience"] and d["pack"] and d["detect_summary"]


def test_engine_info():
    info = engine_info()
    assert info["engine"] == "xray-by-looplet"
    assert info["version"]


def test_quote_draft_tool_runs():
    d = quote_draft(str(FIXTURES / "electrical-schedule.pdf"))
    assert d["summary"]["lines"] == 13
    assert d["engine"]["name"] == "xray-by-looplet"


def test_run_takeoff_tool_runs():
    r = run_takeoff(str(FIXTURES / "shed-manners-aline.pdf"))
    assert any(q["id"] == "qty-frames" for q in r["quantities"])


def test_solid_scene_is_a_source_linked_presentation_model():
    from unittest.mock import patch

    from server.mcp_server import solid_scene

    takeoff = {"symbols": [{"id": "source-part"}]}
    expected = {"presentationOnly": True, "objects": []}
    with patch("server.mcp_server._cached_takeoff", return_value=takeoff) as cached, \
         patch("server.mcp_server.build_presentation_model", return_value=expected) as build:
        assert solid_scene("local-plan.dxf", 2400) is expected
    cached.assert_called_once_with("local-plan.dxf")
    build.assert_called_once_with(takeoff, default_height=2400)


def test_solid_scene_builds_from_symbols_in_this_dxf():
    import tempfile

    import ezdxf

    from server.mcp_server import solid_scene

    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / "columns.dxf"
        drawing = ezdxf.new("R2018")
        drawing.units = ezdxf.units.MM
        drawing.blocks.new("COLUMN").add_line((0, 0), (150, 150))
        drawing.modelspace().add_blockref("COLUMN", (1250, 2100))
        drawing.saveas(source)

        model = solid_scene(str(source))

    assert model["presentationOnly"] is True
    assert model["source"]["name"] == str(source)
    assert model["byType"] == {"COLUMN": 1}
    assert model["objects"][0]["source"]["layer"] == "0"
    assert model["objects"][0]["heightTier"] == "needs-human"
    assert model["roundtrip"]["ok"] is True


def test_needle_assist_returns_a_suggestion_without_executing_tools():
    from unittest.mock import patch

    from server.mcp_server import needle_assist

    proposal = {
        "available": True,
        "proposal": {"action": "run_takeoff"},
        "needsConfirmation": True,
    }
    with patch("server.mcp_server.propose_action", return_value=proposal) as route, \
         patch("server.mcp_server.run_takeoff") as takeoff, \
         patch("server.mcp_server.quote_draft") as quote, \
         patch("server.mcp_server.solid_scene") as scene:
        assert needle_assist("measure this", "local-plan.dxf") is proposal
    route.assert_called_once_with("measure this", "local-plan.dxf")
    takeoff.assert_not_called()
    quote.assert_not_called()
    scene.assert_not_called()
