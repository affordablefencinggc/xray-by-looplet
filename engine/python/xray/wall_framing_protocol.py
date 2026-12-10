"""Bounded stdin/stdout bridge: measured walls -> a framed, tagged build, its quantities, and ONE pooled stock order.

The studio sends the lengths of the walls a user measured (each with the id of the measurement it came from) plus the wall height
and framing choices the user typed. Every wall is BUILT one component at a time by `xray.wall_frame` (pass 1, in memory): each stud,
plate piece, noggin and so on gets the next running tag of its kind (s1, s2, s3...) and a place on the wall. The quantities are counted
off that build. The recipe formulas in `xray.assemblies.expand_wall` are worked out separately and must agree with the count, or no
answer is returned. Then all walls are pooled and the tested cut optimiser (`xray.orders`) says what to buy, because ordering per
wall would over-buy offcuts. A drawing, DXF or 3D view is a later pass over the same list of parts.

A wall can also say which of its ends turn a corner (2 studs each), where other walls join it (extra studs each) and list its
openings: doors, windows and carport-size openings, each with a position, width, head height, sill height (0 for a door) and the
number of jack studs each side (1 single, 2 double, 3 triple). An opening gets a full-height stud and its jack studs each side, a
lintel from the lintel table in the rules, a sill trimmer when it is a window, and the straight-run studs that fall inside it become
cripples above (and below a window). A door cuts the bottom plate. Noggins stop at the jambs.

This is a RECIPE ESTIMATE, not a structural design. Lintel sizes come from the table in the rules (the builder's own table, not checked
against AS 1684.2:2021 (Australia) or an engineer). The measured lengths are evidence and never change; the height, centres and stock lengths are stated
inputs and defaults. Nothing here enters a quote or a takeoff total.

    request  (stdin, JSON):  {"schema": "xray.wall-framing-request/v2",
                              "walls": [{"id", "label", "lengthM", "frameDepthM", "corners"?: ["start"|"end"], "junctions"?: [atM],
                                         "openings"?: [{"label", "atM", "widthM", "headM", "sillM"?, "jacksPerSide"?: 1|2|3}]}, ...],
                              "heightM": 2.4, "studSize": "90x45" | "70x35", "doubleTopPlate": true, "staggerStuds": true, "staggerNoggings": true, "noggingRows": 1, "kerfM": 0,
                              "cornerStuds"?: 2, "junctionStuds"?: 2}
    stud centres follow the stud size: 600 mm for 90 mm studs, 450 mm for 70 mm studs
    response (stdout, JSON): {"schema": "xray.wall-framing/v2", ...}  or  {"error": "..."} with exit code 2
"""
from __future__ import annotations

import json
import math
import sys
from copy import deepcopy

from xray.assemblies import AU_TIMBER_STOCK_M, DEFAULT_WALL_CONFIG, Opening, WallInput, _up1, _up_mm, expand_wall
from xray.orders import MAX_EXACT_CUTLIST_PIECES, CannotSource, StockProfile, convert_uniform, pack_cutlist
from xray.wall_frame import FIXED_KINDS, NO_SECTION, PREFIX, count_by_kind, generate_wall, item_name, kind_of_item, new_counter, plate_pieces as _plate_pieces, tag_range, validate_openings

