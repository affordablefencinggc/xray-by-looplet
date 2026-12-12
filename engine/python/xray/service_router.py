"""Deterministic axis-aligned service centreline routing in integer millimetres.

The caller supplies already expanded exclusion boxes. Their faces are legal.
No scene, project, unit conversion or material assumptions live in this module.
"""
from array import array
from bisect import bisect_left, bisect_right
from heapq import heappop, heappush
from itertools import product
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
