"""Independent DEEP reader for a BCF 2.1 archive, Python standard library only (zipfile, xml.etree, hashlib): nothing of the app's own code.

Prints one JSON line: the version, every archive entry with its size and SHA-256, and per topic folder the markup fields (header file, topic attributes and
child elements, comments, viewpoint references) and per viewpoint file the camera (kind, point, direction, up, scale or field of view), the selected components
(IfcGuid, OriginatingSystem, AuthoringToolId), visibility, coloring, lines and clipping planes. A field that is absent is null, never invented.
    python -I read_bcf_deep.py <archive.bcf>
"""
from __future__ import annotations

import hashlib
import json
import sys
import zipfile
from xml.etree import ElementTree as ET


def text(node, path):
    found = node.find(path) if node is not None else None
    return None if found is None else (found.text or "")


def vec(node, name):
    child = node.find(name) if node is not None else None
    if child is None:
        return None
    return {axis: float(child.findtext(axis)) for axis in ("X", "Y", "Z") if child.find(axis) is not None}


def read_viewpoint(raw: bytes) -> dict:
    root = ET.fromstring(raw)
    out = {"guid": root.get("Guid"), "camera": None, "selection": [], "visibilityDefault": None, "exceptions": 0, "coloring": 0, "lines": 0, "clippingPlanes": 0}
    for kind in ("PerspectiveCamera", "OrthogonalCamera"):
        cam = root.find(kind)
        if cam is not None:
            out["camera"] = {"kind": kind, "point": vec(cam, "CameraViewPoint"), "direction": vec(cam, "CameraDirection"), "up": vec(cam, "CameraUpVector"),
                             "viewToWorldScale": (float(cam.findtext("ViewToWorldScale")) if cam.find("ViewToWorldScale") is not None else None),
                             "fieldOfView": (float(cam.findtext("FieldOfView")) if cam.find("FieldOfView") is not None else None)}
    components = root.find("Components")
    if components is not None:
        for c in components.findall("Selection/Component"):
            out["selection"].append({"ifcGuid": c.get("IfcGuid"), "originatingSystem": text(c, "OriginatingSystem"), "authoringToolId": text(c, "AuthoringToolId")})
        vis = components.find("Visibility")
        if vis is not None:
            out["visibilityDefault"] = vis.get("DefaultVisibility")
            out["exceptions"] = len(vis.findall("Exceptions/Component"))
        out["coloring"] = len(components.findall("Coloring/Color"))
    out["lines"] = len(root.findall("Lines/Line"))
    out["clippingPlanes"] = len(root.findall("ClippingPlanes/ClippingPlane"))
    return out


def read_markup(raw: bytes) -> dict:
    root = ET.fromstring(raw)
    topic = root.find("Topic")
    header = [{"ifcProject": f.get("IfcProject"), "ifcSpatialStructureElement": f.get("IfcSpatialStructureElement"), "isExternal": f.get("isExternal"), "filename": text(f, "Filename"), "date": text(f, "Date"), "reference": text(f, "Reference")} for f in root.findall("Header/File")]
    fields = {}
    for name in ("ReferenceLink", "Title", "Priority", "Index", "CreationDate", "CreationAuthor", "ModifiedDate", "ModifiedAuthor", "DueDate", "AssignedTo", "Stage", "Description"):
        fields[name] = text(topic, name)
    fields["Labels"] = [(l.text or "") for l in topic.findall("Labels")] if topic is not None else []
    comments = [{"guid": c.get("Guid"), "date": text(c, "Date"), "author": text(c, "Author"), "comment": text(c, "Comment"), "viewpointGuid": (c.find("Viewpoint").get("Guid") if c.find("Viewpoint") is not None else None), "modifiedDate": text(c, "ModifiedDate"), "modifiedAuthor": text(c, "ModifiedAuthor")} for c in root.findall("Comment")]
    views = [{"guid": v.get("Guid"), "viewpoint": text(v, "Viewpoint"), "snapshot": text(v, "Snapshot"), "index": text(v, "Index")} for v in root.findall("Viewpoints")]
    return {"header": header, "topic": {"guid": topic.get("Guid") if topic is not None else None, "type": topic.get("TopicType") if topic is not None else None, "status": topic.get("TopicStatus") if topic is not None else None, **fields}, "comments": comments, "viewpoints": views}


def main(path: str) -> dict:
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        entries = [{"name": n, "size": archive.getinfo(n).file_size, "sha256": (hashlib.sha256(archive.read(n)).hexdigest() if not n.endswith("/") else None)} for n in names]
        version_node = ET.fromstring(archive.read("bcf.version")) if "bcf.version" in names else None
        topics = {}
        for n in names:
            if n.endswith("/markup.bcf"):
                folder = n[: -len("/markup.bcf")]
                markup = read_markup(archive.read(n))
                viewpoint_files = {}
                for v in markup["viewpoints"]:
                    if v["viewpoint"] and f"{folder}/{v['viewpoint']}" in names:
                        viewpoint_files[v["viewpoint"]] = read_viewpoint(archive.read(f"{folder}/{v['viewpoint']}"))
                topics[folder] = {"markup": markup, "viewpointFiles": viewpoint_files}
        return {"reader": "python " + sys.version.split()[0] + " zipfile+ElementTree (deep stdlib reader)", "versionId": version_node.get("VersionId") if version_node is not None else None, "entries": entries, "topics": topics}


if __name__ == "__main__":
    print(json.dumps(main(sys.argv[1])))
