from pathlib import Path
import sys
import xml.etree.ElementTree as ET

ns = {"l": "http://www.landxml.org/schema/LandXML-1.2"}
expected_points = [
    [100.0, 200.0, 3.0],
    [100.0, 210.0, 4.0],
    [110.0, 200.0, 5.0],
]
expected_faces = [[1, 2, 3], [1, 3, 2]]
reports = []

for filename in sys.argv[1:]:
    root = ET.parse(filename).getroot()
    assert root.tag == f"{{{ns['l']}}}LandXML"
    assert root.attrib["version"] == "1.2"
    units = root.find("l:Units/l:Metric", ns)
    assert units is not None and units.attrib["linearUnit"] == "meter"

    alignment = root.find("l:Alignments/l:Alignment", ns)
    assert alignment is not None and alignment.attrib["name"] == "Centerline"
    assert float(alignment.attrib["staStart"]) == 100.0
    assert float(alignment.attrib["length"]) == 1.5
    line = alignment.find("l:CoordGeom/l:Line", ns)
    assert line is not None
    start = [float(value) for value in line.findtext("l:Start", namespaces=ns).split()]
    end = [float(value) for value in line.findtext("l:End", namespaces=ns).split()]
    assert start == [100.0, 200.0]
    assert end == [100.0, 201.5]
    assert float(line.attrib["length"]) == 1.5
    assert abs((end[1] - start[1]) - 1.5) < 1e-12
    assert abs(end[0] - start[0]) < 1e-12

    surface = root.find("l:Surfaces/l:Surface", ns)
    assert surface is not None and surface.attrib["name"] == "Existing ground"
    points = surface.findall("l:Definition/l:Pnts/l:P", ns)
    actual_points = [[float(value) for value in point.text.split()] for point in points]
    assert actual_points == expected_points, actual_points
    faces = surface.findall("l:Definition/l:Faces/l:F", ns)
    actual_faces = [[int(value) for value in face.text.split()] for face in faces]
    assert actual_faces == expected_faces, actual_faces
    assert not alignment.findall("l:Profiles", ns), "unsupported vertical profile should be reported and omitted"
    reports.append({
        "file": str(Path(filename)),
        "xml": "well-formed LandXML 1.2",
        "alignment": {"stationStartMetres": 100.0, "lengthMetres": 1.5, "startNE": start, "endNE": end},
        "surfacePointsNEZMetres": actual_points,
        "faces": actual_faces,
        "profile": "omitted as reported in the UI",
    })

assert len(reports) == 3
assert len({Path(filename).read_bytes() for filename in sys.argv[1:]}) == 1, "viewport exports differ"
print(reports)
