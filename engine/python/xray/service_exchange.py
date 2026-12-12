"""Deterministic service exchange. Input is XYZ millimetres, Z up.

DXF lines are editable centrelines or obstacle edges. GLB cuboids are conservative
coordination envelopes, with no fittings, system sizing or engineering assessment.
"""
import hashlib
import itertools
import json
import math
import re
import struct


# ACI layer colour and linear RGB for each glTF material.
_TRADES = {
    "hvac": (5, [.05, .32, .84]),
    "plumbing": (3, [.04, .60, .35]),
    "electrical": (2, [.97, .58, .04]),
    "fire": (1, [.88, .07, .04]),
    "obstacle": (8, [.33, .38, .44]),
}


def _vector(value):
    if not isinstance(value, (list, tuple)) or len(value) != 3 or any(
        type(x) not in (int, float) or abs(x) > 1e38 or not math.isfinite(x) for x in value
    ):
        raise ValueError("Expected three finite numeric coordinates in mm.")
    return tuple(float(x) for x in value)


def _layer(trade, label):
    # R12 layer names are case insensitive and limited to 31 ASCII characters.
    safe = re.sub("[^A-Za-z0-9_-]+", "_", label)
    prefix = trade.upper() + "_"
    if safe != label or len(prefix + safe) > 31:
        digest = hashlib.sha256(label.encode("utf-8")).hexdigest()[:10]
        safe = safe[:20-len(prefix)] + "_" + digest
    return prefix + safe


def _items(items):
    if not isinstance(items, list) or not items:
        raise ValueError("Supply at least one route or obstacle.")
    seen = set()
    layers = set()
    for item in items:
        if not isinstance(item, dict):
            raise ValueError("Expected a route or obstacle object.")
        label, trade = item.get("id"), item.get("trade")
        if not isinstance(label, str) or not label.strip() or label in seen:
            raise ValueError("Each item needs a unique non-empty string id.")
        if not isinstance(trade, str) or trade not in _TRADES:
            raise ValueError("Unknown service trade.")
        layer = _layer(trade, label)
        if layer.upper() in layers:
            raise ValueError("Two item ids resolve to the same CAD layer.")
        seen.add(label)
        layers.add(layer.upper())
        if trade == "obstacle":
            box = item.get("box")
            if not isinstance(box, (list, tuple)) or len(box) != 2 or "points" in item:
                raise ValueError("An obstacle requires a min/max box.")
            lo, hi = map(_vector, box)
            if any(a >= b for a, b in zip(lo, hi)):
                raise ValueError("Obstacle extents must be positive.")
            edges = []
            for axis in range(3):
                for bits in itertools.product((0, 1), repeat=2):
                    start = list(lo)
                    for i, bit in zip([j for j in range(3) if j != axis], bits):
                        start[i] = (lo, hi)[bit][i]
                    end = start.copy()
                    end[axis] = hi[axis]
                    edges.append((start, end))
            yield label, trade, layer, edges, [(lo, hi)]
            continue
        points = item.get("points")
        if not isinstance(points, (list, tuple)) or len(points) < 2 or "box" in item:
            raise ValueError("A route needs at least two points.")
        size = _vector(item.get("size"))
        if min(size) <= 0:
            raise ValueError("Service envelope dimensions must be positive.")
        edges = list(itertools.pairwise(map(_vector, points)))
        boxes = []
        for a, b in edges:
            if sum(x != y for x, y in zip(a, b)) != 1:
                raise ValueError("Each leg must run along exactly one axis.")
            lo = [min(x, y) - d / 2 for x, y, d in zip(a, b, size)]
            hi = [max(x, y) + d / 2 for x, y, d in zip(a, b, size)]
            if any(x >= y for x, y in zip(lo, hi)):
                raise ValueError("Envelope below numeric precision.")
            boxes.append((lo, hi))
        yield label, trade, layer, edges, boxes


