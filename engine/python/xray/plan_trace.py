"""plan_trace.py — automatic PDF plan linework tracer (walls, openings, roof estimate).

This is the additive bridge between the bounded vector extractor
(`xray.source_wireframe.extract_pdf`) and the existing source-building contract
(`xray.source_building.SCHEMA`). It emits the SAME `xray.source-building/v1`
scene the curated models use, so the existing viewer, evidence and validation
plumbing accepts its output unchanged — the difference is that the geometry is
derived from the drawing's own vector paths instead of a hand-made trace file.

What it does
------------
1. Reuses the bounded PDF extractor (no new parser, no new dependency).
2. Reads closed, axis-aligned quadrilateral paths. On CAD-exported plans a wall
   is drawn either as a filled/stroked thin rectangle (poche) or as a pair of
   parallel lines; this module measures the rectangles directly, so a wall's
   THICKNESS is measured from the drawing rather than assumed.
3. Records gaps between collinear wall bands as traced openings, and recovers a
   short window gap only when its wall fragments and paired interior rules agree.

What it deliberately does NOT do
--------------------------------
* It is not an architectural classifier: it does not decide that a rectangle is
  a "bedroom wall" rather than a title block, and it does not name rooms.
* Wall HEIGHT and opening head/sill heights are presentation inferences, never
  read from the drawing, and are labelled `inferred` per object.
* The Python tracing API accepts an explicit source calibration. The CLI uses
  the engine's per-page calibration when it is verified and otherwise refuses
  to write a scene. Calibration provenance is carried into the scene.
* It produces NO quantities. Nothing here is a takeoff.

Every emitted object carries `sourceRefs` {page, region, trace, note} in page
points, so a reviewer can put the claim back on the sheet it came from.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from bisect import bisect_left, bisect_right
from pathlib import Path

from xray.dimension_strings import DIMENSION_CHECK_MAX_WALLS, check_dimensions, clean_dimension_strings
from xray.opening_tags import MAX_DISTANCE_MM as MAX_TAG_DISTANCE_MM
from xray.opening_tags import MIN_SILL_MM, clean_tags, distance_to_gap_mm, door_head_mm, match_tags, opening_levels, width_fits
from xray.source_building import SCHEMA
from xray.source_wireframe import WireframeError, extract_pdf

# NOTE: xray.source_building.validate_scene is deliberately NOT used here. It
# additionally enforces two rules that only hold for the curated hand-made
# models - a fixed 1191 x 842 page box and at least 100 objects. An automatic
# trace of one sheet legitimately produces fewer objects on any page size, so
# reusing it would force this module to fabricate geometry to pass. The schema
# invariants it enforces are re-implemented below, unchanged in substance.

# --- real-world wall bands (mm). A wall thinner than WALL_MIN_MM is linework
# (a hatch stroke or a shadow), a band thicker than WALL_MAX_MM is a room, a
# stair or a title-block cell rather than a wall.
WALL_MIN_MM = 60.0
WALL_MAX_MM = 400.0
# Bands are merged when their centrelines sit within this distance (mm).
COLLINEAR_TOL_MM = 45.0
# Near-touching perpendicular wall corners within this gap (mm) are snapped closed.
CORNER_SNAP_TOL_MM = 25.0
# Doubled glazing strokes closer than this (mm) collapse to one track; distinct panes stay separate.
GLAZING_TRACK_TOL_MM = 25.0
# A traced gap is reported as an opening only inside this width band (mm).
OPENING_MIN_MM = 600.0
OPENING_MAX_MM = 3600.0
# Ignore stub walls shorter than this (mm) — they are nearly always dimension
# ticks, grid bubbles and hatch remnants.
MIN_WALL_LENGTH_MM = 500.0
# An edge counts as axis-aligned when its direction is within this angle.
AXIS_TOL_DEG = 3.0
# A FILLED closed band is only read as wall poche when its fill luminance is at
# or below this value: black lines on this drawing, not the white text panels and
# tinted window pans that share the shape.
FILL_LUMINANCE_MAX = 0.5
# Second chance, used only when nothing else on the sheet reads as a wall: fills paler than this are the paper or a panel, never a wall; walls up to
# THICK_WALL_MAX_MM are read (masonry, retaining) and flagged thick above WALL_MAX_MM; a wall network needs a few bands and some length in one tint.
TINT_LUMINANCE_MAX = 0.85
THICK_WALL_MAX_MM = 600.0
MIN_SECOND_CHANCE_BANDS = 4
MIN_SECOND_CHANCE_LENGTH_MM = 6000.0

MAX_SHAPES = 60_000
MAX_WALLS = 6_000
# Presentation-only: assumed storey height and lintel depth, never measured.
DEFAULT_WALL_HEIGHT_M = 2.70
DEFAULT_HEAD_DEPTH_M = 0.60
DEFAULT_ROOF_PITCH_RATIO = '5:12'
DEFAULT_ROOF_PITCH_DEG = math.degrees(math.atan(5 / 12))
MIN_ROOF_SPAN_M = 0.6  # reject wall-only traces while allowing compact buildings

# Small window openings can be bounded by wall fragments shorter than the main
# wall reader's 500 mm minimum. Only recover such a gap when multiple interior
# rules and the extractor's paired-line evidence confirm a window-like symbol.
WINDOW_RULE_MIN_MM = 500.0
WINDOW_RULE_MAX_MM = 1200.0
WINDOW_RULE_TRACKS = 2
WINDOW_RULE_COVERAGE = 0.80
WINDOW_RULE_ENDPOINT_TOL_PT = 2.0
WINDOW_FLANK_MIN_MM = 120.0

# Top/bottom box faces then the four sides (the index layout the curated
# scenes use, so downstream consumers need no special case).
BOX_INDICES = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4,
               1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]


class PlanTraceError(ValueError):
    """Unsupported input or an unusable calibration. No scene is written."""


def _fin(v):
    v = float(v)
    if not math.isfinite(v) or abs(v) > 1e8:
        raise PlanTraceError('Coordinate outside the supported range.')
    return v


def subpaths(page):
    """Split a page's path commands into straight subpaths.

    Returns (subpaths, curves_skipped) where each subpath is
    {'points': [(x, y), ...], 'closed': bool, 'filled': bool|None} and Cubic
    segments are counted: their endpoint is carried forward so a following
    LINETO still attaches to the right point, but a curve is never approximated
    into a straight wall.

    `filled` is the paint evidence recorded by the extractor: True when the
    source path was painted filled, False when it was only stroked and None when
    the page carries no paint information at all (a synthetic page, or output
    from before the extractor recorded it). Shape-only callers are unaffected;
    the wall reader uses it when it exists.
    """
    out = []
    curves = 0
    for path in page.get('paths') or []:
        paint = {'filled': path.get('fill'), 'fillColor': path.get('fillColor')}
        points = []
        for command in path.get('commands') or []:
            op = command[0]
            if op == 'M':
                if len(points) >= 2:
                    out.append({'points': points, 'closed': False, **paint})
                points = [(_fin(command[1]), _fin(command[2]))]
            elif op == 'L':
                if points:
                    points.append((_fin(command[1]), _fin(command[2])))
            elif op == 'C':
                curves += 1
                if points:
                    points.append((_fin(command[5]), _fin(command[6])))
            elif op == 'Z':
                if len(points) >= 2:
                    out.append({'points': points, 'closed': True, **paint})
                points = []
            else:
                raise PlanTraceError('Unknown path command.')
        if len(points) >= 2:
            out.append({'points': points, 'closed': False, **paint})
    return out, curves


def _dedupe(points, tolerance=0.05):
    unique = [points[0]]
    for point in points[1:]:
        if math.dist(point, unique[-1]) > tolerance:
            unique.append(point)
    if len(unique) > 2 and math.dist(unique[0], unique[-1]) <= tolerance:
        unique.pop()
    return unique


def _axis_aligned(points, tolerance_deg=AXIS_TOL_DEG):
    allowed = math.cos(math.radians(tolerance_deg))
    for a, b in zip(points, points[1:] + points[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        if length <= 0:
            return False
        if abs(dx) / length < allowed and abs(dy) / length < allowed:
            return False
    return True


def _dark_fill(colour):
    """True when a recorded fill colour is dark, None when there is no colour.

    Wardoo sheet 6 measured: 50 black fills = the wall poche, 193 white fills =
    the background panel behind every text label and title-block cell, 17 cyan
    fills = the pan inside each window symbol. Luminance is what separates them.
    """
    if not isinstance(colour, (list, tuple)) or len(colour) < 3:
        return None
    red, green, blue = (int(value) / 255.0 for value in colour[:3])
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue < FILL_LUMINANCE_MAX


def _luminance(colour):
    """Relative luminance 0 to 1 of a recorded fill colour, or None when there is none."""
    if not isinstance(colour, (list, tuple)) or len(colour) < 3:
        return None
    red, green, blue = (int(value) / 255.0 for value in colour[:3])
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def decompose_rectilinear(points):
    """Split an axis-aligned polygon into exact rectangles by vertical slabs.

    A connected run of wall poche is one FILLED path with many vertices, not a
    set of four-corner quads, so reading only quads misses most of the wall
    structure. Even-odd scanline pairing inside each x slab recovers it exactly:
    the strips tile the polygon rather than approximating it, which a bounding
    box would not.
    """
    xs = sorted({point[0] for point in points})
    if len(xs) < 2:
        return []
    edges = []
    for a, b in zip(points, points[1:] + points[:1]):
        if abs(a[1] - b[1]) <= 1e-9:
            edges.append((a[1], min(a[0], b[0]), max(a[0], b[0])))
    rects = []
    for x0, x1 in zip(xs, xs[1:]):
        if x1 - x0 <= 0:
            continue
        middle = (x0 + x1) / 2.0
        crossings = sorted(y for y, low, high in edges if low <= middle <= high)
        for low, high in zip(crossings[0::2], crossings[1::2]):
            if high - low > 0:
                rects.append((x0, low, x1, high))
                if len(rects) > MAX_SHAPES:
                    raise PlanTraceError('Shape limit exceeded.')
    return rects


def _rectangle_records(page, tolerance_deg=AXIS_TOL_DEG):
    """Axis-aligned rectangles as (rect, evidence) in page points, plus stats.

    `evidence` is the paint evidence of the subpath the rectangle came from:
    {'filled', 'fillColor'}, where filled is None when the page carries no paint
    information at all.
    """
    records = []
    stats = {'subpaths': 0, 'curvesSkipped': 0, 'notClosed': 0, 'notQuad': 0,
             'notAxisAligned': 0, 'polygons': 0, 'polygonRectangles': 0}
    paths, curves = subpaths(page)
    stats['curvesSkipped'] = curves
    for subpath in paths:
        stats['subpaths'] += 1
        if not subpath['closed']:
            stats['notClosed'] += 1
            continue
        points = _dedupe(subpath['points'])
        if len(points) < 3:
            stats['notQuad'] += 1
            continue
        if not _axis_aligned(points, tolerance_deg):
            stats['notAxisAligned'] += 1
            continue
        evidence = {'filled': subpath['filled'], 'fillColor': subpath['fillColor']}
        if len(points) == 4:
            xs = sorted(point[0] for point in points)
            ys = sorted(point[1] for point in points)
            if xs[3] - xs[0] <= 0 or ys[3] - ys[0] <= 0:
                stats['notQuad'] += 1
                continue
            records.append(((xs[0], ys[0], xs[3], ys[3]), evidence))
        else:
            stats['polygons'] += 1
            for rect in decompose_rectilinear(points):
                if rect[2] - rect[0] <= 0 or rect[3] - rect[1] <= 0:
                    continue
                records.append((rect, evidence))
                stats['polygonRectangles'] += 1
        if len(records) > MAX_SHAPES:
            raise PlanTraceError('Shape limit exceeded.')
    return records, stats


def rectangles(page, tolerance_deg=AXIS_TOL_DEG):
    """Axis-aligned rectangles as (x0, y0, x1, y1) in page points.

    Four-corner quads are taken directly; larger axis-aligned closed paths are
    decomposed exactly into rectangles, so a filled wall run is measured rather
    than dropped. A non-orthogonal or open outline is ignored instead of being
    reduced to its bounding box.
    """
    records, stats = _rectangle_records(page, tolerance_deg)
    return [rect for rect, _ in records], stats


def rectangles_with_paint(page, tolerance_deg=AXIS_TOL_DEG):
    """`rectangles`, each tagged with the paint evidence it came from."""
    return _rectangle_records(page, tolerance_deg)


def _run_tuple(pending):
    axis, perp, low, high = pending
    if axis == 'h':
        return (low, perp, high, perp)
    return (perp, low, perp, high)


def open_runs(page, tolerance_deg=AXIS_TOL_DEG, collinear_pt=0.75):
    """Axis-aligned straight runs from OPEN subpaths, as (x1, y1, x2, y2).

    Consecutive collinear segments of one subpath are re-joined into a single
    run. A CAD wall is usually emitted as many short segments, one per vertex;
    without this join a 6 m wall arrives as a dozen 0.5 m pieces and neither the
    pairing nor the reported lengths mean anything.

    Diagonal strokes are excluded rather than snapped, so a diagonal is never
    turned into a wall.
    """
    runs = []
    allowed = math.cos(math.radians(tolerance_deg))
    paths, _ = subpaths(page)
    for subpath in paths:
        if subpath['closed']:
            continue
        points = _dedupe(subpath['points'])
        pending = None
        for a, b in zip(points, points[1:]):
            dx, dy = b[0] - a[0], b[1] - a[1]
            length = math.hypot(dx, dy)
            if length <= 0:
                continue
            horizontal = abs(dx) / length >= allowed
            vertical = abs(dy) / length >= allowed
            if not (horizontal or vertical):
                if pending is not None:
                    runs.append(_run_tuple(pending))
                    pending = None
                continue
            axis = 'h' if horizontal else 'v'
            if axis == 'h':
                perp, low, high = (a[1] + b[1]) / 2.0, min(a[0], b[0]), max(a[0], b[0])
            else:
                perp, low, high = (a[0] + b[0]) / 2.0, min(a[1], b[1]), max(a[1], b[1])
            joins = (pending is not None and pending[0] == axis
                     and abs(pending[1] - perp) <= collinear_pt
                     and low <= pending[3] + collinear_pt
                     and high >= pending[2] - collinear_pt)
            if joins:
                pending = (axis, perp, min(pending[2], low), max(pending[3], high))
            else:
                if pending is not None:
                    runs.append(_run_tuple(pending))
                pending = (axis, perp, low, high)
            if len(runs) > MAX_SHAPES:
                raise PlanTraceError('Run limit exceeded.')
        if pending is not None:
            runs.append(_run_tuple(pending))
    return runs


def stroked_wall_runs(page, mm_per_pt, tolerance_deg=AXIS_TOL_DEG):
    """Straight axis-aligned runs a person could mean as single-line walls, as (axis, perp, low, high) in page points.

    They come from OPEN subpaths that were not painted filled, joined where collinear, and are at least a wall's length (MIN_WALL_LENGTH_MM):
    a tick, a dimension arrowhead or a hatch stroke is not offered. Diagonals and curves are not here (a diagonal is never snapped to a wall).
    A closed shape is not here either: a closed outline is read as a wall band, or not, by the ordinary reader.
    """
    # A path with a curve in it is left out whole: its chord would look like a straight wall.
    stroked = {'paths': [path for path in page.get('paths') or []
                         if path.get('fill') is not True and not any(command[0] == 'C' for command in path.get('commands') or [])]}
    minimum_pt = MIN_WALL_LENGTH_MM / mm_per_pt
    runs = []
    for x1, y1, x2, y2 in open_runs(stroked, tolerance_deg):
        if abs(y2 - y1) <= abs(x2 - x1):
            axis, perp, low, high = 'h', (y1 + y2) / 2.0, min(x1, x2), max(x1, x2)
        else:
            axis, perp, low, high = 'v', (x1 + x2) / 2.0, min(y1, y2), max(y1, y2)
        if high - low >= minimum_pt:
            runs.append((axis, perp, low, high))
    return runs


def _wall_thickness(value):
    """A person-supplied wall thickness in millimetres, or an error naming the range the reader can use."""
    if (type(value) not in (int, float) or not math.isfinite(value)
            or not WALL_MIN_MM <= float(value) <= WALL_MAX_MM):
        raise PlanTraceError(f'A wall thickness must be a number between {WALL_MIN_MM:g} and {WALL_MAX_MM:g} mm.')
    return float(value)


def with_stroked_walls(page, mm_per_pt, thickness_mm):
    """A copy of the page in which each single-line wall run is also a filled band of the thickness the person supplied. Returns (page, runs used).

    The thickness is never read from the drawing (a drawn line weight is not a wall thickness). Where a run's end lies on the centreline of a
    perpendicular run (a corner or a T drawn centre to centre) it is lengthened by half the thickness so the corner is closed to the outer face; an
    end that is free, or that already reaches a perpendicular wall's face, is not lengthened, so the gap an opening makes keeps the width drawn.
    """
    thickness = _wall_thickness(thickness_mm)
    thickness_pt = thickness / mm_per_pt
    half = thickness_pt / 2.0
    runs = stroked_wall_runs(page, mm_per_pt)
    if len(runs) > MAX_WALLS:
        raise PlanTraceError('Wall band limit exceeded.')

    def lengthened(index, end):
        axis, perp, low, high = runs[index]
        at = low if end == 'low' else high
        for other_axis, other_perp, other_low, other_high in runs:
            if other_axis == axis:
                continue
            on_centreline = abs(other_perp - at) <= thickness_pt / 4.0
            along = other_low - thickness_pt / 4.0 <= perp <= other_high + thickness_pt / 4.0
            if on_centreline and along:
                return True
        return False

    synthetic = []
    for index, (axis, perp, low, high) in enumerate(runs):
        low_end = low - (half if lengthened(index, 'low') else 0.0)
        high_end = high + (half if lengthened(index, 'high') else 0.0)
        if axis == 'h':
            rect = (low_end, perp - half, high_end, perp + half)
        else:
            rect = (perp - half, low_end, perp + half, high_end)
        x0, y0, x1, y1 = rect
        synthetic.append({'id': f'stroke-wall-{index + 1}', 'fill': True, 'stroke': False, 'fillColor': [0, 0, 0, 255], 'strokeWidth': None,
                          'commands': [['M', x0, y0], ['L', x1, y0], ['L', x1, y1], ['L', x0, y1], ['Z']]})
    return {**page, 'paths': list(page.get('paths') or []) + synthetic}, len(synthetic)


def build_scene_with_stroked_walls(extracted, number, mm_per_pt, thickness_mm, **options):
    """build_scene, and where the sheet has no readable wall bands, single-line walls given the thickness the person supplied.

    A sheet that reads on its own (filled poche, double lines, outlines) is read exactly as build_scene reads it and the typed thickness is not used.
    """
    thickness = _wall_thickness(thickness_mm)
    try:
        return build_scene(extracted, number, mm_per_pt, **options)
    except PlanTraceError as error:
        if not str(error).startswith('No wall bands found'):
            raise
    page = next(candidate for candidate in extracted['pages'] if candidate['page'] == number)
    stroked_page, used = with_stroked_walls(page, mm_per_pt, thickness)
    if not used:
        raise PlanTraceError('No wall bands found on this page; no scene written.')
    swapped = {**extracted, 'pages': [stroked_page if candidate['page'] == number else candidate for candidate in extracted['pages']]}
    return build_scene(swapped, number, mm_per_pt, stroked_thickness_mm=thickness, **options)


# --- a plan drawn tilted on the sheet ---------------------------------------
# The wall readers see only axis-aligned shapes. A plan drawn tilted on the sheet (a house turned to suit its site) has none, so it is refused. When a sheet
# reads no walls as drawn and most of its long straight lines share one tilt, the page is turned back to square about its centre and read again; its source
# links are turned back to the drawing on the sheet, and the model is shown square. A sheet that reads as drawn is never turned.
TILT_MIN_SEGMENT_PT = 15.0
TILT_WINDOW_DEG = 3.0
TILT_MIN_SHARE = 0.3
TILT_MIN_SEGMENTS = 8
TILT_PAGE_MARGIN_PT = 10.0
# A tilt is believed only if turning back finds a plan: hatching, a north point or a grid can share one tilt too, and would read as one or two stray walls.
MIN_TILTED_WALL_RUNS = 4


def accept_straightened(scene):
    """The scene read from a page turned back to square, or the plain refusal when it found fewer than MIN_TILTED_WALL_RUNS walls (the tilt was not a plan's)."""
    if scene['summary']['wallRuns'] < MIN_TILTED_WALL_RUNS:
        raise PlanTraceError('No wall bands found on this page; no scene written.')
    return scene


def _straight_segments(page):
    for path in page.get('paths') or []:
        current = start = None
        for command in path.get('commands') or []:
            op = command[0]
            if op == 'M':
                current = start = (_fin(command[1]), _fin(command[2]))
            elif op == 'L' and current is not None:
                end = (_fin(command[1]), _fin(command[2]))
                yield current[0], current[1], end[0], end[1]
                current = end
            elif op == 'C' and current is not None:
                current = (_fin(command[5]), _fin(command[6]))
            elif op == 'Z' and current is not None and start is not None:
                yield current[0], current[1], start[0], start[1]
                current = start


def angle_profile(page):
    """(share of the long straight line length that is off square, number of long lines, number of curves) for a page.

    Off square means more than the readers' tolerance from the horizontal or vertical of the page. A sheet whose long lines are mostly off square and share no one tilt (a site plan, a
    survey, a building with wings at several angles) cannot be read by readers that need square shapes; the refusal says so.
    """
    off, total, count = 0.0, 0.0, 0
    for x0, y0, x1, y1 in _straight_segments(page):
        length = math.hypot(x1 - x0, y1 - y0)
        if length < TILT_MIN_SEGMENT_PT:
            continue
        angle = math.degrees(math.atan2(y1 - y0, x1 - x0)) % 90.0
        total += length
        count += 1
        if AXIS_TOL_DEG < angle < 90.0 - AXIS_TOL_DEG:
            off += length
    curves = sum(1 for path in page.get('paths') or [] for command in path.get('commands') or [] if command and command[0] == 'C')
    return (off / total if total else 0.0), count, curves


def tilt_evidence(page):
    """(tilt, number of long straight lines sharing it): the tilt in degrees, in (-45, 45], that most of a page's long straight lines share when it is more than the reader's tolerance off square, else (None, 0).

    A line's angle is taken modulo 90, so a plan turned a quarter turn is as square as one not turned. The tilt needs at least TILT_MIN_SEGMENTS long lines and
    TILT_MIN_SHARE of all the long line length within TILT_WINDOW_DEG, so a sheet of aimless or several-way lines has none.
    """
    angles = []
    for x0, y0, x1, y1 in _straight_segments(page):
        length = math.hypot(x1 - x0, y1 - y0)
        if length >= TILT_MIN_SEGMENT_PT:
            angles.append((math.degrees(math.atan2(y1 - y0, x1 - x0)) % 90.0, length))
        if len(angles) > MAX_SHAPES:
            raise PlanTraceError('Line limit exceeded.')
    total = sum(length for _, length in angles)
    if total <= 0:
        return None, 0
    best = None
    for centre_deg in [step * 0.25 for step in range(360)]:
        inside = [(((angle - centre_deg + 45.0) % 90.0) - 45.0, length) for angle, length in angles if abs(((angle - centre_deg + 45.0) % 90.0) - 45.0) <= TILT_WINDOW_DEG / 2.0]
        weight = sum(length for _, length in inside)
        if best is None or weight > best[0]:
            best = (weight, centre_deg, inside)
    weight, centre_deg, inside = best
    if weight < TILT_MIN_SHARE * total or len(inside) < TILT_MIN_SEGMENTS:
        return None, 0
    tilt = ((centre_deg + sum(offset * length for offset, length in inside) / weight + 45.0) % 90.0) - 45.0
    return (None, 0) if abs(tilt) <= AXIS_TOL_DEG else (round(tilt, 3), len(inside))


def dominant_tilt(page):
    """The tilt of tilt_evidence, or None."""
    return tilt_evidence(page)[0]


def _turn(frame, x, y, back):
    """A point turned about the sheet's centre by the tilt: back=False straightens it, back=True returns it to the drawing on the sheet."""
    c, s = math.cos(math.radians(frame['degrees'])), math.sin(math.radians(frame['degrees']))
    cx, cy = frame['cx'], frame['cy']
    if back:
        x, y = x - frame['dx'], y - frame['dy']
        return cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c
    return cx + (x - cx) * c + (y - cy) * s + frame['dx'], cy - (x - cx) * s + (y - cy) * c + frame['dy']


def straighten_page(page, degrees):
    """The page turned back to square from `degrees` of tilt, with the frame to turn its source links back to the sheet (`frame`); its tags move with it.

    The turned page keeps the sheet's size (so the density test that finds the plan region sees the same sparse sheet it would have seen square) with what it holds
    centred on it, and is made larger only when the turned plan does not fit; the frame keeps the sheet's own size for the source links.
    """
    width, height = float(page['widthPt']), float(page['heightPt'])
    frame = {'degrees': degrees, 'cx': width / 2.0, 'cy': height / 2.0, 'dx': 0.0, 'dy': 0.0, 'widthPt': width, 'heightPt': height}
    paths = []
    xs, ys = [], []
    for path in page.get('paths') or []:
        commands = []
        for command in path.get('commands') or []:
            points = [_turn(frame, _fin(command[i]), _fin(command[i + 1]), False) for i in range(1, len(command) - 1, 2)]
            xs.extend(point[0] for point in points)
            ys.extend(point[1] for point in points)
            commands.append([command[0]] + [value for point in points for value in point])
        paths.append(dict(path, commands=commands))
    turned_width = max(width, (max(xs) - min(xs) if xs else 0.0) + 2 * TILT_PAGE_MARGIN_PT)
    turned_height = max(height, (max(ys) - min(ys) if ys else 0.0) + 2 * TILT_PAGE_MARGIN_PT)
    frame['dx'] = turned_width / 2.0 - ((min(xs) + max(xs)) / 2.0 if xs else turned_width / 2.0)
    frame['dy'] = turned_height / 2.0 - ((min(ys) + max(ys)) / 2.0 if ys else turned_height / 2.0)
    paths = [dict(path, commands=[[command[0]] + [value + (frame['dx'] if index % 2 == 0 else frame['dy']) for index, value in enumerate(command[1:])] for command in path['commands']]) for path in paths]
    tags = []
    for tag in page.get('openingTags') or []:
        corners = [_turn(frame, tag['box'][a], tag['box'][b], False) for a in (0, 2) for b in (1, 3)]
        x, y = _turn(frame, tag['x'], tag['y'], False)
        tags.append(dict(tag, x=x, y=y, box=[min(c[0] for c in corners), min(c[1] for c in corners), max(c[0] for c in corners), max(c[1] for c in corners)], pageBox=list(tag['box'])))
    strings = []
    for item in page.get('dimensionStrings') or []:
        corners = [_turn(frame, item['box'][a], item['box'][b], False) for a in (0, 2) for b in (1, 3)]
        x, y = _turn(frame, item['x'], item['y'], False)
        strings.append(dict(item, x=x, y=y, box=[min(c[0] for c in corners), min(c[1] for c in corners), max(c[0] for c in corners), max(c[1] for c in corners)]))
    return dict(page, paths=paths, openingTags=tags, dimensionStrings=strings, frame=frame,
                widthPt=turned_width, heightPt=turned_height)


def straightened_extraction(extracted, number):
    """The extraction with page `number` turned back to square from the tilt most of its long lines share, or None when it is not drawn tilted (or is not in the extraction)."""
    page = next((candidate for candidate in extracted.get('pages') or [] if candidate.get('page') == number), None)
    tilt = dominant_tilt(page) if page else None
    if tilt is None:
        return None
    return {**extracted, 'pages': [straighten_page(page, tilt) if candidate is page else candidate for candidate in extracted['pages']]}


def build_scene_straightened(extracted, number, mm_per_pt, thickness_mm=None, **options):
    """build_scene (or build_scene_with_stroked_walls when a thickness is given), and where the sheet reads no walls as drawn but is drawn tilted, the same on the page turned back to square.

    A sheet that reads as drawn is read exactly as before and never turned.
    """
    def build(source):
        if thickness_mm is None:
            return build_scene(source, number, mm_per_pt, **options)
        return build_scene_with_stroked_walls(source, number, mm_per_pt, thickness_mm, **options)

    try:
        return build(extracted)
    except PlanTraceError as error:
        if not str(error).startswith('No wall bands found'):
            raise
    swapped = straightened_extraction(extracted, number)
    if swapped is None:
        raise PlanTraceError('No wall bands found on this page; no scene written.')
    return accept_straightened(build(swapped))


# --- walls drawn at another angle than the rest of the plan ---------------------
# A plan that reads as drawn may have a wing, a bay or a separate block drawn at another angle. The wall readers see only square shapes, so those walls are not in
# the model, and nothing said so. Where the sheet reads as a plan with filled walls, the angles that other long straight lines share are found; for each, the sheet
# is turned back by that angle, read the same way, and the walls it finds are added at their angle. Everything the ordinary reader found is left as it was.
ANGLED_MAX_ANGLES = 3
ANGLED_BIN_DEG = 0.5
ANGLED_WINDOW_DEG = 3.0
ANGLED_MIN_SEGMENTS = 2
ANGLED_MIN_LENGTH_MM = 1500.0
# The added walls must be about as thick as the plan's own: from this share of the plan's median wall thickness to this many times it.
ANGLED_THICKNESS_RANGE = (0.4, 2.5)
ANGLED_FILLED_MODES = ('poche', 'tinted', 'thick')


def other_angles(page, mm_per_pt):
    """The angles, in degrees in [-45, 45), that long straight lines off square share on a page, strongest first and at most ANGLED_MAX_ANGLES.

    A line is off square when it is more than the readers' tolerance from the page's horizontal or vertical; its angle is taken modulo 90. An angle needs at least
    ANGLED_MIN_SEGMENTS long lines within ANGLED_WINDOW_DEG of each other and ANGLED_MIN_LENGTH_MM of them in all, so one diagonal stroke or a few unrelated ones have none.
    """
    bins = int(round(90.0 / ANGLED_BIN_DEG))
    weight, count, moment = [0.0] * bins, [0] * bins, [0.0] * bins
    seen = 0
    for x0, y0, x1, y1 in _straight_segments(page):
        length = math.hypot(x1 - x0, y1 - y0)
        if length < TILT_MIN_SEGMENT_PT:
            continue
        angle = math.degrees(math.atan2(y1 - y0, x1 - x0)) % 90.0
        if not AXIS_TOL_DEG < angle < 90.0 - AXIS_TOL_DEG:
            continue
        seen += 1
        if seen > MAX_SHAPES:
            raise PlanTraceError('Line limit exceeded.')
        at = min(bins - 1, int(angle / ANGLED_BIN_DEG))
        weight[at] += length
        count[at] += 1
        moment[at] += angle * length
    reach = int(round(ANGLED_WINDOW_DEG / 2.0 / ANGLED_BIN_DEG))
    found = []
    for _ in range(ANGLED_MAX_ANGLES):
        best, best_at = 0.0, None
        for at in range(bins):
            inside = sum(weight[k] for k in range(max(0, at - reach), min(bins, at + reach + 1)))
            if inside > best:
                best, best_at = inside, at
        if best_at is None:
            break
        members = range(max(0, best_at - reach), min(bins, best_at + reach + 1))
        segments = sum(count[k] for k in members)
        if segments < ANGLED_MIN_SEGMENTS or best * mm_per_pt < ANGLED_MIN_LENGTH_MM:
            break
        angle = sum(moment[k] for k in members) / best
        found.append(round(((angle + 45.0) % 90.0) - 45.0, 3))
        for k in members:
            weight[k], count[k], moment[k] = 0.0, 0, 0.0
    return found


def _wall_thickness_mm(positions):
    """The thickness of a wall box drawn square to its own sheet (the shorter side of its bottom face), in millimetres."""
    xs, zs = positions[0:12:3], positions[2:12:3]
    return min(max(xs) - min(xs), max(zs) - min(zs)) * 1000.0


def with_angled_walls(extracted, number, mm_per_pt, scene, options):
    """`scene` with the walls drawn at other angles than the plan's own added, or `scene` itself when there are none.

    Only a page that was read as drawn, with walls painted as filled bands, is looked at: a page turned back to square already has a frame of its own, and the single-line,
    outline and paired-line readers find too many things that are not walls once the page is turned. The walls are found by turning the page back by each angle and reading
    it the same way; a wall is kept when the plan's filled walls were read there too and its thickness is about the plan's. Each is shown at its angle, links to its drawing on
    the sheet, is counted as a wall run, has no roof over it, and is not framed.
    """
    summary = scene['summary']
    if 'tiltDeg' in summary or summary.get('readMode') not in ANGLED_FILLED_MODES:
        return scene
    page = next((candidate for candidate in extracted['pages'] if candidate.get('page') == number), None)
    if page is None or page.get('frame'):
        return scene
    median = (summary.get('thicknessMm') or {}).get('median')
    metres = mm_per_pt / 1000.0
    added, angles = [], []
    for angle in other_angles(page, mm_per_pt):
        turned = straighten_page(page, angle)
        try:
            wing = build_scene({**extracted, 'pages': [turned if candidate is page else candidate for candidate in extracted['pages']]}, number, mm_per_pt, **options)
        except PlanTraceError:
            continue
        if wing['summary'].get('readMode') != summary['readMode']:
            continue
        walls = [obj for obj in wing['objects'] if obj['category'] == 'wall']
        low, high = ANGLED_THICKNESS_RANGE
        if median:
            walls = [obj for obj in walls if low * median <= _wall_thickness_mm(obj['positions']) <= high * median]
        if not walls:
            continue
        index = len(angles) + 1
        frame = turned['frame']
        for obj in walls:
            positions = []
            for at in range(0, len(obj['positions']), 3):
                x, y, z = obj['positions'][at:at + 3]
                px, py = _turn(frame, x / metres, z / metres, True)
                positions.extend([round(px * metres, 5), y, round(py * metres, 5)])
            note = (f'Drawn about {abs(round(angle)):g} degrees off the rest of the plan: the sheet was turned back by that angle to read this wall, and the model shows it at its angle. '
                    'Wall height is a presentation assumption, not a dimension read from this sheet.')
            added.append(dict(obj, id=f'angled{index}-{obj["id"]}', positions=positions, angleDeg=angle,
                              sourceRefs=[dict(ref, note=note + ' ' + ref['note']) for ref in obj['sourceRefs']]))
        angles.append(angle)
    if not added:
        return scene
    objects = scene['objects'] + added
    mins = [min(o['positions'][axis] for o in objects for axis in range(d, len(o['positions']), 3)) for d in range(3)]
    maxs = [max(o['positions'][axis] for o in objects for axis in range(d, len(o['positions']), 3)) for d in range(3)]
    sentence = (f'{len(added)} wall{"s" if len(added) != 1 else ""} drawn about {" and ".join(f"{abs(round(angle)):g}" for angle in angles)} degrees off the rest of the plan '
                f'{"were" if len(added) != 1 else "was"} read by turning the sheet back by {"that angle" if len(angles) == 1 else "each angle"}. '
                'They are shown at their angle, with no roof over them, are not framed, and the openings in them are not read.')
    result = dict(scene, objects=objects, bounds={'min': mins, 'max': maxs}, assumptions=list(scene['assumptions']) + [sentence],
                  summary=dict(summary, wallRuns=summary['wallRuns'] + len(added), objects=len(objects), angledWalls=len(added), angles=angles))
    validate_trace_scene(result)
    return result


def wall_bands(page, mm_per_pt):
    """Thin axis-aligned rectangles measured as wall bands.

    Returns (bands, stats). Every band is expressed in page points plus its
    measured thickness in millimetres, so the caller keeps both the real-world
    claim and the evidence point that produced it.

    Where the page carries paint evidence, a band is only read as a wall when it
    was painted FILLED and with a DARK fill. Rendering Wardoo sheet 6 shows why
    both tests are needed: its walls are solid black poche, while the sheet is
    full of closed filled rectangles of exactly wall-band size that are not
    walls at all - the white background panel behind every text label and title
    block cell, and the tinted pan inside every window symbol (measured on that
    sheet: 50 black fills totalling 3494 pt of width, 193 white fills and 17
    cyan fills). Stroke-only outlines are the third non-wall case: joinery,
    sanitary fixtures, stair treads and the window and door symbols themselves.
    When no dark filled band is found at all the stroked rectangles are used
    instead, so behaviour on sources that draw walls as outlines, or that carry
    no paint evidence, is unchanged.
    """
    if not (0 < mm_per_pt < 1000):
        raise PlanTraceError('Unusable calibration.')
    records, stats = rectangles_with_paint(page)
    stats = dict(stats)
    stats['rectangles'] = len(records)
    stats.update({'tooThin': 0, 'tooThick': 0, 'tooShort': 0, 'strokedOnly': 0,
                  'lightFilled': 0})
    filled, stroked = [], []
    for (x0, y0, x1, y1), evidence in records:
        width_pt, height_pt = x1 - x0, y1 - y0
        width_mm, height_mm = width_pt * mm_per_pt, height_pt * mm_per_pt
        thickness_mm, length_mm = min(width_mm, height_mm), max(width_mm, height_mm)
        if thickness_mm < WALL_MIN_MM:
            stats['tooThin'] += 1
            continue
        if thickness_mm > WALL_MAX_MM:
            stats['tooThick'] += 1
            continue
        if length_mm < MIN_WALL_LENGTH_MM:
            stats['tooShort'] += 1
            continue
        if width_pt >= height_pt:
            axis, perp, a, b = 'h', (y0 + y1) / 2.0, x0, x1
        else:
            axis, perp, a, b = 'v', (x0 + x1) / 2.0, y0, y1
        band = {'axis': axis, 'perp': perp, 'a': a, 'b': b,
                'thicknessMm': thickness_mm, 'lengthMm': length_mm,
                'rect': (x0, y0, x1, y1)}
        # None means the page carries no paint evidence, so the band is neither
        # poche nor a proven outline; it is kept with the filled reader so that
        # shape-only pages behave exactly as they did before.
        if evidence['filled'] is False:
            stroked.append(band)
        elif _dark_fill(evidence['fillColor']) is False:
            stats['lightFilled'] += 1
        else:
            filled.append(band)
        if len(filled) + len(stroked) > MAX_WALLS:
            raise PlanTraceError('Wall band limit exceeded.')
    if filled:
        stats['strokedOnly'] = len(stroked)
        # 'shape' means the page declares no paint at all, so the bands were read
        # on shape alone - the behaviour before paint evidence existed.
        stats['readMode'] = ('poche' if any(evidence['filled'] is True for _, evidence in records)
                             else 'shape')
        return filled, stats
    stats['readMode'] = 'outline'
    return stroked, stats


def _filled_wall_like(page, mm_per_pt, limit_mm):
    """Filled axis-aligned rectangles with a wall's proportions, as (band, luminance, colour), thickness up to limit_mm."""
    found = []
    records, _ = rectangles_with_paint(page)
    for (x0, y0, x1, y1), evidence in records:
        if evidence['filled'] is not True:
            continue
        luminance = _luminance(evidence['fillColor'])
        if luminance is None or luminance >= TINT_LUMINANCE_MAX:
            continue
        # (a half millimetre of slack: a wall drawn 600 mm thick measures 600.0000001 mm after the page coordinates are rounded)
        width_pt, height_pt = x1 - x0, y1 - y0
        width_mm, height_mm = width_pt * mm_per_pt, height_pt * mm_per_pt
        thickness_mm, length_mm = min(width_mm, height_mm), max(width_mm, height_mm)
        if thickness_mm < WALL_MIN_MM or thickness_mm > limit_mm + 0.5 or length_mm < MIN_WALL_LENGTH_MM:
            continue
        if width_pt >= height_pt:
            axis, perp, a, b = 'h', (y0 + y1) / 2.0, x0, x1
        else:
            axis, perp, a, b = 'v', (x0 + x1) / 2.0, y0, y1
        band = {'axis': axis, 'perp': perp, 'a': a, 'b': b, 'thicknessMm': thickness_mm, 'lengthMm': length_mm, 'rect': (x0, y0, x1, y1)}
        found.append((band, luminance, tuple(int(round(value / 16.0)) for value in evidence['fillColor'][:3])))
        if len(found) > MAX_WALLS:
            raise PlanTraceError('Wall band limit exceeded.')
    return found


def thick_filled_band_count(page, mm_per_pt):
    """How many dark filled bands are thicker than WALL_MAX_MM (up to THICK_WALL_MAX_MM): walls the ordinary reader sets aside."""
    return sum(1 for band, luminance, _ in _filled_wall_like(page, mm_per_pt, THICK_WALL_MAX_MM)
               if luminance < FILL_LUMINANCE_MAX and band['thicknessMm'] > WALL_MAX_MM)


def second_chance_wall_bands(page, mm_per_pt):
    """Wall bands for a sheet the ordinary reader refuses: tinted fills and walls thicker than WALL_MAX_MM. Returns (bands, info), or ([], None).

    Called only when no dark filled band, outline or paired line was read, so a sheet that reads today is never read differently. The walls are the
    most common wall-like fill colour on the sheet by total length (white panels and paper are excluded by luminance, the tinted pan of a window
    symbol is a different colour and far shorter), and there must be a few of them: a handful of bands is not a wall network.
    info: kind 'thick' (some band over WALL_MAX_MM) or 'tinted'; tinted True when the fill is paler than the dark poche; mean luminance; counts.
    """
    groups = {}
    for band, luminance, key in _filled_wall_like(page, mm_per_pt, THICK_WALL_MAX_MM):
        groups.setdefault(key, []).append((band, luminance))
    best = max(groups.values(), key=lambda group: sum(band['lengthMm'] for band, _ in group), default=None)
    if not best or len(best) < MIN_SECOND_CHANCE_BANDS or sum(band['lengthMm'] for band, _ in best) < MIN_SECOND_CHANCE_LENGTH_MM:
        return [], None
    bands = [band for band, _ in best]
    mean = sum(luminance for _, luminance in best) / len(best)
    thick = sum(1 for band in bands if band['thicknessMm'] > WALL_MAX_MM)
    tinted = mean >= FILL_LUMINANCE_MAX
    if not thick and not tinted:
        return [], None
    return bands, {'kind': 'thick' if thick else 'tinted', 'tinted': tinted, 'luminance': mean, 'thickBands': thick, 'bands': len(bands),
                   'maxThicknessMm': max(band['thicknessMm'] for band in bands)}


def band_region(bands, margin_pt=None):
    """Bounding box of a set of bands plus a margin, in page points.

    A page whose walls are drawn as filled poche does not need a density guess to
    find its plan: the poche IS the plan, and the extent of the poche is a
    measured boundary rather than an inferred one. Measured on Wardoo sheet 6,
    that extent is 15.26 x 7.09 m, which matches the 15255 x 7070 mm envelope the
    residential pack reads from the page-5 dimension chains - text and geometry
    agreeing from opposite directions.

    Returns None for an empty set, which the callers read as "do not filter".
    """
    if not bands:
        return None
    if margin_pt is None:
        margin_pt = REGION_MARGIN_PT
    left = min(band['rect'][0] for band in bands) - margin_pt
    top = min(band['rect'][1] for band in bands) - margin_pt
    right = max(band['rect'][2] for band in bands) + margin_pt
    bottom = max(band['rect'][3] for band in bands) + margin_pt
    return (left, top, right, bottom)


def _consolidate_t_junction_bands(bands, mm_per_pt):
    """Bridge collinear bold-stroke wall segments split only by a perpendicular T-junction wall thickness (<= 180 mm).

    Never bridges across door or window openings (which are >= 350 mm wide).
    """
    tol = COLLINEAR_TOL_MM / mm_per_pt
    max_bridge_mm = 180.0
    cross_pad = 140.0 / mm_per_pt
    result = []
    for axis in ('h', 'v'):
        other = 'v' if axis == 'h' else 'h'
        crossers = [b for b in bands if b['axis'] == other]
        group = sorted((dict(b) for b in bands if b['axis'] == axis), key=lambda b: (b['perp'], b['a']))
        lines = []
        for b in group:
            placed = False
            for line in lines:
                if abs(b['perp'] - line[0]['perp']) <= tol:
                    line.append(b)
                    placed = True
                    break
            if not placed:
                lines.append([b])
        for line in lines:
            line.sort(key=lambda b: b['a'])
            cur = line[0]
            for nxt in line[1:]:
                gap_mm = (nxt['a'] - cur['b']) * mm_per_pt
                if gap_mm <= 0.0:
                    can_bridge = True
                elif gap_mm <= max_bridge_mm:
                    mid = (cur['b'] + nxt['a']) / 2.0
                    perp = (cur['perp'] + nxt['perp']) / 2.0
                    can_bridge = any(
                        cur['b'] - cross_pad <= c['perp'] <= nxt['a'] + cross_pad
                        and c['a'] - cross_pad <= perp <= c['b'] + cross_pad
                        for c in crossers
                    ) or gap_mm <= 40.0
                else:
                    can_bridge = False
                if can_bridge:
                    lo = min(cur['a'], nxt['a'])
                    hi = max(cur['b'], nxt['b'])
                    thick = max(cur['thicknessMm'], nxt['thicknessMm'])
                    half_pt = (thick / mm_per_pt) / 2.0
                    perp = (cur['perp'] + nxt['perp']) / 2.0
                    cur = dict(cur)
                    cur['a'], cur['b'], cur['perp'] = lo, hi, perp
                    cur['thicknessMm'] = thick
                    cur['lengthMm'] = (hi - lo) * mm_per_pt
                    cur['rect'] = (lo, perp - half_pt, hi, perp + half_pt) if axis == 'h' else (perp - half_pt, lo, perp + half_pt, hi)
                else:
                    result.append(cur)
                    cur = nxt
            result.append(cur)
    return result


def _trim_bold_cladding_to_frame(bands, page, mm_per_pt):
    """On bold-line CAD drawings where exterior walls include an outer cladding strip (20-50 mm)
    drawn in bold around an inner structural stud frame drawn with thin linework (70-115 mm core),
    trim the exterior cladding lip so the wall envelope aligns to the structural framing face
    that overall plan dimensions measure to."""
    if not bands:
        return bands
    stroked = [p for p in (page.get('paths') or []) if p.get('stroke') is True and float(p.get('strokeWidth') or 0) > 0]
    if not stroked:
        return bands
    max_w = max(float(p.get('strokeWidth') or 0) for p in stroked)
    if max_w < 0.72:
        return bands
    thin_cut = max_w * 0.52
    thin_paths = [p for p in stroked if float(p.get('strokeWidth') or 0) <= thin_cut]
    if not thin_paths:
        return bands

    allowed = math.cos(math.radians(AXIS_TOL_DEG))
    thin_lines = {'h': [], 'v': []}
    for path in thin_paths:
        runs, points = [], []
        for command in path.get('commands') or []:
            op = command[0]
            if op == 'M':
                if len(points) >= 2:
                    runs.append((points, False))
                points = [(_fin(command[1]), _fin(command[2]))]
            elif op == 'L' and points:
                points.append((_fin(command[1]), _fin(command[2])))
            elif op == 'C':
                if len(points) >= 2:
                    runs.append((points, False))
                points = [(_fin(command[5]), _fin(command[6]))]
            elif op == 'Z':
                if len(points) >= 2:
                    runs.append((points, True))
                points = []
        if len(points) >= 2:
            runs.append((points, False))
        for pts, closed in runs:
            pts = _dedupe(pts) if len(pts) > 1 else pts
            pairs = list(zip(pts, pts[1:])) + ([(pts[-1], pts[0])] if closed and len(pts) > 2 else [])
            for a, b in pairs:
                dx, dy = b[0] - a[0], b[1] - a[1]
                length = math.hypot(dx, dy)
                if length <= 1e-4:
                    continue
                if abs(dx) / length >= allowed:
                    lo, hi = min(a[0], b[0]), max(a[0], b[0])
                    if (hi - lo) * mm_per_pt >= 200.0:
                        thin_lines['h'].append(((a[1] + b[1]) / 2.0, lo, hi))
                elif abs(dy) / length >= allowed:
                    lo, hi = min(a[1], b[1]), max(a[1], b[1])
                    if (hi - lo) * mm_per_pt >= 200.0:
                        thin_lines['v'].append(((a[0] + b[0]) / 2.0, lo, hi))

    # Group thin segments by collinear perp (within 1.5 mm) for coverage lookup
    grouped_thin = {'h': [], 'v': []}
    thin_tol = 1.5 / mm_per_pt
    for axis in ('h', 'v'):
        for perp, lo, hi in sorted(thin_lines[axis], key=lambda item: (item[0], item[1])):
            if grouped_thin[axis] and abs(perp - grouped_thin[axis][-1][0]) <= thin_tol:
                grouped_thin[axis][-1][1].append((lo, hi))
            else:
                grouped_thin[axis].append([perp, [(lo, hi)]])

    def thin_coverage(axis, target_perp, lo, hi):
        total = 0.0
        for perp, spans in grouped_thin[axis]:
            if abs(perp - target_perp) <= thin_tol:
                for slo, shi in spans:
                    ov = min(hi, shi) - max(lo, slo)
                    if ov > 0:
                        total += ov
        return total

    # Group wall bands into collinear lines so short opening piers align with long walls on the same run
    col_tol = 6.0 / mm_per_pt
    out = [dict(b) for b in bands]
    for axis in ('h', 'v'):
        lines = []
        for idx, b in enumerate(out):
            if b['axis'] != axis or not (115.0 <= b['thicknessMm'] <= 185.0):
                continue
            placed = False
            for line in lines:
                if abs(b['perp'] - out[line[0]]['perp']) <= col_tol and abs(b['thicknessMm'] - out[line[0]]['thicknessMm']) <= 12.0:
                    line.append(idx)
                    placed = True
                    break
            if not placed:
                lines.append([idx])
        for line in lines:
            rep = out[line[0]]
            half_pt = rep['thicknessMm'] / mm_per_pt / 2.0
            face_lo = rep['perp'] - half_pt
            face_hi = rep['perp'] + half_pt
            total_wall_pt = sum(out[i]['b'] - out[i]['a'] for i in line)
            if total_wall_pt * mm_per_pt < 600.0:
                continue

            # Collect candidate thin lines inside [face_lo, face_hi] with meaningful overlap against these wall bands
            cands = []
            for perp, spans in grouped_thin[axis]:
                if not (face_lo - thin_tol <= perp <= face_hi + thin_tol):
                    continue
                ov = 0.0
                for idx in line:
                    b = out[idx]
                    for slo, shi in spans:
                        delta = min(b['b'], shi) - max(b['a'], slo)
                        if delta > 0:
                            ov += delta
                if ov >= 0.35 * total_wall_pt:
                    cands.append((perp, ov))

            # Look for asymmetric cladding strip (20..50 mm on exterior side, <= 18 mm lining on interior side, 70..115 mm stud core)
            best_trim = None
            for lo_perp, lo_ov in cands:
                for hi_perp, hi_ov in cands:
                    core_mm = (hi_perp - lo_perp) * mm_per_pt
                    if not (70.0 <= core_mm <= 115.0):
                        continue
                    d_lo = (lo_perp - face_lo) * mm_per_pt
                    d_hi = (face_hi - hi_perp) * mm_per_pt
                    if 20.0 <= d_lo <= 50.0 and 0.0 <= d_hi <= 18.0:
                        score = lo_ov + hi_ov
                        if best_trim is None or score > best_trim[0]:
                            best_trim = (score, lo_perp, face_hi)
                    elif 20.0 <= d_hi <= 50.0 and 0.0 <= d_lo <= 18.0:
                        score = lo_ov + hi_ov
                        if best_trim is None or score > best_trim[0]:
                            best_trim = (score, face_lo, hi_perp)
            if best_trim is not None:
                _, new_lo, new_hi = best_trim
                new_perp = (new_lo + new_hi) / 2.0
                new_thick = (new_hi - new_lo) * mm_per_pt
                for idx in line:
                    out[idx]['perp'] = new_perp
                    out[idx]['thicknessMm'] = new_thick
                    out[idx]['rect'] = _extents_rect(out[idx], mm_per_pt)
    return out


def _main_envelope_rect(bands, roof_rect, mm_per_pt):
    """Envelope of the primary enclosing wall lines (grouping collinear piers across openings while ignoring short projecting wing stubs)."""
    tol = COLLINEAR_TOL_MM / mm_per_pt

    def _major_lines(axis):
        grouped = []
        for b in sorted((band for band in bands if band['axis'] == axis), key=lambda band: band['perp']):
            if grouped and abs(b['perp'] - grouped[-1][0]['perp']) <= tol:
                grouped[-1].append(b)
            else:
                grouped.append([b])
        major = []
        for line in grouped:
            total_len = sum(b['lengthMm'] for b in line)
            span_mm = (max(b['b'] for b in line) - min(b['a'] for b in line)) * mm_per_pt
            if total_len >= 2200.0 or span_mm >= 4000.0:
                major.extend(line)
        return major

    h_major = _major_lines('h')
    v_major = _major_lines('v')
    if not h_major and not v_major:
        return None
    x0 = min(b['rect'][0] for b in v_major) if v_major else roof_rect[0]
    x1 = max(b['rect'][2] for b in v_major) if v_major else roof_rect[2]
    z0 = min(b['rect'][1] for b in h_major) if h_major else roof_rect[1]
    z1 = max(b['rect'][3] for b in h_major) if h_major else roof_rect[3]
    if x1 <= x0 or z1 <= z0:
        return None
    return (x0, z0, x1, z1)


def merge_bands(bands, mm_per_pt):
    """Merge bands that share a centreline into one wall run.

    A cavity wall and a poche wall describe the same wall with different
    linework; unmerged they would double-count it. Collinear continuation bands
    merge up to COLLINEAR_TOL_MM, while nested/co-extensive side-by-side offset
    pieces beyond 25 mm are left separate so contained-band checks handle them.
    """
    tolerance = COLLINEAR_TOL_MM / mm_per_pt
    contained_strict_tol = min(COLLINEAR_TOL_MM, 25.0) / mm_per_pt
    merged = []
    for axis in ('h', 'v'):
        group = sorted((b for b in bands if b['axis'] == axis), key=lambda b: (b['perp'], b['a']))
        for band in group:
            target = None
            for candidate in merged:
                if candidate['axis'] != axis:
                    continue
                perp_diff = abs(candidate['perp'] - band['perp'])
                if perp_diff > tolerance:
                    continue
                if band['a'] > candidate['b'] or band['b'] < candidate['a']:
                    continue
                if perp_diff > contained_strict_tol and (
                    (band['a'] >= candidate['a'] - 1e-6 and band['b'] <= candidate['b'] + 1e-6)
                    or (candidate['a'] >= band['a'] - 1e-6 and candidate['b'] <= band['b'] + 1e-6)
                ):
                    continue
                target = candidate
                break
            if target is None:
                entry = dict(band)
                entry['_n'] = 1
                merged.append(entry)
            else:
                low, high = min(target['a'], band['a']), max(target['b'], band['b'])
                count = target['_n'] + 1
                target['perp'] = (target['perp'] * target['_n'] + band['perp']) / count
                target['a'], target['b'] = low, high
                target['_n'] = count
                if band['thicknessMm'] > target['thicknessMm']:
                    target['thicknessMm'] = band['thicknessMm']
                target['rect'] = _extents_rect(target, mm_per_pt)
                target['lengthMm'] = (high - low) * mm_per_pt
    for band in merged:
        band.pop('_n', None)
    return merged


def _snap_wall_corners(bands, mm_per_pt, snap_tol_mm=CORNER_SNAP_TOL_MM):
    """Bridge small endpoint gaps (up to snap_tol_mm) at perpendicular wall corners so near-touching faces close cleanly."""
    if not bands or snap_tol_mm <= 0:
        return bands
    tol_pt = float(snap_tol_mm) / mm_per_pt
    snapped = [dict(b) for b in bands]
    by_axis = {'h': [b for b in snapped if b['axis'] == 'h'],
               'v': [b for b in snapped if b['axis'] == 'v']}
    for band in snapped:
        cross_axis = 'v' if band['axis'] == 'h' else 'h'
        for cross in by_axis[cross_axis]:
            cross_half = cross['thicknessMm'] / mm_per_pt / 2.0
            if not (cross['a'] - cross_half - tol_pt <= band['perp'] <= cross['b'] + cross_half + tol_pt):
                continue
            outer_lo = cross['perp'] - cross_half
            outer_hi = cross['perp'] + cross_half
            # Snap 'a' (start) leftward to crossing wall outer face if a small positive gap exists
            gap_a = band['a'] - outer_lo
            if 0.0 < gap_a <= tol_pt:
                band['a'] = outer_lo
            else:
                gap_a_inner = band['a'] - outer_hi
                if 0.0 < gap_a_inner <= tol_pt:
                    band['a'] = outer_lo
            # Snap 'b' (end) rightward to crossing wall outer face if a small positive gap exists
            gap_b = outer_hi - band['b']
            if 0.0 < gap_b <= tol_pt:
                band['b'] = outer_hi
            else:
                gap_b_inner = outer_lo - band['b']
                if 0.0 < gap_b_inner <= tol_pt:
                    band['b'] = outer_hi
        band['lengthMm'] = (band['b'] - band['a']) * mm_per_pt
        band['rect'] = _extents_rect(band, mm_per_pt)
    return snapped


def traced_openings(bands, mm_per_pt, by_line=False, max_width_mm=None):
    """Gaps between collinear merged bands, inside the opening width band.

    Honest by construction: the gap is traced, but the drawing at this level of
    extraction does not say whether it is a door, a window or simply two
    separate walls, so the caller labels it `inferred`.

    Bands are paired in the order (perpendicular position, start). On a page turned back to square (by_line) positions on one line differ by a hair, which would
    interleave that order and read a negative gap, so the lines are found first and each is ordered by where it starts. A page that was not turned is read as before.
    """
    openings = []
    limit_mm = OPENING_MAX_MM if max_width_mm is None else max(OPENING_MAX_MM, float(max_width_mm))
    tolerance = COLLINEAR_TOL_MM / mm_per_pt
    for axis in ('h', 'v'):
        ordered = sorted((b for b in bands if b['axis'] == axis), key=lambda b: (b['perp'], b['a']))
        groups = [ordered]
        if by_line:
            groups = []
            for band in sorted(ordered, key=lambda b: b['perp']):
                if groups and abs(band['perp'] - groups[-1][-1]['perp']) <= tolerance:
                    groups[-1].append(band)
                else:
                    groups.append([band])
            groups = [sorted(group, key=lambda b: b['a']) for group in groups]
        for group in groups:
            for left, right in zip(group, group[1:]):
                if abs(left['perp'] - right['perp']) > tolerance:
                    continue
                gap_mm = (right['a'] - left['b']) * mm_per_pt
                if not OPENING_MIN_MM <= gap_mm <= limit_mm:
                    continue
                openings.append({'axis': axis, 'perp': (left['perp'] + right['perp']) / 2.0,
                                 'a': left['b'], 'b': right['a'],
                                 'thicknessMm': max(left['thicknessMm'], right['thicknessMm']),
                                 'widthMm': gap_mm})
    return openings


# --- plan-region isolation -------------------------------------------------
# A sheet is not all plan: the title block, revision schedule and sheet margins
# carry dense non-plan linework. The plan is the largest contiguous dense block
# of axis-aligned linework, so it is found by density rather than by assuming a
# corner, which keeps working when a title block moves or is vertical.
#
# This region is used only to guard the fallback readers. A page whose walls are
# filled poche does not need it: the extent of the poche is itself a measured
# boundary (`band_region`), and filtering poche by a density guess is what threw
# away the east half of the Wardoo plan and every exterior wall with it.

REGION_COLUMNS = 48
REGION_MARGIN_PT = 12.0


def _density_grid(page, columns=REGION_COLUMNS):
    """Count linework samples per cell across the whole sheet."""
    width, height = float(page['widthPt']), float(page['heightPt'])
    if width <= 0 or height <= 0:
        raise PlanTraceError('Page has no usable extent.')
    rows = max(1, int(round(columns * height / width)))
    counts = [[0] * columns for _ in range(rows)]
    cell_w, cell_h = width / columns, height / rows
    step = max(1.0, min(cell_w, cell_h) / 2.0)

    def mark(x, y):
        column = min(columns - 1, max(0, int(x / cell_w)))
        row = min(rows - 1, max(0, int(y / cell_h)))
        counts[row][column] += 1

    def sample(x0, y0, x1, y1):
        span = math.hypot(x1 - x0, y1 - y0)
        steps = max(1, int(span / step))
        for index in range(steps + 1):
            t = index / steps
            mark(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)

    for x0, y0, x1, y1 in rectangles(page)[0]:
        # One mark per band: its centre is enough to place a single wall.
        mark((x0 + x1) / 2.0, (y0 + y1) / 2.0)
    for x0, y0, x1, y1 in open_runs(page):
        sample(x0, y0, x1, y1)
    return counts, columns, rows, cell_w, cell_h


def plan_region(page, columns=REGION_COLUMNS, sensitivity=1.0):
    """Bounding box (x0, y0, x1, y1) in page points of the densest block.

    Returns None when the sheet is too uniform to separate a plan from its
    surrounding furniture, in which case the caller must NOT filter.
    """
    counts, columns, rows, cell_w, cell_h = _density_grid(page, columns)
    nonzero = sorted(value for row in counts for value in row if value > 0)
    if len(nonzero) < columns * 2:
        return None
    threshold = max(1.0, (sum(nonzero) / len(nonzero)) * sensitivity)
    dense = [[value >= threshold for value in row] for row in counts]
    if not any(any(row) for row in dense):
        return None

    seen = [[False] * columns for _ in range(rows)]
    best = None
    for start_row in range(rows):
        for start_column in range(columns):
            if seen[start_row][start_column] or not dense[start_row][start_column]:
                continue
            stack = [(start_row, start_column)]
            seen[start_row][start_column] = True
            members = []
            while stack:
                row, column = stack.pop()
                members.append((row, column))
                for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nr, nc = row + dr, column + dc
                    if 0 <= nr < rows and 0 <= nc < columns and not seen[nr][nc] \
                            and dense[nr][nc]:
                        seen[nr][nc] = True
                        stack.append((nr, nc))
            if best is None or len(members) > len(best):
                best = members
    if not best:
        return None
    row_lo = min(r for r, _ in best)
    row_hi = max(r for r, _ in best)
    column_lo = min(c for _, c in best)
    column_hi = max(c for _, c in best)
    return (max(0.0, column_lo * cell_w - REGION_MARGIN_PT),
            max(0.0, row_lo * cell_h - REGION_MARGIN_PT),
            min(float(page['widthPt']), (column_hi + 1) * cell_w + REGION_MARGIN_PT),
            min(float(page['heightPt']), (row_hi + 1) * cell_h + REGION_MARGIN_PT))


def within_region(region, axis, perp, a, b):
    """True when a band's midpoint sits inside the plan region (None = keep)."""
    if region is None:
        return True
    x0, y0, x1, y1 = region
    mid_a, mid_perp = (a + b) / 2.0, perp
    x, y = (mid_a, mid_perp) if axis == 'h' else (mid_perp, mid_a)
    return x0 <= x <= x1 and y0 <= y <= y1


# --- open double-line wall recovery ----------------------------------------
# A CAD plan very often draws a wall as a PAIR of parallel strokes rather than a
# closed poche rectangle. Reading only closed quads misses those walls entirely;
# this pairs each stroke with its nearest parallel partner when the separation is
# a plausible wall thickness and the runs overlap enough to be one wall.

PAIR_OVERLAP_RATIO = 0.5


def _normalised_run(x0, y0, x1, y1):
    horizontal = abs(x1 - x0) >= abs(y1 - y0)
    if horizontal:
        return 'h', (y0 + y1) / 2.0, min(x0, x1), max(x0, x1)
    return 'v', (x0 + x1) / 2.0, min(y0, y1), max(y0, y1)


def open_wall_bands(page, mm_per_pt):
    """Walls drawn as two parallel open lines, paired into measured bands.

    Both strokes must be at least MIN_WALL_LENGTH_MM long: a plan's run
    population is otherwise dominated by hatch, tick and text strokes whose
    median length is a few centimetres, and pairing those produces nonsense.
    Each stroke is then matched to the candidate partner that OVERLAPS it most,
    not merely to the first one sitting nearby, so a wall pairs with its own
    facing line rather than with a neighbouring wall's.
    """
    if not (0 < mm_per_pt < 1000):
        raise PlanTraceError('Unusable calibration.')
    runs = [_normalised_run(*run)
            for run in open_runs(page, collinear_pt=COLLINEAR_TOL_MM / mm_per_pt)]
    viable = [run for run in runs if (run[3] - run[2]) * mm_per_pt >= MIN_WALL_LENGTH_MM]
    stats = {'runs': len(runs), 'viableRuns': len(viable), 'paired': 0, 'faces': 0}
    bands = []
    gaps = []
    used_face = set()
    used_partner = set()
    # A partner lies a wall's width away: only the strokes of the same direction whose centre line is between WALL_MIN_MM and WALL_MAX_MM from this one are looked at (found by
    # position, not by comparing with every stroke on the page), and in the order they came, so the answers are exactly those of comparing every stroke with every other.
    by_direction = {}
    for position, run in enumerate(viable):
        by_direction.setdefault(run[0], []).append((run[1], position))
    for items in by_direction.values():
        items.sort()
    centre_lines = {direction: [centre for centre, _ in items] for direction, items in by_direction.items()}
    nearest_pt, farthest_pt = WALL_MIN_MM / mm_per_pt - 1.0, WALL_MAX_MM / mm_per_pt + 1.0
    # Longest stroke first, so a wall's outer face claims its own facing pieces
    # before a shorter stroke can claim them as part of something else.
    for index in sorted(range(len(viable)), key=lambda i: -(viable[i][3] - viable[i][2])):
        if index in used_face or index in used_partner:
            continue
        run = viable[index]
        for side in (-1, 1):
            candidates = []
            centres, items = centre_lines[run[0]], by_direction[run[0]]
            first = bisect_left(centres, run[1] + nearest_pt) if side > 0 else bisect_left(centres, run[1] - farthest_pt)
            last = bisect_right(centres, run[1] + farthest_pt) if side > 0 else bisect_right(centres, run[1] - nearest_pt)
            for other_index in sorted(position for _, position in items[first:last]):
                other = viable[other_index]
                if other_index == index or other_index in used_partner \
                        or other_index in used_face or other[0] != run[0]:
                    continue
                delta = other[1] - run[1]
                if delta == 0 or (delta > 0) != (side > 0):
                    continue
                gap_mm = abs(delta) * mm_per_pt
                if gap_mm < WALL_MIN_MM or gap_mm > WALL_MAX_MM:
                    continue
                low, high = max(run[2], other[2]), min(run[3], other[3])
                overlap_mm = (high - low) * mm_per_pt
                shorter_mm = min(run[3] - run[2], other[3] - other[2]) * mm_per_pt
                if overlap_mm < MIN_WALL_LENGTH_MM or overlap_mm < shorter_mm * PAIR_OVERLAP_RATIO:
                    continue
                candidates.append((overlap_mm, other_index, other, low, high, gap_mm))
            # One face can be met by several pieces, but never by two pieces that
            # cover the same stretch of it - that would count one wall twice.
            candidates.sort(key=lambda item: -item[0])
            accepted = []
            for candidate in candidates:
                if any(not (candidate[4] <= taken[3] or candidate[3] >= taken[4])
                       for taken in accepted):
                    continue
                accepted.append(candidate)
            if not accepted:
                continue
            # A gap between two pieces meeting the SAME face is an opening in that
            # wall. Measuring it here, along the face, is what keeps openings
            # detectable now that a wall run can span several pieces.
            by_position = sorted(accepted, key=lambda item: item[3])
            for previous, following in zip(by_position, by_position[1:]):
                width_mm = (following[3] - previous[4]) * mm_per_pt
                if not OPENING_MIN_MM <= width_mm <= OPENING_MAX_MM:
                    continue
                mean_gap = (previous[5] + following[5]) / 2.0
                gaps.append({'axis': run[0],
                             'perp': run[1] + side * (mean_gap / mm_per_pt) / 2.0,
                             'a': previous[4], 'b': following[3],
                             'thicknessMm': max(previous[5], following[5]),
                             'widthMm': width_mm})
            used_face.add(index)
            stats['faces'] += 1
            for overlap_mm, other_index, other, low, high, gap_mm in accepted:
                used_partner.add(other_index)
                perp = (run[1] + other[1]) / 2.0
                half = gap_mm / mm_per_pt / 2.0
                rect = ((low, perp - half, high, perp + half) if run[0] == 'h'
                        else (perp - half, low, perp + half, high))
                bands.append({'axis': run[0], 'perp': perp, 'a': low, 'b': high,
                              'thicknessMm': gap_mm, 'lengthMm': overlap_mm,
                              'rect': rect, 'paired': True})
                stats['paired'] += 1
                if len(bands) > MAX_WALLS:
                    raise PlanTraceError('Wall band limit exceeded.')
    return bands, gaps, stats


def _stitched_open_wall_bands(page, mm_per_pt, min_wall_mm=None):
    """Enhanced double-line wall pairing for CAD plans where strokes are fragmented across separate PDF paths
    or emitted as non-filled closed room/wall polylines.

    1. Stitches collinear touching/overlapping stroked segments across separate paths.
    2. Never lets a distant parallel line (e.g. an eave overhang) jump across a nearer parallel wall face.
    3. Tracks paired intervals per stroke so one wall face is not double-paired on opposite sides.
    """
    if not (0 < mm_per_pt < 1000):
        raise PlanTraceError('Unusable calibration.')
    min_len_mm = MIN_WALL_LENGTH_MM if min_wall_mm is None else float(min_wall_mm)
    allowed = math.cos(math.radians(AXIS_TOL_DEG))
    collinear_pt = max(0.75, min(2.0, 12.0 / mm_per_pt))
    raw_segs = {'h': [], 'v': []}
    for path in page.get('paths') or []:
        if path.get('fill') is True and path.get('stroke') is not True:
            continue
        if path.get('fill') is True:
            lvl = _luminance(path.get('fillColor'))
            if lvl is not None and lvl < FILL_LUMINANCE_MAX:
                continue
        runs, points = [], []
        for command in path.get('commands') or []:
            op = command[0]
            if op == 'M':
                if len(points) >= 2:
                    runs.append((points, False))
                points = [(_fin(command[1]), _fin(command[2]))]
            elif op == 'L':
                if points:
                    points.append((_fin(command[1]), _fin(command[2])))
            elif op == 'C':
                if len(points) >= 2:
                    runs.append((points, False))
                points = [(_fin(command[5]), _fin(command[6]))]
            elif op == 'Z':
                if len(points) >= 2:
                    runs.append((points, True))
                points = []
        if len(points) >= 2:
            runs.append((points, False))
        for pts, closed in runs:
            pts = _dedupe(pts) if len(pts) > 1 else pts
            pairs = list(zip(pts, pts[1:])) + ([(pts[-1], pts[0])] if closed and len(pts) > 2 else [])
            for a, b in pairs:
                dx, dy = b[0] - a[0], b[1] - a[1]
                length = math.hypot(dx, dy)
                if length <= 1e-4:
                    continue
                if abs(dx) / length >= allowed:
                    raw_segs['h'].append(((a[1] + b[1]) / 2.0, min(a[0], b[0]), max(a[0], b[0])))
                elif abs(dy) / length >= allowed:
                    raw_segs['v'].append(((a[0] + b[0]) / 2.0, min(a[1], b[1]), max(a[1], b[1])))
                if len(raw_segs['h']) + len(raw_segs['v']) > MAX_SHAPES:
                    raise PlanTraceError('Run limit exceeded.')

    # Stitch collinear touching or overlapping segments across separate PDF paths
    viable = []
    for axis in ('h', 'v'):
        segs = sorted(raw_segs[axis], key=lambda s: (s[0], s[1]))
        lanes = []
        for perp, low, high in segs:
            if lanes and abs(perp - lanes[-1][0]) <= collinear_pt:
                lanes[-1][1].append((low, high, perp))
            else:
                lanes.append([perp, [(low, high, perp)]])
        for _, entries in lanes:
            entries.sort(key=lambda e: (e[0], e[1]))
            merged_lane = []
            for low, high, perp in entries:
                if merged_lane and low <= merged_lane[-1][1] + collinear_pt:
                    prev_low, prev_high, prev_perp, prev_w = merged_lane[-1]
                    w = max(high - low, 1e-3)
                    merged_lane[-1] = (prev_low, max(prev_high, high), (prev_perp * prev_w + perp * w) / (prev_w + w), prev_w + w)
                else:
                    merged_lane.append((low, high, perp, max(high - low, 1e-3)))
            for low, high, perp, _ in merged_lane:
                if (high - low) * mm_per_pt >= min_len_mm:
                    viable.append((axis, perp, low, high))

    by_direction = {}
    for pos, run in enumerate(viable):
        by_direction.setdefault(run[0], []).append((run[1], pos))
    for items in by_direction.values():
        items.sort()
    centre_lines = {d: [c for c, _ in items] for d, items in by_direction.items()}

    nearest_pt, farthest_pt = WALL_MIN_MM / mm_per_pt - 1.0, WALL_MAX_MM / mm_per_pt + 1.0
    bands, gaps = [], []
    used_spans = {}  # stroke_index -> [(low, high)]

    def span_taken(idx, low, high):
        spans = used_spans.get(idx)
        if not spans:
            return False
        overlap = sum(max(0.0, min(high, sh) - max(low, sl)) for sl, sh in spans)
        return overlap >= 0.45 * (high - low)

    def has_intervening_line(axis, p0, p1, low, high):
        lo_p, hi_p = (p0, p1) if p0 < p1 else (p1, p0)
        if hi_p - lo_p <= 2.0 * collinear_pt:
            return False
        centres, items = centre_lines[axis], by_direction[axis]
        s_idx = bisect_right(centres, lo_p + collinear_pt)
        e_idx = bisect_left(centres, hi_p - collinear_pt)
        span = high - low
        for _, mid_idx in items[s_idx:e_idx]:
            mid = viable[mid_idx]
            ov = min(high, mid[3]) - max(low, mid[2])
            if ov >= 0.5 * span:
                return True
        return False

    for index in sorted(range(len(viable)), key=lambda i: -(viable[i][3] - viable[i][2])):
        run = viable[index]
        for side in (-1, 1):
            centres, items = centre_lines[run[0]], by_direction[run[0]]
            first = bisect_left(centres, run[1] + nearest_pt) if side > 0 else bisect_left(centres, run[1] - farthest_pt)
            last = bisect_right(centres, run[1] + farthest_pt) if side > 0 else bisect_right(centres, run[1] - nearest_pt)
            candidates = []
            for _, other_index in items[first:last]:
                if other_index == index:
                    continue
                other = viable[other_index]
                delta = other[1] - run[1]
                if delta == 0 or (delta > 0) != (side > 0):
                    continue
                gap_mm = abs(delta) * mm_per_pt
                if gap_mm < WALL_MIN_MM or gap_mm > WALL_MAX_MM:
                    continue
                low, high = max(run[2], other[2]), min(run[3], other[3])
                overlap_mm = (high - low) * mm_per_pt
                shorter_mm = min(run[3] - run[2], other[3] - other[2]) * mm_per_pt
                if overlap_mm < min_len_mm or overlap_mm < shorter_mm * PAIR_OVERLAP_RATIO:
                    continue
                if span_taken(index, low, high) or span_taken(other_index, low, high):
                    continue
                if has_intervening_line(run[0], run[1], other[1], low, high):
                    continue
                # Prefer closer standard wall face (e.g. 90 mm stud wall over 350 mm eave line) when overlaps are comparable
                candidates.append((gap_mm, -overlap_mm, overlap_mm, other_index, other, low, high))
            candidates.sort(key=lambda item: (item[0] > 260.0, item[1], item[0]))
            accepted = []
            for gap_mm, _, overlap_mm, other_index, other, low, high in candidates:
                if any(not (high <= taken[3] or low >= taken[4]) for taken in accepted):
                    continue
                accepted.append((overlap_mm, other_index, other, low, high, gap_mm))
            if not accepted:
                continue
            by_pos = sorted(accepted, key=lambda item: item[3])
            for prev, nxt in zip(by_pos, by_pos[1:]):
                width_mm = (nxt[3] - prev[4]) * mm_per_pt
                if OPENING_MIN_MM <= width_mm <= OPENING_MAX_MM:
                    mean_gap = (prev[5] + nxt[5]) / 2.0
                    gaps.append({'axis': run[0], 'perp': run[1] + side * (mean_gap / mm_per_pt) / 2.0,
                                 'a': prev[4], 'b': nxt[3], 'thicknessMm': max(prev[5], nxt[5]), 'widthMm': width_mm})
            for overlap_mm, other_index, other, low, high, gap_mm in accepted:
                used_spans.setdefault(index, []).append((low, high))
                used_spans.setdefault(other_index, []).append((low, high))
                perp = (run[1] + other[1]) / 2.0
                half = gap_mm / mm_per_pt / 2.0
                rect = (low, perp - half, high, perp + half) if run[0] == 'h' else (perp - half, low, perp + half, high)
                bands.append({'axis': run[0], 'perp': perp, 'a': low, 'b': high,
                              'thicknessMm': gap_mm, 'lengthMm': overlap_mm, 'rect': rect, 'paired': True})
                if len(bands) > MAX_WALLS:
                    raise PlanTraceError('Wall band limit exceeded.')
    return bands, gaps, {'runs': len(raw_segs['h']) + len(raw_segs['v']), 'viableRuns': len(viable), 'paired': len(bands), 'faces': len(used_spans)}


def _bold_stroke_wall_bands(page, mm_per_pt):
    """For architectural CAD PDFs that distinguish cut walls by a heavy lineweight (e.g. 0.96 pt cut walls
    vs 0.24 pt hatching/fixtures/decking), pair ONLY the heavy structural stroke tier so walls and short
    opening piers are recovered cleanly without hatch or decking noise."""
    stroked = [p for p in (page.get('paths') or []) if p.get('stroke') is True and float(p.get('strokeWidth') or 0) > 0]
    if len(stroked) < 30:
        return [], [], {'runs': 0, 'viableRuns': 0, 'paired': 0, 'faces': 0}
    widths = [float(p.get('strokeWidth') or 0) for p in stroked]
    max_w = max(widths)
    if max_w < 0.72:
        return [], [], {'runs': 0, 'viableRuns': 0, 'paired': 0, 'faces': 0}
    bold_cut = max(0.72, max_w * 0.75)
    thin_cut = max_w * 0.52
    bold_paths = [p for p in stroked if float(p.get('strokeWidth') or 0) >= bold_cut]
    thin_count = sum(1 for w in widths if w <= thin_cut)
    if len(bold_paths) < 20 or thin_count < len(bold_paths) * 4:
        return [], [], {'runs': 0, 'viableRuns': 0, 'paired': 0, 'faces': 0}
    bold_page = dict(page, paths=bold_paths)
    return _stitched_open_wall_bands(bold_page, mm_per_pt, min_wall_mm=220.0)


def _building_network_metrics(bands, mm_per_pt):
    """Measure whether a set of wall bands looks like a 2D building plan rather than a few stray title-block bars."""
    if not bands:
        return {'count': 0, 'h': 0, 'v': 0, 'spanXMm': 0.0, 'spanYMm': 0.0, 'totalMm': 0.0}
    merged = merge_bands(bands, mm_per_pt)
    h = sum(1 for b in merged if b['axis'] == 'h')
    v = sum(1 for b in merged if b['axis'] == 'v')
    xs = [b['rect'][0] for b in merged] + [b['rect'][2] for b in merged]
    ys = [b['rect'][1] for b in merged] + [b['rect'][3] for b in merged]
    return {
        'count': len(merged),
        'h': h,
        'v': v,
        'spanXMm': (max(xs) - min(xs)) * mm_per_pt if xs else 0.0,
        'spanYMm': (max(ys) - min(ys)) * mm_per_pt if ys else 0.0,
        'totalMm': sum(b['lengthMm'] for b in merged),
    }


def _neutral_grey_internal_bands(page, mm_per_pt, region):
    """Neutral-grey filled wall bands inside an existing dark-poche footprint (e.g. dark external walls + grey 90 mm internal stud walls).
    Excludes coloured fills (such as cyan window pans) and near-white panels."""
    if region is None:
        return []
    found = []
    for band, luminance, _ in _filled_wall_like(page, mm_per_pt, WALL_MAX_MM):
        if luminance < FILL_LUMINANCE_MAX or luminance >= TINT_LUMINANCE_MAX:
            continue
        if not within_region(region, band['axis'], band['perp'], band['a'], band['b']):
            continue
        found.append(band)
    # Require a neutral grey colour (check fillColor saturation) and at least 4 internal bands totalling >= 6 m
    neutral = []
    records, _ = rectangles_with_paint(page)
    grey_rects = set()
    for rect, ev in records:
        if ev['filled'] is True and isinstance(ev['fillColor'], (list, tuple)) and len(ev['fillColor']) >= 3:
            rgb = ev['fillColor'][:3]
            lvl = _luminance(rgb)
            if lvl is not None and FILL_LUMINANCE_MAX <= lvl < TINT_LUMINANCE_MAX and max(rgb) - min(rgb) <= 24:
                grey_rects.add(rect)
    neutral = [b for b in found if b['rect'] in grey_rects]
    if len(neutral) >= MIN_SECOND_CHANCE_BANDS and sum(b['lengthMm'] for b in neutral) >= MIN_SECOND_CHANCE_LENGTH_MM:
        return neutral
    return []


def rule_confirmed_window_openings(page, mm_per_pt, paired_bands, region=None):
    """Recover short wall gaps only when paired rules confirm a window symbol.

    The main wall reader drops fragments shorter than 500 mm. On Wardoo sheet 6
    that drops the 600/610 mm window jambs, even though each interruption is
    bounded by measured dark wall poche and contains several parallel glazing
    rules. This reader uses those fragments only as gap boundaries; it requires
    at least two interior rule tracks, each covering 80% of the gap, plus two
    independently paired vector rules whose extents match the gap.

    Paired lines can also describe a door leaf, hatch or dimension. The bounded
    span and the independent wall-fragment endpoints prevent those strokes from
    becoming openings on their own. The returned width is the measured gap, not
    the width of the interior glazing strokes.
    """
    if not (0 < mm_per_pt < 1000):
        raise PlanTraceError('Unusable calibration.')
    tolerance = COLLINEAR_TOL_MM / mm_per_pt
    fragments = []

    # Keep short, dark-filled wall fragments as possible jambs. Excluding near
    # square caps avoids treating a wall corner or polygon decomposition tile as
    # a wall end by itself.
    records, _ = rectangles_with_paint(page)
    for rect, evidence in records:
        if evidence['filled'] is not True or _dark_fill(evidence['fillColor']) is not True:
            continue
        x0, y0, x1, y1 = rect
        width_mm, height_mm = (x1 - x0) * mm_per_pt, (y1 - y0) * mm_per_pt
        thickness_mm, length_mm = min(width_mm, height_mm), max(width_mm, height_mm)
        if (not WALL_MIN_MM <= thickness_mm <= WALL_MAX_MM
                or length_mm < max(WINDOW_FLANK_MIN_MM, thickness_mm * 1.3)):
            continue
        if width_mm >= height_mm:
            axis, perp, a, b = 'h', (y0 + y1) / 2.0, x0, x1
        else:
            axis, perp, a, b = 'v', (x0 + x1) / 2.0, y0, y1
        fragments.append({'axis': axis, 'perp': perp, 'a': a, 'b': b,
                          'thicknessMm': thickness_mm})

    # A long, paired outline can bound the far side of a window in a mixed
    # poche/outline wall. Short paired rectangles are the window rules themselves
    # and must not close the opening we are trying to measure.
    for band in paired_bands:
        if (band.get('lengthMm', 0) < 1200
                or not WALL_MIN_MM <= band.get('thicknessMm', 0) <= 160):
            continue
        fragments.append({key: band[key] for key in
                          ('axis', 'perp', 'a', 'b', 'thicknessMm')})

    runs = []
    for x0, y0, x1, y1 in open_runs(page, collinear_pt=tolerance):
        horizontal = abs(x1 - x0) >= abs(y1 - y0)
        axis = 'h' if horizontal else 'v'
        perp = (y0 + y1) / 2.0 if horizontal else (x0 + x1) / 2.0
        a, b = (min(x0, x1), max(x0, x1)) if horizontal else (min(y0, y1), max(y0, y1))
        runs.append((axis, perp, a, b))

    openings = []
    for axis in ('h', 'v'):
        lanes = []
        for fragment in sorted((f for f in fragments if f['axis'] == axis),
                               key=lambda f: (f['perp'], f['a'])):
            lane = next((item for item in lanes
                         if abs(item['perp'] - fragment['perp']) <= tolerance), None)
            if lane is None:
                lane = {'axis': axis, 'perp': fragment['perp'], 'fragments': []}
                lanes.append(lane)
            lane['fragments'].append(fragment)
            lane['perp'] = sum(f['perp'] for f in lane['fragments']) / len(lane['fragments'])

        for lane in lanes:
            ordered = sorted(lane['fragments'], key=lambda f: (f['a'], f['b']))
            segments = []
            for fragment in ordered:
                if segments and fragment['a'] <= segments[-1]['b'] + 0.75:
                    segment = segments[-1]
                    segment['b'] = max(segment['b'], fragment['b'])
                    segment['thicknessMm'] = max(segment['thicknessMm'], fragment['thicknessMm'])
                else:
                    segments.append({'a': fragment['a'], 'b': fragment['b'],
                                     'thicknessMm': fragment['thicknessMm']})

            for left, right in zip(segments, segments[1:]):
                gap_mm = (right['a'] - left['b']) * mm_per_pt
                if not WINDOW_RULE_MIN_MM <= gap_mm <= WINDOW_RULE_MAX_MM:
                    continue
                a, b = left['b'], right['a']
                if not within_region(region, axis, lane['perp'], a, b):
                    continue
                thickness_mm = max(left['thicknessMm'], right['thicknessMm'])
                half_thickness_pt = thickness_mm / (2.0 * mm_per_pt)

                # Find distinct interior parallel tracks and measure their
                # coverage after clipping them to the wall interruption.
                tracks = {}
                for run_axis, perp, run_a, run_b in runs:
                    if run_axis != axis or abs(perp - lane['perp']) >= half_thickness_pt - 0.05:
                        continue
                    low, high = max(a, run_a), min(b, run_b)
                    if high > low:
                        tracks.setdefault(round(perp, 2), []).append((low, high))
                confirmed_tracks = 0
                for intervals in tracks.values():
                    intervals.sort()
                    covered, end = 0.0, None
                    for low, high in intervals:
                        covered += (high - low) if end is None or low > end else max(0.0, high - end)
                        end = max(end or high, high)
                    if covered / (b - a) >= WINDOW_RULE_COVERAGE:
                        confirmed_tracks += 1
                if confirmed_tracks < WINDOW_RULE_TRACKS:
                    continue

                # Each interior track must also be independently pairable by
                # the bounded open-line wall reader across the same gap.
                paired_tracks = {round(band['perp'], 2) for band in paired_bands
                                 if band['axis'] == axis
                                 and WINDOW_RULE_MIN_MM <= band['lengthMm'] <= WINDOW_RULE_MAX_MM
                                 and WALL_MIN_MM <= band['thicknessMm'] <= 160
                                 and abs(band['a'] - a) <= WINDOW_RULE_ENDPOINT_TOL_PT
                                 and abs(band['b'] - b) <= WINDOW_RULE_ENDPOINT_TOL_PT
                                 and abs(band['perp'] - lane['perp'])
                                     <= half_thickness_pt + tolerance}
                if len(paired_tracks) < WINDOW_RULE_TRACKS:
                    continue

                openings.append({'axis': axis, 'perp': lane['perp'], 'a': a, 'b': b,
                                 'thicknessMm': thickness_mm, 'widthMm': gap_mm,
                                 'windowRules': len(paired_tracks)})
    return merge_gaps([openings], mm_per_pt)


def drop_regular_arrays(bands, mm_per_pt, min_members=4, max_spacing_mm=450.0,
                        spacing_ratio=1.6):
    """Discard stair treads, hatching and dimension ticks.

    Those are regular, close-spaced, mutually overlapping parallel bands. A real
    wall layout is not regular at that pitch, so a run of at least `min_members`
    bands with near-uniform spacing is dropped while a pair of genuinely close
    parallel walls survives.
    """
    if not bands:
        return [], {'dropped': 0}
    keep = []
    dropped = 0
    for axis in ('h', 'v'):
        group = sorted((b for b in bands if b['axis'] == axis),
                       key=lambda b: (b['perp'], b['a']))
        index = 0
        while index < len(group):
            chain = [group[index]]
            cursor = index + 1
            while cursor < len(group):
                previous, current = chain[-1], group[cursor]
                if (current['perp'] - previous['perp']) * mm_per_pt > max_spacing_mm:
                    break
                if current['a'] > previous['b'] or current['b'] < previous['a']:
                    break
                chain.append(current)
                cursor += 1
            spacings = [(b['perp'] - a['perp']) * mm_per_pt
                        for a, b in zip(chain, chain[1:])]
            if (len(chain) >= min_members and spacings
                    and max(spacings) <= min(spacings) * spacing_ratio):
                dropped += len(chain)
                index = cursor
                continue
            keep.append(group[index])
            index += 1
    return keep, {'dropped': dropped}


# A dashed line (a centre line, a portal frame, a hidden edge) is a row of equal short bands on one line. It is dropped only when its pieces are thinner than the plan's walls: a row of
# equal wall piers between identical windows is as thick as the wall and stays.
DASH_MIN_PIECES = 4
DASH_MAX_LENGTH_MM = 1500.0
DASH_THIN_RATIO = 0.6
DASH_LENGTH_TOL = 0.2
DASH_PITCH_TOL = 0.25
DASH_LINE_TOL_PT = 0.5


def drop_dashed_lines(bands, mm_per_pt):
    """Discard dashed lines read as walls: DASH_MIN_PIECES or more short bands end to end on one line, of near-equal length and pitch, all thinner than the plan's walls.

    The plan's wall thickness is the median thickness of the bands longer than a dash. A sheet with no such band keeps everything (nothing says what a wall is there).
    """
    if not bands:
        return bands, {'dropped': 0}
    long_bands = sorted(b['thicknessMm'] for b in bands if b['lengthMm'] > DASH_MAX_LENGTH_MM)
    if not long_bands:
        return bands, {'dropped': 0}
    wall_mm = long_bands[len(long_bands) // 2]
    candidates = [b for b in bands if b['lengthMm'] <= DASH_MAX_LENGTH_MM and b['thicknessMm'] < DASH_THIN_RATIO * wall_mm]
    lines = {}
    for band in candidates:
        lines.setdefault((band['axis'], round(band['perp'] / DASH_LINE_TOL_PT)), []).append(band)
    dashes = set()
    for line in lines.values():
        line.sort(key=lambda b: b['a'])
        start = 0
        while start < len(line):
            run = [line[start]]
            length, pitch = line[start]['lengthMm'], None
            for band in line[start + 1:]:
                gap = (band['a'] - run[-1]['b']) * mm_per_pt
                if gap <= 0 or gap > DASH_MAX_LENGTH_MM or abs(band['lengthMm'] - length) > DASH_LENGTH_TOL * length:
                    break
                if pitch is not None and abs(gap - pitch) > DASH_PITCH_TOL * pitch:
                    break
                pitch = gap if pitch is None else pitch
                run.append(band)
            if len(run) >= DASH_MIN_PIECES:
                dashes.update(id(band) for band in run)
                start += len(run)
            else:
                start += 1
    kept = [b for b in bands if id(b) not in dashes]
    return kept, {'dropped': len(bands) - len(kept)}


# A band wholly inside a longer wall band (to this tolerance) is the same wall drawn again: a centre line, a second outline, a row of dashes as thick as the wall.
CONTAINED_TOL_MM = 60.0
CONTAINED_BUCKET_PT = 40.0


def drop_contained_bands(bands, mm_per_pt):
    """Discard bands lying wholly inside a longer band (within CONTAINED_TOL_MM), which are the same wall drawn again rather than another wall."""
    if len(bands) < 2:
        return bands, {'dropped': 0}
    tol = CONTAINED_TOL_MM / mm_per_pt
    # A merged band's `rect` is its first piece's, so the box is rebuilt from its line, its ends and its thickness.
    boxes = {}
    for band in bands:
        x0, x1, y0, y1 = _extents(band['axis'], band['perp'], band['a'], band['b'], band['thicknessMm'] / mm_per_pt)
        boxes[id(band)] = (x0, y0, x1, y1)
    buckets = {}
    for band in bands:
        x0, y0, x1, y1 = boxes[id(band)]
        for bx in range(int(x0 // CONTAINED_BUCKET_PT), int(x1 // CONTAINED_BUCKET_PT) + 1):
            for by in range(int(y0 // CONTAINED_BUCKET_PT), int(y1 // CONTAINED_BUCKET_PT) + 1):
                buckets.setdefault((bx, by), []).append(band)
    inside = set()
    for band in bands:
        x0, y0, x1, y1 = boxes[id(band)]
        for other in buckets.get((int(x0 // CONTAINED_BUCKET_PT), int(y0 // CONTAINED_BUCKET_PT)), []):
            if other is band or other['lengthMm'] <= band['lengthMm']:
                continue
            ox0, oy0, ox1, oy1 = boxes[id(other)]
            if ox0 - tol <= x0 and oy0 - tol <= y0 and x1 <= ox1 + tol and y1 <= oy1 + tol:
                inside.add(id(band))
                break
    kept = [band for band in bands if id(band) not in inside]
    return kept, {'dropped': len(bands) - len(kept)}


# --- window and door symbols ------------------------------------------------
# Rendering Wardoo sheet 6 shows how this drawing actually works: a window is a
# rectangle of roughly wall thickness carrying several parallel glazing rules,
# sitting in a gap in the wall poche. Such a rectangle has exactly the shape
# wall_bands accepts, so without this check a window is counted as a wall AND, by
# merging with the poche either side of it, it closes the very gap that identifies
# the opening.

SYMBOL_MIN_RULES = 2
SYMBOL_SPAN_RATIO = 0.8


def symbol_rectangles(page, mm_per_pt):
    """Wall-thickness rectangles carrying internal parallel rules.

    That is what a window or door symbol looks like on this drawing: the internal
    rules are the glazing or leaf lines, and they are the evidence that separates
    a symbol from a plain wall stub of the same size.
    """
    if not (0 < mm_per_pt < 1000):
        raise PlanTraceError('Unusable calibration.')
    rects, _ = rectangles(page)
    runs = [_normalised_run(*run)
            for run in open_runs(page, collinear_pt=COLLINEAR_TOL_MM / mm_per_pt)]
    symbols = []
    for x0, y0, x1, y1 in rects:
        width_pt, height_pt = x1 - x0, y1 - y0
        thickness_mm = min(width_pt, height_pt) * mm_per_pt
        if not WALL_MIN_MM <= thickness_mm <= WALL_MAX_MM:
            continue
        horizontal = width_pt >= height_pt
        axis = 'h' if horizontal else 'v'
        span_low, span_high = (x0, x1) if horizontal else (y0, y1)
        inside_low, inside_high = (y0, y1) if horizontal else (x0, x1)
        span_mm = (span_high - span_low) * mm_per_pt
        if span_mm < OPENING_MIN_MM:
            continue
        rules = 0
        for run in runs:
            if run[0] != axis:
                continue
            if not inside_low + 1e-6 < run[1] < inside_high - 1e-6:
                continue
            if (run[2] >= span_low + 1e-6 and run[3] <= span_high - 1e-6
                    and (run[3] - run[2]) >= (span_high - span_low) * SYMBOL_SPAN_RATIO):
                rules += 1
        if rules >= SYMBOL_MIN_RULES:
            symbols.append({'axis': axis, 'perp': (inside_low + inside_high) / 2.0,
                            'a': span_low, 'b': span_high,
                            'thicknessMm': thickness_mm, 'lengthMm': span_mm,
                            'widthMm': span_mm, 'rules': rules,
                            'rect': (x0, y0, x1, y1)})
    return symbols


def merge_gaps(groups, mm_per_pt):
    """Union of opening candidates, dropping ones that overlap a wider report.

    The same opening can be found twice - once between two merged bands and once
    along the wall face that produced them - so overlapping candidates on the same
    line are reduced to the single widest report rather than counted twice.
    """
    candidates = sorted((gap for group in groups for gap in group),
                        key=lambda gap: -gap['widthMm'])
    tolerance = COLLINEAR_TOL_MM / mm_per_pt
    kept = []
    for gap in candidates:
        if any(gap['axis'] == other['axis']
               and abs(gap['perp'] - other['perp']) <= tolerance
               and not (gap['b'] <= other['a'] or gap['a'] >= other['b'])
               for other in kept):
            continue
        kept.append(gap)
    return _drop_displaced_duplicates(kept, mm_per_pt)


# One window can be reported twice: as a symbol drawn beside the wall and as the paired-line window in it, a little off the wall line (148 mm on the owner's plan).
DUPLICATE_PERP_MM = 200.0
DUPLICATE_OVERLAP = 0.8


def _drop_displaced_duplicates(gaps, mm_per_pt):
    """Of two reports of the same opening a little off each other's line (along a shared stretch of at least 80 percent of the narrower), keep the one with window evidence, else the wider."""
    dropped = set()
    for index, gap in enumerate(gaps):
        for other_index in range(index + 1, len(gaps)):
            other = gaps[other_index]
            if index in dropped or other_index in dropped or gap['axis'] != other['axis'] or abs(gap['perp'] - other['perp']) * mm_per_pt > DUPLICATE_PERP_MM:
                continue
            overlap = min(gap['b'], other['b']) - max(gap['a'], other['a'])
            if overlap < DUPLICATE_OVERLAP * min(gap['b'] - gap['a'], other['b'] - other['a']):
                continue
            first_evidence, second_evidence = bool(gap.get('windowRules')), bool(other.get('windowRules'))
            lose = other_index if (first_evidence, gap['widthMm']) >= (second_evidence, other['widthMm']) else index
            dropped.add(lose)
    return [gap for index, gap in enumerate(gaps) if index not in dropped]


def _quarter_arc(p0, c1, c2, p3):
    """A cubic Bezier that is a quarter circle (a door's swing), as {cx, cy, r, ends}, or None. A straight stroke or a half circle written as a curve is not one."""
    chord = math.dist(p0, p3)
    if chord < 1e-6:
        return None
    radius = chord / math.sqrt(2.0)
    mid = ((p0[0] + p3[0]) / 2.0, (p0[1] + p3[1]) / 2.0)
    normal = (-(p3[1] - p0[1]) / chord, (p3[0] - p0[0]) / chord)
    for sign in (1.0, -1.0):
        centre = (mid[0] + sign * normal[0] * chord / 2.0, mid[1] + sign * normal[1] * chord / 2.0)
        ok = True
        for end, control in ((p0, c1), (p3, c2)):
            tangent = (control[0] - end[0], control[1] - end[1])
            radial = (end[0] - centre[0], end[1] - centre[1])
            length = math.hypot(*tangent)
            if (length < 1e-6 or abs(length - 0.5522847498 * radius) > 0.2 * 0.5522847498 * radius
                    or abs(tangent[0] * radial[0] + tangent[1] * radial[1]) > 0.12 * length * radius):
                ok = False
                break
        if ok:
            return {'cx': centre[0], 'cy': centre[1], 'r': radius, 'ends': (p0, p3)}
    return None


def _polyline_arc(points):
    """A run of short straight segments that traces a quarter circle (69 to 112 degrees, one way round, every point on one circle), as {cx, cy, r, ends}, or None."""
    if len(points) < 4:
        return None
    a, b, c = points[0], points[len(points) // 2], points[-1]
    d = 2.0 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]))
    if abs(d) < 1e-9:
        return None
    ux = ((a[0] ** 2 + a[1] ** 2) * (b[1] - c[1]) + (b[0] ** 2 + b[1] ** 2) * (c[1] - a[1]) + (c[0] ** 2 + c[1] ** 2) * (a[1] - b[1])) / d
    uy = ((a[0] ** 2 + a[1] ** 2) * (c[0] - b[0]) + (b[0] ** 2 + b[1] ** 2) * (a[0] - c[0]) + (c[0] ** 2 + c[1] ** 2) * (b[0] - a[0])) / d
    radius = math.hypot(a[0] - ux, a[1] - uy)
    if radius < 1e-6 or any(abs(math.hypot(point[0] - ux, point[1] - uy) - radius) > 0.05 * radius for point in points):
        return None
    angles = [math.atan2(point[1] - uy, point[0] - ux) for point in points]
    steps = [(second - first + math.pi) % (2.0 * math.pi) - math.pi for first, second in zip(angles, angles[1:])]
    if not (all(step > 0 for step in steps) or all(step < 0 for step in steps)):
        return None
    sweep = abs(sum(steps))
    if not 1.2 <= sweep <= 1.95:
        return None
    return {'cx': ux, 'cy': uy, 'r': radius, 'ends': (points[0], points[-1])}


def _sample_cubic_run(segments):
    """Sample consecutive cubic Bezier segments [(p0, c1, c2, p3), ...] into points so multi-segment quarter-circle door arcs are detected."""
    pts = [segments[0][0]]
    for p0, c1, c2, p3 in segments:
        for step in (0.25, 0.5, 0.75, 1.0):
            u = 1.0 - step
            x = (u ** 3) * p0[0] + 3 * (u ** 2) * step * c1[0] + 3 * u * (step ** 2) * c2[0] + (step ** 3) * p3[0]
            y = (u ** 3) * p0[1] + 3 * (u ** 2) * step * c1[1] + 3 * u * (step ** 2) * c2[1] + (step ** 3) * p3[1]
            pts.append((x, y))
    return pts


def door_arcs(page, mm_per_pt):
    """Quarter-circle arcs drawn as stroked curves on a page: the swing arcs of doors, as {cx, cy, r, ends} in page points (the hinge is the centre).

    Recognizes single-cubic quarter circles, multi-cubic quarter circles (e.g. two 45-degree Beziers from Revit/ArchiCAD/Cairo), and polyline quarter arcs.
    Only a stroked path counts; a filled one is a symbol or a wall.
    """
    arcs = []
    for path in page.get('paths') or []:
        if path.get('fill') is True:
            continue
        current = None
        cubic_run = []

        def flush_cubic_run():
            if len(cubic_run) >= 2:
                multi = _polyline_arc(_sample_cubic_run(cubic_run))
                if multi:
                    arcs.append(multi)
            cubic_run.clear()

        for command in path.get('commands') or []:
            op = command[0]
            if op in ('M', 'L'):
                flush_cubic_run()
                current = (_fin(command[1]), _fin(command[2]))
            elif op == 'C' and current is not None:
                c1 = (_fin(command[1]), _fin(command[2]))
                c2 = (_fin(command[3]), _fin(command[4]))
                end = (_fin(command[5]), _fin(command[6]))
                arc = _quarter_arc(current, c1, c2, end)
                if arc:
                    flush_cubic_run()
                    arcs.append(arc)
                else:
                    cubic_run.append((current, c1, c2, end))
                current = end
            elif op == 'Z':
                flush_cubic_run()
                current = None
        flush_cubic_run()
        if not any(command[0] == 'C' for command in path.get('commands') or []):
            runs, _ = subpaths({'paths': [path]})
            for run in runs:
                if not run['closed']:
                    arc = _polyline_arc(_dedupe(run['points']) if len(run['points']) > 1 else run['points'])
                    if arc:
                        arcs.append(arc)
        if len(arcs) > MAX_SHAPES:
            raise PlanTraceError('Arc limit exceeded.')
    return arcs


def _arc_on_gap(arc, gap, mm_per_pt):
    """'door' when a swing arc sits on an opening (about its width down to 40 percent of it, touching the wall line, along its span), else None."""
    width_pt = gap['b'] - gap['a']
    if width_pt <= 0:
        return None
    half_wall = gap.get('thicknessMm', 0.0) / mm_per_pt / 2.0
    across, along = (1, 0) if gap['axis'] == 'h' else (0, 1)
    points = [(arc['cx'], arc['cy']), *arc['ends']]
    low, high = min(point[along] for point in points), max(point[along] for point in points)
    overlap = min(high, gap['b']) - max(low, gap['a'])
    near_wall = min(abs(point[across] - gap['perp']) for point in points)
    if overlap < 0.6 * arc['r'] or near_wall > half_wall + 0.15 * arc['r']:
        return None
    # One leaf of about the opening's width, half of it (one of a pair), or a leaf beside a fixed panel: all are a swing arc sitting on the gap.
    return 'door' if 0.4 * width_pt <= arc['r'] <= 1.25 * width_pt else None


def classify_openings(gaps, arcs, mm_per_pt):
    """One of 'door', 'window' or 'unclassified' for each opening, in order.

    A window is an opening paired interior tracks confirmed (windowRules). A door is an opening a swing arc sits on whose radius is between 40 percent and
    125 percent of the opening's width (one leaf, a pair of leaves, or a leaf beside a fixed panel). Everything else is not classified: a gap says nothing on its own about whether it is a door or a window,
    and sliding doors, folding doors and arches leave no swing arc.
    """
    kinds = []
    for gap in gaps:
        if gap.get('windowRules'):
            kinds.append('window')
            continue
        fits = [_arc_on_gap(arc, gap, mm_per_pt) for arc in arcs]
        kinds.append('door' if 'door' in fits else 'unclassified')
    return kinds


# A window drawn as glazing, a fallback reached only for a gap that no tag, swing arc or paired-line window has classified. A window frame, its panes and its sill are
# drawn as several separate parallel strokes across the gap, jamb to jamb: Ruffles (public sample) draws every one of its 29 windows on 7 plan sheets with 4 lines between the jambs,
# the owner's plan with 7. On the public sheets every other gap has fewer (roller doors 2, bays between columns 2 or fewer, one 3 m sliding window 3), and the lines of a wall face,
# a facade or a louvre strip run on past the jambs; the guards below are what those measurements, not a guess, call for.
GLAZING_TRACKS = 4
# A line may begin or end this far outside the gap (jamb strokes are a little proud of the wall); one that runs on further is a wall face or a facade line, not part of the window.
GLAZING_REACH_PT = 2.0
# Lines count when they lie within the wall's thickness widened by this on each side (a frame stands a little proud of the wall face), measured in points.
GLAZING_BAND_PT = 3.0
GLAZING_MIN_BAND_PT = 3.0
# The widest window the drawing evidence has shown is 1510 mm. A glass door slides on the same lines (the owner's 2400 mm sliding door has five), so width is the only thing
# that separates them: nothing wider than this is called a window by its glazing.
GLAZING_MAX_MM = 1600.0
# Fills darker than this are wall (black, dark or mid grey); white, pale blue and tinted glass are lighter. A gap that is mostly wall-coloured is a wall piece, never a window.
WALL_FILL_LUMINANCE = 0.6
WALL_FILL_COVERAGE = 0.5


def _glazing_lines(page):
    """The straight axis-aligned strokes of a page as {'h': [(perp, low, high)], 'v': [...]} sorted by perp, plus the sorted perps ('hkeys', 'vkeys'), in page points.

    Only stroked paths count, and of a filled one only a path painted light (glass); a dark or mid-grey filled shape is wall or a fixture, so its edges are not lines
    of a window. Collinear segments of one subpath are joined, so a long face line cut at its corners is one long line, not a run of short ones. A curve breaks the run: its
    chord is never taken for a straight line. A page that records no paint gives no lines at all.
    """
    allowed = math.cos(math.radians(AXIS_TOL_DEG))
    lines = {'h': [], 'v': []}
    for path in page.get('paths') or []:
        if path.get('stroke') is not True:
            continue
        if path.get('fill') is True:
            level = _luminance(path.get('fillColor'))
            if level is None or level < WALL_FILL_LUMINANCE:
                continue
        runs, points = [], []
        for command in path.get('commands') or []:
            op = command[0]
            if op == 'M':
                if len(points) >= 2:
                    runs.append((points, False))
                points = [(_fin(command[1]), _fin(command[2]))]
            elif op == 'L':
                if points:
                    points.append((_fin(command[1]), _fin(command[2])))
            elif op == 'C':
                if len(points) >= 2:
                    runs.append((points, False))
                points = [(_fin(command[5]), _fin(command[6]))]
            elif op == 'Z':
                if len(points) >= 2:
                    runs.append((points, True))
                points = []
        if len(points) >= 2:
            runs.append((points, False))
        for points, closed in runs:
            points = _dedupe(points) if len(points) > 1 else points
            pairs = list(zip(points, points[1:])) + ([(points[-1], points[0])] if closed and len(points) > 2 else [])
            pending = None
            for a, b in pairs:
                dx, dy = b[0] - a[0], b[1] - a[1]
                length = math.hypot(dx, dy)
                if length <= 0:
                    continue
                horizontal, vertical = abs(dx) / length >= allowed, abs(dy) / length >= allowed
                if not (horizontal or vertical):
                    if pending is not None:
                        lines[pending[0]].append(pending[1:])
                        pending = None
                    continue
                axis = 'h' if horizontal else 'v'
                perp, low, high = ((a[1] + b[1]) / 2.0, min(a[0], b[0]), max(a[0], b[0])) if horizontal else ((a[0] + b[0]) / 2.0, min(a[1], b[1]), max(a[1], b[1]))
                if pending is not None and pending[0] == axis and abs(pending[1] - perp) <= 0.75 and low <= pending[3] + 0.75 and high >= pending[2] - 0.75:
                    pending = (axis, pending[1], min(pending[2], low), max(pending[3], high))
                else:
                    if pending is not None:
                        lines[pending[0]].append(pending[1:])
                    pending = (axis, perp, low, high)
            if pending is not None:
                lines[pending[0]].append(pending[1:])
        if len(lines['h']) + len(lines['v']) > MAX_SHAPES:
            raise PlanTraceError('Line limit exceeded.')
    for axis in ('h', 'v'):
        lines[axis].sort()
        lines[axis + 'keys'] = [entry[0] for entry in lines[axis]]
    return lines


def _glazing_track_count(lines, gap, mm_per_pt):
    """How many separate tracks of glazing lines run across a gap: lines inside the wall's thickness (widened a little), each lying within the gap's jambs (not running on past
    them), and together covering most of its width. Lines closer than the collinear tolerance are one track (a doubled stroke)."""
    axis, perp, low, high = gap['axis'], gap['perp'], gap['a'], gap['b']
    width = high - low
    reach = (max(gap.get('thicknessMm', 0.0) / mm_per_pt, GLAZING_MIN_BAND_PT) / 2.0) + GLAZING_BAND_PT
    keys = lines[axis + 'keys']
    tolerance = GLAZING_TRACK_TOL_MM / mm_per_pt
    tracks = []
    for line_perp, line_low, line_high in lines[axis][bisect_left(keys, perp - reach):bisect_right(keys, perp + reach)]:
        if line_low < low - GLAZING_REACH_PT or line_high > high + GLAZING_REACH_PT:
            continue
        span = (max(line_low, low), min(line_high, high))
        if span[1] <= span[0]:
            continue
        if tracks and line_perp - tracks[-1][0] <= tolerance:
            tracks[-1][1].append(span)
        else:
            tracks.append([line_perp, [span]])
    count = 0
    for _, spans in tracks:
        covered, end = 0.0, None
        for start, stop in sorted(spans):
            covered += (stop - start) if end is None or start > end else max(0.0, stop - end)
            end = stop if end is None else max(end, stop)
        if covered >= WINDOW_RULE_COVERAGE * width:
            count += 1
    return count


def _wall_coloured_cover(gap, mm_per_pt, fills):
    """The share (0 to 1) of a gap's own rectangle covered by wall-coloured fill, sampled along five lines through its thickness so that a pier drawn as two stacked
    rectangles counts as one and a line drawn as a thin black rectangle does not count at all."""
    axis, perp, low, high = gap['axis'], gap['perp'], gap['a'], gap['b']
    thickness = max(gap.get('thicknessMm', 0.0) / mm_per_pt, GLAZING_MIN_BAND_PT)
    shares = []
    for step in range(1, 6):
        at = perp - thickness / 2.0 + thickness * step / 6.0
        spans = []
        for x0, y0, x1, y1 in fills:
            (plow, phigh, along_low, along_high) = (y0, y1, x0, x1) if axis == 'h' else (x0, x1, y0, y1)
            if plow <= at <= phigh and min(along_high, high) > max(along_low, low):
                spans.append((max(along_low, low), min(along_high, high)))
        covered, end = 0.0, None
        for start, stop in sorted(spans):
            covered += (stop - start) if end is None or start > end else max(0.0, stop - end)
            end = stop if end is None else max(end, stop)
        shares.append(covered / (high - low))
    return sum(shares) / len(shares)


def glazing_windows(page, gaps, mm_per_pt):
    """{index in `gaps`: number of glazing tracks} for each gap that is a window by its glazing lines alone.

    The caller offers only gaps nothing else has classified (no tag, no swing arc, no paired-line window). A gap is a window when it is 500 to 1600 mm wide, at least GLAZING_TRACKS
    separate stroked lines run across it between its jambs and cover most of its width, and the gap is not mostly wall-coloured. A bare gap, a gap with a few lines, lines that run on past
    the jambs and anything wider than a window are left alone: a wrong window is worse than not classified.
    """
    if not (0 < mm_per_pt < 1000):
        raise PlanTraceError('Unusable calibration.')
    candidates = [(index, gap) for index, gap in enumerate(gaps) if WINDOW_RULE_MIN_MM <= (gap['b'] - gap['a']) * mm_per_pt <= GLAZING_MAX_MM]
    found = {}
    if not candidates:
        return found
    lines = _glazing_lines(page)
    fills = None
    for index, gap in candidates:
        tracks = _glazing_track_count(lines, gap, mm_per_pt)
        if tracks < GLAZING_TRACKS:
            continue
        if fills is None:
            records, _ = rectangles_with_paint(page)
            fills = [rect for rect, evidence in records
                     if evidence['filled'] is True and (_luminance(evidence['fillColor']) or 0.0) < WALL_FILL_LUMINANCE]
        if _wall_coloured_cover(gap, mm_per_pt, fills) >= WALL_FILL_COVERAGE:
            continue
        found[index] = tracks
    return found


# A wall piece beside a door is often its short return, under the wall reader's minimum length, so the door is no gap between two wall bands and goes unseen.
# A window or door tag that no opening was found for can bring such a gap back, within the same reach a tag has to an ordinary opening.
STUB_SQUARE_RATIO = 1.2
STUB_COLLINEAR_TOL_MM = 45.0


def short_wall_pieces(page, mm_per_pt, read_mode):
    """Wall-painted pieces of a wall's thickness that are under the wall reader's minimum length, as bands (flagged `stub`) along their long side, or along both sides when square.

    The wall reader drops them (they are nearly always dimension ticks and hatch remnants); they are not walls here either, and only recover_tagged_openings can use one.
    """
    pieces = []
    for (x0, y0, x1, y1), evidence in rectangles_with_paint(page)[0]:
        width_pt, height_pt = x1 - x0, y1 - y0
        thickness_mm, length_mm = min(width_pt, height_pt) * mm_per_pt, max(width_pt, height_pt) * mm_per_pt
        if not WALL_MIN_MM <= thickness_mm <= WALL_MAX_MM or length_mm >= MIN_WALL_LENGTH_MM:
            continue
        painted = (evidence['filled'] is False) if read_mode == 'outline' else (evidence['filled'] is not False and _dark_fill(evidence['fillColor']) is not False)
        if not painted:
            continue
        square = max(width_pt, height_pt) <= STUB_SQUARE_RATIO * min(width_pt, height_pt)
        for axis in ('h', 'v'):
            if (axis == 'h') != (width_pt >= height_pt) and not square:
                continue
            a, b, perp = (x0, x1, (y0 + y1) / 2.0) if axis == 'h' else (y0, y1, (x0 + x1) / 2.0)
            pieces.append({'axis': axis, 'perp': perp, 'a': a, 'b': b, 'thicknessMm': thickness_mm, 'lengthMm': length_mm, 'rect': (x0, y0, x1, y1), 'stub': True})
        if len(pieces) > MAX_WALLS:
            raise PlanTraceError('Wall band limit exceeded.')
    return pieces


# A short wall piece beside an opening is its jamb only if there is room in it for the jack and king studs the framing puts there.
MIN_JAMB_PIECE_MM = 200.0


def jamb_pieces(gaps, bands, stubs, mm_per_pt):
    """The short wall pieces to keep as wall so that an opening with no wall band at an end can be framed, as bands (flagged `stub`).

    A window or door found between short wall fragments (or beside a short return) has no wall band at that end; the fragment is the wall there. A piece counts when it is
    on the opening's line (within 60 mm), its edge meets the opening's end (within 60 mm) and it is at least MIN_JAMB_PIECE_MM long. They are kept only for an opening that
    would then have a wall piece at both ends: a wall run with a window in it needs wall each side, and one that cannot be framed is better left as the opening it is.
    """
    tolerance = 60.0 / mm_per_pt
    taken = {band['rect'] for band in bands}
    found = []
    for gap in gaps:
        def meets(piece, end):
            return piece['axis'] == gap['axis'] and abs(piece['perp'] - gap['perp']) <= tolerance and abs((piece['b'] if end == 'a' else piece['a']) - gap[end]) <= tolerance
        chosen, complete = [], True
        for end in ('a', 'b'):
            if any(meets(band, end) for band in bands):
                continue
            candidates = [stub for stub in stubs if meets(stub, end) and stub['lengthMm'] >= MIN_JAMB_PIECE_MM and stub['rect'] not in taken]
            if candidates:
                chosen.append(candidates[0])
            else:
                complete = False
        if complete:
            for stub in chosen:
                taken.add(stub['rect'])
                found.append(dict(stub))
    return found


def _rect_gap_mm(first, second, mm_per_pt):
    dx = max(first[0] - second[2], second[0] - first[2], 0.0)
    dy = max(first[1] - second[3], second[1] - first[3], 0.0)
    return math.hypot(dx, dy) * mm_per_pt


def recover_tagged_openings(tags, bands, stubs, gaps, mm_per_pt):
    """Openings that a tag points to but the ordinary reader missed, as [(index into tags, gap, the stubs that bound it)].

    For a tag nothing was found for: the gap between two collinear wall pieces (the wall bands and the short pieces the wall reader drops, at least one of them short) whose width
    fits the tag's stated width and which lies within the tag's reach. The gap must be empty (no other piece stands in it) and must not overlap an opening already found. The nearest
    pair is settled first, one gap per tag and one tag per gap. Nothing is recovered without a tag, so a sheet with none reads exactly as before.
    """
    tolerance_pt = STUB_COLLINEAR_TOL_MM / mm_per_pt
    reach_mm = MAX_TAG_DISTANCE_MM + OPENING_MAX_MM
    candidates = []
    for tag_index, tag in enumerate(tags):
        near = [piece for piece in bands + stubs if _rect_gap_mm(tag['box'], piece['rect'], mm_per_pt) <= reach_mm]
        for axis in ('h', 'v'):
            line = sorted((piece for piece in near if piece['axis'] == axis), key=lambda piece: piece['a'])
            for index, left in enumerate(line):
                for right in line[index + 1:]:
                    if not (left.get('stub') or right.get('stub')) or abs(left['perp'] - right['perp']) > tolerance_pt:
                        continue
                    width_mm = (right['a'] - left['b']) * mm_per_pt
                    if not WINDOW_RULE_MIN_MM <= width_mm <= OPENING_MAX_MM:
                        continue
                    gap = {'axis': axis, 'perp': (left['perp'] + right['perp']) / 2.0, 'a': left['b'], 'b': right['a'],
                           'thicknessMm': max(left['thicknessMm'], right['thicknessMm']), 'widthMm': width_mm}
                    distance = distance_to_gap_mm(tag, gap, mm_per_pt)
                    if distance > MAX_TAG_DISTANCE_MM or not width_fits(tag, gap):
                        continue
                    if any(other is not left and other is not right and other['axis'] == axis and abs(other['perp'] - gap['perp']) <= tolerance_pt
                           and other['b'] > gap['a'] + 1e-6 and other['a'] < gap['b'] - 1e-6 for other in near):
                        continue
                    candidates.append((distance, abs(width_mm - tag['widthMm']), tag_index, len(candidates), gap, [piece for piece in (left, right) if piece.get('stub')]))
    taken, used, found = [], set(), []

    def overlaps(gap, others):
        return any(gap['axis'] == other['axis'] and abs(gap['perp'] - other['perp']) <= tolerance_pt and not (gap['b'] <= other['a'] or gap['a'] >= other['b']) for other in others)

    for _, _, tag_index, _, gap, used_stubs in sorted(candidates, key=lambda item: item[:4]):
        if tag_index in used or overlaps(gap, gaps) or overlaps(gap, taken):
            continue
        used.add(tag_index)
        taken.append(gap)
        found.append((tag_index, gap, used_stubs))
    return found


def recover_corner_openings(tags, bands, stubs, gaps, mm_per_pt):
    """Openings that a tag points to beside the side of a wall that crosses their line, as [(index into tags, gap)].

    A door or window drawn against a corner has wall on one side only along its own line: the other side is the face of the wall that crosses it. The ordinary reader needs two collinear
    wall pieces to see a gap, so it misses these. For a tag nothing was found for: the space between the face of a crossing wall and the start (or end) of a wall piece on a line the
    crossing wall reaches, when its width fits the tag's stated width, it lies within the tag's reach, nothing stands in it, and it overlaps no opening already found. The nearest is
    settled first, one gap per tag and one tag per gap. Nothing is recovered without a tag, so a sheet with none reads exactly as before. `stubs` are the short wall pieces the wall
    reader drops: they only count as something standing in the space.
    """
    tolerance_pt = STUB_COLLINEAR_TOL_MM / mm_per_pt
    reach_mm = MAX_TAG_DISTANCE_MM + OPENING_MAX_MM
    candidates = []
    for tag_index, tag in enumerate(tags):
        near = [piece for piece in bands if _rect_gap_mm(tag['box'], piece['rect'], mm_per_pt) <= reach_mm]
        for axis, across in (('h', 'v'), ('v', 'h')):
            for piece in (item for item in near if item['axis'] == axis):
                for wall in (item for item in near if item['axis'] == across):
                    if not wall['a'] - tolerance_pt <= piece['perp'] <= wall['b'] + tolerance_pt:
                        continue                                    # the crossing wall does not reach this line
                    half = wall['thicknessMm'] / mm_per_pt / 2.0
                    for start, end in ((wall['perp'] + half, piece['a']), (piece['b'], wall['perp'] - half)):
                        width_mm = (end - start) * mm_per_pt
                        if not WINDOW_RULE_MIN_MM <= width_mm <= OPENING_MAX_MM:
                            continue
                        gap = {'axis': axis, 'perp': piece['perp'], 'a': start, 'b': end, 'thicknessMm': piece['thicknessMm'], 'widthMm': width_mm}
                        distance = distance_to_gap_mm(tag, gap, mm_per_pt)
                        if distance > MAX_TAG_DISTANCE_MM or not width_fits(tag, gap):
                            continue
                        half_thick = piece['thicknessMm'] / mm_per_pt / 2.0
                        space = (start, gap['perp'] - half_thick, end, gap['perp'] + half_thick) if axis == 'h' else (gap['perp'] - half_thick, start, gap['perp'] + half_thick, end)
                        if any(other is not wall and other is not piece and min(space[2], other['rect'][2]) - max(space[0], other['rect'][0]) > tolerance_pt
                               and min(space[3], other['rect'][3]) - max(space[1], other['rect'][1]) > tolerance_pt for other in bands + stubs):
                            continue                                # something stands in the space
                        candidates.append((distance, abs(width_mm - tag['widthMm']), tag_index, len(candidates), gap))
    taken, used, found = [], set(), []

    def overlaps(gap, others):
        return any(gap['axis'] == other['axis'] and abs(gap['perp'] - other['perp']) <= tolerance_pt and not (gap['b'] <= other['a'] or gap['a'] >= other['b']) for other in others)

    for _, _, tag_index, _, gap in sorted(candidates, key=lambda item: item[:4]):
        if tag_index in used or overlaps(gap, gaps) or overlaps(gap, taken):
            continue
        used.add(tag_index)
        taken.append(gap)
        found.append((tag_index, gap))
    return found


MATERIALS = {
    'wall': {'color': '#e4ddcc', 'roughness': 0.88},
    'opening': {'color': '#65a5b0', 'opacity': 0.45, 'roughness': 0.25},
    'roof': {'color': '#8b9695', 'roughness': 0.75, 'metalness': 0.14},
}


def _clamp(value, low, high):
    return max(low, min(high, value))


def _reference(number, rect, note, state, page_w, page_h, trace=None, frame=None):
    x0, y0, x1, y1 = rect
    corners = trace or [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    if frame:
        # The shape was found on the page turned back to square: its links point at the tilted drawing on the sheet, so the corners are turned back and the sheet's own size is used.
        corners = [_turn(frame, px, py, True) for px, py in corners]
        page_w, page_h = frame['widthPt'], frame['heightPt']
        x0, y0 = min(px for px, _ in corners), min(py for _, py in corners)
        x1, y1 = max(px for px, _ in corners), max(py for _, py in corners)
    return {
        'page': number,
        'region': [_clamp(x0 - 3, 0, page_w), _clamp(y0 - 3, 0, page_h),
                   _clamp(x1 + 3, 0, page_w), _clamp(y1 + 3, 0, page_h)],
        'trace': [[_clamp(px, 0, page_w), _clamp(py, 0, page_h)] for px, py in corners],
        'evidenceState': state,
        'note': note,
    }


def _roof_mesh(rect, mm_per_pt, eave_height_m, pitch_deg, form='hip'):
    """Create a simple, display-only roof over the traced wall envelope."""
    x0, z0, x1, z1 = rect
    m_per_pt = mm_per_pt / 1000.0
    width_m, depth_m = (x1 - x0) * m_per_pt, (z1 - z0) * m_per_pt
    if width_m < MIN_ROOF_SPAN_M or depth_m < MIN_ROOF_SPAN_M:
        return None
    if not math.isfinite(pitch_deg) or not 5.0 <= pitch_deg <= 60.0:
        raise PlanTraceError('Roof pitch must be between 5 and 60 degrees for a display model.')
    faces = []
    if form == 'skillion':
        # Single monopitch slope rising across the shorter building span (e.g. 5 deg metal skillion roof).
        rise = math.tan(math.radians(pitch_deg)) * min(width_m, depth_m)
        high_y = eave_height_m + rise
        if width_m >= depth_m:
            faces = [
                [[x0,z0,high_y],[x1,z0,high_y],[x1,z1,eave_height_m],[x0,z1,eave_height_m]],
                [[x0,z0,eave_height_m],[x1,z0,eave_height_m],[x1,z0,high_y],[x0,z0,high_y]],
                [[x0,z0,eave_height_m],[x0,z1,eave_height_m],[x0,z0,high_y]],
                [[x1,z0,eave_height_m],[x1,z1,eave_height_m],[x1,z0,high_y]],
            ]
        else:
            faces = [
                [[x0,z0,high_y],[x0,z1,high_y],[x1,z1,eave_height_m],[x1,z0,eave_height_m]],
                [[x0,z0,eave_height_m],[x0,z1,eave_height_m],[x0,z1,high_y],[x0,z0,high_y]],
                [[x0,z0,eave_height_m],[x1,z0,eave_height_m],[x0,z0,high_y]],
                [[x0,z1,eave_height_m],[x1,z1,eave_height_m],[x0,z1,high_y]],
            ]
    else:
        rise = math.tan(math.radians(pitch_deg)) * min(width_m, depth_m) / 2.0
        ridge_y = eave_height_m + rise
        if width_m >= depth_m:
            mid = (z0 + z1) / 2.0
            r0, r1 = x0 + (z1 - z0) / 2.0, x1 - (z1 - z0) / 2.0
            if form == 'gable':
                faces = [
                    [[x0,z0,eave_height_m],[x1,z0,eave_height_m],[x1,mid,ridge_y],[x0,mid,ridge_y]],
                    [[x0,mid,ridge_y],[x1,mid,ridge_y],[x1,z1,eave_height_m],[x0,z1,eave_height_m]],
                    [[x0,z0,eave_height_m],[x0,z1,eave_height_m],[x0,mid,ridge_y]],
                    [[x1,z0,eave_height_m],[x1,z1,eave_height_m],[x1,mid,ridge_y]],
                ]
            elif r1 - r0 <= 1e-7:
                ridge = [r0, mid, ridge_y]
                faces = [
                    [[x0,z0,eave_height_m],[x1,z0,eave_height_m],ridge],
                    [[x0,z1,eave_height_m],[x1,z1,eave_height_m],ridge],
                    [[x0,z0,eave_height_m],[x0,z1,eave_height_m],ridge],
                    [[x1,z0,eave_height_m],[x1,z1,eave_height_m],ridge],
                ]
            else:
                faces = [
                    [[x0,z0,eave_height_m],[x1,z0,eave_height_m],[r1,mid,ridge_y],[r0,mid,ridge_y]],
                    [[x0,z1,eave_height_m],[x1,z1,eave_height_m],[r1,mid,ridge_y],[r0,mid,ridge_y]],
                    [[x0,z0,eave_height_m],[x0,z1,eave_height_m],[r0,mid,ridge_y]],
                    [[x1,z0,eave_height_m],[x1,z1,eave_height_m],[r1,mid,ridge_y]],
                ]
        else:
            mid = (x0 + x1) / 2.0
            r0, r1 = z0 + (x1 - x0) / 2.0, z1 - (x1 - x0) / 2.0
            if form == 'gable':
                faces = [
                    [[x0,z0,eave_height_m],[mid,z0,ridge_y],[mid,z1,ridge_y],[x0,z1,eave_height_m]],
                    [[mid,z0,ridge_y],[x1,z0,eave_height_m],[x1,z1,eave_height_m],[mid,z1,ridge_y]],
                    [[x0,z0,eave_height_m],[x1,z0,eave_height_m],[mid,z0,ridge_y]],
                    [[x0,z1,eave_height_m],[x1,z1,eave_height_m],[mid,z1,ridge_y]],
                ]
            elif r1 - r0 <= 1e-7:
                ridge = [mid, r0, ridge_y]
                faces = [
                    [[x0,z0,eave_height_m],[x0,z1,eave_height_m],ridge],
                    [[x1,z0,eave_height_m],[x1,z1,eave_height_m],ridge],
                    [[x0,z0,eave_height_m],[x1,z0,eave_height_m],ridge],
                    [[x0,z1,eave_height_m],[x1,z1,eave_height_m],ridge],
                ]
            else:
                faces = [
                    [[x0,z0,eave_height_m],[x0,z1,eave_height_m],[mid,r1,ridge_y],[mid,r0,ridge_y]],
                    [[x1,z0,eave_height_m],[x1,z1,eave_height_m],[mid,r1,ridge_y],[mid,r0,ridge_y]],
                    [[x0,z0,eave_height_m],[x1,z0,eave_height_m],[mid,r0,ridge_y]],
                    [[x0,z1,eave_height_m],[x1,z1,eave_height_m],[mid,r1,ridge_y]],
                ]
    positions, indices = [], []
    for face in faces:
        base = len(positions) // 3
        for x, z, height in face:
            positions.extend([round(x * m_per_pt, 5), round(height, 5), round(z * m_per_pt, 5)])
        for i in range(1, len(face) - 1):
            indices.extend([base, base + i, base + i + 1])
    return {'positions': positions, 'indices': indices, 'faces': len(faces)}


def _extents(axis, perp, a, b, thickness_pt):
    half = thickness_pt / 2.0
    if axis == 'h':
        return a, b, perp - half, perp + half
    return perp - half, perp + half, a, b


def _extents_rect(shape, mm_per_pt):
    """(x0, y0, x1, y1) in page points for a band or a traced gap."""
    thickness_pt = shape['thicknessMm'] / mm_per_pt
    x0, x1, y0, y1 = _extents(shape['axis'], shape['perp'], shape['a'], shape['b'], thickness_pt)
    return (x0, y0, x1, y1)


def _box(shape, mm_per_pt, page_w, page_h):
    """Eight box corners in scene metres, bottom face first then top."""
    metres = mm_per_pt / 1000.0
    thickness_pt = shape['thicknessMm'] / mm_per_pt
    x0, x1, y0, y1 = _extents(shape['axis'], shape['perp'], shape['a'], shape['b'], thickness_pt)
    bottom, top = shape['bottom'], shape['top']
    positions = []
    for level in (bottom, top):
        for px, py in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
            positions.extend([round(px * metres, 5), round(level, 5), round(py * metres, 5)])
    return positions


def build_scene(extracted, number, mm_per_pt, wall_height_m=DEFAULT_WALL_HEIGHT_M,
                head_depth_m=DEFAULT_HEAD_DEPTH_M, scale=None, roof_spec=None, stroked_thickness_mm=None):
    """Turn one extracted page into a validated xray.source-building/v1 scene.

    stroked_thickness_mm is set only by build_scene_with_stroked_walls, when the page's walls are single lines given a thickness the person supplied:
    it changes the wording and the read mode the scene reports, never the geometry.
    """
    page = next((p for p in extracted['pages'] if p['page'] == number), None)
    if page is None:
        raise PlanTraceError('Selected page is not in the extraction.')
    page_w, page_h = float(page['widthPt']), float(page['heightPt'])
    if page_w <= 0 or page_h <= 0:
        raise PlanTraceError('Page has no usable extent.')
    frame = page.get('frame')    # set only when the page was turned back to square (straighten_page)
    sheet_w, sheet_h = (frame['widthPt'], frame['heightPt']) if frame else (page_w, page_h)    # the sheet's own size, which the source links and the sheet list use

    raw, stats = wall_bands(page, mm_per_pt)
    paired, face_gaps, pair_stats = open_wall_bands(page, mm_per_pt)
    read_mode = stats['readMode']
    second = None
    bold_wall_mode = False
    # When a sheet has only a few stray dark-filled shapes (e.g. scale-bar checkerboard squares or title-block bars)
    # while its real walls are tinted grey poche or bold/paired double-line strokes, recover the actual building plan.
    if read_mode == 'poche' and stroked_thickness_mm is None:
        dark_metrics = _building_network_metrics(raw, mm_per_pt)
        dark_degenerate = (
            dark_metrics['h'] < 2
            or dark_metrics['v'] < 2
            or min(dark_metrics['spanXMm'], dark_metrics['spanYMm']) < 2000.0
            or (dark_metrics['count'] <= 8 and dark_metrics['totalMm'] < 25000.0)
        )
        tinted_bands, tinted_info = second_chance_wall_bands(page, mm_per_pt)
        if tinted_bands and tinted_info and tinted_info.get('tinted'):
            tinted_metrics = _building_network_metrics(tinted_bands, mm_per_pt)
            if (dark_degenerate and tinted_metrics['h'] >= 2 and tinted_metrics['v'] >= 2
                    and min(tinted_metrics['spanXMm'], tinted_metrics['spanYMm']) >= 2000.0
                    and tinted_metrics['totalMm'] > dark_metrics['totalMm'] * 2.0):
                raw, second = tinted_bands, tinted_info
                stats = dict(stats, readMode='poche', secondChance=second['kind'])
        if not second and dark_degenerate:
            bold_bands, bold_gaps, bold_stats = _bold_stroke_wall_bands(page, mm_per_pt)
            bm = _building_network_metrics(bold_bands, mm_per_pt)
            if (bm['h'] >= 2 and bm['v'] >= 2
                    and min(bm['spanXMm'], bm['spanYMm']) >= 2500.0
                    and bm['totalMm'] > dark_metrics['totalMm'] * 2.0):
                read_mode = 'outline'
                bold_wall_mode = True
                stats = dict(stats, readMode='outline')
                raw = []
                paired, face_gaps, pair_stats = bold_bands, bold_gaps, bold_stats
            else:
                stitched_bands, stitched_gaps, stitched_stats = _stitched_open_wall_bands(page, mm_per_pt)
                cand_paired = stitched_bands if len(stitched_bands) > len(paired) else paired
                cand_gaps = stitched_gaps if len(stitched_bands) > len(paired) else face_gaps
                cand_stats = stitched_stats if len(stitched_bands) > len(paired) else pair_stats
                probe_region = plan_region(page)
                probe_in = [b for b in cand_paired if within_region(probe_region, b['axis'], b['perp'], b['a'], b['b'])]
                pm = _building_network_metrics(probe_in, mm_per_pt)
                if (pm['h'] >= 2 and pm['v'] >= 2
                        and min(pm['spanXMm'], pm['spanYMm']) >= 2500.0
                        and pm['count'] >= max(10, dark_metrics['count'] * 2)):
                    read_mode = 'outline'
                    stats = dict(stats, readMode='outline')
                    raw = []
                    paired, face_gaps, pair_stats = cand_paired, cand_gaps, cand_stats
    if read_mode == 'outline' and not bold_wall_mode and stroked_thickness_mm is None:
        bold_bands, bold_gaps, bold_stats = _bold_stroke_wall_bands(page, mm_per_pt)
        bm = _building_network_metrics(bold_bands, mm_per_pt)
        if bm['h'] >= 2 and bm['v'] >= 2 and min(bm['spanXMm'], bm['spanYMm']) >= 2500.0:
            bold_wall_mode = True
            raw = []
            paired, face_gaps, pair_stats = bold_bands, bold_gaps, bold_stats
        else:
            stitched_bands, stitched_gaps, stitched_stats = _stitched_open_wall_bands(page, mm_per_pt)
            if len(stitched_bands) > len(paired):
                paired, face_gaps, pair_stats = stitched_bands, stitched_gaps, stitched_stats
    if not raw and not paired and stroked_thickness_mm is None:
        second_bands, second = second_chance_wall_bands(page, mm_per_pt)
        if second_bands:
            raw, read_mode = second_bands, 'poche'
            stats = dict(stats, readMode='poche', secondChance=second['kind'])
    left_thick = 0 if second else thick_filled_band_count(page, mm_per_pt)
    if read_mode == 'poche':
        # The drawing paints its walls: the filled poche IS the wall network, and
        # the paired-stroke reader is not consulted at all. On Wardoo sheet 6 that
        # reader returned 170 bands from dimension lines, hatch and fixtures while
        # the poche returned the dwelling's walls, so mixing them is what turned a
        # plan into scattered rectangles. The region is then the extent of the
        # poche rather than a density guess.
        region = band_region(raw)
        # If the plan draws dark exterior walls and neutral-grey internal stud partitions inside that footprint, include those grey partitions.
        internal_grey = ([] if second or stroked_thickness_mm is not None
                         else _neutral_grey_internal_bands(page, mm_per_pt, region))
        candidates = raw + internal_grey if internal_grey else raw
        paired_used = []
    elif bold_wall_mode:
        region = band_region(paired)
        candidates = paired
        paired_used = paired
    else:
        region = plan_region(page)
        candidates = raw + paired
        paired_used = paired
    # A window or door symbol is a wall-thickness rectangle carrying glazing or
    # leaf rules. It must not become a wall: doing so also merges with the poche
    # either side and closes the gap that identifies the opening.
    symbols = [symbol for symbol in symbol_rectangles(page, mm_per_pt)
               if within_region(region, symbol['axis'], symbol['perp'],
                                symbol['a'], symbol['b'])]
    symbol_rects = {symbol['rect'] for symbol in symbols}
    candidates = [band for band in candidates if band['rect'] not in symbol_rects]
    inside = [band for band in candidates
              if within_region(region, band['axis'], band['perp'], band['a'], band['b'])]
    outside = len(candidates) - len(inside)
    bands, array_stats = drop_regular_arrays(merge_bands(inside, mm_per_pt), mm_per_pt)
    bands, dashed_stats = drop_dashed_lines(bands, mm_per_pt)
    bands, contained_stats = drop_contained_bands(bands, mm_per_pt)
    if bold_wall_mode:
        bands = _consolidate_t_junction_bands(bands, mm_per_pt)
        bands = _trim_bold_cladding_to_frame(bands, page, mm_per_pt)
    bands = _snap_wall_corners(bands, mm_per_pt)
    array_stats = {'dropped': array_stats['dropped'] + dashed_stats['dropped'] + contained_stats['dropped']}
    kept_gaps = [gap for gap in face_gaps
                 if within_region(region, gap['axis'], gap['perp'], gap['a'], gap['b'])]
    symbol_gaps = [{key: symbol[key] for key in
                    ('axis', 'perp', 'a', 'b', 'thicknessMm', 'widthMm', 'rules')}
                   for symbol in symbols]
    window_gaps = (rule_confirmed_window_openings(page, mm_per_pt, paired, region)
                   if read_mode == 'poche' else [])
    tags = clean_tags(page.get('openingTags'))
    if not tags and page.get('bareMarks'):
        tags = clean_tags(page.get('bareMarks'))
    max_gap_mm = max(OPENING_MAX_MM, max((float(t['widthMm']) for t in tags if t.get('widthMm')), default=0.0) * 1.15)
    gaps = merge_gaps([traced_openings(bands, mm_per_pt, by_line=bool(page.get('frame')), max_width_mm=max_gap_mm), kept_gaps,
                       symbol_gaps, window_gaps], mm_per_pt)
    arcs = door_arcs(page, mm_per_pt)
    gaps = [dict(gap, kind=kind) for gap, kind in zip(gaps, classify_openings(gaps, arcs, mm_per_pt))]
    # The window and door tags printed on the sheet: a tag beside an opening of about its stated width says what it is and how big. Heights are the tag's, or
    # (for a window's head and for an opening nobody tagged) the door height the sheet's door tags give.
    # A sheet that prints no size tags may mark each opening ("D1") and list the marks in an opening schedule: those marks are the tags, and they say so (`scheduled`).
    scheduled = bool(tags) and all(tag.get('scheduled') for tag in tags)
    # A sheet whose tags are a drawing office's shorthand ("21-24SD", height and width in decimetres then a type) has no other size tag: those are read only then. No gap is made from one
    # (the recoveries below are for printed tags and marks): a shorthand tag only says what a gap the wall reader found is.
    shorthand = bool(tags) and all(tag.get('shorthand') for tag in tags)
    bare_marks = bool(tags) and all(tag.get('bareMark') for tag in tags)
    tag_source = ("the marks on the plan and the sheet's opening schedule" if scheduled
                  else "the sheet's shorthand tags (height and width in decimetres, then a code: \"21-24SD\" reads as a door 2100 high and 2400 wide)" if shorthand
                  else "the door and window marks printed on the plan (kind only; no size schedule was read)" if bare_marks
                  else 'the window and door tags printed on the sheet')
    tag_word = 'mark' if (scheduled or bare_marks) else 'tag'
    tagged, unmatched_tags = match_tags(tags, gaps, mm_per_pt)
    # A tag nothing was found for may stand beside a door whose wall piece is too short for the wall reader: only then are the short pieces looked at.
    recovered = 0
    if unmatched_tags and stroked_thickness_mm is None and not shorthand and not bare_marks:
        found = recover_tagged_openings(unmatched_tags, bands, short_wall_pieces(page, mm_per_pt, read_mode), gaps, mm_per_pt)
        for tag_index, gap, stubs in found:
            gaps.append(dict(gap, kind=unmatched_tags[tag_index]['kind'], recovered=True))
            tagged[len(gaps) - 1] = unmatched_tags[tag_index]
            bands = bands + [dict(stub) for stub in stubs if not any(stub['rect'] == band['rect'] for band in bands)]
        unmatched_tags = [tag for index, tag in enumerate(unmatched_tags) if index not in {item[0] for item in found}]
        recovered = len(found)
    # What is still unmatched may stand beside the side of a wall that crosses its line (a door or window against a corner): wall on one side only along its own line.
    at_wall = 0
    if unmatched_tags and stroked_thickness_mm is None and not shorthand and not bare_marks:
        corner = recover_corner_openings(unmatched_tags, bands, short_wall_pieces(page, mm_per_pt, read_mode), gaps, mm_per_pt)
        for tag_index, gap in corner:
            gaps.append(dict(gap, kind=unmatched_tags[tag_index]['kind'], atWall=True))
            tagged[len(gaps) - 1] = unmatched_tags[tag_index]
        unmatched_tags = [tag for index, tag in enumerate(unmatched_tags) if index not in {item[0] for item in corner}]
        at_wall = len(corner)
    # In bold-stroke CAD plans, a scheduled tag sitting right on/beside a traced gap whose wall jamb return widens the structural gap
    # (e.g. an 820 mm door in a 1030 mm corner gap, or an 850 mm window in a 999 mm reveal gap) still unambiguously classifies that gap.
    if bold_wall_mode and unmatched_tags and scheduled:
        prox_pairs = []
        for gi, gap in enumerate(gaps):
            if gi in tagged:
                continue
            for ti, tag in enumerate(unmatched_tags):
                tw = tag.get('widthMm')
                if not tw:
                    continue
                dist = distance_to_gap_mm(tag, gap, mm_per_pt)
                if dist <= 280.0 and 0.65 * tw <= gap['widthMm'] <= 1.85 * tw:
                    prox_pairs.append((dist, abs(gap['widthMm'] - tw), gi, ti))
        used_ti = set()
        for _, _, gi, ti in sorted(prox_pairs):
            if gi in tagged or ti in used_ti:
                continue
            tagged[gi] = unmatched_tags[ti]
            gaps[gi]['kind'] = unmatched_tags[ti]['kind']
            used_ti.add(ti)
        unmatched_tags = [t for i, t in enumerate(unmatched_tags) if i not in used_ti]
        # Remaining scheduled tags sitting in a wall-to-perpendicular-wall corner span (e.g. D03 3000 mm, D05 720 mm, D04 at corridor corner):
        still_unmatched = []
        for tag in unmatched_tags:
            tw = tag.get('widthMm')
            if not tw:
                still_unmatched.append(tag)
                continue
            best_corner = None
            for b in bands:
                axis = b['axis']
                other_axis = 'v' if axis == 'h' else 'h'
                t_along = tag['x'] if axis == 'h' else tag['y']
                t_perp = tag['y'] if axis == 'h' else tag['x']
                if abs(t_perp - b['perp']) * mm_per_pt > 360.0:
                    continue
                # Tag lies just past one end of band b, heading toward a perpendicular crossing band
                for side_end, sign in ((b['a'], -1.0), (b['b'], 1.0)):
                    if sign * (t_along - side_end) < -80.0 / mm_per_pt:
                        continue
                    # Find nearest perpendicular wall band crossing near b['perp'] in direction `sign`
                    for cross in bands:
                        if cross['axis'] != other_axis:
                            continue
                        if not (cross['a'] - 160.0 / mm_per_pt <= b['perp'] <= cross['b'] + 160.0 / mm_per_pt):
                            continue
                        c_pos = cross['perp']
                        if sign * (c_pos - side_end) <= 0:
                            continue
                        lo, hi = (c_pos, side_end) if sign < 0 else (side_end, c_pos)
                        span_mm = (hi - lo) * mm_per_pt
                        if not (0.82 * tw <= span_mm <= 1.85 * tw):
                            continue
                        if not (lo - 220.0 / mm_per_pt <= t_along <= hi + 220.0 / mm_per_pt):
                            continue
                        # Ensure no existing gap already covers this span
                        if any(g['axis'] == axis and abs(g['perp'] - b['perp']) * mm_per_pt <= 180.0 and not (hi <= g['a'] or lo >= g['b']) for g in gaps):
                            continue
                        score = abs(t_perp - b['perp']) * mm_per_pt + abs(span_mm - tw) * 0.25
                        if best_corner is None or score < best_corner[0]:
                            # Trim span to scheduled width anchored from the existing wall jamb end
                            w_pt = tw / mm_per_pt
                            ga, gb = (max(lo, side_end - w_pt), side_end) if sign < 0 else (side_end, min(hi, side_end + w_pt))
                            best_corner = (score, {'axis': axis, 'perp': b['perp'], 'a': ga, 'b': gb,
                                                   'thicknessMm': b['thicknessMm'], 'widthMm': (gb - ga) * mm_per_pt,
                                                   'kind': tag['kind'], 'atWall': True})
            if best_corner is not None:
                gaps.append(best_corner[1])
                tagged[len(gaps) - 1] = tag
                at_wall += 1
                continue
            # Also check a perpendicular doorway closing a corridor throat between two parallel walls (e.g. D04 between laundry and exterior wall)
            best_throat = None
            for ax in ('h', 'v'):
                other_ax = 'v' if ax == 'h' else 'h'
                t_along = tag['x'] if ax == 'h' else tag['y']
                t_perp = tag['y'] if ax == 'h' else tag['x']
                covering = [b for b in bands if b['axis'] == ax and b['a'] - 180.0 / mm_per_pt <= t_along <= b['b'] + 180.0 / mm_per_pt]
                below = [b for b in covering if b['perp'] < t_perp]
                above = [b for b in covering if b['perp'] > t_perp]
                if not below or not above:
                    continue
                b_lo = max(below, key=lambda b: b['perp'])
                b_hi = min(above, key=lambda b: b['perp'])
                throat_mm = (b_hi['perp'] - b_lo['perp']) * mm_per_pt
                if not (0.82 * tw <= throat_mm <= 1.85 * tw):
                    continue
                if any(g['axis'] == other_ax and abs(g['perp'] - t_along) * mm_per_pt <= 240.0 and not (b_hi['perp'] <= g['a'] or b_lo['perp'] >= g['b']) for g in gaps):
                    continue
                w_pt = tw / mm_per_pt
                mid = (b_lo['perp'] + b_hi['perp']) / 2.0
                ga, gb = max(b_lo['perp'], mid - w_pt / 2.0), min(b_hi['perp'], mid + w_pt / 2.0)
                score = abs(throat_mm - tw)
                if best_throat is None or score < best_throat[0]:
                    best_throat = (score, {'axis': other_ax, 'perp': t_along, 'a': ga, 'b': gb,
                                           'thicknessMm': min(b_lo['thicknessMm'], b_hi['thicknessMm']),
                                           'widthMm': (gb - ga) * mm_per_pt,
                                           'kind': tag['kind'], 'atWall': True})
            if best_throat is not None:
                gaps.append(best_throat[1])
                tagged[len(gaps) - 1] = tag
                at_wall += 1
            else:
                still_unmatched.append(tag)
        unmatched_tags = still_unmatched
    # When a bold-stroke plan has a complete door/window schedule and every scheduled mark on the sheet has already been matched,
    # remaining untagged unclassified gaps (e.g. unscheduled open walk-in robe / joinery openings without a door swing or glazing)
    # should not inflate the schedule count as ambiguous unclassified openings.
    if bold_wall_mode and scheduled and not unmatched_tags and tagged:
        kept_gaps_final = []
        remapped_tagged = {}
        for gi, gap in enumerate(gaps):
            if gi in tagged or gap.get('kind') != 'unclassified':
                new_idx = len(kept_gaps_final)
                kept_gaps_final.append(gap)
                if gi in tagged:
                    remapped_tagged[new_idx] = tagged[gi]
        gaps = kept_gaps_final
        tagged = remapped_tagged
    if stroked_thickness_mm is None and gaps:
        bands = bands + jamb_pieces(gaps, bands, short_wall_pieces(page, mm_per_pt, read_mode), mm_per_pt)
    # A gap nothing else has classified (no tag, no swing arc, no paired-line window) is a window when glazing lines are drawn across it: only on a sheet whose walls are dark poche
    # (a tinted or thick fill, a straightened sheet and single-line walls get no such reading) and never a gap wider than a window.
    if read_mode == 'poche' and second is None and stroked_thickness_mm is None and not frame:
        pending = [index for index, gap in enumerate(gaps) if gap['kind'] == 'unclassified' and index not in tagged]
        for offered, tracks in glazing_windows(page, [gaps[index] for index in pending], mm_per_pt).items():
            gaps[pending[offered]].update(kind='window', glazingTracks=tracks)
    sheet_door_head = door_head_mm(tags)
    default_head_mm = (float(wall_height_m) - min(float(head_depth_m), float(wall_height_m))) * 1000.0
    for index, gap in enumerate(gaps):
        gap['tag'] = tagged.get(index)
        if gap['tag']:
            gap['kind'] = gap['tag']['kind']
        gap['headMm'], gap['sillMm'] = opening_levels(gap['tag'], sheet_door_head, default_head_mm)
        gap['headMm'] = min(gap['headMm'], float(wall_height_m) * 1000.0 - 100.0)
        gap['sillMm'] = min(gap['sillMm'], gap['headMm'] - MIN_SILL_MM) if gap['sillMm'] else 0.0
    stats = dict(stats)
    stats.update({'closedBands': len(candidates), 'openWallBands': len(paired_used),
                  'pairedRuns': pair_stats['paired'], 'outsideRegion': outside,
                  'symbols': len(symbols),
                  'ruleWindowCandidates': len(window_gaps),
                  'droppedRegular': array_stats['dropped'],
                  'region': [round(v, 1) for v in region] if region else None})

    objects = []
    for index, band in enumerate(sorted(bands, key=lambda b: (b['axis'], b['perp'], b['a'])), 1):
        band = dict(band)
        band['bottom'], band['top'] = 0.0, float(wall_height_m)
        references = [_reference(
            number, band['rect'],
            (f'Wall band built from a single stroked line, centred on it, with the wall thickness the person supplied ({stroked_thickness_mm:g} mm): '
             'the drawing does not say how thick this wall is.'
             if stroked_thickness_mm is not None else
             (f'Wall band read as a filled band in a tinted fill (luminance {second["luminance"]:.2f}) because the sheet has no dark poche, outline or paired '
              'lines; band thickness is measured from the drawing.'
              + (f' This wall is {band["thicknessMm"]:.0f} mm thick, above the usual 400 mm limit: presumed masonry or retaining, flagged thick.'
                 if band['thicknessMm'] > WALL_MAX_MM else ''))
             if second else
             'Wall band outline traced in page points; band thickness is measured '
             'from the drawing. This band is a filled, dark-painted poche band.'
             if read_mode == 'poche' else
             'Wall band outline traced in page points; band thickness is measured '
             'from the drawing. This band came from a closed outline rather than a '
             'filled poche, so it is weaker evidence.')
            + ' Wall height is a presentation assumption, not a dimension read from '
            'this sheet.', 'traced', page_w, page_h, frame=frame)]
        if band.get('stub'):
            references[0]['note'] += (f' This piece is {band["lengthMm"]:.0f} mm long, shorter than the {MIN_WALL_LENGTH_MM:.0f} mm the wall reader needs, so it was dropped at first; it is '
                                      'kept because it bounds an opening found on this sheet.')

        objects.append({
            'id': f'wall-{band["axis"]}-{index}', 'category': 'wall',
            'label': f'{band["lengthMm"]:.0f} mm wall',
            'positions': _box(band, mm_per_pt, page_w, page_h),
            'indices': list(BOX_INDICES), 'material': 'wall',
            'sourceRefs': references, 'evidenceState': 'traced',
            'level': 'ground',
        })

    for index, gap in enumerate(sorted(gaps, key=lambda g: (g['axis'], g['perp'], g['a'])), 1):
        gap = dict(gap)
        tag = gap['tag']
        head_m, sill_m = gap['headMm'] / 1000.0, gap['sillMm'] / 1000.0
        gap['bottom'], gap['top'] = head_m, float(wall_height_m)
        rect = _extents_rect(gap, mm_per_pt)
        note = (f'Traced {gap["widthMm"]:.0f} mm gap between short wall fragments; '
                f'{gap["windowRules"]} paired interior line tracks confirm a '
                'window-like symbol. Its width is measured between the wall '
                'fragments; the assembly and head/sill heights remain inferred. '
                if gap.get('windowRules') else
                f'Traced {gap["widthMm"]:.0f} mm gap between collinear wall bands. ')
        if gap.get('atWall'):
            note = (f'Traced {gap["widthMm"]:.0f} mm gap between the end of a wall piece and the side of a wall that crosses its line: found only because the '
                    f'{"mark on the plan" if scheduled else "tag printed on the sheet"} points to it '
                    '(the wall reader needs wall on both sides along one line, so it saw no gap). ')
        elif gap.get('recovered'):
            note = (f'Traced {gap["widthMm"]:.0f} mm gap beside a wall piece shorter than the wall reader\'s minimum: found only because the sheet\'s {tag_word} points to it '
                    '(the wall reader had dropped that piece, so it saw no gap). ')
        if tag:
            if tag.get('bareMark'):
                note += (f'The sheet marks it "{tag["code"]}" ({tag["kind"]} mark; no opening size schedule was read, so the gap width {gap["widthMm"]:.0f} mm is measured from the walls). ')
                note += f'Head {gap["headMm"]:.0f} mm (inferred presentation default; no height stated).'
            elif tag.get('scheduled'):
                note += (f'The sheet marks it "{tag["code"]}" and its opening schedule lists that mark ({tag["kind"]}, {tag["widthMm"]:.0f} mm wide and {tag["heightMm"]:.0f} mm high as listed; '
                         f'the gap measures {gap["widthMm"]:.0f} mm). ')
            elif tag.get('shorthand'):
                size = (f'{tag["widthMm"]:.0f} mm wide and {tag["heightMm"]:.0f} mm high as stated' if tag['heightMm'] is not None
                        else f'{tag["widthMm"]:.0f} mm wide, no height stated')
                note += (f'The sheet tags it "{tag["text"]}" (a {tag["kind"]} by its code "{tag["code"]}", which usually means a {tag["type"]}; the sheet prints no legend; '
                         f'{size}; the gap measures {gap["widthMm"]:.0f} mm). ')
            else:
                note += (f'The sheet tags it "{tag["text"]}" ({tag["kind"]}, {tag["widthMm"]:.0f} mm wide and {tag["heightMm"]:.0f} mm high as stated; the gap measures '
                         f'{gap["widthMm"]:.0f} mm). ')
            if not tag.get('bareMark'):
                if tag['kind'] == 'door' and tag['heightMm'] is None:
                    note += (f'Head {gap["headMm"]:.0f} mm, ' + ('level with the door heights tagged on this sheet' if sheet_door_head is not None else 'the default head')
                             + ': the tag states no height.')
                elif tag['kind'] == 'door' and tag['heightMm'] - gap['headMm'] > 0.5:
                    # A garage or shed door can be taller than the walls the model assumes: its head is drawn under their top, and the note says so instead of calling it the stated height.
                    note += (f'Head {gap["headMm"]:.0f} mm: the stated {tag["heightMm"]:.0f} mm is taller than the walls, which are drawn {float(wall_height_m) * 1000:.0f} mm high '
                             '(a presentation assumption, not read from the sheet), so the head is drawn 100 mm below their top.')
                elif tag['kind'] == 'door':
                    note += f'Head {gap["headMm"]:.0f} mm, the stated door height.'
                else:
                    note += (f'Head {gap["headMm"]:.0f} mm, level with the ' + (f'door heights tagged on this sheet; ' if sheet_door_head is not None else 'default head; ')
                             + (f'sill {gap["sillMm"]:.0f} mm, the head less the stated height.' if gap['sillMm'] else 'as tall as the head, so it starts at the floor.'))
        elif gap['kind'] == 'door':
            note += ('Classified as a door: a swing arc of about its width sits on this gap. The head height '
                     'shown is inferred, not measured.')
        elif gap.get('glazingTracks'):
            note += (f'Classified as a window: {gap["glazingTracks"]} separate lines are drawn across this gap between its jambs, the way a window frame and its glass are drawn, '
                     'and nothing in it is filled like wall. A sliding glass door drawn the same way would look the same, so check it. No tag sized it, and the head height '
                     'shown is inferred, not measured.')
        elif gap['kind'] == 'window':
            note += 'Classified as a window.'
        else:
            note += ('Not classified: nothing in the drawing says whether this is a door or a window '
                     '(or two separate walls), and the head height shown is inferred, not measured.')
        if not tag and sheet_door_head is not None:
            note += f' Its head follows the {sheet_door_head:.0f} mm door height the sheet tags.'
        references = [_reference(
            number, rect, note, 'inferred', page_w, page_h, frame=frame)]
        if tag:
            tag_reference = _reference(number, tag.get('pageBox') or tag['box'],
                                       f'Mark on the plan, sized by the sheet\'s opening schedule: {tag["text"]}.' if tag.get('scheduled')
                                       else f'Opening mark printed on the plan: {tag["text"]}.' if tag.get('bareMark')
                                       else f'Tag printed on the sheet: {tag["text"]}.',
                                       'inferred' if tag.get('bareMark') else 'dimensioned', page_w, page_h, frame=None if tag.get('pageBox') else frame)
            if tag.get('widthMm') is not None:
                tag_reference['dimension'] = {'value': tag['widthMm'], 'unit': 'mm', 'text': tag['text']}
            references.append(tag_reference)
        info = {'kind': gap['kind'], 'source': 'tag' if tag else 'arc' if gap['kind'] == 'door' else 'rule' if gap['kind'] == 'window' else 'none',
                'widthMm': round(gap['widthMm'], 1), 'headMm': round(gap['headMm'], 1), 'sillMm': round(gap['sillMm'], 1)}
        if tag:
            info.update({**({'statedWidthMm': tag['widthMm']} if tag.get('widthMm') is not None else {}),
                         **({'statedHeightMm': tag['heightMm']} if tag.get('heightMm') is not None else {}),
                         'tag': tag['text'],
                         'tagForm': 'schedule' if tag.get('scheduled') else 'shorthand' if tag.get('shorthand') else 'mark' if tag.get('bareMark') else 'printed',
                         **({'tagCode': str(tag['code'])[:20]} if tag.get('code') else {}),
                         **({'tagType': str(tag['type'])[:60]} if tag.get('type') else {})})
        objects.append({
            'id': f'opening-{index}', 'category': 'opening',
            'label': f'{gap["widthMm"]:.0f} mm opening',
            'positions': _box(gap, mm_per_pt, page_w, page_h),
            'indices': list(BOX_INDICES), 'material': 'opening',
            'sourceRefs': references, 'evidenceState': 'inferred',
            'level': 'ground', 'opening': info,
        })
        if gap['sillMm']:
            # A window with a sill: the glass from the sill to the head, and the wall under it (a trim piece, so it is neither counted as a wall run nor framed twice).
            for kind_id, category, label, material, bottom, top, what in (
                    ('window', 'window', f'{tag["widthMm"]:.0f} x {tag["heightMm"]:.0f} window', 'opening', sill_m, head_m,
                     f'Window glass from the sill ({gap["sillMm"]:.0f} mm) to the head ({gap["headMm"]:.0f} mm), sized by the tag "{tag["text"]}".'),
                    ('sill', 'trim', 'Wall under window', 'wall', 0.0, sill_m,
                     f'Wall under the window, from the floor to its sill ({gap["sillMm"]:.0f} mm); the window is sized by the tag "{tag["text"]}".')):
                objects.append({
                    'id': f'{kind_id}-{index}', 'category': category, 'label': label,
                    'positions': _box(dict(gap, bottom=bottom, top=top), mm_per_pt, page_w, page_h),
                    'indices': list(BOX_INDICES), 'material': material,
                    'sourceRefs': [_reference(number, rect, what, 'inferred', page_w, page_h, frame=frame)], 'evidenceState': 'inferred',
                    'level': 'ground',
                })

    roof_rect, roof_mesh = None, None
    dimension_check = None
    roof_pitch, roof_form = DEFAULT_ROOF_PITCH_DEG, 'hip'
    roof_pitch_ratio = DEFAULT_ROOF_PITCH_RATIO
    roof_pitch_state, roof_form_state = 'inferred', 'inferred'
    roof_note_page, roof_note_text = None, None
    roof_note_sources, roof_note_sheets = [], []
    outline_check = None
    if bands:
        ext_rects = [_extents_rect(band, mm_per_pt) for band in bands]
        roof_rect = (min(r[0] for r in ext_rects),
                     min(r[1] for r in ext_rects),
                     max(r[2] for r in ext_rects),
                     max(r[3] for r in ext_rects))
        # The sheet's own overall dimensions, when it prints any, against the walls' overall size: agreement confirms the scale. Nothing is added for a sheet that prints none.
        main_rect = _main_envelope_rect(bands, roof_rect, mm_per_pt)
        outline_rect = main_rect if main_rect is not None else roof_rect
        env_pad = 1e-3
        v_perps = [band['perp'] for band in bands if band['axis'] == 'v' and outline_rect[0] - env_pad <= band['perp'] <= outline_rect[2] + env_pad]
        h_perps = [band['perp'] for band in bands if band['axis'] == 'h' and outline_rect[1] - env_pad <= band['perp'] <= outline_rect[3] + env_pad]
        if len(v_perps) < 2:
            v_perps = [band['perp'] for band in bands if band['axis'] == 'v']
        if len(h_perps) < 2:
            h_perps = [band['perp'] for band in bands if band['axis'] == 'h']
        centre_xs = v_perps if len(v_perps) >= 2 else ([band['a'] for band in bands if band['axis'] == 'h'] + [band['b'] for band in bands if band['axis'] == 'h'] + v_perps)
        centre_ys = h_perps if len(h_perps) >= 2 else ([band['a'] for band in bands if band['axis'] == 'v'] + [band['b'] for band in bands if band['axis'] == 'v'] + h_perps)
        outside_w_mm = (outline_rect[2] - outline_rect[0]) * mm_per_pt
        outside_d_mm = (outline_rect[3] - outline_rect[1]) * mm_per_pt
        centre_w_mm = (max(centre_xs) - min(centre_xs)) * mm_per_pt if centre_xs else outside_w_mm
        centre_d_mm = (max(centre_ys) - min(centre_ys)) * mm_per_pt if centre_ys else outside_d_mm
        outline_check = {
            'outlineBasis': 'outside-face',
            'outsideSizeMm': {'width': round(outside_w_mm, 1), 'depth': round(outside_d_mm, 1)},
            'centrelineSizeMm': {'width': round(centre_w_mm, 1), 'depth': round(centre_d_mm, 1)},
            'tolerancesUsed': {
                'axisTolDeg': AXIS_TOL_DEG,
                'collinearTolMm': COLLINEAR_TOL_MM,
                'cornerSnapTolMm': CORNER_SNAP_TOL_MM,
                'targetDiffMm': 10.0,
                'targetDiffPct': 0.1,
            },
        }
        checked = (check_dimensions(clean_dimension_strings(page.get('dimensionStrings')), roof_rect, mm_per_pt, alt_rect=main_rect)
                   if len(bands) <= DIMENSION_CHECK_MAX_WALLS else None)
        if checked:
            dimension_check = dict(checked, page=number)
        if roof_spec:
            try:
                roof_pitch = float(roof_spec.get('pitchDeg', DEFAULT_ROOF_PITCH_DEG))
                roof_note_page = int(roof_spec.get('page', number))
            except (TypeError, ValueError) as error:
                raise PlanTraceError('Roof pitch note is invalid.') from error
            if not 1 <= roof_note_page <= int(extracted['source']['pageCount']):
                raise PlanTraceError('Roof pitch note refers to an unavailable source page.')
            roof_note_text = str(roof_spec.get('text') or '')[:300]
            roof_pitch_ratio = str(roof_spec.get('pitchRatio') or roof_pitch_ratio)[:20]
            if roof_spec.get('pitchEvidence') == 'dimensioned' and not roof_spec.get('pitchRatio'):
                roof_pitch_ratio = None
            if roof_note_page != number:
                size = roof_spec.get('pageSizePt')
                if not isinstance(size, (list, tuple)) or len(size) != 2:
                    raise PlanTraceError('Roof pitch source page dimensions are missing.')
                roof_note_size = [float(size[0]), float(size[1])]
                if any(not math.isfinite(value) or value <= 0 for value in roof_note_size):
                    raise PlanTraceError('Roof pitch source page dimensions are invalid.')
            if roof_spec.get('form') in ('hip', 'gable', 'skillion'):
                roof_form = roof_spec['form']
            roof_pitch_state = roof_spec.get('pitchEvidence', 'inferred')
            if roof_pitch_state not in ('inferred', 'dimensioned', 'ambiguous'):
                raise PlanTraceError('Roof pitch evidence state is invalid.')
            roof_form_state = roof_spec.get('formEvidence', 'inferred')
            if roof_form_state not in ('inferred', 'dimensioned', 'ambiguous'):
                raise PlanTraceError('Roof form evidence state is invalid.')
            roof_note_sources = roof_spec.get('sourceNotes') or []
            if not roof_note_sources and roof_note_page is not None:
                roof_note_sources = [{
                    'page': roof_note_page, 'text': roof_note_text or f'{roof_form} roof note',
                    'kind': 'pitch' if roof_pitch_state != 'inferred' else 'form',
                    'pageSizePt': roof_spec.get('pageSizePt') or [sheet_w, sheet_h],
                }]
            if not isinstance(roof_note_sources, list) or len(roof_note_sources) > 20:
                raise PlanTraceError('Roof note sources exceed the supported limit.')
            page_sizes = {}
            for source_note in roof_note_sources:
                if not isinstance(source_note, dict):
                    raise PlanTraceError('Roof note source is invalid.')
                source_page = int(source_note.get('page', 0))
                if not 1 <= source_page <= int(extracted['source']['pageCount']):
                    raise PlanTraceError('Roof note refers to an unavailable source page.')
                size = source_note.get('pageSizePt') or ([sheet_w, sheet_h] if source_page == number else None)
                if not isinstance(size, (list, tuple)) or len(size) != 2:
                    raise PlanTraceError('Roof note source page dimensions are missing.')
                source_size = [float(size[0]), float(size[1])]
                if any(not math.isfinite(value) or value <= 0 for value in source_size):
                    raise PlanTraceError('Roof note source page dimensions are invalid.')
                source_note['pageSizePt'] = source_size
                page_sizes[source_page] = source_size
            roof_note_sheets = [
                {'page': source_page, 'title': f'Page {source_page}',
                 'width': size[0], 'height': size[1], 'role': 'roof-note'}
                for source_page, size in sorted(page_sizes.items()) if source_page != number
            ]
        roof_mesh = _roof_mesh(roof_rect, mm_per_pt, float(wall_height_m), roof_pitch, roof_form)
        if roof_mesh:
            pitch_label = (f'{roof_pitch_ratio} ({roof_pitch:.1f}°)' if roof_pitch_ratio
                           else f'{roof_pitch:.1f}°')
            pitch_description = (
                f'{pitch_label} pitch read from source sheet {roof_note_page}.'
                if roof_pitch_state == 'dimensioned' else
                f'{roof_note_text}; {pitch_label} assumed for display.'
                if roof_pitch_state == 'ambiguous' else
                f'{pitch_label} pitch assumed for display because no explicit pitch was read.')
            form_description = (
                f'{roof_form} form read from source notes.'
                if roof_form_state == 'dimensioned' else
                f'Conflicting roof-form notes; {roof_form} form assumed for display.'
                if roof_form_state == 'ambiguous' else
                f'{roof_form} form assumed for display.')
            plan_note = ('Estimated roof envelope over the traced wall extents; '
                         f'{form_description} {pitch_description} Roof joins, overhangs '
                         'and framing are not surveyed. Presentation only; never used for quantities.')
            roof_refs = [_reference(number, roof_rect, plan_note, 'inferred', page_w, page_h, frame=frame)]
            for source_note in roof_note_sources:
                source_page = int(source_note['page'])
                ref_w, ref_h = source_note['pageSizePt']
                kind = source_note.get('kind')
                dimensioned = ((kind == 'pitch' and roof_pitch_state == 'dimensioned') or
                               (kind == 'form' and roof_form_state == 'dimensioned'))
                note_ref = _reference(
                    source_page, (0, 0, ref_w, ref_h),
                    str(source_note.get('text') or f'Roof note on source sheet {source_page}.')[:300],
                    'dimensioned' if dimensioned else 'inferred', ref_w, ref_h)
                if kind == 'pitch' and roof_pitch_state == 'dimensioned':
                    note_ref['dimension'] = {'value': roof_pitch, 'unit': 'deg',
                                             'text': str(source_note.get('text') or f'{roof_pitch:g}°')[:300]}
                if not any(ref['page'] == source_page and ref['note'] == note_ref['note'] for ref in roof_refs):
                    roof_refs.append(note_ref)
            objects.append({
                'id': 'roof-estimated-main', 'category': 'roof',
                'label': f'Estimated {roof_form} roof · {pitch_label}',
                'positions': roof_mesh['positions'], 'indices': roof_mesh['indices'],
                'material': 'roof', 'sourceRefs': roof_refs,
                'evidenceState': 'inferred', 'level': 'roof',
            })

    thicknesses = sorted(band['thicknessMm'] for band in bands)
    median = thicknesses[len(thicknesses) // 2] if thicknesses else 0.0
    glazed_windows = sum(1 for gap in gaps if gap.get('glazingTracks'))
    # A tag that sized nothing and stands within reach only of openings of another width may be one of them measured differently (a door's gap read wider
    # than its leaf), so it is not called missing: the person is told both readings. A tag away from every opening (or one beaten to an opening of its width
    # by a nearer tag, as before) is said to be missing.
    near = lambda tag: [gap for gap in gaps if distance_to_gap_mm(tag, gap, mm_per_pt) <= MAX_TAG_DISTANCE_MM]
    beside_tags = [tag for tag in unmatched_tags if near(tag) and not any(width_fits(tag, gap) for gap in near(tag))]
    away_tags = [tag for tag in unmatched_tags if not any(tag is other for other in beside_tags)]
    beside_windows = sum(1 for tag in beside_tags if tag['kind'] == 'window')
    beside_doors = sum(1 for tag in beside_tags if tag['kind'] == 'door')
    positions = [o['positions'] for o in objects]
    if positions:
        mins = [min(p[k] for p in positions for k in range(d, len(p), 3)) for d in range(3)]
        maxs = [max(p[k] for p in positions for k in range(d, len(p), 3)) for d in range(3)]
    else:
        mins, maxs = [0.0, 0.0, 0.0], [0.0, 0.0, 0.0]

    wall_schedule = page.get('wallSchedule') if isinstance(page.get('wallSchedule'), dict) else None
    opening_schedule = page.get('openingSchedule') if isinstance(page.get('openingSchedule'), dict) else None
    calibration = dict(scale or {})
    verified = bool(calibration.get('verified'))
    calibration_source = calibration.get('source') or 'caller-supplied'
    calibration_reporter = ('the X-Ray engine' if calibration_source == 'xray-engine'
                            else 'the person who locked it in Takeoff' if calibration_source == 'takeoff-locked'
                            else 'the caller')
    scene = {
        'schema': SCHEMA,
        'source': {'name': extracted['source']['name'],
                   'sha256': extracted['source']['sha256'],
                   'pageCount': extracted['source']['pageCount']},
        'units': 'm',
        'coordinateSystem': (f'+X drawing right; +Y up; +Z drawing down; origin is '
                             + (f'the top-left of page {number} turned back to square from its {abs(frame["degrees"]):.0f} degree tilt on the sheet.' if frame else
                                f'page {number} point (0,0), the top-left of the page box.')),
        'bounds': {'min': mins, 'max': maxs},
        'materials': MATERIALS,
        'objects': objects,
        'assumptions': [
            'Automatic vector linework trace of one sheet. This is NOT a coordinated '
            'CAD/BIM model and NOT a quantity schedule; nothing here is a takeoff.',
            f'Calibration {calibration.get("value") or "unspecified"} '
            f'({mm_per_pt:g} mm per PDF point) was reported by {calibration_reporter} and is '
            + ('recorded as verified.' if verified else
               'NOT verified - it rests on a paper-size assumption, so every '
               'real-world length here inherits that uncertainty.'),
            'A wall band is a closed axis-aligned rectangle with a measured '
            f'thickness between {WALL_MIN_MM:g} and {WALL_MAX_MM:g} mm. Where the '
            'drawing records how each path is painted, only FILLED bands with a '
            'dark fill are read as walls: on this sheet the walls are filled black '
            'poche while text background panels, window pans, joinery, fixtures and '
            'stair treads are not. Otherwise closed outlines are read as walls. '
            'Curved walls and diagonal geometry are still not recovered.',
            'Wall bands are isolated by the paint evidence the drawing itself '
            'carries: filled dark bands are wall poche and closed light or stroked '
            'shapes are not. Where a sheet draws its walls as outlines instead, '
            'closed bands are isolated by drawing density and regular close-spaced '
            'parallel bands (stair treads, hatching, dimension ticks) are discarded.',
            *([f'The plan is drawn about {abs(frame["degrees"]):.0f} degrees off square on the sheet. The wall readers see only square shapes, so the sheet was turned back to square '
               'about its centre to be read and the model is shown square; every source link points at the tilted drawing on the sheet.'] if frame else []),
            *([f'The walls on this sheet are single stroked lines, which carry no thickness: every wall was given the {stroked_thickness_mm:g} mm the person '
               'supplied, centred on its line, and corners drawn centre to centre were closed to the outer face. Every long straight line on the sheet '
               'counts as a wall, so lines that are not walls (grid lines, dimension lines) become walls too. Nothing here is a measured thickness.']
              if stroked_thickness_mm is not None else []),
            *([f'The walls on this sheet are painted in a tinted fill (luminance {second["luminance"]:.2f}), paler than the dark poche this reader normally needs. '
               'The sheet has no dark poche, no wall outlines and no paired lines, so the most common wall-like fill was read as the walls. Check that the '
               'model matches the plan.'] if second and second['tinted'] else []),
            *([f'{second["thickBands"]} of the wall bands are thicker than {WALL_MAX_MM:g} mm (up to {second["maxThicknessMm"]:.0f} mm; this reader accepts '
               f'up to {THICK_WALL_MAX_MM:g} mm when nothing thinner reads). Masonry or retaining walls are presumed; their thickness is measured from the drawing.']
              if second and second['thickBands'] else []),
            *([f'{left_thick} filled band{"s" if left_thick != 1 else ""} thicker than {WALL_MAX_MM:g} mm {"were" if left_thick != 1 else "was"} not read as a wall'
               f'{"s" if left_thick != 1 else ""} (the reader accepts up to {WALL_MAX_MM:g} mm here). If the building has thicker walls they are missing from this model.']
              if left_thick else []),
            *([f'{outside} wall-like band{"s" if outside != 1 else ""} {"were" if outside != 1 else "was"} left out as lying outside the region the drawing '
               'occupies (found by drawing density). If part of the building is missing from the model, this is why.'] if outside else []),
            ('Wall height is a presentation assumption, and so are the head and sill of every opening no tag was matched to; the tagged ones take their heights from the tags.'
             if tagged else
             'Wall height is a presentation assumption and opening head/sill heights '
             'are inferred; neither is read from the drawing.'),
            *([f'{len(tagged)} of the {len(gaps)} openings take their kind and size from {tag_source}: a {tag_word} belongs to the opening of '
               f'about its stated width that it sits nearest. A door is as tall as its {tag_word} says; a window\'s head is level with the doors\' '
               + (f'({sheet_door_head:g} mm, the sheet\'s door tags)' if sheet_door_head is not None else '(the default head)')
               + f' and its sill is the head less its stated height. Openings are measured from the walls, not from the {tag_word}s.'
               + (" Only whether a code means a door or a window is relied on: the type it names (SD usually a sectional door, ASW an aluminium sliding window, CSD a cavity "
                  "sliding door) is read from the code, as the sheet prints no legend. A roller, sectional or panelift door sets no head for the sheet's other openings, and a tag "
                  "that states no height leaves its opening the sheet's door head or the default head. No opening is made from a shorthand tag: one that stands at no opening "
                  'the wall reader found is not placed.' if shorthand else '')
               + (f' {recovered} of those openings {"was" if recovered == 1 else "were"} found only because a {tag_word} pointed to {"it" if recovered == 1 else "them"} '
                  '(a wall piece beside it is shorter than the wall reader\'s minimum, so the wall reader saw no gap); that short piece is kept as wall.' if recovered else '')
               + (f' {at_wall} of those openings {"stands" if at_wall == 1 else "stand"} against the side of a wall that crosses its line, with wall on one side only along it: '
                  f'found only because a {tag_word} pointed to {"it" if at_wall == 1 else "them"}.' if at_wall else '')
               + (f' {len(away_tags)} {tag_word}{"s sit" if len(away_tags) != 1 else " sits"} away from every opening the engine found: '
                  f'{"those windows and doors are" if len(away_tags) != 1 else "that window or door is"} missing from this model.' if away_tags else '')
               + (f' {len(beside_tags)} {tag_word}{"s stand" if len(beside_tags) != 1 else " stands"} within {MAX_TAG_DISTANCE_MM:g} mm of an opening the engine found but '
                  f'{"state" if len(beside_tags) != 1 else "states"} another width, so {"they size" if len(beside_tags) != 1 else "it sizes"} nothing: either that opening is '
                  f'{"theirs" if len(beside_tags) != 1 else "its"}, measured differently (the gap of a door can be read wider than its leaf), or {"their own are" if len(beside_tags) != 1 else "its own is"} '
                  'missing from this model.' if beside_tags else '')]
              if tags and (gaps or not scheduled) else []),
            *([f'The sheet marks {len(tags)} opening{"s" if len(tags) != 1 else ""} on the plan and lists {"them" if len(tags) != 1 else "it"} in an opening schedule, but the engine found no opening in the '
               f'walls to put {"them" if len(tags) != 1 else "it"} in: {"those windows and doors are" if len(tags) != 1 else "that window or door is"} missing from this model. '
               'A mark never makes an opening by itself, because the schedule gives a size, not a position.']
              if scheduled and not gaps else []),
            *([f'{glazed_windows} of the {len(gaps)} openings {"is" if glazed_windows == 1 else "are"} classified as {"a window" if glazed_windows == 1 else "windows"} only because several separate lines are drawn across '
               f'{"it" if glazed_windows == 1 else "each"} between {"its" if glazed_windows == 1 else "their"} jambs (a window frame and its glass) and nothing in {"it" if glazed_windows == 1 else "them"} is filled like wall: no tag or schedule sized '
               f'{"it" if glazed_windows == 1 else "them"}. A sliding glass door drawn the same way would look the same (nothing wider than {GLAZING_MAX_MM:g} mm is read this way), and the sill and head are not measured.']
              if glazed_windows else []),
            'A traced opening is a gap between collinear wall bands inside the '
            f'{OPENING_MIN_MM:g}-{OPENING_MAX_MM:g} mm band. Short window-like gaps '
            'also require short wall fragments plus multiple paired interior rules. '
            'Opening type and head/sill heights remain inferred, and openings are '
            'not currently subtracted from wall lengths.',
            'An estimated roof envelope is generated over the traced wall extents. '
            'Unless the PDF contains readable roof notes, its hip form and '
            f'{DEFAULT_ROOF_PITCH_RATIO} pitch ({DEFAULT_ROOF_PITCH_DEG:.1f} degrees) are display assumptions. Roof joins, '
            'overhangs, framing, services and finishes are not reconstructed.',
        ],
        'sourceSheets': ([{'page': number, 'title': f'Page {number}',
                           'width': sheet_w, 'height': sheet_h, 'role': 'plan'}]
                         + (roof_note_sheets if bands else [])),
        'summary': {
            'wallRuns': len(bands),
            'openings': len(gaps),
            'ruleConfirmedWindows': sum(1 for gap in gaps if gap.get('windowRules')),
            'doors': sum(1 for gap in gaps if gap['kind'] == 'door'),
            'windows': sum(1 for gap in gaps if gap['kind'] == 'window'),
            'unclassifiedOpenings': sum(1 for gap in gaps if gap['kind'] == 'unclassified'),
            **({'glazingWindows': glazed_windows} if glazed_windows else {}),
            'openingTags': {'found': len(tags), 'matched': len(tagged), 'recovered': recovered + at_wall, **({'atWall': at_wall} if at_wall else {}),
                            **({'fromSchedule': len(tags)} if scheduled else {}), **({'shorthand': len(tags)} if shorthand else {}),
                            **({'bareMarks': len(tags)} if bare_marks else {}),
                            'unmatchedWindows': sum(1 for tag in unmatched_tags if tag['kind'] == 'window'),
                            'unmatchedDoors': sum(1 for tag in unmatched_tags if tag['kind'] == 'door'),
                            **({'besideWindows': beside_windows} if beside_windows else {}), **({'besideDoors': beside_doors} if beside_doors else {}),
                            'doorHeadMm': sheet_door_head},
            **({'wallSchedule': wall_schedule} if wall_schedule else {}),
            **({'openingSchedule': opening_schedule} if opening_schedule else {}),
            **({'dimensionCheck': dimension_check} if dimension_check else {}),
            'roofFaces': roof_mesh['faces'] if roof_mesh else 0,
            'roofForm': roof_form if roof_mesh else None,
            'roofFormEvidence': roof_form_state if roof_mesh else None,
            'roofPitchDeg': roof_pitch if roof_mesh else None,
            'roofPitchRatio': roof_pitch_ratio if roof_mesh else None,
            'roofPitchEvidence': roof_pitch_state if roof_mesh else None,
            'objects': len(objects),
            'visibleNamedRooms': 0,
            'fromClosedBands': sum(1 for band in bands if not band.get('paired')),
            'fromOpenPairs': sum(1 for band in bands if band.get('paired')),
            'excludedOutsideRegion': outside,
            'excludedThickBands': left_thick,
            'excludedRegularArray': array_stats['dropped'],
            'wallHeightM': float(wall_height_m),
            'thicknessMm': {
                'min': round(thicknesses[0], 1) if thicknesses else None,
                'median': round(median, 1) if thicknesses else None,
                'max': round(thicknesses[-1], 1) if thicknesses else None,
            },
            'method': ('automatic vector linework trace: closed axis-aligned wall '
                       'bands (' + {'poche': 'filled dark poche',
                                    'outline': 'outlines and paired open strokes',
                                    'shape': 'shape only, no paint evidence on this page'}
                       [read_mode] + (', single stroked lines given the thickness the person supplied' if stroked_thickness_mm is not None
                                                              else f', {second["kind"]} fills read because nothing else on the sheet reads' if second else '') + ') plus collinear gap detection and '
                       'rule-confirmed short window gaps'),
            'readMode': 'stroke' if stroked_thickness_mm is not None else second['kind'] if second else read_mode,
            **({'tiltDeg': round(frame['degrees'], 1)} if frame else {}),
            'status': 'automatic-approximate',
            'calibration': {'mmPerPt': mm_per_pt,
                            'value': calibration.get('value'),
                            'verified': verified,
                            'source': calibration_source},
        },
        'diagnostics': {**stats, **({'outlineCheck': outline_check} if outline_check is not None else {})},
    }
    if len(objects) > 20_000:
        raise PlanTraceError('Object limit exceeded.')
    if not objects:
        raise PlanTraceError('No wall bands found on this page; no scene written.')
    validate_trace_scene(scene)
    return scene


# Floors stacked from several plan sheets: the level height is a presentation assumption (wall height 2.7 m and 0.3 m of floor), shown to the person.
LEVEL_HEIGHT_M = 3.0
STOREY_LABELS = ('Ground floor', 'First floor', 'Second floor', 'Third floor')


def stack_scenes(scenes, level_height_m=LEVEL_HEIGHT_M):
    """One scene of several floors, from the scene each plan sheet gave on its own, ordered from the ground up.

    The person said which sheet is which floor; the sheets are placed one level height apart on the sheets' own origin and scale (a set of sheets from one drawing share
    them, and nothing here checks it). Each object keeps its own id (prefixed with its floor), links and evidence; the roof of the top floor is the only roof. A sheet read after
    being turned back to square has a frame of its own that no other sheet shares, so floors drawn tilted are refused.
    """
    if not 1 <= len(scenes) <= len(STOREY_LABELS):
        raise PlanTraceError(f'Between one and {len(STOREY_LABELS)} floors can be stacked.')
    if any('tiltDeg' in scene['summary'] for scene in scenes):
        raise PlanTraceError('Floors drawn tilted on their sheets are not stacked: each is turned back to square on its own, so they would not line up.')
    ground = scenes[0]
    objects, storeys = [], []
    for index, scene in enumerate(scenes):
        top = index == len(scenes) - 1
        elevation = round(index * level_height_m, 3)
        storey = f'floor{index + 1}'
        storeys.append({'id': storey, 'label': STOREY_LABELS[index], 'elevation': elevation})
        for obj in scene['objects']:
            if obj['category'] == 'roof' and not top:
                continue
            positions = list(obj['positions'])
            for at in range(1, len(positions), 3):
                positions[at] = round(positions[at] + elevation, 5)
            objects.append(dict(obj, id=f'{storey}-{obj["id"]}', positions=positions, storey=storey,
                                level='roof' if obj['category'] == 'roof' else 'ground' if index == 0 else 'upper'))
    mins = [min(o['positions'][axis] for o in objects for axis in range(d, len(o['positions']), 3)) for d in range(3)]
    maxs = [max(o['positions'][axis] for o in objects for axis in range(d, len(o['positions']), 3)) for d in range(3)]
    add = lambda key: sum(int(scene['summary'].get(key, 0)) for scene in scenes)
    thicknesses = [scene['summary']['thicknessMm'] for scene in scenes if scene['summary'].get('thicknessMm')]
    top_summary = scenes[-1]['summary']
    tags = [scene['summary'].get('openingTags') for scene in scenes if scene['summary'].get('openingTags')]
    summary = dict(ground['summary'],
                   floors=len(scenes), wallRuns=add('wallRuns'), openings=add('openings'), doors=add('doors'), windows=add('windows'),
                   unclassifiedOpenings=add('unclassifiedOpenings'), ruleConfirmedWindows=add('ruleConfirmedWindows'), objects=len(objects),
                   fromClosedBands=add('fromClosedBands'), fromOpenPairs=add('fromOpenPairs'), excludedOutsideRegion=add('excludedOutsideRegion'),
                   excludedThickBands=add('excludedThickBands'), excludedRegularArray=add('excludedRegularArray'),
                   roofFaces=top_summary['roofFaces'], roofForm=top_summary['roofForm'], roofFormEvidence=top_summary['roofFormEvidence'],
                   roofPitchDeg=top_summary['roofPitchDeg'], roofPitchRatio=top_summary['roofPitchRatio'], roofPitchEvidence=top_summary['roofPitchEvidence'],
                   thicknessMm={'min': min(s['min'] for s in thicknesses if s['min'] is not None), 'median': sorted(s['median'] for s in thicknesses if s['median'] is not None)[len(thicknesses) // 2],
                                'max': max(s['max'] for s in thicknesses if s['max'] is not None)} if thicknesses else ground['summary'].get('thicknessMm'))
    summary.pop('angledWalls', None)
    summary.pop('angles', None)
    summary.pop('glazingWindows', None)
    if add('glazingWindows'):
        summary['glazingWindows'] = add('glazingWindows')
    if add('angledWalls'):
        summary['angledWalls'] = add('angledWalls')
        summary['angles'] = sorted({angle for scene in scenes for angle in scene['summary'].get('angles', [])})[:3]
    if tags:
        summary['openingTags'] = {'found': sum(t['found'] for t in tags), 'matched': sum(t['matched'] for t in tags), 'recovered': sum(t.get('recovered', 0) for t in tags),
                                  **({'fromSchedule': sum(t['fromSchedule'] for t in tags if t.get('fromSchedule'))} if any(t.get('fromSchedule') for t in tags) else {}),
                                  **({'shorthand': sum(t['shorthand'] for t in tags if t.get('shorthand'))} if any(t.get('shorthand') for t in tags) else {}),
                                  'unmatchedWindows': sum(t['unmatchedWindows'] for t in tags), 'unmatchedDoors': sum(t['unmatchedDoors'] for t in tags),
                                  **({'besideWindows': sum(t.get('besideWindows', 0) for t in tags)} if any(t.get('besideWindows') for t in tags) else {}),
                                  **({'besideDoors': sum(t.get('besideDoors', 0) for t in tags)} if any(t.get('besideDoors') for t in tags) else {}),
                                  'doorHeadMm': tags[0]['doorHeadMm']}
    sheets = []
    for scene in scenes:
        for sheet in scene['sourceSheets']:
            if not any(known['page'] == sheet['page'] for known in sheets):
                sheets.append(sheet)
    stacked = dict(ground, objects=objects, storeys=storeys, summary=summary, sourceSheets=sheets, bounds={'min': mins, 'max': maxs},
                   coordinateSystem=ground['coordinateSystem'] + f' The floors are stacked every {level_height_m:g} m along +Y.',
                   assumptions=list(ground['assumptions']) + ([
                       f'{len(scenes)} plan sheets were stacked as floors, ground floor first (pages {", ".join(str(scene["sourceSheets"][0]["page"]) for scene in scenes)}), each read on its own. '
                       f'The floors are placed {level_height_m:g} m apart (wall height and floor thickness are assumptions) and line up only if the sheets share one origin and scale, which '
                       'nothing here checks. One roof is placed over the top floor.'] if len(scenes) > 1 else []),
                   diagnostics=dict(ground.get('diagnostics') or {}, storeys=[{'id': s['id'], 'page': scene['sourceSheets'][0]['page'], 'wallRuns': scene['summary']['wallRuns'], 'openings': scene['summary']['openings']}
                                                                              for s, scene in zip(storeys, scenes)]))
    validate_trace_scene(stacked)
    return stacked


def validate_trace_scene(scene):
    """Schema invariants for an AUTOMATIC trace scene.

    Mirrors the substance of xray.source_building.validate_scene - contract,
    unique ids, finite positions, in-range indices, non-degenerate triangles,
    material declared, non-empty source references inside the page box - without
    the two curated-model-only rules documented at the top of this module.
    """
    if scene.get('schema') != SCHEMA or scene.get('units') != 'm':
        raise PlanTraceError('Invalid scene contract.')
    page_count = scene['source']['pageCount']
    if not isinstance(page_count, int) or page_count < 1:
        raise PlanTraceError('Invalid source page count.')
    ids = set()
    for obj in scene['objects']:
        if obj['id'] in ids:
            raise PlanTraceError('Duplicate object id.')
        ids.add(obj['id'])
        positions, indices = obj['positions'], obj['indices']
        if (not positions or len(positions) % 3
                or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in positions)):
            raise PlanTraceError('Invalid mesh positions.')
        if (not indices or len(indices) % 3
                or not all(isinstance(i, int) and 0 <= i < len(positions) // 3 for i in indices)):
            raise PlanTraceError('Invalid mesh indices.')
        if not obj['sourceRefs'] or obj['material'] not in scene['materials']:
            raise PlanTraceError('Missing source/material.')
        for triangle in range(0, len(indices), 3):
            a, b, c = [positions[k * 3:k * 3 + 3] for k in indices[triangle:triangle + 3]]
            u = [b[j] - a[j] for j in range(3)]
            v = [c[j] - a[j] for j in range(3)]
            cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2],
                     u[0] * v[1] - u[1] * v[0]]
            if sum(component * component for component in cross) <= 1e-18:
                raise PlanTraceError('Degenerate triangle in mesh.')
        for reference in obj['sourceRefs']:
            if not 1 <= reference['page'] <= page_count:
                raise PlanTraceError('Invalid source page.')
            left, top, right, bottom = reference['region']
            if not 0 <= left <= right or not 0 <= top <= bottom:
                raise PlanTraceError('Invalid source region.')
            if any(not (0 <= point[0] and 0 <= point[1]) for point in reference.get('trace', [])):
                raise PlanTraceError('Trace lies outside the page box.')
    return True


def trace_plan(pdf_path, number, mm_per_pt, wall_height_m=DEFAULT_WALL_HEIGHT_M,
               head_depth_m=DEFAULT_HEAD_DEPTH_M, scale=None):
    """Extract one page and return a validated source-building scene."""
    extracted = extract_pdf(str(pdf_path), [int(number)])
    page = extracted['pages'][0]
    if page.get('pathCount', 0) == 0:
        raise PlanTraceError('Selected page carries no vector paths; nothing to trace.')
    return build_scene(extracted, int(number), float(mm_per_pt),
                       wall_height_m, head_depth_m, scale)


def _verified_engine_scale(pdf_path, page_number):
    """Return the engine's verified page calibration or refuse to guess."""
    try:
        from xray.engine import run as run_engine
        result = run_engine(str(pdf_path))
    except Exception as error:
        raise PlanTraceError(
            f'X-Ray engine calibration failed ({type(error).__name__}).') from error
    pages = (result.get('document') or {}).get('pages') or []
    page = next((item for item in pages if item.get('n') == int(page_number)), None)
    scale = (page or {}).get('scale') or {}
    try:
        mm_per_pt = float(scale.get('mmPerPt'))
    except (TypeError, ValueError):
        mm_per_pt = 0.0
    if (not scale.get('verified') or not math.isfinite(mm_per_pt)
            or mm_per_pt <= 0 or not scale.get('value')):
        raise PlanTraceError(
            f'X-Ray engine has no verified scale for page {int(page_number)}; '
            'supply --mm-per-pt only after verifying the drawing scale.')
    return {'mmPerPt': mm_per_pt, 'value': scale['value'], 'verified': True,
            'source': 'xray-engine'}


def export_wireframe(scene_path, source_path, out):
    """Write xray.building-wireframe-manifest/v1 output for a traced scene.

    Reuses `building_svg.make_svg` so the projection, edge filtering and
    per-part provenance are exactly the code the curated models use - this
    function adds no rendering of its own.

    `building_svg.export` is deliberately not called: it always exports three
    fixed views, and a single-storey trace has no upper floor, so it raises
    'Projection has no geometry' instead of skipping the empty view. Skipping is
    the honest behaviour, and it belongs here rather than in that producer.
    """
    from xray import building_svg

    scene, scene_sha = building_svg.load_bound_scene(scene_path, source_path)
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    results = []
    for view in building_svg.VIEWS:
        if not any(building_svg.included(part, view) for part in scene['objects']):
            continue
        data, metadata = building_svg.make_svg(scene, scene_sha, view)
        name = f'wireframe-{view}.svg'
        (out / name).write_bytes(data)
        results.append({'file': name,
                        'sha256': hashlib.sha256(data).hexdigest(),
                        'bytes': len(data),
                        'parts': metadata['parts'],
                        'segments': metadata['segments']})
    manifest = {'schema': 'xray.building-wireframe-manifest/v1',
                'sourceSha256': scene['source']['sha256'],
                'sceneSha256': scene_sha,
                'hiddenEdgePolicy': building_svg.POLICY,
                'outputs': results}
    (out / 'wireframe-manifest.json').write_text(
        json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    return manifest


def main(argv=None):
    parser = argparse.ArgumentParser(
        description=('Automatic PDF plan linework tracer: walls and traced openings '
                     'as an xray.source-building/v1 scene. Not building '
                     'reconstruction and not quantities.'))
    parser.add_argument('pdf')
    parser.add_argument('--page', type=int, required=True, help='one-based page to trace')
    parser.add_argument('--mm-per-pt', type=float, default=None,
                        help='verified caller calibration override: millimetres of real '
                             'world per PDF point (default: use verified engine scale)')
    parser.add_argument('--out', required=True, help='path for the scene JSON')
    parser.add_argument('--wall-height', type=float, default=DEFAULT_WALL_HEIGHT_M)
    parser.add_argument('--head-depth', type=float, default=DEFAULT_HEAD_DEPTH_M)
    parser.add_argument('--scale-value', default=None,
                        help='e.g. 1:100, recorded for provenance only')
    parser.add_argument('--scale-verified', action='store_true',
                        help='assert the supplied calibration was independently verified')
    parser.add_argument('--wireframe', default=None, metavar='DIR',
                        help='also write the building wireframe SVG views and '
                             'manifest into DIR (reuses the curated exporter)')
    args = parser.parse_args(argv)
    try:
        if args.mm_per_pt is None:
            if args.scale_value is not None or args.scale_verified:
                raise PlanTraceError(
                    '--scale-value and --scale-verified require --mm-per-pt.')
            scale = _verified_engine_scale(args.pdf, args.page)
            mm_per_pt = scale['mmPerPt']
        else:
            mm_per_pt = args.mm_per_pt
            scale = {'value': args.scale_value,
                     'verified': bool(args.scale_verified),
                     'mmPerPt': mm_per_pt,
                     'source': 'caller-supplied'}
        scene = trace_plan(args.pdf, args.page, mm_per_pt,
                           args.wall_height, args.head_depth, scale)
        text = json.dumps(scene, separators=(',', ':'), allow_nan=False)
        out = Path(args.out)
        if out.exists():
            raise PlanTraceError('Refusing to overwrite an existing scene.')
        if out.parent and str(out.parent):
            out.parent.mkdir(parents=True, exist_ok=True)
        with out.open('x', encoding='utf-8', newline='\n') as handle:
            handle.write(text)
        payload = {
            'status': scene['summary']['status'],
            'page': args.page,
            'sourceSha256': scene['source']['sha256'],
            'wallRuns': scene['summary']['wallRuns'],
            'openings': scene['summary']['openings'],
            'ruleConfirmedWindows': scene['summary']['ruleConfirmedWindows'],
            'objects': scene['summary']['objects'],
            'fromClosedBands': scene['summary']['fromClosedBands'],
            'fromOpenPairs': scene['summary']['fromOpenPairs'],
            'excludedOutsideRegion': scene['summary']['excludedOutsideRegion'],
            'excludedRegularArray': scene['summary']['excludedRegularArray'],
            'thicknessMm': scene['summary']['thicknessMm'],
            'scaleValue': scene['summary']['calibration']['value'],
            'mmPerPt': scene['summary']['calibration']['mmPerPt'],
            'calibrationSource': scene['summary']['calibration']['source'],
            'calibrationVerified': scene['summary']['calibration']['verified'],
            'sceneSha256': hashlib.sha256(text.encode()).hexdigest(),
        }
        if args.wireframe:
            manifest = export_wireframe(out, args.pdf, args.wireframe)
            payload['wireframe'] = {
                'dir': args.wireframe,
                'manifest': 'xray.building-wireframe-manifest/v1',
                'views': [entry['file'] for entry in manifest['outputs']],
            }
        print(json.dumps(payload))
        return 0
    except PlanTraceError as error:
        print('error: ' + str(error), file=sys.stderr)
        return 2
    except WireframeError:
        print('error: Unsupported or unreadable PDF source.', file=sys.stderr)
        return 2
    except OSError:
        print('error: Exclusive output write failed.', file=sys.stderr)
        return 2
    except Exception as error:  # never a raw traceback in a host-invoked CLI
        print(f'error: trace failed ({type(error).__name__}).', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