REQUEST_SCHEMA = "xray.wall-framing-request/v2"
RESPONSE_SCHEMA = "xray.wall-framing/v2"
MAX_REQUEST_BYTES = 512 * 1024
MIN_WALL_M = 0.1                 # shorter than this has no room for two studs and a noggin
MAX_WALLS = 500
MAX_OPENINGS_PER_WALL = 50
MAX_JUNCTIONS = 50
# The exact cut-list search is exponential: 12 mixed pieces take about 0.1 s per stock length, 14 take over a second and 18 take minutes.
# Beyond this the safe first-fit packing is used (always valid, and never buys fewer lengths than the true need).
MAX_EXACT_PACK_PIECES = 12
MAX_COMPONENTS_SHOWN = 6000      # the response stays small; the counting is always done on every wall
MAX_STOCK_M = max(AU_TIMBER_STOCK_M)
_ALLOWED_KEYS = {"schema", "walls", "heightM", "studSize", "plateStyle", "doubleTopPlate", "staggerStuds", "staggerNoggings", "noggingRows", "kerfM", "cornerStuds", "junctionStuds"}
# The builder's rule: 600 mm centres for 90 mm studs, 450 mm centres for 70 mm studs. It lives here once; the studio shows what came back.
STUD_SIZES = {
    "90x45": {"centreM": 0.6, "thicknessM": 0.045, "depthM": 0.09, "minimumPlateWidthM": 0.14, "recipe": "external_wall_90x45_MGP10"},
    "70x35": {"centreM": 0.45, "thicknessM": 0.035, "depthM": 0.07, "minimumPlateWidthM": 0.12, "recipe": "wall_70x35_MGP10"},
}
CENTRE_RULE = "600 mm centres per face for 90 mm studs, 450 mm centres per face for 70 mm studs"
_WALL_KEYS = {"id", "label", "lengthM", "frameDepthM", "corners", "junctions", "openings"}
_OPENING_KEYS = {"label", "atM", "widthM", "headM", "sillM", "jacksPerSide"}
EXCLUDED = ("a check of the lintel sizes against AS 1684.2:2021 (Australia) or an engineer (the sizes come from your table)", "bracing and tie-downs", "spans or any structural check")


class ProtocolError(ValueError):
    """Invalid request; nothing was calculated."""


def _number(value, label: str, low: float, high: float) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ProtocolError(f"{label} must be a finite number.")
    if not low <= value <= high:
        raise ProtocolError(f"{label} must be between {low:g} and {high:g}.")
    return float(value)


def _text(value, label: str, limit: int) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > limit or any(ord(c) < 32 for c in value):
        raise ProtocolError(f"{label} must be 1-{limit} printable characters.")
    return value


def _count(value, label: str, high: int, low: int = 0) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise ProtocolError(f"{label} must be a whole number from {low} to {high}.")
    return value


def _opening(raw, wall_n: int, n: int, wall_length: float, height: float) -> dict:
    where = f"Wall {wall_n}, opening {n}"
    if not isinstance(raw, dict) or set(raw) - _OPENING_KEYS or not {"widthM", "headM", "atM"} <= set(raw):
        raise ProtocolError(f"{where} is malformed.")
    width = _up_mm(_number(raw["widthM"], f"{where} width", 0.3, 12.0))
    if width > wall_length + 1e-9:
        raise ProtocolError(f"{where} is {width:g} m wide, wider than its {wall_length:g} m wall.")
    at = _number(raw["atM"], f"{where} position", 0.0, wall_length)
    if at + width > wall_length + 1e-9:
        raise ProtocolError(f"{where} runs past the end of the {wall_length:g} m wall (it starts {at:g} m along and is {width:g} m wide).")
    head = _up_mm(_number(raw["headM"], f"{where} head height", 0.6, height))
    sill = _up_mm(_number(raw.get("sillM", 0.0), f"{where} sill height", 0.0, height))
    return {"label": _text(raw.get("label", f"Opening {n}"), f"{where} label", 80), "atM": at, "widthM": width, "headM": head, "sillM": sill,
            "jacksPerSide": _count(raw.get("jacksPerSide", 2), f"{where} jack studs each side", 3, 1)}


def _corners(value, wall_n: int) -> list[str]:
    if not isinstance(value, list) or len(value) > 2 or len(set(map(str, value))) != len(value) or any(v not in ("start", "end") for v in value):
        raise ProtocolError(f"Wall {wall_n} corners must be start, end or both: the ends of this wall that turn a corner.")
    return list(value)


def _junctions(value, wall_n: int, length: float) -> list[float]:
    if not isinstance(value, list) or len(value) > MAX_JUNCTIONS:
        raise ProtocolError(f"Wall {wall_n} can have at most {MAX_JUNCTIONS} junctions.")
    return sorted(_number(at, f"Wall {wall_n} junction position", 0.0, length) for at in value)


