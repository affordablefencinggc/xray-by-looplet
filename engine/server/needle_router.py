"""Guarded Needle tool selection for X-Ray's deterministic MCP operations.

Needle proposes one existing action. This adapter never executes the proposal;
the caller must invoke the corresponding X-Ray MCP tool explicitly.
"""
from __future__ import annotations

import os
from pathlib import Path

# Needle's Python package starts anonymous telemetry unless disabled before its
# first import. Routing prompts and local file paths must stay on this machine.
os.environ["NEEDLE_TELEMETRY"] = "0"
os.environ["DO_NOT_TRACK"] = "1"

_ACTIONS = {
    "run_takeoff": "Run the deterministic takeoff on the supplied plan.",
    "quote_draft": "Create review-required quote lines from deterministic quantities.",
    "solid_scene": "Build a source-linked presentation model from CAD/IFC objects.",
}
_TOOLS = [
    {"name": name, "description": description,
     "parameters": {"type": "object", "properties": {}}}
    for name, description in _ACTIONS.items()
]


def _local_weights() -> Path | None:
    configured = os.environ.get("XRAY_NEEDLE_WEIGHTS")
    if not configured:
        return None
    path = Path(configured).expanduser().resolve()
    return path if path.is_file() else None


def propose_action(query: str, pdf_path: str) -> dict:
    """Return a validated tool proposal; never execute an action or fetch weights."""
    plan = Path(pdf_path)
    if not plan.is_file():
        return {"available": False, "error": "The supplied plan path is not a local file."}
    if not query.strip():
        return {"available": False, "error": "Describe what you want done with this plan."}
    weights = _local_weights()
    if weights is None:
        return {
            "available": False,
            "error": "Needle is not configured. Set XRAY_NEEDLE_WEIGHTS to an already-installed local model file.",
        }

    try:
        import needle

        agent = needle.Needle(
            tools=_TOOLS,
            system=("Route only among the supplied X-Ray actions. Do not infer quantities, "
                    "claim to inspect the plan, or invent arguments. If no action clearly "
                    "matches, return no function call."),
            weights=str(weights),
            auto_date=False,
            stateless=True,
        )
        try:
            result = agent.complete(query.strip(), max_new_tokens=128)
        finally:
            agent.close()
    except Exception as exc:
        return {"available": False, "error": f"Needle could not load its configured local model ({type(exc).__name__})."}

    calls = result.get("function_calls") or []
    confidence = result.get("confidence")
    if confidence is not None:
        try:
            confidence = float(confidence)
        except (TypeError, ValueError):
            confidence = None
        if confidence is not None and not 0 <= confidence <= 1:
            confidence = None

    if len(calls) != 1:
        return {"available": True, "proposal": None, "confidence": confidence,
                "needsConfirmation": False, "reason": "Needle found no single supported action."}
    call = calls[0]
    name = call.get("name") if isinstance(call, dict) else None
    arguments = call.get("arguments", {}) if isinstance(call, dict) else None
    if name not in _ACTIONS or not isinstance(arguments, dict) or arguments:
        return {"available": True, "proposal": None, "confidence": confidence,
                "needsConfirmation": False, "reason": "Needle returned a call outside the safe action contract."}
    return {
        "available": True,
        "proposal": {"action": name, "description": _ACTIONS[name], "planName": plan.name},
        "confidence": confidence,
        "needsConfirmation": True,
        "reason": "Needle selects tools only. Run the proposed X-Ray operation explicitly to execute it.",
    }
