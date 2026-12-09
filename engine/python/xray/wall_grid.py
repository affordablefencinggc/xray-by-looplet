"""Deterministic two-face stud layout used by the inferred wall-frame view."""
from __future__ import annotations

import math


def staggered_stud_rows(length_m: float, centre_m: float, stud_width_m: float) -> list[tuple[str, list[float]]]:
    """Return near/far face positions, each at most one configured centre apart.

    The near row starts on the centre grid. The far row is offset by half a
    centre and both rows receive end studs, so each face is independently
    supported at the wall ends. The wall-frame viewer supplies the wider plate
    depth needed to place these faces without overlap.
    """
    length, centre, width = float(length_m), float(centre_m), float(stud_width_m)
    low, high = width / 2, length - width / 2

    def clamp(value: float) -> float:
        return min(max(value, low), high) if high > low else length / 2

    bays = math.ceil(length / centre - 1e-9)
    near = [clamp(min(index * centre, length)) for index in range(bays + 1)]
    for index in range(bays - 1, 0, -1):
        near[index] = min(near[index], near[index + 1] - width)

    far = [clamp(0.0)]
    at = centre / 2
    while at < length - 1e-9:
        far.append(clamp(at))
        at += centre
    far.append(clamp(length))

    def unique(values: list[float]) -> list[float]:
        result: list[float] = []
        for value in sorted(values):
            if not result or abs(value - result[-1]) > 1e-9:
                result.append(value)
        return result

    return [("near", unique(near)), ("far", unique(far))]


def single_stud_row(length_m: float, centre_m: float, stud_width_m: float) -> list[tuple[str, list[float]]]:
    """Return one centred stud row across a single plate (e.g. standard 90x45 or 70x35 frame)."""
    length, centre, width = float(length_m), float(centre_m), float(stud_width_m)
    low, high = width / 2, length - width / 2

    def clamp(value: float) -> float:
        return min(max(value, low), high) if high > low else length / 2

    bays = math.ceil(length / centre - 1e-9)
    row = [clamp(min(index * centre, length)) for index in range(bays + 1)]
    for index in range(bays - 1, 0, -1):
        row[index] = min(row[index], row[index + 1] - width)

    result: list[float] = []
    for value in sorted(row):
        if not result or abs(value - result[-1]) > 1e-9:
            result.append(value)
    return [("both", result)]
