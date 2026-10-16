"""Create a source-linked, display-only model from placed drawing symbols.

The source supplies component identity and plan position. Any height not
explicitly supplied for a component type is a viewing assumption. This module
does not calculate, amend, or feed quantities back into the takeoff.
"""
from __future__ import annotations

import json
import math
import re
from collections import Counter
from collections.abc import Mapping

from xray.solid import build_solids, roundtrip_check


MODEL_SCHEMA = "xray.presentation-model/v1"
_MAX_OBJECTS = 20_000
_MAX_COORDINATE = 1e12
_SHA256 = re.compile(r"^[a-f0-9]{64}$")


def _bounded_number(value, label: str, *, positive: bool = False) -> float:
    if isinstance(value, bool):
        raise ValueError(f"{label} must be a finite number")
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError) as error:
        raise ValueError(f"{label} must be a finite number") from error
    if not math.isfinite(number) or abs(number) > _MAX_COORDINATE:
        raise ValueError(f"{label} is outside the supported coordinate range")
    if positive and number <= 0:
        raise ValueError(f"{label} must be positive")
    return number


def _text(value, label: str, limit: int, *, empty: bool = False) -> str:
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError(f"{label} must be text within the supported length")
    if not empty and not value.strip():
        raise ValueError(f"{label} must not be empty")
    return value


def _validate_source(takeoff: Mapping) -> tuple[dict, list[dict]]:
    document = takeoff.get("document")
    if not isinstance(document, Mapping):
        raise ValueError("takeoff document must be an object")

    raw_symbols = takeoff.get("symbols") or []
    if not isinstance(raw_symbols, list):
        raise ValueError("takeoff symbols must be a list")
    if len(raw_symbols) > _MAX_OBJECTS:
        raise ValueError("takeoff has more symbols than the viewer supports")

    sha256 = document.get("sha256", "")
    if not isinstance(sha256, str) or (sha256 and not _SHA256.fullmatch(sha256)):
        raise ValueError("document hash must be empty or a lowercase SHA-256 value")
    source_name = _text(document.get("path", ""), "document path", 1000, empty=True)
    units = document.get("units") or {}
    if not isinstance(units, Mapping):
        raise ValueError("document units must be an object")
    resolved_units = _text(
        units.get("resolved", "drawing-units"), "document units", 100, empty=True)

    symbols: list[dict] = []
    identifiers: set[str] = set()
    for index, raw in enumerate(raw_symbols):
        label = f"symbol {index + 1}"
        if not isinstance(raw, Mapping):
            raise ValueError(f"{label} must be an object")
        identifier = _text(raw.get("id"), f"{label} id", 300)
        if identifier in identifiers:
            raise ValueError("takeoff repeats a source symbol id")
        identifiers.add(identifier)
        block_name = _text(raw.get("blockName"), f"{label} type", 200)
        x = _bounded_number(raw.get("x"), f"{label} x coordinate")
        y = _bounded_number(raw.get("y"), f"{label} y coordinate")
        trade = _text(raw.get("trade", ""), f"{label} trade", 100, empty=True)
        layer = _text(raw.get("layer", ""), f"{label} layer", 300, empty=True)

        path = raw.get("path") or []
        if not isinstance(path, list) or len(path) > 100:
            raise ValueError(f"{label} source path is invalid")
        source_path = [_text(part, f"{label} source path item", 300) for part in path]
        attributes = raw.get("attribs") or {}
        if not isinstance(attributes, Mapping):
            raise ValueError(f"{label} attributes must be an object")
        source_attributes = {
            _text(key, f"{label} attribute name", 200): value
            for key, value in attributes.items()
        }
        symbols.append({
            "id": identifier,
            "blockName": block_name,
            "x": x,
            "y": y,
            "trade": trade,
            "layer": layer,
            "path": source_path,
            "attribs": source_attributes,
        })

    source = {"sha256": sha256, "name": source_name, "units": resolved_units}
    return source, symbols


