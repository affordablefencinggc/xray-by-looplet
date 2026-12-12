"""Deterministic axis-aligned service centreline routing in integer millimetres.

The caller supplies already expanded exclusion boxes. Their faces are legal.
No scene, project, unit conversion or material assumptions live in this module.
"""
from array import array
from bisect import bisect_left, bisect_right
from heapq import heappop, heappush
from itertools import permutations, product
from math import prod

Point = tuple[int, int, int]
Box = tuple[Point, Point]
MAX_PRISMS = 1024
MAX_GRID_POINTS = 125_000


def _point(value) -> Point:
    if not isinstance(value, (tuple, list)) or len(value) != 3 or any(type(x) is not int for x in value):
        raise ValueError("each point needs three integer millimetre coordinates")
    return tuple(value)


def _box(value) -> Box:
    if not isinstance(value, (tuple, list)) or len(value) != 2:
        raise ValueError("a box needs two corners")
    lo, hi = map(_point, value)
    if any(a > b for a, b in zip(lo, hi)):
        raise ValueError("box corners must be ordered minimum to maximum")
    return lo, hi


def _edge_mask(axis, planes, steps, boxes, size):
    """Mark blocked positive edges by 3-D range addition, then prefix sums.

    On the moving axis an edge's interval must overlap the open box. On
    transverse axes its fixed coordinate must be strictly between the faces.
    This also covers boxes extending beyond either routing boundary.
    """
    delta = [0] * size
    for lo, hi in boxes:
        corners = []
        for i, coords in enumerate(planes):
            first = bisect_right(coords, lo[i])
            stop = bisect_left(coords, hi[i])
            if i == axis:
                first = max(0, first - 1)
                stop = min(len(coords) - 1, stop)
            if first >= stop:
                break
            ends = [(first * steps[i], 1)]
            if stop < len(coords):
                ends.append((stop * steps[i], -1))
            corners.append(ends)
        else:
            for (x, sx), (y, sy), (z, sz) in product(*corners):
                delta[x + y + z] += sx * sy * sz

    for coords, step in zip(planes, steps):
        block = len(coords) * step
        if block == step:
            continue
        for offset in range(0, size, block):
            for j in range(offset + step, offset + block):
                delta[j] += delta[j - step]
    return bytearray(count > 0 for count in delta)