def _build_config(raw: dict) -> dict:
    config = deepcopy(DEFAULT_WALL_CONFIG)
    config["corner_studs"] = _count(raw.get("cornerStuds", config["corner_studs"]), "Studs per corner", 6)
    config["junction_studs"] = _count(raw.get("junctionStuds", config["junction_studs"]), "Extra studs per junction", 6)
    size = raw.get("studSize", "90x45")
    if size not in STUD_SIZES:
        raise ProtocolError("Stud size must be 90x45 or 70x35.")
    chosen = STUD_SIZES[size]
    plate_style = raw.get("plateStyle", "staggered")
    if plate_style not in ("staggered", "single"):
        raise ProtocolError("plateStyle must be staggered or single.")
    min_plate = chosen["depthM"] if plate_style == "single" else chosen["minimumPlateWidthM"]
    config.update(section=size, plate_style=plate_style, stud_centre_m=chosen["centreM"], stud_thickness_m=chosen["thicknessM"], stud_depth_m=chosen["depthM"],
                  minimum_frame_depth_m=min_plate, frame_depth_m=min_plate,
                  plate_section=f"{round(min_plate * 1000):d}x{round(chosen['thicknessM'] * 1000):d}", recipe=chosen["recipe"])
    double = raw.get("doubleTopPlate", config["double_top_plate"])
    if double is not True:
        raise ProtocolError("The ribbon plate is a fixed framing rule; doubleTopPlate must be true.")
    config["double_top_plate"] = double
    stagger_studs = raw.get("staggerStuds", False if plate_style == "single" else config["stagger_studs"])
    if plate_style == "single":
        if not isinstance(stagger_studs, bool):
            raise ProtocolError("staggerStuds must be boolean.")
        config["stagger_studs"] = False
    else:
        if stagger_studs is not True:
            raise ProtocolError("Staggered stud rows are a fixed framing rule; staggerStuds must be true.")
        config["stagger_studs"] = stagger_studs
    stagger = raw.get("staggerNoggings", config["stagger_noggings"])
    if stagger is not True:
        raise ProtocolError("Staggered noggings are a fixed framing rule; staggerNoggings must be true.")
    config["stagger_noggings"] = stagger
    rows = raw.get("noggingRows", config["noggin_rows"])
    if isinstance(rows, bool) or not isinstance(rows, int) or not 0 <= rows <= 4:
        raise ProtocolError("Noggin rows must be a whole number from 0 to 4.")
    config["noggin_rows"] = rows
    config["kerf_m"] = _number(raw.get("kerfM", 0.0), "Saw kerf", 0.0, 0.01)
    return config


def parse_request(raw) -> tuple[list[dict], float, dict]:
    """Validate everything at the boundary; returns (walls, height_m, recipe config)."""
    if not isinstance(raw, dict) or set(raw) - _ALLOWED_KEYS or raw.get("schema") != REQUEST_SCHEMA:
        raise ProtocolError("Invalid wall framing request.")
    walls_in = raw.get("walls")
    if not isinstance(walls_in, list) or not walls_in:
        raise ProtocolError("Choose at least one measured wall.")
    if len(walls_in) > MAX_WALLS:
        raise ProtocolError(f"At most {MAX_WALLS} walls can be worked out at once.")
    height = _number(raw.get("heightM"), "Wall height", 1.8, MAX_STOCK_M)
    config = _build_config(raw)
    walls, seen = [], set()
    for n, wall in enumerate(walls_in, 1):
        if not isinstance(wall, dict) or set(wall) - _WALL_KEYS or not {"id", "lengthM", "frameDepthM"} <= set(wall):
            raise ProtocolError(f"Wall {n} is malformed.")
        wall_id = _text(wall["id"], f"Wall {n} id", 160)
        if wall_id in seen:
            raise ProtocolError(f"Wall id appears twice: {wall_id[:40]}.")
        seen.add(wall_id)
        label = _text(wall.get("label", wall_id), f"Wall {n} label", 200)
        length = _number(wall["lengthM"], f"Wall {n} length", MIN_WALL_M, 200.0)
        frame_depth = _number(wall["frameDepthM"], f"Wall {n} framing plate width", 0.07, 0.5)
        if frame_depth + 1e-9 < config["minimum_frame_depth_m"]:
            style_words = "single-plate walls" if config.get("plate_style") == "single" else "staggered rows"
            raise ProtocolError(f"Wall {n}: {config['section']} {style_words} need an inferred plate at least {config['minimum_frame_depth_m'] * 1000:g} mm wide.")
        openings_in = wall.get("openings", [])
        if not isinstance(openings_in, list) or len(openings_in) > MAX_OPENINGS_PER_WALL:
            raise ProtocolError(f"Wall {n} can have at most {MAX_OPENINGS_PER_WALL} openings.")
        openings = sorted((_opening(item, n, k, length, height) for k, item in enumerate(openings_in, 1)), key=lambda o: o["atM"])
        junctions = _junctions(wall.get("junctions", []), n, length)
        try:
            validate_openings(length, height, [_as_opening(o) for o in openings], config, junctions)
        except ValueError as error:
            raise ProtocolError(f"Wall {n}: {error}") from error
        walls.append({"id": wall_id, "label": label, "lengthM": length, "frameDepthM": frame_depth, "corners": _corners(wall.get("corners", []), n),
                      "junctions": junctions, "openings": openings})
    return walls, height, config


