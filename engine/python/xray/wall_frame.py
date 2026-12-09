"""wall_frame.py - build a framed wall one component at a time, each with a running tag and a position.

The takeoff is meant to fall out of the build: as the wall is generated every stud, plate, noggin and fixing is given the
next number of its kind (s1, s2, s3 for studs; jk1, jk2 for jack studs; n1.. for noggins; f1.. for fixings) and a position on
the wall, and a quantity is simply how many of that kind were built. The same tag is what a drawing or the 3D wireframe puts at the
same position, so every counted item can be found.

Tags run on across walls in build order, so after the last wall the highest number of a kind IS the total (s60 means 60 studs).

Everything is worked out in the wall's own flat space first (x along the wall from its start, z up from the underside of the studs,
metres) and only then placed anywhere else, so openings are punched by interval clipping rather than by cutting finished geometry
(which would leave gaps in the running numbers). It is a two-pass design: this module builds the lightweight list of parts in memory;
a drawing, DXF or 3D view is a later pass over that list.

    stud     s   two staggered face rows at the chosen centres: each timber is laid flat with its deep dimension along the wall
    corner   c   2 (the builder's number) beside the end stud at each end that turns a corner
    junction j   extra studs centred where another wall connects
    king     k   a full-height stud outside the jack studs on each side of an opening
    jack     jk  the studs that carry the lintel: single, double or triple each side, cut to the opening's head height
    crip_over  ca   a straight-run stud that fell inside an opening, cut to run from the top of the lintel to the top plate
    crip_under cb   the same under a window, from the floor to the underside of the sill
    sill     sl  the window sill trimmer
    lintel   l   one per opening, sized from the lintel table in the rules (your table: not checked against AS 1684)
    plate    p   one piece per plate row per stock length (a long wall is joined; the bottom plate is cut at doors)
    noggin   n   between neighbouring studs, stopped at the jambs and left out of the opening itself
    fixing   f   four per stud-like piece (two at each end), tagged on the piece that carries them

A straight-run stud that lands on the studs beside an opening is not built a second time (the opening's own studs are there), and
one that lands inside an opening is not deleted: the grid is kept, so it becomes the cripples above (and, under a window, below).
Positions are drawing aids; the quantities come from the counts and lengths and are never rounded down.
"""
from __future__ import annotations

import math

from xray.assemblies import WallInput
from xray.wall_grid import single_stud_row, staggered_stud_rows

PREFIX = {"stud": "s", "corner": "c", "junction": "j", "king": "k", "jack": "jk", "crip_over": "ca", "crip_under": "cb",
          "sill": "sl", "lintel": "l", "plate": "p", "noggin": "n", "fixing": "f"}
FIXED_KINDS = ("stud", "corner", "junction", "king", "jack", "crip_over", "crip_under")      # the pieces that carry stud-to-plate fixings
VERTICAL_KINDS = FIXED_KINDS
# How a row of quantities is named, by the kind of component that is counted to produce it.
ITEM_OF = {"stud": "wall studs", "plate": "wall plates", "noggin": "wall noggins", "fixing": "stud-to-plate fixings", "corner": "corner studs",
           "junction": "junction studs", "king": "full-height studs beside openings", "jack": "jack studs",
           "crip_over": "cripple studs above openings", "crip_under": "cripple studs below windows", "sill": "sill trimmers", "lintel": "lintels"}
KIND_OF_ITEM = {name: kind for kind, name in ITEM_OF.items()}
NO_SECTION = ("fixing", "lintel")


def item_name(kind: str, section: str) -> str:
    return ITEM_OF[kind] if kind in NO_SECTION else f"{ITEM_OF[kind]} {section}"


def kind_of_item(item: str) -> str:
    return KIND_OF_ITEM.get(item) or KIND_OF_ITEM[item.rsplit(" ", 1)[0]]


def new_counter() -> dict[str, int]:
    return {kind: 0 for kind in PREFIX}


def _up_tenth_mm(value: float) -> float:
    return math.ceil(value * 10000 - 1e-6) / 10000


def plate_pieces(length: float, longest_stock: float) -> list[float]:
    """A run longer than the longest stock needs plates joined end to end: whole stock lengths, then the remainder (rounded UP to 0.1 mm)."""
    pieces, remaining = [], float(length)
    while remaining > longest_stock + 1e-9:
        pieces.append(longest_stock)
        remaining -= longest_stock
    if remaining > 1e-9:
        pieces.append(_up_tenth_mm(remaining))
    return pieces


