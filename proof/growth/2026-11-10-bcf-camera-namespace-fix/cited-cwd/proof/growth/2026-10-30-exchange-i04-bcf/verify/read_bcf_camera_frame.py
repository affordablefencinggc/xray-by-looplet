"""Independent stdlib audit of the BCF archives emitted by the browser proof."""

from __future__ import annotations

import json
import math
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
FILES = ROOT / "browser" / "files"
OUT = ROOT / "verify" / "bcf-reader.json"
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)
IFC_GUID = re.compile(r"^[0-9A-Za-z_$]{22}$")
EXPECTED = {
    "desktop-1280x800.bcf": ("BCF review desktop", "Follow-up comment desktop"),
    "tablet-834x1112.bcf": ("BCF review tablet", "Follow-up comment tablet"),
    "phone-390x844.bcf": ("BCF review phone", "Follow-up comment phone"),
}


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def read_archive(path: Path) -> dict[str, object]:
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        require(names.count("bcf.version") == 1, f"{path.name}: exactly one bcf.version")
        version = ET.fromstring(archive.read("bcf.version"))
        require(version.tag == "Version" and version.get("VersionId") == "2.1", f"{path.name}: BCF VersionId 2.1")

        topic_dirs = [name for name in names if name.endswith("/") and UUID.fullmatch(name[:-1])]
        require(len(topic_dirs) == 1, f"{path.name}: one explicit UUID topic directory entry")
        topic_dir = topic_dirs[0]
        topic_guid = topic_dir[:-1]
        markup_path = topic_dir + "markup.bcf"
        require(names.count(markup_path) == 1, f"{path.name}: markup.bcf is inside its topic directory")
        markup = ET.fromstring(archive.read(markup_path))
        require(markup.tag == "Markup", f"{path.name}: Markup root")
        topic = markup.find("Topic")
        require(topic is not None and topic.get("Guid") == topic_guid, f"{path.name}: folder and topic GUID match")
        title = topic.findtext("Title", default="")
        description = topic.findtext("Description", default="")
        expected_title, expected_comment = EXPECTED[path.name]
        require(title == expected_title, f"{path.name}: expected topic title")
        require(description == "Check this synthetic wall and retain the IFC GlobalId reference.", f"{path.name}: description retained")

        header_file = markup.find("Header/File")
        require(header_file is not None, f"{path.name}: BCF 2.1 Header/File present")
        project_guid = header_file.get("IfcProject", "")
        require(IFC_GUID.fullmatch(project_guid) is not None, f"{path.name}: IfcProject is a 22-character IFC GlobalId")
        require(header_file.findtext("Filename") == "Courtyard-studio-demonstration.ifc", f"{path.name}: project filename retained")

        comments = markup.findall("Comment")
        require(len(comments) == 1, f"{path.name}: one comment")
        comment = comments[0]
        require(comment.findtext("Comment") == expected_comment, f"{path.name}: comment text retained")
        require(comment.findtext("Author") == "X-Ray user", f"{path.name}: comment author present")
        require(comment.findtext("Date") is not None, f"{path.name}: comment date present")
        comment_view = comment.find("Viewpoint")
        require(comment_view is not None, f"{path.name}: comment is linked to a viewpoint")

        refs = markup.findall("Viewpoints")
        require(len(refs) == 1, f"{path.name}: exactly one viewpoint reference")
        ref = refs[0]
        view_guid = ref.get("Guid", "")
        view_name = ref.findtext("Viewpoint", default="")
        require(UUID.fullmatch(view_guid) is not None, f"{path.name}: viewpoint GUID is valid")
        require(view_name == "viewpoint.bcfv" and comment_view.get("Guid") == view_guid, f"{path.name}: comment and markup viewpoint refs match")
        require(ref.findtext("Index") == "0", f"{path.name}: viewpoint order index is zero")
        viewpoint_path = topic_dir + view_name
        require(names.count(viewpoint_path) == 1, f"{path.name}: referenced viewpoint file exists in topic directory")
        viewpoint = ET.fromstring(archive.read(viewpoint_path))
        require(viewpoint.tag == "VisualizationInfo" and viewpoint.get("Guid") == view_guid, f"{path.name}: viewpoint XML GUID matches markup")
        components = viewpoint.findall("Components/Selection/Component")
        require(len(components) == 1, f"{path.name}: one selected component")
        component_guid = components[0].get("IfcGuid", "")
        require(IFC_GUID.fullmatch(component_guid) is not None, f"{path.name}: selected IfcGuid is a 22-character IFC GlobalId")

        camera = viewpoint.find("OrthogonalCamera")
        require(camera is not None, f"{path.name}: orthogonal camera exists")
        numbers: dict[str, float] = {}
        for tag in ("X", "Y", "Z"):
            text = camera.findtext(f"CameraViewPoint/{tag}")
            require(text is not None, f"{path.name}: camera point {tag} exists")
            number = float(text)
            require(math.isfinite(number), f"{path.name}: camera point {tag} is finite")
            numbers[tag] = number
        scale_text = camera.findtext("ViewToWorldScale")
        require(scale_text is not None, f"{path.name}: ViewToWorldScale exists")
        scale = float(scale_text)
        require(math.isfinite(scale) and scale > 0, f"{path.name}: ViewToWorldScale is finite and positive")
        # The demonstration footprint is 9 m wide by 6 m deep; its level is 2.7 m high.
        # buildViewpointXml converts millimetres to metres, centers the plan, and adds 10% scale.
        require(numbers == {"X": 4.5, "Y": -3.0, "Z": 12.600000000000001}, f"{path.name}: camera center/height in metres in the IFC file's frame (journey updated for the camera frame), checked by hand: {numbers}")
        require(scale == 9.9, f"{path.name}: 9 m max footprint with 10% margin is 9.9 m, got {scale}")

        return {
            "archive": path.name,
            "zipEntries": names,
            "version": "2.1",
            "topicGuid": topic_guid,
            "title": title,
            "comment": expected_comment,
            "ifcProjectGlobalIdLength": len(project_guid),
            "selectedComponentGlobalIdLength": len(component_guid),
            "viewpointGuid": view_guid,
            "cameraMetres": numbers,
            "viewToWorldScaleMetres": scale,
            "result": "PASS",
        }


def main() -> int:
    results = [read_archive(FILES / name) for name in EXPECTED]
    payload = {"independentReader": "Python stdlib zipfile + ElementTree", "archives": results, "result": "PASS"}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload, indent=2))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"FAIL: {error}", file=sys.stderr)
        raise