def _as_opening(o: dict) -> Opening:
    return Opening(label=o["label"], width_m=o["widthM"], head_m=o["headM"], jacks_per_side=o["jacksPerSide"], at_m=o["atM"], sill_m=o["sillM"])


def _profile(name: str, config: dict) -> StockProfile:
    return StockProfile(name, preferred=tuple(config["stud_stock_m"]), kerf_m=float(config["kerf_m"]))


def _order_row(item: str, result, note: str) -> dict:
    return {
        "item": item, "unit": "stock lengths", "orderQty": int(result.order_qty), "method": result.method, "yieldPct": round(result.yield_pct, 1),
        "purchase": [{"stockLengthM": p.stock_length_m, "count": int(p.count), "orderedM": round(p.stock_length_m * p.count, 6), "offcutM": round(p.offcut_m, 6)}
                     for p in result.purchase],
        "notes": note,
    }


def _first_fit_descending(pieces: list[float], stock: float, kerf: float) -> list[list[float]]:
    """Valid but not always optimal, so it can only order the same or MORE than the best packing: safe for ordering."""
    bins: list[list[float]] = []
    for piece in sorted(pieces, reverse=True):
        for entry in bins:
            if sum(entry) + kerf * len(entry) + piece <= stock + 1e-9:
                entry.append(piece)
                break
        else:
            bins.append([piece])
    return bins


def pack_pieces(members: list[float], stocks: list[float], kerf: float) -> tuple[float, list[list[float]], str]:
    """Pack real pieces into whole stock lengths of ONE length, choosing the length that buys the least timber (then the fewest pieces).
    Exact up to MAX_EXACT_PACK_PIECES, first-fit beyond it (never fewer than the true need)."""
    best = None
    for stock in stocks:
        if stock + 1e-9 < max(members):
            continue
        exact = len(members) <= min(MAX_EXACT_PACK_PIECES, MAX_EXACT_CUTLIST_PIECES)
        bins = [list(b.pieces) for b in pack_cutlist(members, stock, kerf)] if exact else _first_fit_descending(members, stock, kerf)
        key = (round(len(bins) * stock, 6), len(bins), -stock)
        if best is None or key < best[0]:
            best = (key, stock, bins, "cut-list-exact" if exact else "cut-list-first-fit")
    if best is None:
        raise CannotSource(f"a {max(members):g} m piece is longer than every stock length")
    return best[1], best[2], best[3]


def pack_plates(walls: list[dict], plate_rows: int, config: dict) -> tuple[float, list[list[float]], str]:
    """Pack the real plate pieces (each wall, once per plate row) into whole stock lengths; returns (stock length, bins, method).

    Packing the actual pieces, not just their total, is the safe way to order: a sum such as 3 x 4 m = 12 m looks like two 6 m lengths but is
    three. Walls are only split where a single wall is longer than the longest stock."""
    stocks = sorted(float(m) for m in config["plate_stock_m"])
    members = [piece for wall in walls for piece in _plate_pieces(wall["lengthM"], stocks[-1]) * plate_rows]
    return pack_pieces(members, stocks, float(config["kerf_m"]))


