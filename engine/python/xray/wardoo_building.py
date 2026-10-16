"""Build the source-bound, interactive Wardoo secondary dwelling model.

The model combines the traced page 6 wall plan with the dimensioned page 7-9
elevations/section and the page 10 roof plan. It is a visual reconstruction,
not an automatic PDF-to-BIM conversion or a construction/quantity model.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from collections.abc import Callable
from pathlib import Path

from xray.source_building import BuildingError

SCHEMA = "xray.source-building/v1"
WALL_TOP_M = 2.740
PAD_LEVEL_M = -0.350
ROOF_PITCH_DEG = 15.0
WINDOW_HEAD_M = 2.100
BOX_INDEX = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7,
             0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5,
             2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]


def triangulate(points: list[list[float]]) -> list[int]:
    """Ear-clip a simple 2D outline, rejecting unclear topology."""
    area = sum(a[0] * b[1] - b[0] * a[1]
               for a, b in zip(points, points[1:] + points[:1]))
    order = list(range(len(points)))
    if area < 0:
        order.reverse()
    result: list[int] = []

    def cross(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    while len(order) > 3:
        clipped = False
        for k, b in enumerate(order):
            a, c = order[k - 1], order[(k + 1) % len(order)]
            if cross(points[a], points[b], points[c]) <= 1e-7:
                continue

            def inside(p):
                return all(cross(points[x], points[y], p) >= -1e-7
                           for x, y in ((a, b), (b, c), (c, a)))

            if any(inside(points[j]) for j in order if j not in (a, b, c)):
                continue
            result.extend((a, c, b))
            order.pop(k)
            clipped = True
            break
        if not clipped:
            raise BuildingError("Non-simple Wardoo outline cannot be triangulated")
    result.extend((order[0], order[2], order[1]))
    return result


def load_trace(path: Path) -> dict:
    trace = json.loads(path.read_text(encoding="utf-8-sig"))
    if trace.get("schema") != "xray.curated-wardoo-trace/v1":
        raise BuildingError("Unsupported Wardoo trace")
    if not isinstance(trace.get("sourceSha256"), str) or len(trace["sourceSha256"]) != 64:
        raise BuildingError("Missing pinned Wardoo source identity")
    return trace


def build_scene(trace: dict, source_sha256: str) -> dict:
    """Create the final interactive scene only for the pinned PDF identity."""
    if source_sha256 != trace.get("sourceSha256"):
        raise BuildingError("Wardoo trace source SHA-256 mismatch")
    if trace.get("schema") != "xray.curated-wardoo-trace/v1":
        raise BuildingError("Unsupported Wardoo trace schema")
    scale = float(trace["calibration"]["mmPerPoint"]) / 1000.0
    objects: list[dict] = []
    ids: set[str] = set()
    materials = {
        "wall": {"color": "#777b79", "roughness": 0.9},
        "interior": {"color": "#d9d5ca", "roughness": 0.88},
        "siding": {"color": "#858782", "roughness": 0.86},
        "roof": {"color": "#777e7a", "roughness": 0.76, "metalness": 0.12},
        "roof-edge": {"color": "#d4d2c9", "roughness": 0.7},
        "slab": {"color": "#aaa99f", "roughness": 0.94},
        "tile": {"color": "#c7c1b4", "roughness": 0.85},
        "carpet": {"color": "#a29b8b", "roughness": 0.98},
        "glass": {"color": "#435869", "opacity": 0.58, "roughness": 0.24, "metalness": 0.08},
        "frame": {"color": "#e1dfd5", "roughness": 0.62},
        "door": {"color": "#8c8e88", "roughness": 0.82},
        "column": {"color": "#c7b58e", "roughness": 0.82},
        "solar": {"color": "#263c51", "roughness": 0.24, "metalness": 0.34},
        "cabinet": {"color": "#b8ae97", "roughness": 0.86},
        "fixture": {"color": "#e8e6de", "roughness": 0.44},
    }

    def world(point: list[float], y: float) -> list[float]:
        return [point[0] * scale, y, point[1] * scale]

    def ref(page: int, region: list[float], state: str, note: str,
            points: list[list[float]] | None = None,
            dimension: dict | None = None) -> dict:
        item = {
            "page": page,
            "region": [max(0, region[0]), max(0, region[1]),
                       min(1191, region[2]), min(842, region[3])],
            "evidenceState": state,
            "note": note,
        }
        if points:
            item["trace"] = points
        if dimension:
            item["dimension"] = dimension
        return item

    def mesh(part_id: str, category: str, label: str,
             vertices: list[list[float]], indices: list[int], material: str,
             refs: list[dict], state: str = "inferred", note: str = "") -> None:
        if part_id in ids:
            raise BuildingError("Duplicate Wardoo part: " + part_id)
        if not vertices or not indices or len(indices) % 3:
            raise BuildingError("Incomplete Wardoo mesh: " + part_id)
        ids.add(part_id)
        objects.append({
            "id": part_id,
            "category": category,
            "label": label,
            "positions": [round(value, 6) for vertex in vertices for value in vertex],
            "indices": indices,
            "material": material,
            "sourceRefs": refs,
            "evidenceState": state,
            **({"note": note} if note else {}),
        })

    def beam(part_id: str, category: str, label: str,
             a: list[float], b: list[float], width: float,
             bottom: float, top: float, material: str,
             refs: list[dict], state: str = "inferred") -> None:
        length_points = math.dist(a, b)
        if length_points < 1e-7 or top <= bottom or width <= 0:
            raise BuildingError("Invalid Wardoo beam: " + part_id)
        # `a` and `b` are source-page points, while `width` is metres.
        # Convert thickness once to points before offsetting the 2D line.
        half_width_points = width / (2 * scale)
        nx = -(b[1] - a[1]) / length_points * half_width_points
        nz = (b[0] - a[0]) / length_points * half_width_points
        offset = [nx, nz]
        outline = [
            [a[0] + offset[0], a[1] + offset[1]],
            [b[0] + offset[0], b[1] + offset[1]],
            [b[0] - offset[0], b[1] - offset[1]],
            [a[0] - offset[0], a[1] - offset[1]],
        ]
        vertices = [world(point, y) for y in (bottom, top) for point in outline]
        mesh(part_id, category, label, vertices, BOX_INDEX, material, refs, state)

    def vertical_member(part_id: str, category: str, label: str,
                        center: list[float], side: float,
                        bottom: float, top: float, material: str,
                        refs: list[dict], state: str = "inferred") -> None:
        half = side / (2 * scale)
        x, z = center
        outline = [[x - half, z - half], [x + half, z - half],
                   [x + half, z + half], [x - half, z + half]]
        vertices = [world(point, y) for y in (bottom, top) for point in outline]
        mesh(part_id, category, label, vertices, BOX_INDEX, material, refs, state)

    def slab(part_id: str, label: str, polygon: list[list[float]],
             bottom: float, top: float, material: str, page: int,
             region: list[float], state: str = "inferred") -> None:
        face = triangulate(polygon)
        count = len(polygon)
        indices: list[int] = []
        for i in range(0, len(face), 3):
            indices.extend(face[i:i + 3][::-1])
            indices.extend(index + count for index in face[i:i + 3])
        for i in range(count):
            j = (i + 1) % count
            indices.extend((i, j, j + count, i, j + count, i + count))
        vertices = [world(point, y) for y in (bottom, top) for point in polygon]
        note = "Boundary follows the dimensioned plan; slab depth and finish are presentation assumptions."
        mesh(part_id, "slab", label, vertices, indices, material,
             [ref(page, region, state, note, polygon)], state)

    elevation_ref = ref(
        9, [110, 145, 980, 560], "dimensioned",
        "Section S1 gives 2740 mm from ground floor to ceiling, 350 mm from ground floor to pad, and 4208 mm from pad to the roof peak.",
        dimension={"value": 2.740, "unit": "m", "text": "2740 mm ceiling level"},
    )
    roof_dimension_ref = ref(
        7, [240, 95, 980, 385], "dimensioned",
        "Building elevation specifies Custom Orb roof sheeting over timber trusses at 15 degrees.",
        dimension={"value": 15, "unit": "degrees", "text": "15° roof pitch"},
    )
    roof_plan_ref = ref(
        10, [75, 105, 1040, 615], "inferred",
        "Roof footprint, hips, valleys and 450 mm eaves are traced from page 10. The roof plan is aligned to the page 6 wall plan at 1:50; exact junction heights remain approximate.",
    )

    # The page 6 wall bands preserve measured horizontal positions and offsets.
    wall_map: dict[str, dict] = {}
    for wall in trace["walls"]:
        outline = wall["outline"]
        if len(outline) != 4:
            raise BuildingError("Wall trace must be a four-corner band")
        xs = [p[0] for p in outline]
        zs = [p[1] for p in outline]
        region = wall["region"]
        wall_ref = ref(
            6, region, wall["evidenceState"],
            "Wall band traced from the 1:50 ground-floor plan. Vertical extent uses the 2740 mm ceiling datum from page 9; finished wall assembly is approximate.",
            outline,
        )
        points = [world(point, y) for y in (0, WALL_TOP_M) for point in outline]
        mesh(wall["id"], "wall", wall["label"], points, BOX_INDEX,
             "wall" if wall["exterior"] else "interior",
             [wall_ref, elevation_ref], "traced")
        center_z = sum(zs) / 4
        center_x = sum(xs) / 4
        if wall["exterior"]:
            half_board_points = 0.014 / (2 * scale)
            if max(xs) - min(xs) >= max(zs) - min(zs):
                exterior_z = min(zs) if center_z < 372 else max(zs)
                board_z = exterior_z + (half_board_points if exterior_z == max(zs) else -half_board_points)
                a, b = [min(xs), board_z], [max(xs), board_z]
            else:
                exterior_x = min(xs) if center_x < 574 else max(xs)
                board_x = exterior_x + (-half_board_points if exterior_x == min(xs) else half_board_points)
                a, b = [board_x, min(zs)], [board_x, max(zs)]
            wall_map[wall["id"]] = {"a": a, "b": b, "outline": outline}
            finish_ref = ref(
                7,
                [80, 130, 960, 600], "inferred",
                "Newport horizontal cladding is shown on the elevation. Board thickness, spacing and colour are presentation details.",
            )
            for course, y in enumerate([0.02 + step * 0.18 for step in range(16)]):
                if y + 0.166 >= WALL_TOP_M:
                    break
                beam(f"{wall['id']}-cladding-{course + 1}", "trim",
                     "Newport cladding course", a, b, 0.014, y, y + 0.166,
                     "siding", [wall_ref, finish_ref], "inferred")

    # Concrete footprint follows the structural setout and floor plan. The
    # al fresco size is dimensioned 2560 x 4700 mm (12.03 m²).
    house_outline = [
        [142.4, 229.6], [352.7, 229.6], [352.7, 172.3],
        [805.8, 172.3], [805.8, 357.7], [862.1, 357.7],
        [862.1, 573.1], [352.7, 573.1], [352.7, 535.7],
        [174.2, 535.7], [174.2, 475.9], [142.4, 475.9],
    ]
    slab("main-slab", "Concrete dwelling slab", house_outline,
         PAD_LEVEL_M, 0, "slab", 11, [120, 100, 1050, 625], "traced")
    alfresco_outline = [[862.1, 307.4], [1007.2, 307.4],
                        [1007.2, 573.1], [862.1, 573.1]]
    alfresco_ref = ref(
        6, [855, 345, 1015, 585], "dimensioned",
        "Al fresco plan area is 12.03 m²; dimensioned footprint is 2560 x 4700 mm.",
        alfresco_outline,
        {"value": 12.03, "unit": "m²", "text": "Al fresco 12.03 m²"},
    )
    slab("alfresco-slab", "Al fresco tile slab", alfresco_outline,
         PAD_LEVEL_M, 0.015, "tile", 6, [855, 345, 1015, 585], "dimensioned")

    # Named floor surfaces make the single ground level readable when the roof
    # is hidden. Their exact room finish boundaries remain presentation traces.
    room_regions = [
        ("master-bedroom", "Master bedroom carpet", [[149, 235], [351, 235], [351, 420], [149, 420]], "carpet", [140, 220, 360, 430]),
        ("ensuite", "Ensuite tile floor", [[180, 430], [352, 430], [352, 533], [180, 533]], "tile", [170, 420, 360, 540]),
        ("bathroom", "Bathroom tile floor", [[357, 178], [475, 178], [475, 357], [357, 357]], "tile", [350, 165, 485, 365]),
        ("bedroom-2", "Bedroom 2 carpet", [[478, 178], [798, 178], [798, 354], [478, 354]], "carpet", [470, 165, 810, 365]),
        ("media", "Media room carpet", [[660, 365], [800, 365], [800, 534], [660, 534]], "carpet", [650, 355, 810, 540]),
        ("kitchen", "Kitchen vinyl plank floor", [[360, 365], [525, 365], [525, 565], [360, 565]], "tile", [350, 355, 535, 570]),
        ("family-dining", "Family and dining vinyl plank floor", [[530, 367], [855, 367], [855, 565], [530, 565]], "tile", [520, 355, 865, 570]),
    ]
    for room_id, label, outline, material, region in room_regions:
        mesh("room-" + room_id, "room", label,
             [world(point, 0.006) for point in outline], triangulate(outline),
             material, [ref(6, region, "traced", "Named room and finish are shown in the ground-floor plan; floor boundary is simplified for model display.", outline)], "traced")

    # Build the low-pitch hip roofs from the roof-plan eaves and 15° elevation.
    pitch = math.tan(math.radians(float(trace["roof"]["pitchDegrees"])))

    def hip_roof(prefix: str, rect: list[float], label_prefix: str) -> tuple[float, Callable[[list[float], int], float]]:
        left, top, right, bottom = rect
        width_m, depth_m = (right - left) * scale, (bottom - top) * scale
        ridge_along_x = width_m >= depth_m
        if ridge_along_x:
            half = (bottom - top) / 2
            z_mid = (top + bottom) / 2
            ridge = [[left + half, z_mid], [right - half, z_mid]]
            peak = WALL_TOP_M + half * scale * pitch
            faces = [
                [[left, top], [left, bottom], ridge[0]],
                [[right, top], ridge[1], [right, bottom]],
                [[left, top], [right, top], ridge[1], ridge[0]],
                [[left, bottom], ridge[0], ridge[1], [right, bottom]],
            ]
            def face_y(p, face_index):
                if face_index == 0:
                    return WALL_TOP_M + max(0, (p[0] - left) * scale) * pitch
                if face_index == 1:
                    return WALL_TOP_M + max(0, (right - p[0]) * scale) * pitch
                if face_index == 2:
                    return WALL_TOP_M + max(0, (p[1] - top) * scale) * pitch
                return WALL_TOP_M + max(0, (bottom - p[1]) * scale) * pitch
        else:
            half = (right - left) / 2
            x_mid = (left + right) / 2
            ridge = [[x_mid, top + half], [x_mid, bottom - half]]
            peak = WALL_TOP_M + half * scale * pitch
            faces = [
                [[left, top], [right, top], ridge[0]],
                [[left, bottom], ridge[1], [right, bottom]],
                [[left, top], ridge[0], ridge[1], [left, bottom]],
                [[right, top], [right, bottom], ridge[1], ridge[0]],
            ]
            def face_y(p, face_index):
                if face_index == 0:
                    return WALL_TOP_M + max(0, (p[1] - top) * scale) * pitch
                if face_index == 1:
                    return WALL_TOP_M + max(0, (bottom - p[1]) * scale) * pitch
                if face_index == 2:
                    return WALL_TOP_M + max(0, (p[0] - left) * scale) * pitch
                return WALL_TOP_M + max(0, (right - p[0]) * scale) * pitch
        for index, polygon in enumerate(faces):
            vertices = [world(point, face_y(point, index)) for point in polygon]
            mesh(f"{prefix}-roof-plane-{index + 1}", "roof",
                 f"{label_prefix} roof plane {index + 1}", vertices,
                 triangulate(polygon), "roof", [roof_plan_ref, roof_dimension_ref],
                 "inferred", "Hip plane follows the page 10 roof layout; its junction heights are inferred from the stated 15° pitch.")
        # A narrow fascia makes the eaves legible in both solid and edge modes.
        corners = [[left, top], [right, top], [right, bottom], [left, bottom]]
        fascia_ref = [roof_plan_ref, roof_dimension_ref]
        for index in range(4):
            beam(f"{prefix}-fascia-{index + 1}", "roof-trim", "Eaves fascia",
                 corners[index], corners[(index + 1) % 4], 0.075,
                 WALL_TOP_M - 0.11, WALL_TOP_M, "roof-edge", fascia_ref)
        return peak, face_y

    main_roof_rect = [116.9, 146.8, 887.5, 598.6]
    main_peak, main_roof_y = hip_roof("main", main_roof_rect, "Main dwelling")
    alfresco_roof_rect = [836.6, 281.9, 1032.7, 598.6]
    hip_roof("alfresco", alfresco_roof_rect, "Al fresco")

    # The source elevations show two slim alfresco support posts.
    post_ref = [alfresco_ref, ref(8, [500, 505, 780, 700], "inferred",
                                  "Al fresco columns follow the roofed elevation; their section size and exact offsets are presentation assumptions.")]
    for index, point in enumerate(([991, 329], [991, 555])):
        beam(f"alfresco-column-{index + 1}", "column", "Al fresco roof support post",
             [point[0] - 2.5, point[1]], [point[0] + 2.5, point[1]],
             0.09, 0, WALL_TOP_M, "column", post_ref, "inferred")

    # Four solar modules are shown on the roof elevations and roof plan.
    solar_ref = [roof_plan_ref, roof_dimension_ref,
                 ref(7, [390, 120, 745, 290], "dimensioned",
                     "The elevation labels a 1.5 kW solar PV system.",
                     dimension={"value": 1.5, "unit": "kW", "text": "1.5 kW solar PV system"})]
    for index, x in enumerate((485, 542, 599, 656)):
        z = 430
        panel = [[x, z], [x + 43, z], [x + 43, z + 70], [x, z + 70]]
        verts = [world(point, main_roof_y(point, 3)) for point in panel]
        mesh(f"solar-panel-{index + 1}", "solar", "1.5 kW solar PV panel",
             verts, triangulate(panel), "solar", solar_ref, "inferred",
             "Panel count, footprint and roof placement are illustrative; the 1.5 kW array is shown on the source elevation and roof plan.")

    # Dimensioned windows and doors leave the traced wall gaps open. Frames,
    # mullions, panes, sills and door leaf positions are presentation details.
    opening_count = 0
    window_specs = {
        "opening-1": "Window 1200 x 1510 mm ASW",
        "opening-2": "Window 1200 x 1510 mm ASW",
        "opening-6": "Window 900 x 600 mm ASW",
        "opening-7": "Window 1800 x 850 mm ASW",
        "opening-8": "Window 1800 x 850 mm ASW",
        "opening-9": "Window 900 x 600 mm ASW",
        "opening-11": "Window 1200 x 610 mm ASW",
        "opening-12": "Window 1200 x 1510 mm ASW",
        "opening-13": "Sliding door 2100 x 2400 mm ASD",
    }
    for opening in trace["openings"]:
        kind = opening["kind"]
        if kind == "passage":
            continue
        points = opening["outline"]
        xs = [p[0] for p in points]
        zs = [p[1] for p in points]
        horizontal = max(xs) - min(xs) >= max(zs) - min(zs)
        a, b = ([min(xs), sum(zs) / len(zs)], [max(xs), sum(zs) / len(zs)]) if horizontal else ([sum(xs) / len(xs), min(zs)], [sum(xs) / len(xs), max(zs)])
        region = opening["region"]
        plan_text = opening["sourceText"]
        plan_state = opening["evidenceState"]
        opening_ref = ref(6, region, plan_state,
                          f"Opening position traced on the ground-floor plan. Source annotation: {plan_text}. Frame and opening finish are approximate.",
                          points,
                          {"value": opening["widthMm"], "unit": "mm", "text": plan_text})
        side_page = 7 if opening["id"] in ("opening-1", "opening-6", "opening-7", "opening-8") else 8
        elevation_opening_ref = ref(side_page, [220, 130, 985, 640], "inferred",
                                    "Window/door position is checked against the matching building elevation; undimensioned sill, casing and frame details are inferred.")
        refs = [opening_ref, elevation_opening_ref]
        part_label = window_specs.get(opening["id"], "Internal door 2040 mm")
        if kind == "window":
            height = float(opening["heightMm"]) / 1000
            sill = float(opening["sillMm"]) / 1000
            head = min(sill + height, WINDOW_HEAD_M)
        elif kind == "sliding-door":
            sill, head = 0.0, float(opening["heightMm"]) / 1000
        else:
            sill, head = 0.0, float(opening["heightMm"]) / 1000
        # Main frame: horizontal rails plus vertical jambs; glass is inset.
        vertical_member(opening["id"] + "-jamb-a", "trim", part_label + " frame", a,
                        0.042, sill, head, "frame", refs)
        vertical_member(opening["id"] + "-jamb-b", "trim", part_label + " frame", b,
                        0.042, sill, head, "frame", refs)
        beam(opening["id"] + "-head", "trim", part_label + " head frame", a, b,
             0.042, max(sill, head - 0.045), head, "frame", refs)
        beam(opening["id"] + "-sill", "trim", part_label + " sill frame", a, b,
             0.042, sill, min(head, sill + 0.045), "frame", refs)
        if kind in ("window", "sliding-door"):
            inset_a = [a[0] + (b[0] - a[0]) * 0.025, a[1] + (b[1] - a[1]) * 0.025]
            inset_b = [b[0] - (b[0] - a[0]) * 0.025, b[1] - (b[1] - a[1]) * 0.025]
            glass_sill = sill + (0.055 if kind == "window" else 0.04)
            glass_head = head - 0.055
            glass_vertices = [world(inset_a, glass_sill), world(inset_b, glass_sill),
                              world(inset_b, glass_head), world(inset_a, glass_head)]
            mesh(opening["id"] + "-glass", "window" if kind == "window" else "door",
                 part_label, glass_vertices, [0, 1, 2, 0, 2, 3], "glass", refs,
                 "dimensioned" if plan_state == "dimensioned" else "inferred")
            center = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
            if kind == "sliding-door":
                vertical_member(opening["id"] + "-meeting-stile", "trim", "Sliding door meeting stile",
                                center, 0.034, sill, head, "frame", refs)
            elif (head - glass_sill) > 0.65:
                rail_y = glass_sill + (glass_head - glass_sill) * 0.56
                beam(opening["id"] + "-meeting-rail", "trim", "Window meeting rail",
                     a, b, 0.028, rail_y, rail_y + 0.025, "frame", refs)
                vertical_member(opening["id"] + "-mullion", "trim", "Window mullion",
                                center, 0.028, glass_sill, glass_head, "frame", refs)
        else:
            # A leaf stands just off the wall to read as an actual hinged door.
            world_a = [a[0] * scale, a[1] * scale]
            world_b = [b[0] * scale, b[1] * scale]
            dx, dz = world_b[0] - world_a[0], world_b[1] - world_a[1]
            length = math.hypot(dx, dz) * 0.8
            nx, nz = -dz / max(1e-9, math.hypot(dx, dz)), dx / max(1e-9, math.hypot(dx, dz))
            leaf_end = [(a[0] + nx * length * 0.78 / scale),
                        (a[1] + nz * length * 0.78 / scale)]
            beam(opening["id"] + "-leaf", "door", part_label, a, leaf_end,
                 0.045, sill, head, "door", refs, "inferred")
        opening_count += 1

    # Simple source-traced kitchen and wet-area fixtures add useful depth when
    # the roof is hidden; dimensions and finish profiles remain approximate.
    fixture_ref = ref(13, [20, 20, 1165, 820], "traced",
                      "Wet-area fixtures and cabinet arrangement follow the room plan and wet-area elevations; detailed profiles are schematic.")
    for part_id, label, polygon, height, material in [
        ("kitchen-bench", "Kitchen bench", [[390, 500], [515, 500], [515, 524], [390, 524]], 0.92, "cabinet"),
        ("kitchen-overhead", "Kitchen overhead cabinets", [[398, 376], [506, 376], [506, 391], [398, 391]], 2.25, "cabinet"),
        ("vanity", "Bathroom vanity", [[430, 306], [466, 306], [466, 322], [430, 322]], 0.86, "cabinet"),
        ("wardrobe-master", "Master bedroom robe", [[300, 270], [345, 270], [345, 329], [300, 329]], 2.1, "cabinet"),
        ("wardrobe-bedroom-2", "Bedroom 2 robe", [[746, 287], [790, 287], [790, 343], [746, 343]], 2.1, "cabinet"),
    ]:
        # A light, selectable volume sits on the floor and follows its plan box.
        n = len(polygon)
        indices = triangulate(polygon)
        full = []
        for i in range(0, len(indices), 3):
            full.extend(indices[i:i + 3][::-1])
            full.extend(index + n for index in indices[i:i + 3])
        for i in range(n):
            j = (i + 1) % n
            full.extend((i, j, j + n, i, j + n, i + n))
        mesh("fixture-" + part_id, "fixture", label,
             [world(point, y) for y in (0.02, height) for point in polygon],
             full, material,
             [ref(6, [min(p[0] for p in polygon), min(p[1] for p in polygon),
                      max(p[0] for p in polygon), max(p[1] for p in polygon)],
                  "traced", "Cabinet location is traced; carcass depth and height are approximate.", polygon), fixture_ref],
             "inferred")

    all_positions = [part["positions"] for part in objects]
    bounds = {
        "min": [min(values[axis] for part in all_positions for values in (part[i:i + 3] for i in range(0, len(part), 3))) for axis in range(3)],
        "max": [max(values[axis] for part in all_positions for values in (part[i:i + 3] for i in range(0, len(part), 3))) for axis in range(3)],
    }
    scene = {
        "schema": SCHEMA,
        "source": {"name": "Wardoo secondary dwelling plans.pdf",
                   "sha256": source_sha256, "pageCount": 14,
                   "title": "Proposed Secondary Dwelling"},
        "units": "m",
        "coordinateSystem": "+X follows the page 6 plan right; +Y up; +Z follows page 6 down; origin is the PDF page top-left.",
        "presentation": {"cameraDirection": [1.05, 0.72, 1.2], "edgeOpacity": 0.23},
        "bounds": bounds,
        "materials": materials,
        "objects": objects,
        "assumptions": [
            "Curated 3D visual reconstruction from the exact 14-page Wardoo drawing set. This is not automated PDF-to-BIM, verified construction geometry or a quantity model.",
            "The page 6 ground plan is calibrated at 1:50 @ A3 using its 15,255 mm dimension. Wall locations follow the plan trace; the source dimensions are to structural timber frame, not finished room sizes.",
            "The building is single-storey. Page 9 dimensions 2740 mm to ceiling and 350 mm from floor to pad inform wall/slab heights; the 4208 mm overall pad-to-roof datum and 15 degree roof pitch are used as evidence, while exact roof junctions are inferred.",
            "The two hip-roof masses follow the page 10 roof plan, including 450 mm eaves. Their translation onto the page 6 plan is approximate; the roof junction and attachment are not surveyed.",
            "Window and sliding-door sizes follow explicit page 6 schedule labels. Frame sections, glass inset, mullions, door leaves and unlabeled internal passages are schematic.",
            "Newport cladding is shown on the elevations. Board thickness, spacing, colour, interior finish, slab depth, cabinets and fixture heights are presentation assumptions.",
            "The source depicts one ground floor, a roof cavity and an al fresco area. No upper storey, structural trusses, footing reinforcement, terrain or surrounding dwelling is invented.",
        ],
        "sourceSheets": [
            {"page": 6, "title": "Ground floor plan", "width": 1191, "height": 842, "role": "plan"},
            {"page": 7, "title": "North east and south east elevations", "width": 1191, "height": 842, "role": "elevation"},
            {"page": 8, "title": "South west and north west elevations", "width": 1191, "height": 842, "role": "elevation"},
            {"page": 9, "title": "Building section S1", "width": 1191, "height": 842, "role": "section"},
            {"page": 10, "title": "Roof plan", "width": 1191, "height": 842, "role": "roof"},
            {"page": 11, "title": "Concrete setout plan", "width": 1191, "height": 842, "role": "foundation"},
            {"page": 13, "title": "Wet-area elevations", "width": 1191, "height": 842, "role": "detail"},
        ],
        "summary": {
            "floors": 1,
            "wallRuns": len(trace["walls"]),
            "openings": opening_count,
            "roofFaces": sum(part["category"] == "roof" for part in objects),
            "objects": len(objects),
            "visibleNamedRooms": len(trace["rooms"]),
            "method": "page 6 wall trace + dimensioned elevations/section + roof-plan hips",
            "status": "source-bound-approximate",
        },
    }
    validate_scene(scene)
    return scene


def validate_scene(scene: dict) -> None:
    if scene.get("schema") != SCHEMA or scene.get("units") != "m":
        raise BuildingError("Invalid Wardoo scene contract")
    sheets = {item["page"] for item in scene.get("sourceSheets", [])}
    ids: set[str] = set()
    count = 0
    for part in scene.get("objects", []):
        part_id = part.get("id")
        if not part_id or part_id in ids:
            raise BuildingError("Duplicate Wardoo part id")
        ids.add(part_id)
        values = part.get("positions", [])
        indices = part.get("indices", [])
        if not values or len(values) % 3 or not all(math.isfinite(v) for v in values):
            raise BuildingError("Invalid Wardoo mesh positions")
        if not indices or len(indices) % 3 or any(type(i) is not int or i < 0 or i >= len(values) // 3 for i in indices):
            raise BuildingError("Invalid Wardoo mesh indices")
        if part.get("material") not in scene["materials"] or not part.get("sourceRefs"):
            raise BuildingError("Missing Wardoo material or source reference")
        for source_ref in part["sourceRefs"]:
            if source_ref["page"] not in sheets:
                raise BuildingError("Wardoo part refers to a missing source page")
            left, top, right, bottom = source_ref["region"]
            if not 0 <= left < right <= 1191 or not 0 <= top < bottom <= 842:
                raise BuildingError("Wardoo source region is outside the page")
        count += len(values)
    if count > 3_000_000:
        raise BuildingError("Wardoo scene exceeds the bounded mesh size")
    if scene.get("summary", {}).get("objects") != len(ids) or len(ids) < 100:
        raise BuildingError("Wardoo reconstruction is incomplete")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Exact Wardoo PDF; used only to verify its pinned SHA-256")
    parser.add_argument("--trace", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    captured = args.source.read_bytes()
    trace = load_trace(args.trace)
    scene = build_scene(trace, hashlib.sha256(captured).hexdigest())
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(scene, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(scene["summary"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
