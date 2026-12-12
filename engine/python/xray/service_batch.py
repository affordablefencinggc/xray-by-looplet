"""Coordinate ordered local service zones on a common XYZ millimetre datum."""
import argparse
import csv
import hashlib
import io
import json
import re
from pathlib import Path
import sys

from . import services
from .service_exchange import export_dxf, export_glb

REPORT = "xray.service-batch-report/v1"
MAX_ZONES = 64
MAX_OUTPUT = 128 * 1024 * 1024


def _json(data):
    return (json.dumps(data, allow_nan=False, sort_keys=True, separators=(",", ":")) + "\n").encode()


def _sha(raw):
    return hashlib.sha256(raw).hexdigest()


def _check(value, message):
    if not value:
        raise ValueError(message)


def _validate(project):
    keys = {"schema", "id", "revision", "units", "zones"}
    _check(isinstance(project, dict) and project.keys() == keys and
           project["schema"] == "xray.service-batch/v1" and project["units"] == "mm",
           "Expected xray.service-batch/v1 in mm.")
    services._id(project["id"], set())
    _check(type(project["revision"]) is int and project["revision"] > 0, "Expected a positive batch revision.")
    zones = project["zones"]
    _check(isinstance(zones, list) and 1 <= len(zones) <= MAX_ZONES, "Choose 1–64 zones.")
    fixed = []
    seen = set()
    for zone in zones:
        _check(isinstance(zone, dict) and zone.keys() == {"id", "request"}, "Expected zone id and request.")
        name, spec = services._id(zone["id"], seen), zone["request"]
        _check(isinstance(spec, dict) and isinstance(spec.get("services"), list)
               and 1 <= len(spec["services"]) <= 32 and isinstance(spec.get("obstacles"), list)
               and len(spec["obstacles"]) <= 256, f"{name} needs 1–32 services and up to 256 obstacles.")
        ids = set()
        for obj in spec["services"] + spec["obstacles"]:
            _check(isinstance(obj, dict), f"Invalid item in {name}.")
            services._id(obj.get("id"), ids)
        # A malformed fixed exclusion must stop the entire batch. It might affect an earlier zone.
        for item in spec["obstacles"]:
            _check(item.keys() == {"id", "box"}, f"Unknown obstacle field in {name}.")
            fixed.append((name, item["id"], services._box(item["box"])))
    return fixed


def _effective(zone, fixed, prior):
    """Include overlapping fixed boxes and accepted earlier runs, never blocked runs."""
    name, spec = zone["id"], zone["request"]
    bounds = services._box(spec["bounds"])
    clearance = services._mm(spec["clearance"], 0)
    obstacles = list(spec["obstacles"])
    refs = {}
    ids = {item["id"].upper() for item in obstacles + spec["services"]}

    def include(source, box, extra):
        if services._gap(bounds, box) > clearance + extra:
            return
        # Compact deterministic aliases fit the single-zone engine's 20-character ID limit.
        alias = "B-" + _sha(source.encode())[:16]
        _check(alias.upper() not in ids, "Generated obstacle ID collision.")
        ids.add(alias.upper())
        refs[alias] = source
        expanded = services._expand(box, (extra,)*3)
        # Padding can leave the representable domain. Never clip to zone bounds,
        # where a nearby external exclusion may still constrain an edge.
        obstacles.append({"id": alias, "box": [
            [max(-services.MAX_MM, min(services.MAX_MM, v)) for v in corner] for corner in expanded]})
        _check(len(obstacles) <= 256, "Overlapping exclusions exceed 256. Split the zone.")

    for other, item, box in fixed:
        if other != name:
            include(f"{other}/{item}", box, 0)
    for label, box, earlier_clearance in prior:
        include(label, box, max(0, earlier_clearance - clearance))
    return dict(spec, obstacles=obstacles), refs