def _cut_list_order(item: str, lengths: list[float], stocks, config: dict, note: str) -> dict:
    stock, bins, method = pack_pieces(lengths, sorted(float(m) for m in stocks), float(config["kerf_m"]))
    used = sum(sum(b) for b in bins)
    ordered = round(stock * len(bins), 6)
    return {
        "item": item, "unit": "stock lengths", "orderQty": len(bins), "method": method, "yieldPct": round(100.0 * used / ordered, 1),
        "purchase": [{"stockLengthM": stock, "count": len(bins), "orderedM": ordered, "offcutM": max(round(ordered - used, 6), 0.0) + 0.0}],
        "notes": note.replace("{n}", str(len(lengths))).replace("{stock}", f"{stock:g}"),
    }


def _lintel_orders(parts: list[dict]) -> list[dict]:
    """Lintels are ordered to length, one row per kind (sku), grouped by length. Supplier length increments are not applied."""
    by_sku: dict[str, dict[float, int]] = {}
    for part in parts:
        by_sku.setdefault(part["sku"], {}).setdefault(part["lengthM"], 0)
        by_sku[part["sku"]][part["lengthM"]] += 1
    rows = []
    for sku, lengths in sorted(by_sku.items()):
        rows.append({
            "item": f"lintel {sku}", "unit": "stock lengths", "orderQty": sum(lengths.values()), "method": "cut-to-order", "yieldPct": 100.0,
            "purchase": [{"stockLengthM": length, "count": count, "orderedM": round(length * count, 6), "offcutM": 0.0} for length, count in sorted(lengths.items())],
            "notes": "ordered to length (supplier length increments are not applied); the size comes from your lintel table and must be confirmed against AS 1684 or an engineer",
        })
    return rows