def lintel_for(width_m: float, cfg: dict) -> tuple[float, str, bool]:
    """(depth m, sku, engineered?) from the lintel span table in the rules. Wider than the table is not sized here: it is flagged."""
    for max_span, depth, sku in cfg["lintel_span_table"]:
        if width_m <= max_span + 1e-9:
            return float(depth), str(sku), False
    return float(cfg["engineered_lintel_depth_m"]), "LINTEL_ENGINEERED_NOT_SIZED", True


def _stud_along_m(cfg: dict) -> float:
    return float(cfg["stud_thickness_m"]) if cfg.get("plate_style") == "single" else float(cfg["stud_depth_m"])


def _zone(opening, cfg: dict) -> float:
    """Width of the jack and king studs on each side of an opening."""
    if cfg.get("plate_style") == "single":
        return (int(opening.jacks_per_side) + int(cfg.get("king_studs_per_side", 1))) * float(cfg["stud_thickness_m"])
    return (int(opening.jacks_per_side) + int(cfg.get("king_studs_per_side", 1))) * float(cfg["stud_depth_m"])


def validate_openings(length: float, height: float, openings, cfg: dict, junctions=()) -> None:
    """Raises ValueError, in words a builder can act on, when an opening cannot be framed as asked."""
    t = float(cfg["stud_depth_m"])
    if cfg.get("plate_style") == "single":
        t = float(cfg["stud_thickness_m"])
    previous, previous_label = 0.0, ""
    for o in sorted(openings, key=lambda item: item.at_m):
        depth, _, _ = lintel_for(o.width_m, cfg)
        a, b, zone = o.at_m, o.at_m + o.width_m, _zone(o, cfg)
        if o.sill_m and o.sill_m < 0.3:
            raise ValueError(f"{o.label}: a window sill must be at least 0.3 m above the floor (use 0 for a door).")
        if o.head_m - o.sill_m < 0.3:
            raise ValueError(f"{o.label}: the opening is under 0.3 m high between its sill and its head.")
        if o.head_m + depth > height + 1e-9:
            raise ValueError(f"{o.label}: its head ({o.head_m:g} m) plus a {depth * 1000:g} mm lintel is taller than the {height:g} m wall; lower the head or raise the wall height.")
        if a - zone < -1e-9 or b + zone > length + 1e-9:
            raise ValueError(f"{o.label}: it needs {zone * 1000:g} mm of jack and king studs each side, which does not fit inside the {length:g} m wall; move it along.")
        if a - zone < previous - 1e-9:
            raise ValueError(f"{previous_label} and {o.label} are too close: their jack and king studs would overlap.")
        previous, previous_label = b + zone, o.label
        for at in junctions:
            if a - zone - t / 2 <= at <= b + zone + t / 2:
                raise ValueError(f"A junction at {at:g} m falls on the studs of {o.label}; move one of them.")


