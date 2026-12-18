"""Offline spatial coordination. All lengths are millimetres, XYZ with positive Z up.
A route is a draft centreline plus a fixed XYZ envelope. Never infer engineering sizes.
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import math
from pathlib import Path
import re
import sys

from .service_router import ViaBudget, route, route_via

TRADES = ("hvac", "plumbing", "electrical", "fire")
MAX_MM = 10_000_000


def _require(condition, message):
    if not condition:
        raise ValueError(message)


def _mm(value, minimum=-MAX_MM):
    _require(type(value) is int and minimum <= value <= MAX_MM, "Expected a bounded whole millimetre value.")
    return value


def _point(values, minimum=-MAX_MM):
    _require(isinstance(values, list) and len(values) == 3, "Expected [x,y,z] in millimetres.")
    return tuple(_mm(v, minimum) for v in values)


def _box(value):
    _require(isinstance(value, list) and len(value) == 2, "A box needs two opposite corners.")
    lo, hi = map(_point, value)
    _require(all(a < b for a, b in zip(lo, hi)), "Box minima must be below maxima.")
    return lo, hi


def _expand(box, pad):
    lo, hi = box
    return tuple(a - p for a, p in zip(lo, pad)), tuple(b + p for b, p in zip(hi, pad))


def _leg(a, b, half):
    return _expand((tuple(map(min, a, b)), tuple(map(max, a, b))), half)


def _gap(a, b):
    return max(max(x - w, z - y) for x, y, z, w in zip(a[0], a[1], b[0], b[1]))


def _number(value, minimum=-MAX_MM):
    _require(type(value) in (int, float) and minimum <= value <= MAX_MM, "Bad architectural dimension.")
    return value


def _xy(value):
    _require(isinstance(value, list) and len(value) == 2, "Bad architectural coordinate.")
    return tuple(_number(x) for x in value)


def _design_boxes(design):
    """Keep original source IDs in provenance, outside the CAD layer and CSV identifiers."""
    _require(design["schema"] == "xray.architect/v1" and design["units"] == "mm",
             "Expected an X-Ray architectural design in mm.")
    levels = {s["id"]: _number(s["elevation"]) for s in design["levels"]}
    _require(levels and len(levels) == len(design["levels"]), "Missing or ambiguous levels.")

    # Match geometry.ts wallOutline: only a single same-level, equal-width
    # neighbour at an endpoint makes a mitre. Index the endpoints at the
    # model's 0.001 mm precision, checking neighbouring cells for near joins.
    joints, walls = {}, {}
    for wall in design.get("walls", []):
        ends = _xy(wall["a"]), _xy(wall["b"])
        _require(math.dist(*ends) >= 1, "A wall must be at least 1 mm long.")
        layers = [_number(layer["thickness"], 0) for layer in wall["layers"]]
        width = sum(layers)
        _require(width > 0, "Missing wall thickness.")
        walls[wall["id"]] = ends, layers, width
        for i, (x, y) in enumerate(ends):
            key = wall["levelId"], math.floor(x * 1000), math.floor(y * 1000)
            joints.setdefault(key, []).append((wall["id"], i))

    def mitres(wall, end):
        ends, layers, width = walls[wall["id"]]
        at, far = ends[end], ends[1 - end]
        cell_x, cell_y = (math.floor(v * 1000) for v in at)
        neighbour = None
        for x in range(cell_x - 1, cell_x + 2):
            for y in range(cell_y - 1, cell_y + 2):
                for other, side in joints.get((wall["levelId"], x, y), ()):
                    pts, _, other_width = walls[other]
                    if (other == wall["id"] or abs(width - other_width) >= .001
                            or math.dist(at, pts[side]) >= .001):
                        continue
                    if neighbour is not None:
                        return
                    neighbour = pts[side], pts[1 - side]
        if neighbour is None:
            return

        # Both vectors point away from the joint. Intersect opposite
        # offsets, including inner layers if the outer mitre exceeds the cap.
        near, tip = neighbour
        ux, uy = far[0] - at[0], far[1] - at[1]
        vx, vy = tip[0] - near[0], tip[1] - near[1]
        det = ux * vy - uy * vx
        if abs(det) < 1e-8:
            return
        length, other_length = math.hypot(ux, uy), math.hypot(vx, vy)
        nx, ny = -uy / length, ux / length
        mx, my = -vy / other_length, vx / other_length
        offset = -width / 2
        for thickness in [0, *layers]:
            offset += thickness
            d = -offset if end else offset
            a, b = at[0] + nx * d, at[1] + ny * d
            dx, dy = near[0] - mx * d - a, near[1] - my * d - b
            t = (dx * vy - dy * vx) / det
            hit = a + t * ux, b + t * uy
            if math.dist(hit, at) < width * 8:
                yield hit

    roof_apex_by_level = {}
    for roof in design.get("roofs", []):
        rlvl = roof.get("levelId")
        if rlvl not in levels:
            continue
        rpts = roof.get("points") or []
        if len(rpts) < 3:
            continue
        coords = [_xy(pt) for pt in rpts]
        xs = [c[0] for c in coords]
        ys = [c[1] for c in coords]
        span = min(max(xs) - min(xs), max(ys) - min(ys))
        edges = roof.get("edges") or []
        pitches = [
            float(_number(e.get("pitch", 22.5), 0))
            for e in edges
            if isinstance(e, dict) and not e.get("gable")
        ]
        max_pitch = max(0.0, min(60.0, max(pitches) if pitches else 22.5))
        base_z = levels[rlvl] + _number(roof.get("offset", 0))
        apex_z = base_z + (span / 2.0) * math.tan(math.radians(max_pitch))
        roof_apex_by_level[rlvl] = max(roof_apex_by_level.get(rlvl, base_z), apex_z)

    seen = set()
    for category in ("walls", "columns", "beams", "slabs", "footings", "trusses"):
        for part in design.get(category, []):
            lifecycle = part.get("lifecycle")
            if isinstance(lifecycle, dict) and lifecycle.get("status") == "demolished":
                continue
            source = part["id"]
            _require(isinstance(source, str) and 0 < len(source) <= 150 and source not in seen,
                     "Missing or duplicate source element ID.")
            seen.add(source)
            z = levels[part["levelId"]]
            _require(not {"rotation", "rotationDeg", "angleDeg", "matrix", "transform", "scale"}.intersection(part),
                     "Resolve element transforms into architectural coordinates before coordination.")
            if category == "slabs":
                points = [_xy(p) for p in part["points"]]
                _require(len(points) >= 3, "A slab needs at least three vertices.")
                elevations = [_number(part["offset"])]
                if "vertexElevationsMm" in part:
                    _require(len(part["vertexElevationsMm"]) == len(points), "Incomplete sloped slab.")
                    elevations.extend(_number(v) for v in part["vertexElevationsMm"])
                rx = ry = 0
                low = z + min(elevations) - _number(part["thickness"], .001) - _number(part.get("edgeThickeningMm", 0), 0)
                high = z + max(elevations)
            elif category == "columns":
                points = [_xy(part["center"])]
                rx, ry = _number(part["widthMm"], .001) / 2, _number(part["depthMm"], .001) / 2
                _require(part.get("shape") in (None, "round", "square", "steel-shs", "steel-uc"),
                         "Unsupported column shape.")
                if part.get("shape") in (None, "round"):
                    # Both 3D viewers draw a circle from width. IFC uses an ellipse.
                    ry = max(rx, ry)
                low, high = z, z + _number(part["heightMm"], .001)
            elif category == "footings":
                depth_down = _number(part.get("heightMm", 600), .001)
                width = _number(part.get("widthMm", 450), .001)
                depth = _number(part.get("depthMm", width), .001)
                if part.get("center") is not None:
                    points = [_xy(part["center"])]
                    rx, ry = width / 2, depth / 2
                    if part.get("shape") == "round" or part.get("kind") == "pier-footing":
                        ry = max(rx, ry)
                elif part.get("a") is not None and part.get("b") is not None:
                    points = [_xy(part["a"]), _xy(part["b"])]
                    rx = ry = width / 2
                else:
                    raise ValueError("Footing needs either center or a/b endpoints.")
                low, high = z - depth_down, z
            elif category == "trusses":
                a, b = _xy(part["a"]), _xy(part["b"])
                span = math.dist(a, b)
                _require(span >= 1, "A truss must be at least 1 mm long.")
                pitch_deg = max(1.0, min(60.0, float(_number(part.get("pitchDeg", 22.5), 0))))
                pitch_rad = math.radians(pitch_deg)
                rise = span * math.tan(pitch_rad) if part.get("kind") == "skillion" else (span / 2.0) * math.tan(pitch_rad)
                rise = max(250.0, rise)
                base_z = z + _number(part.get("elevationMm", 2700))
                points = [a, b]
                rx = ry = 45.0
                low, high = base_z, base_z + rise
            else:
                if category == "walls":
                    ends, _, width = walls[source]
                    points = [(x + d, y + d) for x, y in ends for d in (-width / 2, width / 2)]
                    points.extend(mitres(part, 0))
                    points.extend(mitres(part, 1))
                    rx = ry = 0
                    wall_top = z + _number(part["height"], .001)
                    if part.get("attachTopToRoof"):
                        wall_top = max(wall_top, roof_apex_by_level.get(part["levelId"], wall_top))
                    low, high = z, wall_top
                else:
                    points = [_xy(part["a"]), _xy(part["b"])]
                    rx = ry = _number(part["widthMm"], .001) / 2
                    # The inspector uses underside height, the IFC writer uses top.
                    # Block both extents until the definition is reconciled.
                    ref, depth = z + _number(part["elevationMm"]), _number(part["depthMm"], .001)
                    low, high = ref - depth, ref + depth
            x, y = zip(*points)
            box = ((math.floor(min(x) - rx), math.floor(min(y) - ry), math.floor(low)),
                   (math.ceil(max(x) + rx), math.ceil(max(y) + ry), math.ceil(high)))
            _require(all(a < b for a, b in zip(*box)), "Empty architectural obstacle.")
            yield {"id": f"XR-{len(seen)}", "trade": "obstacle", "box": box,
                   "source": {"category": category, "id": source}}


def _id(value, used):
    _require(isinstance(value, str) and re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{0,19}", value)
             and not value.upper().startswith("XR-") and value.upper() not in used,
             "Use unique service/obstacle IDs of 1–20 ASCII letters, digits, hyphen or underscore, starting with a letter. XR- is reserved.")
    used.add(value.upper())
    return value


def _via_bends(path, stops, half, clearance, budget):
    """Independently check order and full-size envelopes of nonadjacent runs."""
    _require([p for p in path if p in stops] == stops, "Router changed the ordered waypoints.")
    corners = [path[0]]
    direction = None
    for a, b in zip(path, path[1:]):
        axes = [i for i in range(3) if a[i] != b[i]]
        _require(len(axes) == 1, "Router returned an invalid waypoint segment.")
        axis = axes[0]
        next_direction = (axis, b[axis] > a[axis])
        if next_direction == direction:
            corners[-1] = b
        else:
            _require(direction is None or direction[0] != axis, "Waypoint route backtracks.")
            corners.append(b)
            direction = next_direction
    runs = []
    for a, b in zip(corners, corners[1:]):
        leg = _leg(a, b, half)
        budget.comparisons -= max(0, len(runs) - 1)
        budget.check()
        _require(all(_gap(leg, prior) >= clearance for prior in runs[:-1]), "Waypoint route crosses itself.")
        runs.append(leg)
    return len(runs) - 1


def coordinate(spec, design=None):
    keys = {"schema", "units", "bounds", "clearance", "bendCost", "obstacles", "services", "design"}
    _require(isinstance(spec, dict) and spec.keys() <= keys and spec["schema"] == "xray.services/v1"
             and spec["units"] == "mm", "Expected xray.services/v1 in mm with known fields.")
    bounds, clearance = _box(spec["bounds"]), _mm(spec["clearance"], 0)
    bend = _mm(spec.get("bendCost", 0), 0)
    _require(isinstance(spec["services"], list) and 1 <= len(spec["services"]) <= 32,
             "Choose 1–32 services for one zone.")
    _require(isinstance(spec["obstacles"], list), "Expected an obstacle list.")
    used, items, reports = set(), [], []
    for obj in spec["obstacles"]:
        _require(set(obj) == {"id", "box"}, "Unknown obstacle fields.")
        items.append(dict(id=_id(obj["id"], used), trade="obstacle", box=_box(obj["box"])))
    _require(("design" in spec) == (design is not None), "Supply both the design reference and --design, or neither.")
    if design is not None:
        ref = spec["design"]
        _require(isinstance(ref, dict) and set(ref) == {"id", "revision"} and isinstance(ref["id"], str)
                 and ref["id"] and type(ref["revision"]) is int and ref["revision"] >= 1
                 and type(design["revision"]) is int and ref["id"] == design["id"] and ref["revision"] == design["revision"],
                 "Stale design reference. Confirm the design ID and revision.")
        items.extend(item for item in _design_boxes(design) if _gap(bounds, item["box"]) <= clearance)
    _require(len(items) <= 256, "Too many obstacles in this zone. Split the zone.")
    occupied = [(item["id"], item["box"]) for item in items]
    budget = ViaBudget()
    for record in spec["services"]:
        _require(isinstance(record, dict) and set(record) - {"via"} == {"id", "trade", "start", "end", "size"},
                 "Expected service ID, trade, start, end, size and optional via points.")
        sid = _id(record["id"], used)
        trade = record["trade"]
        _require(trade in TRADES, "Unsupported trade.")
        start, end = _point(record["start"]), _point(record["end"])
        _require(start != end, "Separate the two service terminals.")
        raw_via = record.get("via", [])
        _require(isinstance(raw_via, list) and len(raw_via) <= 8, "Use a list of up to 8 via waypoints.")
        via = [_point(p) for p in raw_via]
        stops = [start, *via, end]
        _require(len(set(stops)) == len(stops), "Waypoints and terminals must be distinct.")
        size = _point(record["size"], 1)
        half = tuple((n + 1) // 2 for n in size)
        box = _expand(bounds, tuple(-h for h in half))
        pad = tuple(h + clearance for h in half)
        baseline = sum(abs(x - y) for x, y in zip(start, end))
        base = dict(id=sid, trade=trade, size=size, start=start, end=end, manhattanMm=baseline)
        reason = None
        if not all(a <= x <= b and a <= y <= b for a, b, x, y in zip(*box, start, end)):
            reason = "Terminal or service envelope outside routing bounds."
        blocks = sorted({name for name, obstacle in occupied for pt in (start, end)
                         if _gap(_leg(pt, pt, half), obstacle) < clearance})
        if blocks:
            reason = "A terminal lacks clearance."
        if via:
            base["via"] = via
            for i, p in enumerate(via, 1):
                if reason:
                    break
                if not all(lo <= x <= hi for lo, hi, x in zip(*box, p)):
                    reason = f"Waypoint {i} or its service envelope is outside routing bounds."
                    break
                envelope = _leg(p, p, half)
                blocker = next((name for name, obstacle in occupied if _gap(envelope, obstacle) < clearance), None)
                if blocker:
                    reason = f"Waypoint {i} lacks clearance from {blocker}."
        path = None
        if not reason:
            forbidden = [_expand(o, pad) for _, o in occupied]
            if via:
                separation = tuple(2 * h + clearance for h in half)
                path = route_via(stops, box, forbidden, bend, separation, budget)
                # A cheap prefix may box in a later waypoint. Try the other
                # end once under the same budget, preserving the input order.
                if path is None:
                    reverse = route_via(stops[::-1], box, forbidden, bend, separation, budget)
                    if reverse:
                        path = reverse[::-1]
                if path is None:
                    reason = "No clear route found through the ordered waypoints without retracing or self-conflict."
            else:
                path = route(start, end, box, forbidden, bend)
        if path is None:
            reports.append(dict(base, status="blocked", reason=reason or "No route in the supplied zone and priority order.",
                                terminalBlockers=blocks, lengthMm=None, bends=None))
            continue
        # Independent post-check on the original boxes, never just the solver's grid.
        _require(path[0] == start and path[-1] == end, "Router changed terminals.")
        bends = _via_bends(path, stops, half, clearance, budget) if via else len(path) - 2
        legs, length, closest = [], 0, None
        for a, b in zip(path, path[1:]):
            _require(sum(x != y for x, y in zip(a, b)) == 1, "Router returned an invalid segment.")
            leg = _leg(a, b, half)
            _require(all(lo <= x <= y <= hi for lo, hi, x, y in zip(*bounds, *leg)), "Route outside zone.")
            for name, obstacle in occupied:
                gap = _gap(leg, obstacle)
                _require(gap >= clearance, "Clearance recheck failed.")
                if closest is None or gap < closest["gapMm"]:
                    closest = dict(id=name, gapMm=gap)
            length += sum(abs(x - y) for x, y in zip(a, b))
            legs.append((sid, leg))
        occupied.extend(legs)
        result = dict(base, status="routed", points=path, bends=bends, lengthMm=length,
                      detourMm=length - baseline, nearestPrevious=closest)
        reports.append(result)
        items.append(dict(id=sid, trade=trade, size=size, points=path))
    blocked = [r["id"] for r in reports if r["status"] == "blocked"]
    totals = {t: sum(r["lengthMm"] for r in reports if r["status"] == "routed" and r["trade"] == t)
              for t in TRADES if any(r["trade"] == t and r["status"] == "routed" for r in reports)}
    return {"schema": "xray.service-report/v1", "units": "mm", "bounds": bounds, "clearance": clearance,
            "bendCost": bend, "status": "incomplete" if blocked else "routed", "blocked": blocked,
            "routedLengthMmByTrade": totals, "routedLengthMm": sum(totals.values()) if totals else None,
            "services": reports,
            "obstacles": [i for i in items if i["trade"] == "obstacle"],
            "scope": "Ordered geometric drafts only. Fixed XYZ envelopes with half-sizes rounded up. No slopes, fittings, flow, wiring, fire coverage or compliance assessment. Supply missing obstacles explicitly."}, items

def decode(raw):
    def unique(pairs):
        result = dict(pairs)
        _require(len(result) == len(pairs), "Duplicate JSON field.")
        return result

    return json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique)


def _read(path, max_bytes):
    with Path(path).open("rb") as source:
        raw = source.read(max_bytes + 1)
    _require(len(raw) <= max_bytes, "Input exceeds the file size limit.")
    return decode(raw), hashlib.sha256(raw).hexdigest()


def _schedule(reports):
    buf = io.StringIO(newline="")
    rows = csv.writer(buf, lineterminator="\n")
    rows.writerow(["id", "trade", "status", "centreline_mm", "bends", "detour_mm", "reason"])
    for r in reports:
        rows.writerow([r["id"], r["trade"], r["status"], r["lengthMm"], r["bends"],
                       r.get("detourMm", ""), r.get("reason", "")])
    return buf.getvalue().encode()


def package(request, design_path=None):
    spec, digest = _read(request, 256 * 1024)
    design, design_digest = _read(design_path, 16 * 1024 * 1024) if design_path is not None else (None, None)
    _require(design_path is None or isinstance(design, dict), "Invalid design file.")
    return build(spec, design, digest, design_digest, "file-bytes")


def build(spec, design, digest, design_digest, basis):
    from .service_exchange import export_dxf, export_glb
    from .service_sheet import export_sheet

    try:
        report, items = coordinate(spec, design)
    except (KeyError, TypeError, IndexError, AttributeError) as exc:
        raise ValueError("Missing or invalid service, obstacle or design fields.") from exc
    report.update(inputSha256=digest, designSha256=design_digest, hashBasis=basis, design=spec.get("design"))
    if design is not None:
        imported = {"levels", "walls", "columns", "beams", "slabs", "footings", "trusses"}
        report["unmodelledLists"] = {k: len(v) for k, v in design.items()
                                     if isinstance(v, list) and v and k not in imported}
        report["scope"] += (" Only wall, slab, column, beam, footing and roof truss bounding boxes within clearance are included."
                            " Openings are solid. Other elements including roofs and stairs are excluded.")
    files = {"schedule.csv": _schedule(report["services"]),
             "sheet.svg": export_sheet(items, report["bounds"], report["blocked"])}
    if items:
        files["coordination.dxf"] = export_dxf(items)
        files["coordination.glb"] = export_glb(items)
    report["sha256"] = {name: hashlib.sha256(data).hexdigest() for name, data in files.items()}
    files["report.json"] = (json.dumps(report, indent=2, sort_keys=True, allow_nan=False) + "\n").encode()
    return report, files


def run(request, output, design_path=None):
    """Write only to a new directory. report.json is the last file and names all completed outputs."""
    try:
        dest = Path(output)
        _require(not dest.exists(), "Choose a new output directory. Existing outputs are preserved.")
        report, files = package(request, design_path)
        dest.mkdir()
        for name, data in files.items():
            with (dest / name).open("xb") as out:
                out.write(data)
    except (ValueError, OSError, RecursionError, OverflowError) as exc:
        print(f"Coordination failed. {exc}", file=sys.stderr)
        return 2
    count = len(report["services"])
    blocked = len(report["blocked"])
    print(f"Geometric draft. {count - blocked}/{count} routed. {blocked} blocked. See report.json.")
    return 3 if blocked else 0
