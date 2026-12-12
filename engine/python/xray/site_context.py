"""Deterministic display boxes for explicit site features. Drawing XYZ in mm, Z up.

Board spacing, paving joints and parapet trims are illustrative details inside the
supplied envelopes. They are not additional site features or measured quantities.
"""
import json
import math
import sys

from .services import decode

MAX_BODY = 256 * 1024
MAX_OUTPUT = 4 * 1024 * 1024
MAX_BOXES = 8192
MAX_FEATURES = 256
_FIELDS = {"kind", "x1", "y1", "x2", "y2", "width", "height"}


class DetailLimit(ValueError):
    """No partial geometry is returned if the scene is too detailed."""


def _number(n, minimum=-10_000_000, maximum=10_000_000):
    if type(n) not in (int, float) or not minimum <= n <= maximum:
        raise ValueError("Expected a finite millimetre value in range.")
    return n


def _box(kind, x, y, bottom, length, width, height, angle=0):
    return dict(kind=kind, x=x, y=y, z=bottom+height/2, length=length,
                width=width, height=height, angle=angle)


def _parts(item, remaining):
    if not isinstance(item, dict) or item.keys() != _FIELDS:
        raise ValueError("Invalid site feature fields.")
    kind = item["kind"]
    if kind not in ("building", "fence", "path"):
        raise ValueError("Unknown site feature.")
    x1, y1, x2, y2 = (_number(item[key]) for key in ("x1", "y1", "x2", "y2"))
    width = _number(item["width"], 0 if kind == "building" else .001, 1_000_000)
    height = _number(item["height"], .001, 1_000_000)
    dx, dy = x2-x1, y2-y1
    if kind == "building":
        a, b = abs(dx), abs(dy)
        if min(a, b) < 1:
            raise ValueError("Use two opposite building corners.")
        if remaining < 6:
            raise DetailLimit
        x, y = (x1+x2)/2, (y1+y2)/2
        band = min(180, height*.05)
        rim = min(140, a*.08, b*.08)
        yield _box("wall", x, y, 0, a, b, height-band)
        yield _box("cap", x, y, height-band, a, b, band/2)
        for side in (-1, 1):
            yield _box("cap", x, y+side*(b-rim)/2, height-band/2, a, rim, band/2)
            yield _box("cap", x+side*(a-rim)/2, y, height-band/2, rim, b-2*rim, band/2)
        return

    length = math.hypot(dx, dy)
    if length < 1:
        raise ValueError("Separate site endpoints by at least one millimetre.")
    angle = math.atan2(dy, dx)

    def strip(part, centre, span, depth, bottom, h):
        t = centre/length
        return _box(part, x1+t*dx, y1+t*dy, bottom, span, depth, h, angle)

    if kind == "path":
        # A continuous base remains visible through the narrow recessed joints.
        pieces = math.ceil(length/1500)
        if pieces + int(pieces > 1) > remaining:
            raise DetailLimit
        if pieces == 1:
            yield strip("paving", length/2, length, width, 0, height)
            return
        face = min(8, height*.19)
        yield strip("paving", length/2, length, width, 0, height-face)
        for i in range(pieces):
            start = length*i/pieces + (2 if i else 0)
            end = length*(i+1)/pieces - (2 if i+1 < pieces else 0)
            yield strip("paving", (start+end)/2, end-start, width, height-face, face)
        return

    # End posts are inset by half a post. The full span runs exactly between
    # the supplied endpoints, including short fence returns and diagonal runs.
    bays = math.ceil(length/2400)
    post = min(width, 145, length/bays*.2)
    pitch = (length-post)/bays
    infill = pitch-post
    count = math.ceil(infill/155)
    if bays*(count+3)+1 > remaining:
        raise DetailLimit
    bevel = min(5, infill/count*.08)
    rail = min(85, height*.065)
    foot, head = min(45, height*.04), min(32, height*.035)
    for i in range(bays+1):
        origin = post/2+i*pitch
        yield strip("post", origin, post, width, 0, height)
        if i == bays:
            break
        for bottom in (foot, height-head-rail):
            yield strip("rail", origin+pitch/2, infill, width*.85, bottom, rail)
        for j in range(count):
            centre = origin+post/2+infill*(j+.5)/count
            yield strip("panel", centre, infill/count-bevel, width*.39,
                        foot+rail, height-foot-head-2*rail)


def generate(data):
    if not isinstance(data, dict) or set(data) != {"features"}:
        raise ValueError("Expected site features only.")
    features = data["features"]
    if not isinstance(features, list) or len(features) > MAX_FEATURES:
        raise ValueError("Use at most 256 features.")
    boxes = []
    for feature in features:
        boxes.extend(_parts(feature, MAX_BOXES-len(boxes)))
    return {"boxes": boxes}


def respond(raw):
    try:
        if len(raw) > MAX_BODY:
            raise ValueError
        result = json.dumps(generate(decode(raw)), allow_nan=False, separators=(",", ":")).encode()
        if len(result) > MAX_OUTPUT:
            raise DetailLimit
        return result
    except DetailLimit:
        return b'{"error":"detail-limit"}'
    except (ValueError, OverflowError, RecursionError):
        return b'{"error":"invalid"}'


if __name__ == "__main__":
    sys.stdout.buffer.write(respond(sys.stdin.buffer.read(MAX_BODY+1)))