def generate_wall(wall: WallInput, cfg: dict, counter: dict[str, int]) -> tuple[list[dict], dict]:
    """Every component of one wall, tagged from `counter` (which carries the running numbers from earlier walls), and a summary of how the
    straight-run grid came out: {"bays", "positions", "merged", "inside", "touching"}."""
    length, height = float(wall.length_m), float(wall.height_m)
    thick, stud_width, centre = float(cfg["stud_thickness_m"]), _stud_along_m(cfg), float(cfg["stud_centre_m"])
    per_stud = int(cfg["fixings_per_stud"])
    corner_each, junction_each = int(cfg.get("corner_studs", 2)), int(cfg.get("junction_studs", 2))
    king_each = int(cfg.get("king_studs_per_side", 1))
    min_cripple, min_remnant = float(cfg["min_cripple_m"]), float(cfg["min_plate_remnant_m"])
    low, high = stud_width / 2, length - stud_width / 2
    openings = sorted(wall.openings, key=lambda o: o.at_m)
    validate_openings(length, height, openings, cfg, wall.junctions)
    parts: list[dict] = []

    def clamp(x: float) -> float:
        return min(max(x, low), high) if high > low else length / 2

    def add(kind: str, x0: float, x1: float, z0: float, z1: float, **extra) -> dict:
        counter[kind] += 1
        cut = (z1 - z0) if kind in VERTICAL_KINDS else (x1 - x0)
        part = {"id": f"{PREFIX[kind]}{counter[kind]}", "kind": kind, "x0M": round(x0, 4), "x1M": round(x1, 4),
                "z0M": round(z0, 4), "z1M": round(z1, 4), "lengthM": _up_tenth_mm(cut),
                "face": extra.pop("face", "both" if kind == "plate" else "near")}
        if kind in FIXED_KINDS:
            first = counter["fixing"] + 1
            counter["fixing"] += per_stud
            part["fixings"] = [f"f{first}", f"f{counter['fixing']}"]
        part.update(extra)
        parts.append(part)
        return part

    def post(kind: str, x: float, z0: float, z1: float, face: str = "near", **extra) -> dict:
        x = clamp(x)
        return add(kind, x - stud_width / 2, x + stud_width / 2, z0, z1, face=face, **extra)

    # what each opening needs: where its studs stand, what lintel it has, how high that reaches
    info = []
    for o in openings:
        depth, sku, engineered = lintel_for(o.width_m, cfg)
        a, b, zone = o.at_m, o.at_m + o.width_m, _zone(o, cfg)
        info.append({"o": o, "a": a, "b": b, "J": int(o.jacks_per_side), "zl": a - zone, "zr": b + zone, "depth": depth, "sku": sku,
                     "engineered": engineered, "top": o.head_m + depth, "sill": float(o.sill_m)})

    # plates: top rows run the wall; the bottom row is cut at every door
    longest = float(max(cfg["plate_stock_m"]))
    bottom = [(0.0, length)]
    for z in (zz for zz in info if zz["sill"] == 0):
        cut = []
        for s, e in bottom:
            if z["b"] <= s or z["a"] >= e:
                cut.append((s, e))
                continue
            if z["a"] - s >= min_remnant:
                cut.append((s, z["a"]))
            if e - z["b"] >= min_remnant:
                cut.append((z["b"], e))
        bottom = cut
    for s, e in bottom:
        x = s
        for piece in plate_pieces(e - s, longest):
            add("plate", x, x + piece, -thick, 0.0)
            x += piece
    for k in range(2 if cfg["double_top_plate"] else 1):
        x = 0.0
        for piece in plate_pieces(length, longest):
            add("plate", x, x + piece, height + k * thick, height + (k + 1) * thick)
            x += piece

    # Each wall gets a near and far stud row. The far row is offset by half a
    # centre; both rows keep their own end studs and their own opening members.
    face_grids: list[tuple[str, list[float], list[tuple[str, dict | None]]]] = []
    stud_rows = single_stud_row(length, centre, stud_width) if cfg.get("plate_style") == "single" else staggered_stud_rows(length, centre, stud_width)
    for face, xs in stud_rows:
        status: list[tuple[str, dict | None]] = []
        for x in xs:
            owner = next((z for z in info if z["zl"] - stud_width / 2 - 1e-9 <= x <= z["a"] + 1e-9 or z["b"] - 1e-9 <= x <= z["zr"] + stud_width / 2 + 1e-9), None)
            inside = next((z for z in info if z["a"] < x < z["b"]), None)
            status.append(("merged", owner) if owner else ("inside", inside) if inside else ("full", None))
        face_grids.append((face, xs, status))

    for face, xs, status in face_grids:
        for x, (state, z) in zip(xs, status):
            if state == "full":
                post("stud", x, 0.0, height, face=face)
            elif state == "inside":
                over = height - z["top"]
                if over >= min_cripple:
                    post("crip_over", x, z["top"], height, face=face, opening=z["o"].label)
                under = z["sill"] - thick
                if z["sill"] and under >= min_cripple:
                    post("crip_under", x, 0.0, under, face=face, opening=z["o"].label)

    # Corners, junctions and openings are duplicated within each face, so every
    # displayed part remains an individually tagged and counted member.
    for face, _, _ in face_grids:
        for end in wall.corners:
            for k in range(1, corner_each + 1):
                post("corner", (stud_width / 2 + k * stud_width) if end == "start" else (length - stud_width / 2 - k * stud_width), 0.0, height, face=face)
        for at in wall.junctions:
            for k in range(junction_each):
                post("junction", at + (k - (junction_each - 1) / 2) * stud_width, 0.0, height, face=face)
        for z in info:
            o = z["o"]
            for edge, sign in ((z["a"], -1), (z["b"], 1)):
                for k in range(z["J"]):
                    post("jack", edge + sign * (stud_width / 2 + k * stud_width), 0.0, float(o.head_m), face=face, opening=o.label)
                for k in range(king_each):
                    post("king", edge + sign * (stud_width / 2 + (z["J"] + k) * stud_width), 0.0, height, face=face, opening=o.label)
            if z["sill"]:
                add("sill", z["a"], z["b"], z["sill"] - thick, z["sill"], face=face, opening=o.label)
            reach = z["J"] * stud_width
            add("lintel", z["a"] - reach, z["b"] + reach, float(o.head_m), z["top"], face=face, opening=o.label, sku=z["sku"], depthM=z["depth"], engineered=z["engineered"])

    # noggins: between the studs that are there at that height, stopped at the jambs, never across an opening
    rows_n = int(cfg["noggin_rows"])
    if rows_n:
        for r in range(1, rows_n + 1):
            z_row = height * r / (rows_n + 1)
            for face, xs, status in face_grids:
                members: list[tuple[float, float]] = []
                for x, (state, zone) in zip(xs, status):
                    if state == "full":
                        members.append((x - stud_width / 2, x + stud_width / 2))
                    elif state == "inside":
                        over_ok = height - zone["top"] >= min_cripple and z_row >= zone["top"]
                        under_ok = bool(zone["sill"]) and zone["sill"] - thick >= min_cripple and z_row <= zone["sill"] - thick
                        if over_ok or under_ok:
                            members.append((x - stud_width / 2, x + stud_width / 2))
                for z in info:
                    members.append((z["zl"], z["zl"] + king_each * stud_width))
                    members.append((z["b"] + z["J"] * stud_width, z["zr"]))
                    if z_row <= z["o"].head_m:
                        members.append((z["a"] - z["J"] * stud_width, z["a"]))
                        members.append((z["b"], z["b"] + z["J"] * stud_width))
                members.sort()
                stagger_index = 0
                for (_, right), (left, _) in zip(members, members[1:]):
                    if left - right <= 1e-6:
                        continue
                    middle = (left + right) / 2
                    # Keep the up/down nogging pattern visible on each face.
                    offset = (thick if stagger_index % 2 == 0 else -thick) if cfg.get("stagger_noggings", True) else 0.0
                    z_centre = z_row + offset
                    z0, z1 = z_centre - thick / 2, z_centre + thick / 2
                    opening_collision = any(
                        z["a"] - z["J"] * stud_width <= middle <= z["b"] + z["J"] * stud_width
                        and z0 < z["top"] - 1e-9
                        and z1 > (z["sill"] - thick if z["sill"] else 0.0) + 1e-9
                        for z in info
                    )
                    if z0 >= -1e-9 and z1 <= height + 1e-9 and not opening_collision:
                        add("noggin", right, left, z0, z1, face=face)
                    stagger_index += 1
    grid_summaries = [(xs, status) for _, xs, status in face_grids]
    bays = sum(max(0, len(xs) - 1) for xs, _ in grid_summaries)
    summary = {"bays": bays, "positions": sum(len(xs) for xs, _ in grid_summaries),
               "merged": sum(state == "merged" for _, status in grid_summaries for state, _ in status),
               "inside": sum(state == "inside" for _, status in grid_summaries for state, _ in status),
               "touching": sum(1 for xs, _ in grid_summaries for i in range(len(xs) - 1) if xs[i + 1] - xs[i] - stud_width <= 1e-6)}
    return parts, summary


def tag_range(parts: list[dict], kind: str) -> str:
    """The first and last tag of a kind within one wall's parts, e.g. "s1-s16" (or "s4" for one, "" for none)."""
    if kind == "fixing":
        ids = [part["fixings"] for part in parts if "fixings" in part]
        if not ids:
            return ""
        first, last = ids[0][0], ids[-1][1]
    else:
        ids = [part["id"] for part in parts if part["kind"] == kind]
        if not ids:
            return ""
        first, last = ids[0], ids[-1]
    return first if first == last else f"{first}-{last}"


def count_by_kind(parts: list[dict]) -> dict[str, int]:
    """What was built, counted off the parts: fixings are counted off the pieces that carry them."""
    counts = {kind: 0 for kind in PREFIX}
    for part in parts:
        counts[part["kind"]] += 1
        if "fixings" in part:
            counts["fixing"] += int(part["fixings"][1][1:]) - int(part["fixings"][0][1:]) + 1
    return counts