def _fmt(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else f"{v:g}"


def _rows_for_wall(item: WallInput, config: dict, section: str, parts: list[dict], summary: dict, index: int) -> list[dict]:
    """The wall's quantity rows. The recipe formulas and the build are two routes to the same numbers; if they disagree nothing is returned."""
    built = count_by_kind(parts)
    rows = [{"item": q.item, "qty": q.qty, "unit": q.unit, "formula": q.formula, "tier": q.tier, "kind": kind_of_item(q.item)} for q in expand_wall(item, config)]
    # expand_wall names its recipe rows for the default stud size. When the request is for another size, name them for that size, or the
    # rows below are looked up under a name that is not there and the whole wall fails with a KeyError.
    default_section = DEFAULT_WALL_CONFIG["section"]
    if section != default_section:
        for row in rows:
            if row["kind"] not in NO_SECTION and row["item"] == item_name(row["kind"], default_section):
                row["item"] = item_name(row["kind"], section)
    by_item = {row["item"]: row for row in rows}
    length, height, per = float(item.length_m), float(item.height_m), int(config["fixings_per_stud"])
    fixed_pieces = sum(built[kind] for kind in FIXED_KINDS)
    by_item[item_name("fixing", section)].update(qty=_up1(built["fixing"]), tier="reconciled", formula=(
        f"{fixed_pieces} generated stud-like members x {per} per member = {built['fixing']} fixings"))
    counted_extra_kinds = (
        ("corner", "corner studs"),
        ("junction", "junction studs"),
        ("king", "full-height studs beside openings"),
        ("jack", "jack studs supporting lintels"),
    )
    for kind, description in counted_extra_kinds:
        if built[kind]:
            rows.append({"item": item_name(kind, section), "qty": _up1(built[kind]), "unit": "ea",
                         "formula": f"{built[kind]} individually generated {description}", "tier": "single-source", "kind": kind})
    plate_m = sum(p["lengthM"] for p in parts if p["kind"] == "plate")
    plate_rows = 3 if config["double_top_plate"] else 2
    if item.openings:
        doors = sum(1 for o in item.openings if not o.sill_m)
        stud = by_item[item_name("stud", section)]
        stud.update(qty=_up1(built["stud"]), tier="reconciled", formula=(
            f"two staggered faces at maximum {_fmt(config['stud_centre_m'])} m centres = {summary['positions']} positions; {summary['merged']} merge with opening members "
            f"and {summary['inside']} fall inside an opening (cut into cripples where there is room), leaving {built['stud']} full-height @ {_fmt(height)} m"))
        by_item[f"wall plates {config['plate_section']}"].update(qty=_up1(plate_m), formula=(
            f"{plate_rows} rows x {_fmt(length)} m = {_fmt(plate_rows * length)} lm, the bottom row cut at {doors} door(s): {_fmt(plate_m)} lm of plate in "
            f"{built['plate']} piece(s)"))
        by_item[item_name("noggin", section)].update(qty=_up1(built["noggin"]), formula=(
            f"{built['noggin']} noggins between the studs that are there at each of {int(config['noggin_rows'])} row height(s), stopped at the jambs and left out of the openings"))
        for kind, text in (("crip_over", "stud positions inside openings, cut from the top of the lintel to the top plate"),
                           ("crip_under", "stud positions under windows, cut from the floor to the underside of the sill"),
                           ("sill", "window sill trimmer(s), each the clear width of its window")):
            if built[kind]:
                rows.append({"item": item_name(kind, section), "qty": _up1(built[kind]), "unit": "ea", "formula": f"{built[kind]} {text}", "tier": "single-source", "kind": kind})
        lintels = [p for p in parts if p["kind"] == "lintel"]
        notes = [f"{p['opening']}: {_fmt(p['lengthM'])} m, {p['depthM'] * 1000:g} mm deep, {p['sku']}" + (" (wider than your table: engineered, not sized)" if p["engineered"] else "") for p in lintels]
        rows.append({"item": item_name("lintel", section), "qty": _up1(len(lintels)), "unit": "ea", "formula": "; ".join(notes) + " (each the clear width plus its jack studs both ends)",
                     "tier": "needs-human", "kind": "lintel"})
    for row in rows:
        kind = row["kind"]
        if kind in ("sill", "lintel", "crip_over", "crip_under"):
            continue
        if kind == "fixing":
            if built[kind] != row["qty"]:
                raise RuntimeError(f"Wall {index}: {built[kind]} fixings are tagged on generated members but the quantity row says {row['qty']}; nothing is returned.")
            continue
        if kind == "plate":
            if plate_m < plate_rows * length - sum(o.width_m for o in item.openings if not o.sill_m) - 1e-6:
                raise RuntimeError(f"Wall {index}: the plates built are shorter than the wall needs.")
        else:
            # Where two studs touch (a very short last bay) no noggin fits, so the build has fewer than the formula's one per bay.
            expected = row["qty"] - (summary["touching"] * int(config["noggin_rows"]) if kind == "noggin" and not item.openings else 0)
            if built[kind] != expected:
                raise RuntimeError(f"Wall {index}: {built[kind]} {kind} parts were built but the recipe formula says {expected}; nothing is returned rather than a count that disagrees with the build.")
            if kind == "noggin" and not item.openings and summary["touching"]:
                row.update(qty=_up1(built[kind]), formula=f"{row['formula']}; {summary['touching']} bay(s) have studs touching, so no noggin fits there: {built[kind]} built")
    for row in rows:
        row["ids"] = tag_range(parts, row["kind"])
    return rows


def work_out(walls: list[dict], height_m: float, config: dict) -> dict:
    """Build every wall component by component (each tagged with its running number), count what was built, check the count against the
    recipe formulas, then work out one pooled order for the whole job."""
    per_wall, totals, everything, plate_stock_by_size = [], {}, [], {}
    counter, shown = new_counter(), 0
    section = config["section"]
    for index, wall in enumerate(walls, 1):
        item = WallInput(length_m=wall["lengthM"], height_m=height_m, evidence=(wall["id"],), label=f"w{index}", corners=tuple(wall["corners"]),
                         junctions=tuple(wall["junctions"]), openings=tuple(_as_opening(o) for o in wall["openings"]))
        plate_section = f"{round(wall['frameDepthM'] * 1000):d}x{round(config['stud_thickness_m'] * 1000):d}"
        wall_config = {**config, "frame_depth_m": wall["frameDepthM"], "plate_section": plate_section}
        parts, summary = generate_wall(item, wall_config, counter)
        everything += parts
        plate_stock_by_size.setdefault(plate_section, []).extend(part["lengthM"] for part in parts if part["kind"] == "plate")
        entries = _rows_for_wall(item, wall_config, section, parts, summary, index)
        for row in entries:
            total = totals.setdefault(row["item"], {"item": row["item"], "qty": 0.0, "unit": row["unit"], "walls": 0, "kind": row["kind"]})
            total["qty"] = _up1(total["qty"] + row["qty"])
            total["walls"] += 1
        keep = shown + len(parts) <= MAX_COMPONENTS_SHOWN
        shown += len(parts) if keep else 0
        per_wall.append({"id": wall["id"], "label": wall["label"], "lengthM": wall["lengthM"], "frameDepthM": wall["frameDepthM"], "corners": list(wall["corners"]),
                         "junctions": list(wall["junctions"]), "openings": list(wall["openings"]),
                         "rows": [{key: row[key] for key in ("item", "qty", "unit", "formula", "tier", "ids")} for row in entries],
                         "components": parts if keep else [], "componentsOmitted": not keep})
    for total in totals.values():
        kind = total.pop("kind")
        last = counter[kind]
        total["ids"] = "" if not last else f"{PREFIX[kind]}1" if last == 1 else f"{PREFIX[kind]}1-{PREFIX[kind]}{last}"

    centre, thickness = float(config["stud_centre_m"]), float(config["stud_thickness_m"])
    stocks = config["stud_stock_m"]
    kind_parts = lambda *kinds: [p for p in everything if p["kind"] in kinds]  # noqa: E731
    # Every full-height stud (the straight run, corners, junctions and the stud beside each opening) is one pooled order.
    full = [item_name(kind, section) for kind in ("stud", "corner", "junction", "king")]
    studs = int(round(sum(totals[name]["qty"] for name in full if name in totals)))
    extra = [f"{int(round(totals[name]['qty']))} {name.rsplit(' ', 1)[0]}" for name in full[1:] if name in totals]
    noggins = kind_parts("noggin")
    try:
        order = [
            _order_row(item_name("stud", section), convert_uniform(height_m, studs, _profile("stud", config)),
                       f"{studs} studs cut to {height_m:g} m, all walls pooled" + (f" (including {', '.join(extra)})" if extra else "")),
        ]
        for plate_section, plate_lengths in sorted(plate_stock_by_size.items()):
            order.append(_cut_list_order(f"wall plates {plate_section}", plate_lengths, config["plate_stock_m"], config,
                                         "{n} inferred wide plate piece(s) (bottom, top and ribbon rows; bottom cut at doors) packed into {stock} m lengths; a wall is split only where it exceeds stock length"))
        if noggins:
            longest = max(p["lengthM"] for p in noggins)
            order.append(_order_row(item_name("noggin", section), convert_uniform(longest, len(noggins), _profile("noggin", config)),
                                    f"{len(noggins)} noggins, each cut to its gap and ordered at the longest ({longest:g} m), all walls pooled"))
        for kind, label, note in (("jack", "jack studs", "{n} jack studs of mixed head heights packed as a cut list into {stock} m lengths"),
                                  ("crip_over", None, None), ("sill", "sill trimmers", "{n} sill trimmers packed as a cut list into {stock} m lengths")):
            if kind == "crip_over":
                lengths = [p["lengthM"] for p in kind_parts("crip_over", "crip_under")]
                if lengths:
                    order.append(_cut_list_order(f"cripple studs {section}", lengths, stocks, config, "{n} cripple studs above openings and below windows packed as a cut list into {stock} m lengths"))
                continue
            lengths = [p["lengthM"] for p in kind_parts(kind)]
            if lengths:
                order.append(_cut_list_order(item_name(kind, section), lengths, stocks, config, note))
        order += _lintel_orders(kind_parts("lintel"))
    except CannotSource as error:
        raise ProtocolError(f"The stock lengths cannot supply this job: {error}") from error

    return {
        "schema": RESPONSE_SCHEMA,
        "status": "recipe-estimate",
        "recipe": {
            "name": config["recipe"], "defaultsDate": config["date"], "heightM": height_m, "studSize": section, "studCentreM": centre,
            "studThicknessM": thickness, "centreRule": CENTRE_RULE,
            "plateStyle": config.get("plate_style", "staggered"),
            "doubleTopPlate": bool(config["double_top_plate"]), "staggerStuds": bool(config["stagger_studs"]), "staggerNoggings": bool(config["stagger_noggings"]),
            "noggingRows": int(config["noggin_rows"]), "kerfM": float(config["kerf_m"]),
            "stockLengthsM": list(config["stud_stock_m"]),
            "cornerStuds": int(config["corner_studs"]), "junctionStuds": int(config["junction_studs"]), "fullHeightStudsPerSide": int(config["king_studs_per_side"]),
        },
        "tags": {kind: prefix for kind, prefix in PREFIX.items()},
        "walls": per_wall,
        "totals": list(totals.values()),
        "order": order,
        "assumptions": [
            "Measured wall lengths come from your takeoff and are not changed. Height, stud size, plate rows, noggin rows and kerf are the values you chose.",
            (f"Configured user framing rules add a second top-plate member as the ribbon plate, lay studs flat so their {config['stud_depth_m'] * 1000:g} mm dimension runs along the wall, stagger the two stud faces by half a centre, and alternate each noggin above and below its row centreline. The inferred plate is at least {config['minimum_frame_depth_m'] * 1000:g} mm wide. "
             "These inferred presentation parts are not source-proven construction details or an acoustic, structural or code-compliance design."),
            f"Stud centres follow your rule: {CENTRE_RULE}. This job uses {section} studs at {centre * 1000:g} mm centres per face; timber grade (recipe default MGP10) is not checked.",
            f"Recipe {config['recipe']} with stock lengths {', '.join(f'{m:g}' for m in config['stud_stock_m'])} m (defaults dated {config['date']}); change them if your supplier differs.",
            "Spacings are maximums, so every count rounds UP on each face; every generated stud row member, plate piece and noggin is individually tagged and counted. Four fixings are counted per stud-like piece. Nothing is rounded down.",
            "Every quantity is counted off components that were generated one at a time, each tagged with the next number of its kind (s stud, c corner, j junction, k full-height beside an opening, jk jack, ca cripple above, cb cripple below, "
            "sl sill, l lintel, p plate piece, n noggin, f fixing) and placed on its wall; the highest tag of a kind is its total. The recipe formulas are worked out separately and must agree with the count, or no answer is given.",
            "Plates are ordered by packing the real plate pieces into whole stock lengths, not from their total, so the order cannot be short. Jack studs, cripples and sills are cut lists of their own lengths.",
            f"Corners, junctions and openings are only what you entered (tick each corner on one wall only): {config['corner_studs']} studs at every corner and {config['junction_studs']} extra studs at every junction; "
            f"for every opening {config['king_studs_per_side']} full-height stud each side outside the jack studs you chose (1 single, 2 double, 3 triple) each side, cut to the head height. "
            "Wide windows and carport openings are doubled or tripled up by you.",
            "A straight-run stud that lands on an opening's own studs is not built twice; one that lands inside an opening keeps its place in the grid as cripples above the lintel (and below a window's sill), so cladding and lining joints still land on timber.",
            "Lintels come from the span table in the rules, which is the table you supplied. It is NOT checked against AS 1684 or an engineer, so every lintel is marked needs-human; an opening wider than the table is flagged, not sized.",
            "NOT included: " + "; ".join(EXCLUDED) + ".",
            "This is a recipe estimate for ordering discussion. It is not a structural design and is not added to your quote or takeoff totals.",
        ],
    }


def main() -> int:
    try:
        raw = sys.stdin.buffer.read(MAX_REQUEST_BYTES + 1)
        if len(raw) > MAX_REQUEST_BYTES:
            raise ProtocolError("The wall framing request is too large.")
        walls, height, config = parse_request(json.loads(raw))
        sys.stdout.write(json.dumps(work_out(walls, height, config), separators=(",", ":"), allow_nan=False))   # ASCII-escaped: a piped Windows stdout is not UTF-8
        return 0
    except (ProtocolError, json.JSONDecodeError, UnicodeDecodeError) as error:
        sys.stdout.write(json.dumps({"error": str(error)[:500]}, separators=(",", ":")))
        return 2
    except Exception as error:  # never a raw traceback across the bridge
        sys.stdout.write(json.dumps({"error": f"Wall framing failed ({type(error).__name__}); nothing was calculated."}, separators=(",", ":")))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
