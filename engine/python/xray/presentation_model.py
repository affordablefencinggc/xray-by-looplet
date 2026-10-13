"""Build a source-linked, presentation-only model from takeoff symbols.

The model is deliberately narrower than a BIM reconstruction: component plan
positions come from the deterministic source adapters, and heights are either
explicitly supplied or marked as display assumptions. No model value feeds
back into quantities or checks.
"""
from __future__ import annotations

import math
from collections import Counter

from xray.solid import build_solids, roundtrip_check


MODEL_SCHEMA = "xray.presentation-model/v1"


def build_presentation_model(takeoff: dict, heights: dict | None = None,
                             default_height: float | None = None) -> dict:
    if not isinstance(takeoff, dict):
        raise ValueError("takeoff must be an object")
    if default_height is not None and (
            not math.isfinite(float(default_height)) or float(default_height) <= 0):
        raise ValueError("presentation height must be finite and positive")

    symbols = takeoff.get("symbols", []) or []
    source_by_id = {str(item.get("id", "")): item for item in symbols}
    solids = build_solids(takeoff, heights=heights, default_height=default_height)
    objects = []
    for mesh in solids["meshes"]:
        source = source_by_id.get(str(mesh["nodeId"]), {})
        objects.append({
            "nodeId": mesh["nodeId"],
            "type": mesh["type"],
            "trade": mesh["trade"],
            "heightTier": mesh["heightTier"],
            "box": list(mesh["box"]),
            "source": {
                "id": source.get("id", mesh["nodeId"]),
                "layer": source.get("layer", ""),
                "path": list(source.get("path", [])),
                "attributes": dict(source.get("attribs", {})),
            },
        })

    source = takeoff.get("document", {}) or {}
    check = roundtrip_check(solids, takeoff)
    return {
        "schema": MODEL_SCHEMA,
        "source": {
            "sha256": source.get("sha256", ""),
            "name": source.get("path", ""),
            "units": (source.get("units", {}) or {}).get("resolved", "drawing-units"),
        },
        "coordinateSystem": "X and plan-Y from the source drawing; source-Z is presentation height; Three.js uses Y-up",
        "presentationOnly": True,
        "heightBasis": solids["meta"]["heightBasis"],
        "heightNote": (
            "Plan X/Y placements come from source objects. Display boxes are component markers; "
            "their footprint and any unprovided height are visual estimates only, never quantities."
        ),
        "bounds": solids["bounds"],
        "objects": objects,
        "byType": dict(sorted(Counter(item["type"] for item in objects).items())),
        "roundtrip": check,
    }
