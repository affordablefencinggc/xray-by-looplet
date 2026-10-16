"""Guarded local action suggestions for the X-Ray MCP tools.

Needle may suggest one supported action. This module never invokes an X-Ray
operation, reads drawing contents, downloads weights, or sends drawing paths to
the model. The MCP caller must explicitly request any proposed operation.
"""
from __future__ import annotations

import math
import os
from collections.abc import Mapping
from pathlib import Path


# Needle must see these settings before its optional package is imported.
os.environ["NEEDLE_TELEMETRY"] = "0"
os.environ["DO_NOT_TRACK"] = "1"

_ACTIONS = {
    "run_takeoff": "Run the deterministic takeoff on the supplied plan.",
    "quote_draft": "Create review-required quote lines from deterministic quantities.",
    "solid_scene": "Build a source-linked presentation model from CAD/IFC objects.",
}
_TOOLS = [
    {
        "name": name,
        "description": description,
        "parameters": {"type": "object", "properties": {}},
    }
    for name, description in _ACTIONS.items()
]
_MAX_QUERY_LENGTH = 2_000


def _configured_weights() -> Path | None:
    """Resolve only an already-present local model file; never fetch weights."""
    value = os.environ.get("XRAY_NEEDLE_WEIGHTS", "").strip()
    if not value:
        return None
    try:
        path = Path(value).expanduser().resolve(strict=True)
        return path if path.is_file() else None
    except (OSError, RuntimeError, ValueError):
        return None


def _safe_confidence(value: object) -> float | None:
    if isinstance(value, bool):
        return None
    try:
        confidence = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return confidence if math.isfinite(confidence) and 0 <= confidence <= 1 else None


def _no_proposal(reason: str, confidence: float | None) -> dict:
    return {
        "available": True,
        "proposal": None,
        "confidence": confidence,
        "needsConfirmation": False,
        "reason": reason,
    }


def propose_action(query: str, source_path: str) -> dict:
    """Suggest one allowlisted operation for an existing local drawing.

    A valid return is information only. No takeoff, quote, or model operation
    is called here; callers must separately invoke the matching MCP tool.
    """
    if not isinstance(source_path, str) or not source_path.strip():
        return {"available": False, "error": "Supply a local plan file."}
    try:
        plan = Path(source_path).expanduser().resolve(strict=True)
        if not plan.is_file():
            raise OSError("not a regular file")
    except (OSError, RuntimeError, ValueError):
        return {"available": False, "error": "The supplied plan path is not a local file."}

    if not isinstance(query, str) or not query.strip():
        return {"available": False, "error": "Describe what you want done with this plan."}
    clean_query = query.strip()
    if len(clean_query) > _MAX_QUERY_LENGTH:
        return {
            "available": False,
            "error": f"Keep the request to {_MAX_QUERY_LENGTH} characters or fewer.",
        }

    weights = _configured_weights()
    if weights is None:
        return {
            "available": False,
            "error": "Needle is not configured. Set XRAY_NEEDLE_WEIGHTS to an already-installed local model file.",
        }

    try:
        import needle

        agent = needle.Needle(
            tools=_TOOLS,
            system=(
                "Route only among the supplied X-Ray actions. Do not infer quantities, "
                "claim to inspect the plan, or invent arguments. If no action clearly "
                "matches, return no function call."
            ),
            weights=str(weights),
            auto_date=False,
            stateless=True,
        )
        try:
            result = agent.complete(clean_query, max_new_tokens=128)
        finally:
            agent.close()
    except Exception as error:
        return {
            "available": False,
            "error": f"Needle could not load its configured local model ({type(error).__name__}).",
        }

    if not isinstance(result, Mapping):
        return _no_proposal("Needle returned an invalid response.", None)
    confidence = _safe_confidence(result.get("confidence"))
    calls = result.get("function_calls")
    if not isinstance(calls, list) or len(calls) != 1:
        return _no_proposal("Needle found no single supported action.", confidence)

    call = calls[0]
    if not isinstance(call, Mapping):
        return _no_proposal("Needle returned a call outside the safe action contract.", confidence)
    action = call.get("name")
    arguments = call.get("arguments", {})
    if (not isinstance(action, str) or action not in _ACTIONS
            or not isinstance(arguments, Mapping) or arguments):
        return _no_proposal("Needle returned a call outside the safe action contract.", confidence)

    return {
        "available": True,
        "proposal": {
            "action": action,
            "description": _ACTIONS[action],
            "planName": plan.name,
        },
        "confidence": confidence,
        "needsConfirmation": True,
        "reason": "Needle only selects tools. Invoke the proposed X-Ray operation explicitly to run it.",
    }
