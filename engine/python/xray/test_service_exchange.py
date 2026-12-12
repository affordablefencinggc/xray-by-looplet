"""Independent readers for the small exported DXF and GLB subsets."""
from copy import deepcopy
import itertools
import json
import struct
import unittest

from xray.service_exchange import export_dxf, export_glb


ITEMS = [
    dict(id="pipe1", trade="plumbing", points=[[0, 0, 0], [1000.5, 0, 0], [1000.5, 0, 500]], size=[80, 60, 40]),
    dict(id="beam-1", trade="obstacle", box=[[100, 200, 300], [400, 500, 600]]),
]


def lines(blob):
    tokens = iter(blob.decode("ascii").splitlines())
    records = []
    active = None
    for code, value in zip(tokens, tokens):
        if code == "0":
            active = {} if value == "LINE" else None
            if active is not None:
                records.append(active)
        elif active is not None:
            active[int(code)] = value
    return [(r[8], tuple(float(r[i]) for i in (10, 20, 30)),
             tuple(float(r[i]) for i in (11, 21, 31))) for r in records]


class ServiceExchangeTests(unittest.TestCase):
    def test_editable_centrelines_and_obstacle_edges(self):
        original = deepcopy(ITEMS)
        data = export_dxf(ITEMS)
        self.assertEqual(data, export_dxf(original))
        self.assertEqual(ITEMS, original)
        self.assertIn(b"AC1009", data)
        self.assertIn(b"units: mm", data)
        self.assertTrue(data.endswith(b"0\r\nEOF\r\n"))
        records = lines(data)
        self.assertEqual(records[:2], [
            ("PLUMBING_pipe1", (0, 0, 0), (1000.5, 0, 0)),
            ("PLUMBING_pipe1", (1000.5, 0, 0), (1000.5, 0, 500)),
        ])
        corners = itertools.product((100, 400), (200, 500), (300, 600))
        edges = {("OBSTACLE_beam-1", a, b) for a, b in itertools.combinations(corners, 2)
                 if sum(x != y for x, y in zip(a, b)) == 1}
        self.assertEqual(len(records), 14)
        self.assertEqual(set(records[2:]), edges)

    def test_glb_readback_in_metres(self):
        raw = export_glb(ITEMS)
        self.assertEqual(raw, export_glb(deepcopy(ITEMS)))
        magic, version, size, length, tag = struct.unpack_from("<4sIII4s", raw)
        self.assertEqual((magic, version, size, tag), (b"glTF", 2, len(raw), b"JSON"))
        doc = json.loads(raw[20:20+length])
        binary = raw[28+length:]
        self.assertEqual(struct.unpack_from("<I4s", raw, 20+length), (len(binary), b"BIN\0"))
        self.assertEqual(len(binary), doc["buffers"][0]["byteLength"])
        self.assertEqual(doc["scenes"][0]["nodes"], [0, 1, 2])
        self.assertEqual([n["extras"]["id"] for n in doc["nodes"]], ["pipe1", "pipe1", "beam-1"])
        expected = [
            [(-40, 1040.5), (-20, 20), (-30, 30)],
            [(960.5, 1040.5), (-20, 520), (-30, 30)],
            [(100, 400), (300, 600), (-500, -200)],
        ]
        for node, ranges in zip(doc["nodes"], expected):
            primitive = doc["meshes"][node["mesh"]]["primitives"][0]
            def unpack(index, fmt):
                acc = doc["accessors"][index]
                view = doc["bufferViews"][acc["bufferView"]]
                offset = view["byteOffset"]
                rows = list(struct.iter_unpack(fmt, binary[offset:offset+view["byteLength"]]))
                self.assertEqual(len(rows), acc["count"])
                return rows
            positions = unpack(primitive["attributes"]["POSITION"], "<3f")
            indices = unpack(primitive["indices"], "<H")
            self.assertEqual(len(indices), 36)
            for i, (a, b) in enumerate(ranges):
                values = [(positions[j][i]*node["scale"][i]+node["translation"][i])*1000 for (j,) in indices]
                self.assertAlmostEqual(min(values), a)
                self.assertAlmostEqual(max(values), b)

    def test_all_trades_and_safe_layer_ids(self):
        routes = [dict(ITEMS[0], id=t + "ø\r\n0\r\nEOF" + "a"*44, trade=t)
                  for t in ("fire", "hvac", "electrical", "plumbing")]
        data = export_dxf(routes)
        self.assertEqual(data.count(b"\r\nEOF\r\n"), 1)
        self.assertEqual(len(lines(data)), 8)
        for layer, _, _ in lines(data):
            self.assertRegex(layer, r"^[A-Za-z0-9_-]{1,31}$")
        export_glb(routes)

    def test_invalid_geometry(self):
        for bad in [dict(points=[[0, 0, 0], [1, 2, 0]]), dict(points=[[0, 0, 0]]*2),
                    dict(size=[1, 0, 1]), dict(size=[1, True, 2]), dict(size=[1, float("inf"), 1]),
                    dict(trade="other"), dict(id=""), dict(points=[[0, 0, 0], [float("nan"), 0, 0]])]:
            for fn in (export_glb, export_dxf):
                with self.assertRaises(ValueError):
                    fn([{**ITEMS[0], **bad}])
        for fn in (export_glb, export_dxf):
            with self.assertRaises(ValueError):
                fn([ITEMS[0], ITEMS[0]])
            with self.assertRaises(ValueError):
                fn([dict(ITEMS[1], box=[[1, 1, 1], [0, 0, 0]])])