def _csv(rows, fields):
    buf = io.StringIO(newline="")
    writer = csv.DictWriter(buf, fieldnames=fields, extrasaction="ignore", lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue().encode()


def _extent(zones):
    valid = [zone["bounds"] for zone in zones if "bounds" in zone]
    if not valid:
        return None
    return [[op(box[side][axis] for box in valid) for axis in range(3)]
            for side, op in enumerate((min, max))]


def _rollup(rows):
    totals = {}
    for row in rows:
        if row["status"] == "routed":
            trade = row["trade"]
            _check(trade in services.TRADES, "Invalid routed trade.")
            totals[trade] = totals.get(trade, 0) + row["lengthMm"]
    blocked = [r["label"] for r in rows if r["status"] == "blocked"]
    failed = [r["label"] for r in rows if r["status"] == "failed"]
    return dict(status="failed" if failed else "incomplete" if blocked else "routed",
                blocked=blocked, failed=failed, routedCount=len(rows)-len(blocked)-len(failed),
                routedLengthMmByTrade=totals, routedLengthMm=sum(totals.values()) if totals else None)


def _compare(report, previous):
    _check(isinstance(previous, dict) and previous.get("schema") == REPORT and previous.get("units") == "mm"
           and previous.get("id") == report["id"] and type(previous.get("revision")) is int
           and 0 < previous["revision"] < report["revision"], "Compare an earlier report for this batch ID.")

    def index(data):
        rows = {}
        _check(isinstance(data.get("services"), list) and 1 <= len(data["services"]) <= 32*MAX_ZONES,
               "Expected a service list in comparison.")
        seen = set()
        for r in data["services"]:
            _check(isinstance(r, dict) and isinstance(r.get("label"), str), "Invalid service in comparison.")
            label = r["label"]
            parts = label.split("/")
            _check(len(parts) == 2 and label.upper() not in seen and parts == [r.get("zone"), r.get("id")],
                   "Invalid or repeated service label in comparison.")
            seen.add(label.upper())
            for part in parts:
                services._id(part, set())
            length = r["lengthMm"]
            if r["status"] == "routed":
                points = r["points"]
                _check(isinstance(points, (list, tuple)) and len(points) >= 2 and
                       all(isinstance(p, (list, tuple)) and len(p) == 3 and all(type(v) is int for v in p)
                           for p in points) and points[0] == r["start"] and points[-1] == r["end"] and
                       all(sum(a != b for a, b in zip(p, q)) == 1 for p, q in zip(points, points[1:])),
                       "Invalid route geometry in comparison.")
                _check(all((b-a)*(c-b) >= 0 for p, q, r2 in zip(points, points[1:], points[2:])
                           for a, b, c in zip(p, q, r2)), "Route reverses along the same axis in comparison.")
                _check(type(length) is int and length > 0 and length == sum(
                    sum(abs(a-b) for a, b in zip(p, q)) for p, q in zip(points, points[1:])),
                    "Invalid routed length in comparison.")
            else:
                _check(r["status"] in ("failed", "blocked") and length is None,
                       "Invalid incomplete route in comparison.")
            rows[label] = r
        _check(all(key in data and _json(data[key]) == _json(expected)
                   for key, expected in _rollup(data["services"]).items()),
               "Route counts, status or measured totals disagree with the comparison report.")
        return rows

    old, new = index(previous), index(report)
    changes = []
    for label in sorted(old.keys() | new.keys()):
        a, b = old.get(label, {}), new.get(label, {})
        before, after = a.get("lengthMm"), b.get("lengthMm")
        if not a or not b:
            change = "added" if b else "removed"
        elif a["status"] != b["status"]:
            change = "status"
        elif any(_json(a.get(k)) != _json(b.get(k))
                 for k in ("trade", "points", "size", "start", "end", "via", "reason", "terminalBlockers")):
            change = "changed"
        else:
            change = "unchanged"
        changes.append(dict(label=label, change=change, before=a.get("status"), after=b.get("status"),
                            beforeMm=before, afterMm=after,
                            deltaMm=after-before if before is not None and after is not None else None))
    return dict(revision=previous["revision"], reportSha256=_sha(_json(previous)), changes=changes,
                comparableDeltaMm=sum(c["deltaMm"] for c in changes if c["deltaMm"] is not None),
                comparableCount=sum(c["deltaMm"] is not None for c in changes))


def build_batch(project, design=None, previous=None):
    """Return (report, files) without writing or changing inputs. All zones share a datum."""
    fixed = _validate(project)
    design_digest = _sha(_json(design)) if design is not None else None
    rows, zones, prior, outputs = [], [], [], {}
    design_details = {}
    geometry = {f"{zone}/{label}": dict(id=f"{zone}/{label}", trade="obstacle", box=box)
                for zone, label, box in fixed}
    total_bytes = 0
    for zone in project["zones"]:
        name = zone["id"]
        prefix = f"zone-{name}/"
        try:
            spec, refs = _effective(zone, fixed, prior)
            raw = _json(spec)
            report, files = services.build(spec, design, _sha(raw), design_digest, "canonical-json-sorted-ascii-lf")
        except (ValueError, KeyError, TypeError, IndexError, AttributeError) as exc:
            reason = str(exc) if isinstance(exc, ValueError) else "Invalid zone request or design fields."
            zones.append(dict(id=name, status="failed", reason=reason))
            for item in zone["request"]["services"]:
                trade = item.get("trade")
                rows.append(dict(label=f"{name}/{item['id']}", id=item["id"], zone=name, status="failed",
                                 trade=trade if trade in services.TRADES else None, lengthMm=None, reason=reason))
            continue

        files["request.json"] = raw
        if design is not None:
            design_details = {key: report[key] for key in ("design", "unmodelledLists", "scope")}
        total_bytes += sum(map(len, files.values()))
        _check(total_bytes <= MAX_OUTPUT, "Batch output exceeds 128 MiB. Split the project.")
        outputs.update({prefix+key: value for key, value in files.items()})
        zones.append(dict(id=name, status=report["status"], report=prefix+"report.json",
                          bounds=report["bounds"], clearance=report["clearance"],
                          routedLengthMm=report["routedLengthMm"], obstacleReferences=refs))
        for obj in report["obstacles"]:
            if obj["id"].upper().startswith("XR-"):
                geometry[obj["id"]] = obj

        def qualified(key):
            return refs.get(key, key if key.startswith("XR-") else f"{name}/{key}")

        for item in report["services"]:
            label = f"{name}/{item['id']}"
            row = dict(item, label=label, zone=name)
            if "terminalBlockers" in row:
                row["terminalBlockers"] = [qualified(k) for k in row["terminalBlockers"]]
            waypoint = re.fullmatch(r"(Waypoint \d+ lacks clearance from )([A-Za-z0-9_-]+)\.", row.get("reason", ""))
            if waypoint:
                row["reason"] = waypoint[1] + qualified(waypoint[2]) + "."
            if row.get("nearestPrevious"):
                nearest = row["nearestPrevious"]
                row["nearestPrevious"] = dict(nearest, id=qualified(nearest["id"]))
            rows.append(row)
            if item["status"] != "routed":
                continue
            geometry[label] = dict(item, id=label)
            half = tuple((v+1)//2 for v in item["size"])
            for index, (a, b) in enumerate(zip(item["points"], item["points"][1:]), 1):
                prior.append((f"{label}#{index}", services._leg(a, b, half), report["clearance"]))

    summary = dict(schema=REPORT, id=project["id"], revision=project["revision"], units="mm",
                   inputSha256=_sha(_json(project)), designSha256=design_digest, hashBasis="canonical-json-sorted-ascii-lf",
                   zones=zones, bounds=_extent(zones), services=rows,
                   obstacles=[item for item in geometry.values() if item["trade"] == "obstacle"],
                   **_rollup(rows),
                   scope="Ordered geometric drafts only. Missing routes have no quantity. No engineering validation.")
    if design_details:
        summary.update(design=design_details["design"], unmodelledLists=design_details["unmodelledLists"])
        summary["scope"] += " " + design_details["scope"]
    outputs["schedule.csv"] = _csv(rows, ["label", "trade", "status", "lengthMm", "bends", "detourMm", "reason"])
    if geometry:
        outputs["coordination.dxf"] = export_dxf(list(geometry.values()))
        outputs["coordination.glb"] = export_glb(list(geometry.values()))
    if previous is not None:
        comparison = _compare(summary, previous)
        summary["comparison"] = comparison
        outputs["delta.csv"] = _csv(comparison["changes"], ["label", "change", "before", "after", "beforeMm", "afterMm", "deltaMm"])
    summary["sha256"] = {key: _sha(value) for key, value in outputs.items()}
    outputs["report.json"] = _json(summary)
    _check(sum(map(len, outputs.values())) <= MAX_OUTPUT, "Batch output exceeds 128 MiB. Split the project.")
    return summary, outputs


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("request", type=Path)
    parser.add_argument("--design", type=Path)
    parser.add_argument("--compare", type=Path, help="Earlier batch report.json for the same project")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        _check(not args.out.exists(), "Choose a new output directory. Existing outputs are preserved.")
        project, _ = services._read(args.request, 8*1024*1024)
        design = services._read(args.design, 16*1024*1024)[0] if args.design else None
        previous = services._read(args.compare, MAX_OUTPUT)[0] if args.compare else None
        _check(not args.design or isinstance(design, dict), "Invalid design file.")
        _check(not args.compare or isinstance(previous, dict), "Invalid comparison file.")
        report, files = build_batch(project, design, previous)
        args.out.mkdir()
        for name, data in files.items():
            dest = args.out / name
            dest.parent.mkdir(exist_ok=True)
            with dest.open("xb") as output:
                output.write(data)
    except (ValueError, OSError, KeyError, TypeError, AttributeError, RecursionError, OverflowError) as exc:
        print(f"Batch failed. {exc}", file=sys.stderr)
        return 2
    print(f"{len(report['zones'])} zones. {report['routedCount']}/{len(report['services'])} routed. "
          f"{len(report['blocked'])} blocked. {len(report['failed'])} failed. See report.json.")
    return 2 if report["failed"] else 3 if report["blocked"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
