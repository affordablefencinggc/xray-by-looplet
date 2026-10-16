from __future__ import annotations

import os
import sys
import tempfile
import types
from pathlib import Path
from unittest.mock import patch

import pytest

from server.needle_router import propose_action


@pytest.fixture
def local_files():
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        plan = root / "plan.dxf"
        weights = root / "router.cact"
        plan.write_text("local drawing fixture", encoding="utf-8")
        weights.write_bytes(b"local test weights")
        yield plan, weights


def test_rejects_missing_plan_before_model_access(monkeypatch):
    monkeypatch.setenv("XRAY_NEEDLE_WEIGHTS", "")
    result = propose_action("run the takeoff", "missing-plan.pdf")
    assert result == {
        "available": False,
        "error": "The supplied plan path is not a local file.",
    }


def test_rejects_blank_and_oversized_requests_before_model_access(local_files, monkeypatch):
    plan, _weights = local_files
    monkeypatch.setenv("XRAY_NEEDLE_WEIGHTS", "")
    assert "Describe" in propose_action("   ", str(plan))["error"]
    assert "2000" in propose_action("x" * 2_001, str(plan))["error"]


def test_missing_local_weights_does_not_import_needle(local_files, monkeypatch):
    plan, weights = local_files
    monkeypatch.setenv("XRAY_NEEDLE_WEIGHTS", str(weights.parent / "not-installed.cact"))
    sentinel = object()
    with patch.dict(sys.modules, {"needle": sentinel}):
        result = propose_action("run the takeoff", str(plan))
        assert sys.modules["needle"] is sentinel
    assert result["available"] is False
    assert "already-installed local model" in result["error"]


def test_allowlisted_result_is_only_a_proposal_and_telemetry_is_off(local_files, monkeypatch):
    plan, weights = local_files
    monkeypatch.setenv("XRAY_NEEDLE_WEIGHTS", str(weights))
    events = []

    class FakeAgent:
        def __init__(self, **kwargs):
            assert os.environ["NEEDLE_TELEMETRY"] == "0"
            assert os.environ["DO_NOT_TRACK"] == "1"
            assert kwargs["weights"] == str(weights.resolve())
            assert {tool["name"] for tool in kwargs["tools"]} == {
                "run_takeoff", "quote_draft", "solid_scene"
            }
            events.append("created")

        def complete(self, query, max_new_tokens):
            events.append(("suggested", query, max_new_tokens))
            return {
                "function_calls": [{"name": "run_takeoff", "arguments": {}}],
                "confidence": 0.82,
            }

        def close(self):
            events.append("closed")

    monkeypatch.setitem(sys.modules, "needle", types.SimpleNamespace(Needle=FakeAgent))
    result = propose_action("  measure this drawing  ", str(plan))

    assert result["proposal"] == {
        "action": "run_takeoff",
        "description": "Run the deterministic takeoff on the supplied plan.",
        "planName": "plan.dxf",
    }
    assert result["needsConfirmation"] is True
    assert result["confidence"] == 0.82
    assert "explicitly" in result["reason"]
    assert events == ["created", ("suggested", "measure this drawing", 128), "closed"]


@pytest.mark.parametrize("calls", [
    None,
    [],
    [{"name": "run_takeoff", "arguments": {}}] * 2,
    [{"name": ["run_takeoff"], "arguments": {}}],
    [{"name": "delete_files", "arguments": {}}],
    [{"name": "run_takeoff", "arguments": {"path": "outside-contract"}}],
    [None],
])
def test_rejects_non_single_or_out_of_contract_calls(local_files, monkeypatch, calls):
    plan, weights = local_files
    monkeypatch.setenv("XRAY_NEEDLE_WEIGHTS", str(weights))

    class FakeAgent:
        def __init__(self, **_kwargs):
            pass

        def complete(self, _query, max_new_tokens):
            return {"function_calls": calls, "confidence": float("nan")}

        def close(self):
            pass

    monkeypatch.setitem(sys.modules, "needle", types.SimpleNamespace(Needle=FakeAgent))
    result = propose_action("route request", str(plan))

    assert result["proposal"] is None
    assert result["needsConfirmation"] is False
    assert result["confidence"] is None


def test_model_load_error_is_sanitized_and_agent_is_closed(local_files, monkeypatch):
    plan, weights = local_files
    monkeypatch.setenv("XRAY_NEEDLE_WEIGHTS", str(weights))
    events = []

    class FakeAgent:
        def __init__(self, **_kwargs):
            pass

        def complete(self, _query, max_new_tokens):
            raise RuntimeError("private file path and model details")

        def close(self):
            events.append("closed")

    monkeypatch.setitem(sys.modules, "needle", types.SimpleNamespace(Needle=FakeAgent))
    result = propose_action("route request", str(plan))

    assert result["available"] is False
    assert result["error"].endswith("(RuntimeError).")
    assert "private file path" not in result["error"]
    assert events == ["closed"]
