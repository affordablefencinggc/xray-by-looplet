"""Tests of the service router against an independent, uncompressed unit lattice."""
import heapq
import itertools
import random
import unittest

from xray.service_router import MAX_PRISMS, route


def clear(a, b, boxes):
    for low, high in boxes:
        if all(low[i] < high[i] and max(a[i], b[i]) > low[i] and min(a[i], b[i]) < high[i]
               for i in range(3)):
            return False
    return True


def reference(start, end, bounds, boxes, penalty):
    """Unit-step Dijkstra retaining signed direction, suitable only for tiny bounds."""
    if not clear(start, start, boxes):
        return None
    queue = [(0, start, (0, 0, 0))]
    done = set()
    while queue:
        cost, p, previous = heapq.heappop(queue)
        if p == end:
            return cost
        if (p, previous) in done:
            continue
        done.add((p, previous))
        for axis, step in itertools.product(range(3), (-1, 1)):
            direction = tuple(step if i == axis else 0 for i in range(3))
            q = tuple(p[i] + direction[i] for i in range(3))
            if bounds[0][axis] <= q[axis] <= bounds[1][axis] and clear(p, q, boxes):
                bend = penalty if p != start and previous != direction else 0
                heapq.heappush(queue, (cost + 1 + bend, q, direction))
    return None


class ServiceRouterTests(unittest.TestCase):
    bounds = ((0, 0, 0), (10, 10, 10))

    def cost(self, path, start, end, bounds, boxes, penalty):
        if path is None:
            return None
        self.assertEqual((path[0], path[-1]), (start, end))
        for p in path:
            self.assertTrue(all(lo <= n <= hi for lo, n, hi in zip(bounds[0], p, bounds[1])))
        length, last_axis = 0, None
        for a, b in zip(path, path[1:]):
            axes = [i for i in range(3) if a[i] != b[i]]
            self.assertEqual(len(axes), 1)
            self.assertNotEqual(last_axis, axes[0], "collinear node left in route")
            last_axis = axes[0]
            self.assertTrue(clear(a, b, boxes))
            length += abs(a[last_axis] - b[last_axis])
        return length + max(0, len(path) - 2) * penalty

    def test_multiaxis_and_collinear_simplification(self):
        start, end = (9, 2, 8), (1, 7, 2)
        path = route(start, end, self.bounds, [], 9)
        self.assertEqual(self.cost(path, start, end, self.bounds, [], 9), 37)
        boxes = [((x, 5, 5), (x + 1, 7, 6)) for x in range(1, 9)]
        self.assertEqual(route((0, 0, 0), (10, 0, 0), self.bounds, boxes), [(0, 0, 0), (10, 0, 0)])

    def test_blocked_segment_even_when_both_terminals_are_on_faces(self):
        wall = [((4, -1, -1), (5, 11, 11))]
        self.assertIsNone(route((4, 3, 3), (5, 3, 3), self.bounds, wall))
        self.assertEqual(route((4, 2, 3), (4, 9, 3), self.bounds, wall), [(4, 2, 3), (4, 9, 3)])
        box = [((4, -1, -1), (5, 11, 6))]
        a, b = (1, 4, 3), (9, 4, 3)
        self.assertEqual(self.cost(route(a, b, self.bounds, box, 2), a, b, self.bounds, box, 2), 18)

    def test_penalty_changes_route_and_ties_do_not_depend_on_obstacle_order(self):
        bounds = ((0, -1, 0), (10, 7, 0))
        a, b = (0, 3, 0), (10, 3, 0)
        boxes = [((1, 2, -1), (3, 7, 1)), ((7, -1, -1), (9, 4, 1))]
        for penalty, expected in [(0, 14), (1, 18), (3, 24)]:
            path = route(a, b, bounds, boxes, penalty)
            self.assertEqual(self.cost(path, a, b, bounds, boxes, penalty), expected)
            self.assertEqual(route(a, b, bounds, boxes[::-1], penalty), path)
            self.assertEqual(route(a, b, bounds, boxes + boxes, penalty), path)

    def test_terminals_invalid_inputs_and_caps(self):
        p = (2, 2, 2)
        self.assertEqual(route(p, p, self.bounds, []), [p])
        self.assertIsNone(route(p, p, self.bounds, [self.bounds]))
        self.assertIsNone(route(p, (11, 3, 1), self.bounds, []))
        for invalid in (-1, True, 1.5):
            with self.assertRaises(ValueError):
                route(p, p, self.bounds, [], invalid)
        with self.assertRaises(ValueError):
            route((1, 0.5, 3), p, self.bounds, [])
        with self.assertRaises(ValueError):
            route(p, p, self.bounds[::-1], [])
        with self.assertRaises(ValueError):
            route(p, p, self.bounds, [self.bounds[::-1]])
        with self.assertRaisesRegex(ValueError, "prisms"):
            route(p, p, self.bounds, [self.bounds] * (MAX_PRISMS + 1))
        with self.assertRaisesRegex(ValueError, "grid"):
            route((0, 0, 0), (99, 99, 99), ((0, 0, 0), (99, 99, 99)),
                  [((i, i, i), (i + 1, i + 1, i + 1)) for i in range(1, 60)])

    def test_small_lattice_optimum(self):
        rng = random.Random(517)
        bounds = ((0, 0, 0), (3, 3, 3))
        for _ in range(60):
            a, b = (tuple(rng.randrange(4) for _ in range(3)) for _ in range(2))
            boxes = []
            for _ in range(rng.randrange(5)):
                extents = [sorted(rng.sample(range(-1, 5), 2)) for _ in range(3)]
                boxes.append(tuple(zip(*extents)))
            penalty = rng.choice([0, 1, 4, 20])
            with self.subTest(start=a, end=b, boxes=boxes, penalty=penalty):
                path = route(a, b, bounds, boxes, penalty)
                self.assertEqual(self.cost(path, a, b, bounds, boxes, penalty),
                                 reference(a, b, bounds, boxes, penalty))
