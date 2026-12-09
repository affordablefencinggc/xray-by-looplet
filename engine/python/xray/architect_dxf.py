"""architect_dxf.py — standards-based AC1027 DXF writer powered by ezdxf.

Generates AutoCAD-expected tables (VPORT, LTYPE, LAYER, STYLE, VIEW, UCS, APPID,
DIMSTYLE, BLOCK_RECORD), *Model_Space and *Paper_Space blocks, valid unique
sequential handles (5) and owner handles (330), distinct architectural layers
(A-WALL, A-DOOR, A-GLAZ, A-ANNO-TEXT, A-ANNO-DIMS, A-AREA), and 999 XRAY_MODEL
comments for lossless parametric roundtrip.
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import sys
from typing import Any

import ezdxf
from ezdxf import units as ezdxf_units

REQUIRED_ARCH_LAYERS = (
    "A-WALL",
    "A-DOOR",
    "A-GLAZ",
    "A-ANNO-TEXT",
    "A-ANNO-DIMS",
    "A-AREA",
)

XRAY_APPID = "XRAY"
XRAY_POLYLINE_MARK = "polyline"


def _add_entity_to_container(container: Any, item: dict[str, Any]) -> None:
    kind = item.get("kind")
    layer = str(item.get("layer") or "0")
    if kind == "line":
        a = item["a"]
        b = item["b"]
        container.add_line(
            (float(a[0]), float(a[1]), float(a[2])),
            (float(b[0]), float(b[1]), float(b[2])),
            dxfattribs={"layer": layer},
        )
    elif kind == "lwpolyline":
        pts = [(float(pt[0]), float(pt[1])) for pt in item["points"]]
        closed = bool(item.get("closed"))
        elev = float(item.get("elevation", 0.0))
        pl = container.add_lwpolyline(
            pts,
            close=closed,
            dxfattribs={"layer": layer, "elevation": elev},
        )
        if item.get("xrayMark"):
            pl.set_xdata(XRAY_APPID, [(1000, XRAY_POLYLINE_MARK)])
    elif kind == "circle":
        c = item["center"]
        container.add_circle(
            (float(c[0]), float(c[1]), float(c[2])),
            float(item["radius"]),
            dxfattribs={"layer": layer},
        )
    elif kind == "arc":
        c = item["center"]
        container.add_arc(
            (float(c[0]), float(c[1]), float(c[2])),
            float(item["radius"]),
            float(item["startAngleDeg"]),
            float(item["endAngleDeg"]),
            dxfattribs={"layer": layer},
        )
    elif kind == "text":
        ins = item["insert"]
        container.add_text(
            str(item.get("text", "")).replace("\r", " ").replace("\n", " "),
            height=float(item.get("height", 150.0)),
            dxfattribs={
                "layer": layer,
                "insert": (float(ins[0]), float(ins[1]), float(ins[2])),
            },
        )
    elif kind == "spline":
        sp = container.add_spline(dxfattribs={"layer": layer})
        sp.dxf.degree = int(item.get("degree", 3))
        sp.control_points = [
            (float(pt[0]), float(pt[1]), float(pt[2])) for pt in item["controlPoints"]
        ]
        sp.knots = [float(k) for k in item["knots"]]
        sp.dxf.fit_tolerance = float(item.get("tolerance", 1.0))
    elif kind == "insert":
        at = item["at"]
        scale = float(item.get("scale", 1.0))
        rotation = float(item.get("rotation", 0.0))
        ins = container.add_blockref(
            str(item["name"]),
            (float(at[0]), float(at[1]), float(at[2])),
            dxfattribs={
                "layer": layer,
                "xscale": scale,
                "yscale": scale,
                "zscale": scale,
                "rotation": rotation,
            },
        )
        attribs = item.get("attribs") or []
        if attribs:
            # Preserve exact attribute order and placement matching TS fallback
            for att in attribs:
                att_at = att["at"]
                ins.add_attrib(
                    str(att["tag"]),
                    str(att.get("value", "")).replace("\r", " ").replace("\n", " "),
                    insert=(float(att_at[0]), float(att_at[1]), float(att_at[2])),
                    dxfattribs={
                        "layer": layer,
                        "height": float(att.get("height", 130.0)),
                    },
                )
    else:
        raise ValueError(f"Unsupported DXF entity kind: {kind!r}")


def _extract_section_body(dxf_text: str, section_name: str) -> str:
    pattern = rf"^[ \t]*0\nSECTION\n[ \t]*2\n{re.escape(section_name)}\n([\s\S]*?)^[ \t]*0\nENDSEC"
    match = re.search(pattern, dxf_text, flags=re.MULTILINE)
    return match.group(1) if match else ""


def _inject_xray_comments(dxf_text: str, project: dict[str, Any]) -> str:
    normalized = dxf_text.replace("\r\n", "\n").replace("\r", "\n")
    entities_body = _extract_section_body(normalized, "ENTITIES")
    blocks_body = _extract_section_body(normalized, "BLOCKS")
    body_hash = hashlib.sha256((entities_body + blocks_body).encode("utf-8")).hexdigest()
    payload = json.dumps(
        {"hash": body_hash, "project": project},
        separators=(",", ":"),
        ensure_ascii=False,
    )
    encoded = base64.b64encode(payload.encode("utf-8")).decode("ascii")
    chunks = [encoded[i : i + 180] for i in range(0, len(encoded), 180)] or [""]
    comment_lines = []
    for idx, chunk in enumerate(chunks):
        comment_lines.append("999")
        comment_lines.append(f"XRAY_MODEL:{idx}:{len(chunks)}:{chunk}")
    comment_block = "\n".join(comment_lines) + "\n"

    # Insert right after HEADER ENDSEC so HEADER variables and CLASSES/TABLES stay intact
    header_end = re.search(
        r"(^[ \t]*0\nSECTION\n[ \t]*2\nHEADER\n[\s\S]*?^[ \t]*0\nENDSEC\n)",
        normalized,
        flags=re.MULTILINE,
    )
    if header_end:
        pos = header_end.end()
        return normalized[:pos] + comment_block + normalized[pos:]
    return comment_block + normalized


def build_architect_dxf(spec: dict[str, Any]) -> dict[str, Any]:
    """Build an AC1027 DXF string using ezdxf, audit it, and embed XRAY_MODEL comments."""
    doc = ezdxf.new("R2013", setup=True)
    doc.units = ezdxf_units.MM
    doc.header["$INSUNITS"] = 4

    if XRAY_APPID not in doc.appids:
        doc.appids.add(XRAY_APPID)

    # Register all requested layers plus standard architectural discipline layers
    declared_layers = list(spec.get("layers") or [])
    seen_lower = {layer.dxf.name.lower() for layer in doc.layers}
    for lyr in declared_layers:
        name = str(lyr["name"])
        flags = int(lyr.get("flags", 0))
        colour = int(lyr.get("colour", 7))
        if name.lower() in seen_lower:
            existing = doc.layers.get(name)
            existing.color = colour
            if flags & 1:
                existing.freeze()
            else:
                existing.thaw()
            if flags & 4:
                existing.lock()
            else:
                existing.unlock()
            continue
        seen_lower.add(name.lower())
        created = doc.layers.add(name, color=colour)
        if flags & 1:
            created.freeze()
        if flags & 4:
            created.lock()

    for arch_layer in REQUIRED_ARCH_LAYERS:
        if arch_layer.lower() not in seen_lower:
            doc.layers.add(arch_layer, color=7)
            seen_lower.add(arch_layer.lower())

    # Register UCS entries if provided
    for ucs_item in spec.get("ucs") or []:
        ucs_name = str(ucs_item["name"])
        if ucs_name not in doc.ucs:
            doc.ucs.add(
                ucs_name,
                dxfattribs={
                    "origin": tuple(float(v) for v in ucs_item["origin"]),
                    "xaxis": tuple(float(v) for v in ucs_item["xaxis"]),
                    "yaxis": tuple(float(v) for v in ucs_item["yaxis"]),
                },
            )

    # Define blocks
    for blk_spec in spec.get("blocks") or []:
        blk_name = str(blk_spec["name"])
        blk = doc.blocks.new(name=blk_name)
        for ent in blk_spec.get("entities") or []:
            _add_entity_to_container(blk, ent)
        for att in blk_spec.get("attdefs") or []:
            att_at = att["at"]
            blk.add_attdef(
                str(att["tag"]),
                insert=(float(att_at[0]), float(att_at[1]), float(att_at[2])),
                text=str(att.get("defaultValue", "")).replace("\r", " ").replace("\n", " "),
                height=float(att.get("height", 130.0)),
                dxfattribs={"layer": "0"},
            )

    # Populate modelspace entities
    msp = doc.modelspace()
    for ent in spec.get("entities") or []:
        _add_entity_to_container(msp, ent)

    auditor = doc.audit()
    if auditor.errors or auditor.fixes:
        raise ValueError(
            f"ezdxf audit failed with {len(auditor.errors)} errors and {len(auditor.fixes)} fixes"
        )

    buf = io.StringIO()
    doc.write(buf)
    dxf_text = buf.getvalue()
    if spec.get("project") is not None:
        dxf_text = _inject_xray_comments(dxf_text, spec["project"])

    # Verify the final DXF (including 999 comments) passes ezdxf.read + audit with 0 errors and 0 fixes
    round_doc = ezdxf.read(io.StringIO(dxf_text))
    round_audit = round_doc.audit()
    if round_audit.errors or round_audit.fixes:
        raise ValueError(
            f"Final DXF audit failed with {len(round_audit.errors)} errors and {len(round_audit.fixes)} fixes"
        )

    return {
        "schema": "xray.architect-dxf-result/v1",
        "dxf": dxf_text,
        "auditErrors": len(round_audit.errors),
        "auditFixes": len(round_audit.fixes),
    }


def main() -> int:
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            raise ValueError("Empty DXF build specification.")
        spec = json.loads(raw)
        result = build_architect_dxf(spec)
        sys.stdout.write(json.dumps(result, ensure_ascii=False))
        return 0
    except Exception as exc:
        sys.stdout.write(json.dumps({"error": str(exc)}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