def _validate_heights(heights: Mapping | None) -> dict[str, float]:
    if heights is None:
        return {}
    if not isinstance(heights, Mapping):
        raise ValueError("component heights must be an object keyed by type")
    result: dict[str, float] = {}
    for name, height in heights.items():
        component_type = _text(name, "component type", 200)
        result[component_type] = _bounded_number(
            height, f"height for {component_type}", positive=True)
    return result


def build_presentation_model(
    takeoff: dict,
    heights: Mapping | None = None,
    default_height: float | None = None,
) -> dict:
    """Map each placed source symbol to a display box with its provenance."""
    if not isinstance(takeoff, Mapping):
        raise ValueError("takeoff must be an object")
    source, symbols = _validate_source(takeoff)
    supplied_heights = _validate_heights(heights)
    fallback_height = (
        None if default_height is None else
        _bounded_number(default_height, "default display height", positive=True))

    # Use the established prism builder for geometry; only its presentation
    # output is consumed here, never its values in the takeoff calculation.
    geometry_input = {**takeoff, "symbols": symbols}
    solids = build_solids(
        geometry_input,
        heights=supplied_heights,
        default_height=fallback_height,
    )
    source_by_id = {symbol["id"]: symbol for symbol in symbols}
    objects = []
    for mesh in solids["meshes"]:
        box = [_bounded_number(value, "component box coordinate")
               for value in mesh["box"]]
        if (len(box) != 6 or box[3] <= box[0] or box[4] <= box[1]
                or box[5] <= box[2]):
            raise ValueError("presentation model contains a zero or reversed box")
        node_id = _text(mesh["nodeId"], "model node id", 300)
        symbol = source_by_id.get(node_id)
        if symbol is None:
            raise ValueError("presentation model contains a node without source evidence")
        height_tier = mesh["heightTier"]
        if height_tier not in ("given", "needs-human"):
            raise ValueError("solid builder returned an unsupported height tier")
        objects.append({
            "nodeId": node_id,
            "type": _text(mesh["type"], "model component type", 200),
            "trade": _text(mesh.get("trade", ""), "model trade", 100, empty=True),
            "heightTier": height_tier,
            "box": box,
            "source": {
                "id": symbol["id"],
                "layer": symbol["layer"],
                "path": list(symbol["path"]),
                "attributes": dict(symbol["attribs"]),
            },
        })

    bounds = solids["bounds"]
    if not isinstance(bounds, Mapping) or any(
            not isinstance(bounds.get(edge), (list, tuple))
            or len(bounds[edge]) != 3 for edge in ("min", "max")):
        raise ValueError("solid builder returned invalid model bounds")
    clean_bounds = {
        edge: [_bounded_number(value, f"model bounds {edge}") for value in bounds[edge]]
        for edge in ("min", "max")
    }
    if any(clean_bounds["min"][axis] > clean_bounds["max"][axis]
           for axis in range(3)):
        raise ValueError("presentation model bounds are reversed")
    height_basis = solids["meta"]["heightBasis"]
    if height_basis not in ("given", "assumed"):
        raise ValueError("solid builder returned an unsupported height basis")

    model = {
        "schema": MODEL_SCHEMA,
        "source": source,
        "coordinateSystem": (
            "Source X/Y are plan coordinates; source Z is presentation height; "
            "the viewer maps source Y to negative Three.js Z (Y-up)."
        ),
        "presentationOnly": True,
        "heightBasis": height_basis,
        "heightNote": (
            "Each needs-human height is a display assumption. Model geometry is "
            "not used to derive or change takeoff quantities."
        ),
        "bounds": clean_bounds,
        "objects": objects,
        "byType": dict(sorted(Counter(part["type"] for part in objects).items())),
        "roundtrip": roundtrip_check(solids, geometry_input),
    }
    # Ensure failures are explicit before the CLI writes a file the viewer will
    # reject, including non-finite values nested inside drawing attributes.
    json.dumps(model, allow_nan=False)
    return model
