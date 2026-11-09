"""Independent DEEP reader for a LandXML file, Python standard library only (xml.etree.ElementTree): nothing of the app's own code.

Prints one JSON line: root element and version, the units declaration, every alignment (name, staStart, length, each Line with start, end, dir, length; any other segment type is listed by name), every surface (name, surfType, points by id with N E Z, faces as the ids they list).
Coordinates are returned exactly as written, as floats: LandXML order is Northing then Easting.
    python -I read_landxml_deep.py <file.landxml>
"""
from __future__ import annotations

import json
import sys
from xml.etree import ElementTree as ET


def local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def floats(text: str | None) -> list[float]:
    return [float(v) for v in (text or "").split()]


def main(path: str) -> dict:
    root = ET.parse(path).getroot()
    ns = root.tag[1:].split("}")[0] if root.tag.startswith("{") else None
    units = None
    for el in root:
        if local(el.tag) == "Units":
            for u in el:
                units = {"system": local(u.tag), **{k: v for k, v in u.attrib.items()}}
    alignments, surfaces = [], []
    for el in root:
        if local(el.tag) == "Alignments":
            for al in el:
                segs = []
                geom = next((g for g in al if local(g.tag) == "CoordGeom"), None)
                for s in (geom if geom is not None else []):
                    if local(s.tag) == "Line":
                        start = next(floats(c.text) for c in s if local(c.tag) == "Start")
                        end = next(floats(c.text) for c in s if local(c.tag) == "End")
                        segs.append({"type": "Line", "startNE": start, "endNE": end, "dir": s.get("dir"), "length": s.get("length")})
                    else:
                        segs.append({"type": local(s.tag)})
                alignments.append({"name": al.get("name"), "staStart": al.get("staStart"), "length": al.get("length"), "segments": segs})
        if local(el.tag) == "Surfaces":
            for sf in el:
                for d in sf:
                    if local(d.tag) != "Definition":
                        continue
                    pts, faces = {}, []
                    for part in d:
                        if local(part.tag) == "Pnts":
                            for p in part:
                                pts[p.get("id")] = floats(p.text)
                        if local(part.tag) == "Faces":
                            for f in part:
                                faces.append((f.text or "").split())
                    surfaces.append({"name": sf.get("name"), "surfType": d.get("surfType"), "pointsById": pts, "faces": faces})
    return {"reader": "python " + sys.version.split()[0] + " xml.etree (deep stdlib reader)", "root": local(root.tag), "namespace": ns, "version": root.get("version"), "units": units, "alignments": alignments, "surfaces": surfaces}


if __name__ == "__main__":
    print(json.dumps(main(sys.argv[1])))