def export_dxf(items: list[dict]) -> bytes:
    """ASCII R12, one named layer per item. Import at 1 drawing unit = 1 mm."""
    rows = list(_items(items))
    lines = []

    def emit(*pairs):
        lines.extend(str(v) for v in pairs)

    emit(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009",
         999, "Service geometry | units: mm | 1 drawing unit = 1 mm",
         9, "$LUNITS", 70, 2, 9, "$INSUNITS", 70, 4, 0, "ENDSEC")
    emit(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LTYPE", 70, 1,
         0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, 0.0, 0, "ENDTAB")
    emit(0, "TABLE", 2, "LAYER", 70, len(rows)+1)
    for layer, colour in [("0", 7)] + [(r[2], _TRADES[r[1]][0]) for r in rows]:
        emit(0, "LAYER", 2, layer, 70, 0, 62, colour, 6, "CONTINUOUS")
    emit(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "BLOCKS", 0, "ENDSEC",
         0, "SECTION", 2, "ENTITIES")
    for _, _, layer, edges, _ in rows:
        for a, b in edges:
            emit(0, "LINE", 8, layer, 10, a[0], 20, a[1], 30, a[2], 11, b[0], 21, b[1], 31, b[2])
    emit(0, "ENDSEC", 0, "EOF")
    return ("\r\n".join(lines) + "\r\n").encode("ascii")


def _unit_cube():
    positions, normals, indices = [], [], []
    for axis in range(3):
        for sign in (-1, 1):
            first, second = (axis+sign) % 3, (axis-sign) % 3
            base = len(positions)
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                point = [0.0]*3
                point[axis], point[first], point[second] = sign/2, u/2, v/2
                positions.append(point)
                normals.append([sign if i == axis else 0 for i in range(3)])
            indices.extend(base+i for i in (0, 1, 2, 0, 2, 3))
    return (b"".join(struct.pack("<3f", *p) for p in positions + normals)
            + struct.pack("<36H", *indices))


def export_glb(items: list[dict]) -> bytes:
    """glTF 2.0. Each conservative box instances a unit cube in metres, Y up."""
    binary = _unit_cube()
    nodes, meshes, materials, trade_mesh = [], [], [], {}
    for label, trade, layer, _, boxes in _items(items):
        if trade not in trade_mesh:
            trade_mesh[trade] = len(meshes)
            materials.append(dict(name=trade, pbrMetallicRoughness=dict(
                baseColorFactor=[*_TRADES[trade][1], 1], metallicFactor=0, roughnessFactor=.7)))
            meshes.append(dict(name=trade, primitives=[dict(attributes=dict(POSITION=0, NORMAL=1),
                                                            indices=2, material=trade_mesh[trade])]))
        for number, (lo, hi) in enumerate(boxes, 1):
            x, y, z = [(a+b)/2000 for a, b in zip(lo, hi)]
            dx, dy, dz = [(b-a)/1000 for a, b in zip(lo, hi)]
            if min(dx, dy, dz) < 1.17549435e-38:
                raise ValueError("Envelope below glTF precision.")
            nodes.append(dict(name=f"{layer}_{number}", mesh=trade_mesh[trade],
                              translation=[x, z, -y], scale=[dx, dz, dy],
                              extras=dict(id=label, trade=trade, segment=number, boundsMm=[lo, hi])))
    doc = dict(asset={"version": "2.0", "generator": "X-Ray service envelopes"}, scene=0,
               scenes=[dict(name="Coordination envelopes only", nodes=list(range(len(nodes))),
                            extras=dict(units="metres", sourceAxes="XYZ mm to X,Z,-Y metres"))],
               nodes=nodes, meshes=meshes, materials=materials, buffers=[dict(byteLength=len(binary))],
               bufferViews=[dict(buffer=0, byteOffset=o, byteLength=n, target=t)
                            for o, n, t in [(0, 288, 34962), (288, 288, 34962), (576, 72, 34963)]],
               accessors=[dict(bufferView=0, componentType=5126, count=24, type="VEC3", min=[-.5]*3, max=[.5]*3),
                          dict(bufferView=1, componentType=5126, count=24, type="VEC3"),
                          dict(bufferView=2, componentType=5123, count=36, type="SCALAR")])
    header = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode("ascii")
    header += b" " * (-len(header) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28+len(header)+len(binary), len(header), b"JSON")
            + header + struct.pack("<I4s", len(binary), b"BIN\0") + binary)