def route(start: Point, end: Point, bounds: tuple[Point, Point],
          forbidden: list[tuple[Point, Point]], bend_cost: int = 0) -> list[Point] | None:
    """Minimise length + bend_cost per turn, returning terminals and bends.

    Bounds are inclusive. Unreachable or forbidden terminals return None.
    Malformed input or exceeding the prism or compressed grid cap raises
    ValueError, never a misleading "no route".
    """
    start, end = _point(start), _point(end)
    low, high = _box(bounds)
    if type(bend_cost) is not int or bend_cost < 0:
        raise ValueError("bend_cost must be a nonnegative integer")
    if not isinstance(forbidden, (list, tuple)) or len(forbidden) > MAX_PRISMS:
        raise ValueError(f"expected at most {MAX_PRISMS} forbidden prisms")
    boxes = []
    for item in forbidden:
        lo, hi = _box(item)
        if all(a < b and a < upper and b > lower for a, b, lower, upper in zip(lo, hi, low, high)):
            boxes.append((lo, hi))
    for p in (start, end):
        if any(not a <= v <= b for a, v, b in zip(low, p, high)):
            return None
        if any(all(a < v < b for a, v, b in zip(lo, p, hi)) for lo, hi in boxes):
            return None
    if start == end:
        return [start]

    # A bend can slide to a terminal or box plane without increasing length
    # or introducing turns. Never clip the original boxes into new legal faces.
    planes = []
    for i in range(3):
        values = {low[i], high[i], start[i], end[i]}
        values.update(p[i] for box in boxes for p in box if low[i] < p[i] < high[i])
        planes.append(sorted(values))
    size = prod(map(len, planes))
    if size > MAX_GRID_POINTS:
        raise ValueError(f"compressed grid exceeds {MAX_GRID_POINTS} points")
    steps = (len(planes[1]) * len(planes[2]), len(planes[2]), 1)
    blocked = [_edge_mask(i, planes, steps, boxes, size) for i in range(3)]

    def index(point):
        return sum(bisect_left(coords, v) * s for coords, v, s in zip(planes, point, steps))

    def point(node):
        x, rest = divmod(node, steps[0])
        y, z = divmod(rest, steps[1])
        return planes[0][x], planes[1][y], planes[2][z]

    # A* states include the incoming axis. Its sign is immaterial: an
    # immediate reversal only retraces a positive-length edge. The estimate
    # ignores obstacles and turn costs. Integer heap keys break ties stably.
    goal = index(end)
    origin = 3 * size
    best = [None] * (origin + 1)
    best[origin] = 0
    previous = array("i", [-1]) * (origin + 1)
    h = sum(abs(a - b) for a, b in zip(start, end))
    queue = [(h, h, origin)]
    while queue:
        estimate, h, state = heappop(queue)
        cost = estimate - h
        if cost != best[state]:
            continue
        node, incoming = divmod(state, 3) if state != origin else (index(start), -1)
        if node == goal:
            path = [end]
            while previous[state] != origin:
                parent = previous[state]
                if parent % 3 != state % 3:
                    path.append(point(parent // 3))
                state = parent
            path.append(start)
            path.reverse()
            return path

        for axis, (coords, stride) in enumerate(zip(planes, steps)):
            k = (node // stride) % len(coords)
            for direction in (-1, 1):
                j = k + direction
                if j < 0 or j >= len(coords):
                    continue
                neighbour = node + direction * stride
                if blocked[axis][min(node, neighbour)]:
                    continue
                new_cost = cost + abs(coords[j] - coords[k])
                if incoming != -1 and incoming != axis:
                    new_cost += bend_cost
                target = 3 * neighbour + axis
                if best[target] is not None and new_cost >= best[target]:
                    continue
                best[target] = new_cost
                previous[target] = state
                remaining = h + abs(coords[j] - end[axis]) - abs(coords[k] - end[axis])
                heappush(queue, (new_cost + remaining, remaining, target))
    return None


class ViaBudget:
    """Cumulative deterministic limits for a request, separate from plain routes."""

    def __init__(self):
        self.grid_points = 500_000
        self.queued = 125_000
        self.comparisons = 1_000_000

    def check(self):
        if min(self.grid_points, self.queued, self.comparisons) < 0:
            raise ValueError("Waypoint routing work limit exceeded. Split the zone or use fewer waypoints.")


def _crosses_own_run(a, b, corners, separation, budget):
    """Check the next edge against all but the immediately adjoining run."""
    for k in range(len(corners) - 2):
        budget.comparisons -= 1
        if budget.comparisons < 0:
            budget.check()
        c, d = corners[k], corners[k + 1]
        if all(min(a[i], b[i]) < max(c[i], d[i]) + separation[i]
               and min(c[i], d[i]) < max(a[i], b[i]) + separation[i] for i in range(3)):
            return True
    return False


def route_via(stops: list[Point], bounds: Box, forbidden: list[Box], bend_cost: int,
              separation: Point, budget: ViaBudget) -> list[Point] | None:
    """Search through validated, ordered service pins without resetting direction.

    States include the next stop and signed incoming direction. Only the best
    prefix per state is retained. A blocked result is conservative: different
    earlier bends might allow a later pin. The coordinator rechecks every leg.
    """
    if len(forbidden) > MAX_PRISMS:
        raise ValueError(f"expected at most {MAX_PRISMS} forbidden prisms")
    low, high = bounds
    boxes = [(a, b) for a, b in forbidden
             if all(a[i] < high[i] and b[i] > low[i] for i in range(3))]
    planes = []
    for i in range(3):
        values = {low[i], high[i], *(p[i] for p in stops)}
        values.update(p[i] for box in boxes for p in box if low[i] < p[i] < high[i])
        planes.append(sorted(values))
    size = prod(map(len, planes))
    if size > MAX_GRID_POINTS:
        raise ValueError(f"compressed grid exceeds {MAX_GRID_POINTS} points")
    budget.grid_points -= size
    budget.check()
    steps = (len(planes[1]) * len(planes[2]), len(planes[2]), 1)
    blocked = [_edge_mask(i, planes, steps, boxes, size) for i in range(3)]

    # Every pin is a grid node. Crossing a pin even halfway along an edge
    # therefore passes through the order check. A straight pin stays in the
    # output but does not split a physical run for self-clearance checks.
    order = {p: i for i, p in enumerate(stops)}
    # Admissible lower bound through all remaining pins, including turns.
    # Every route contains the required signed axes in some order. Ignoring
    # obstacles and removing extra moves cannot add direction changes.
    suffix = [0] * len(stops)
    turns_left = {}

    def lower_bound(p, target, incoming):
        if target == len(stops):
            return 0, 0
        delta = tuple(b - a for a, b in zip(p, stops[target]))
        axes = tuple(i if v > 0 else -i for i, v in enumerate(delta, 1) if v)
        key = (target, incoming, axes)
        if key not in turns_left:
            turns_left[key] = min(len(axes) - 1 + int(incoming != 0 and incoming != order[0])
                                  + lower_bound(stops[target], target + 1, order[-1])[1]
                                  for order in permutations(axes))
        return sum(map(abs, delta)) + suffix[target], turns_left[key]

    for i in range(len(stops) - 2, -1, -1):
        suffix[i] = suffix[i + 1] + sum(abs(a - b) for a, b in zip(stops[i], stops[i + 1]))
    start = stops[0]
    node = sum(bisect_left(coords, v) * s for coords, v, s in zip(planes, start, steps))
    state = (node, 1, 0)
    best = {state: (0, 0)}
    # Keys prioritise total estimated cost, then fewer turns, then proximity.
    _, minimum = lower_bound(start, 1, 0)
    queue = [(suffix[0] + minimum * bend_cost, minimum, suffix[0], state, 0, 0, start, (start,), (start,))]
    budget.queued -= 1
    budget.check()
    while queue:
        _, _, _, state, cost, turns, p, corners, output = heappop(queue)
        node, target, incoming = state
        if best[state] != (cost, turns):
            continue
        if target == len(stops):
            return [*output, p]
        for axis, (coords, stride) in enumerate(zip(planes, steps)):
            k = (node // stride) % len(coords)
            for sign in (-1, 1):
                j = k + sign
                direction = sign * (axis + 1)
                if incoming == -direction or j < 0 or j >= len(coords):
                    continue
                neighbour = node + sign * stride
                if blocked[axis][min(node, neighbour)]:
                    continue
                q = p[:axis] + (coords[j],) + p[axis + 1:]
                pin = order.get(q)
                if pin is not None and pin != target:
                    continue
                next_target = target + int(pin is not None)
                next_state = (neighbour, next_target, direction)
                turn = incoming != 0 and incoming != direction
                score = cost + abs(coords[j] - coords[k]) + (bend_cost if turn else 0)
                bends = turns + int(turn)
                if next_state in best and best[next_state] <= (score, bends):
                    continue
                runs = (*corners, p) if turn else corners
                if _crosses_own_run(p, q, runs, separation, budget):
                    continue
                budget.queued -= 1
                budget.check()
                best[next_state] = (score, bends)
                points = (*output, p) if turn or (incoming and p in order) else output
                h, extra = lower_bound(q, next_target, direction)
                heappush(queue, (score + h + extra * bend_cost, bends + extra, h, next_state,
                                 score, bends, q, runs, points))
    return None
