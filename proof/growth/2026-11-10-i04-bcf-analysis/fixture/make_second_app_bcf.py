"""Builds synthetic BCF 2.1 packages the way ANOTHER application writes them (hand-written XML, Python standard library only; nothing of X-Ray's own writer).

Two families of the same content:
  second-app-full.bcf               the full package WITH the XML namespace declarations that .NET XML serializers (and, to the author's knowledge, the buildingSMART sample files) put on the root element
                                    (xmlns:xsi and xmlns:xsd on Version, Markup and VisualizationInfo)
  plain-full.bcf                    the same full package WITHOUT any namespace declaration
  plain-no-viewpoint.bcf            a pure text topic with no Viewpoints element
  plain-no-description.bcf          a topic with a viewpoint and no Description element
  plain-no-ifcguid.bcf              a viewpoint whose selected component names its part by AuthoringToolId only (no IfcGuid attribute)
  plain-good-and-bad.bcf            two topics: the full one's twin and a pure text topic
The full package: every optional topic field (reference link, priority, index, two labels, modified date and author, due date, assignee), two viewpoints (a perspective camera with coloring, visibility exceptions, a line,
a clipping plane and a PNG snapshot; an orthogonal one), two comments (one tied to a viewpoint), and components with IfcGuid + OriginatingSystem + AuthoringToolId (two are the design's own parts, one is unknown to the design).
The schema files (markup.xsd, visinfo.xsd) are not in the repository and no network was used, so these files were NOT validated against the BCF 2.1 schema; which elements are optional is as the author of this script knows the schema.
    python -I make_second_app_bcf.py <out dir> '<json: {"wall": "<22-char IfcGuid>", "door": "<22-char IfcGuid>"}>'
"""
from __future__ import annotations

import json
import struct
import sys
import zipfile
import zlib
from pathlib import Path

UNKNOWN = "2Zz0Aa1Bb2Cc3Dd4Ee5Ff6"  # 22 characters, not the id of any part of the design
assert len(UNKNOWN) == 22
NS = ' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"'


def png(width=8, height=6) -> bytes:
    raw = b"".join(b"\x00" + b"".join(bytes([(x * 30) % 256, 120, (y * 40) % 256]) for x in range(width)) for y in range(height))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def viewpoint_perspective(guid: str, known: dict, ns: str) -> str:
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<VisualizationInfo Guid="{guid}"{ns}>
  <Components>
    <Selection>
      <Component IfcGuid="{known['wall']}"><OriginatingSystem>Second app 4.2</OriginatingSystem><AuthoringToolId>wall-3-synthetic</AuthoringToolId></Component>
      <Component IfcGuid="{known['door']}"><OriginatingSystem>Second app 4.2</OriginatingSystem><AuthoringToolId>door-D01-synthetic</AuthoringToolId></Component>
      <Component IfcGuid="{UNKNOWN}"><OriginatingSystem>Second app 4.2</OriginatingSystem><AuthoringToolId>part-not-in-this-design</AuthoringToolId></Component>
    </Selection>
    <Visibility DefaultVisibility="false"><Exceptions><Component IfcGuid="{known['wall']}"/><Component IfcGuid="{known['door']}"/></Exceptions></Visibility>
    <Coloring><Color Color="FFE53935"><Component IfcGuid="{known['wall']}"/></Color></Coloring>
  </Components>
  <PerspectiveCamera>
    <CameraViewPoint><X>-6.5</X><Y>-9.25</Y><Z>5.75</Z></CameraViewPoint>
    <CameraDirection><X>0.5</X><Y>0.7</Y><Z>-0.5</Z></CameraDirection>
    <CameraUpVector><X>0</X><Y>0</Y><Z>1</Z></CameraUpVector>
    <FieldOfView>60</FieldOfView>
  </PerspectiveCamera>
  <Lines><Line><StartPoint><X>0</X><Y>0</Y><Z>0</Z></StartPoint><EndPoint><X>9</X><Y>0</Y><Z>2.7</Z></EndPoint></Line></Lines>
  <ClippingPlanes><ClippingPlane><Location><X>4.5</X><Y>-3</Y><Z>1.2</Z></Location><Direction><X>0</X><Y>0</Y><Z>1</Z></Direction></ClippingPlane></ClippingPlanes>
</VisualizationInfo>
"""


def viewpoint_ortho(guid: str, known: dict, ns: str) -> str:
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<VisualizationInfo Guid="{guid}"{ns}>
  <Components><Selection><Component IfcGuid="{known['wall']}"/></Selection><Visibility DefaultVisibility="true"/></Components>
  <OrthogonalCamera>
    <CameraViewPoint><X>4.5</X><Y>-3</Y><Z>14</Z></CameraViewPoint>
    <CameraDirection><X>0</X><Y>0</Y><Z>-1</Z></CameraDirection>
    <CameraUpVector><X>0</X><Y>1</Y><Z>0</Z></CameraUpVector>
    <ViewToWorldScale>12</ViewToWorldScale>
  </OrthogonalCamera>
</VisualizationInfo>
"""


def viewpoint_no_ifcguid(guid: str, ns: str) -> str:
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<VisualizationInfo Guid="{guid}"{ns}>
  <Components><Selection><Component><OriginatingSystem>Second app 4.2</OriginatingSystem><AuthoringToolId>wall-3-synthetic</AuthoringToolId></Component></Selection><Visibility DefaultVisibility="true"/></Components>
  <OrthogonalCamera><CameraViewPoint><X>4.5</X><Y>-3</Y><Z>14</Z></CameraViewPoint><CameraDirection><X>0</X><Y>0</Y><Z>-1</Z></CameraDirection><CameraUpVector><X>0</X><Y>1</Y><Z>0</Z></CameraUpVector><ViewToWorldScale>12</ViewToWorldScale></OrthogonalCamera>
</VisualizationInfo>
"""


def markup(topic_guid: str, title: str, views: list[tuple[str, str, str | None]], comments: list[str], full: bool, description: str | None, ns: str) -> str:
    parts = [f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Markup{ns}>
  <Header><File IfcProject="0synthProjectGuid0000000" isExternal="false"><Filename>Courtyard-studio-demonstration.ifc</Filename><Date>2026-11-01T09:00:00Z</Date></File></Header>
  <Topic Guid="{topic_guid}" TopicType="Clash" TopicStatus="Active">
''']
    if full:
        parts.append("    <ReferenceLink>https://example.invalid/issues/42</ReferenceLink>\n")
    parts.append(f"    <Title>{title}</Title>\n")
    if full:
        parts.append("    <Priority>High</Priority>\n    <Index>7</Index>\n    <Labels>Structure</Labels>\n    <Labels>Level 1</Labels>\n")
    parts.append("    <CreationDate>2026-11-02T10:15:00Z</CreationDate>\n    <CreationAuthor>reviewer.one@example.invalid</CreationAuthor>\n")
    if full:
        parts.append("    <ModifiedDate>2026-11-03T08:00:00Z</ModifiedDate>\n    <ModifiedAuthor>reviewer.two@example.invalid</ModifiedAuthor>\n    <DueDate>2026-12-01T00:00:00Z</DueDate>\n    <AssignedTo>engineer@example.invalid</AssignedTo>\n")
    if description is not None:
        parts.append(f"    <Description>{description}</Description>\n")
    parts.append("  </Topic>\n")
    parts.extend(comments)
    for guid, file, snapshot in views:
        parts.append(f"  <Viewpoints Guid=\"{guid}\"><Viewpoint>{file}</Viewpoint>" + (f"<Snapshot>{snapshot}</Snapshot>" if snapshot else "") + "<Index>0</Index></Viewpoints>\n")
    parts.append("</Markup>\n")
    return "".join(parts)


def comment(guid: str, text: str, view_guid: str | None) -> str:
    return f'  <Comment Guid="{guid}"><Date>2026-11-02T11:00:00Z</Date><Author>reviewer.one@example.invalid</Author><Comment>{text}</Comment>' + (f'<Viewpoint Guid="{view_guid}"/>' if view_guid else "") + "</Comment>\n"


def write(path: Path, entries: dict[str, bytes], ns: str) -> None:
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("bcf.version", f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Version VersionId="2.1"{ns}><DetailedVersion>2.1</DetailedVersion></Version>\n')
        for name, data in entries.items():
            z.writestr(name, data)


def full_topic(known: dict, topic: str, v1: str, v2: str, c1: str, c2: str, title: str, ns: str) -> dict[str, bytes]:
    return {
        f"{topic}/markup.bcf": markup(topic, title, [(v1, "viewpoint-perspective.bcfv", "snapshot-perspective.png"), (v2, "viewpoint-plan.bcfv", None)],
                                      [comment(c1, "Please move this wall 150 mm east.", v1), comment(c2, "Agreed, second reviewer.", None)], True,
                                      "Wall and door clash with the services route (synthetic text).", ns).encode("utf-8"),
        f"{topic}/viewpoint-perspective.bcfv": viewpoint_perspective(v1, known, ns).encode("utf-8"),
        f"{topic}/viewpoint-plan.bcfv": viewpoint_ortho(v2, known, ns).encode("utf-8"),
        f"{topic}/snapshot-perspective.png": png(),
    }


def main(out: Path, known: dict) -> None:
    out.mkdir(parents=True, exist_ok=True)
    T1, V1, V2, C1, C2 = "5b3d9c1e-1111-4a10-9f01-0000000000a1", "5b3d9c1e-2222-4a10-9f01-0000000000b1", "5b3d9c1e-2222-4a10-9f01-0000000000b2", "5b3d9c1e-3333-4a10-9f01-0000000000c1", "5b3d9c1e-3333-4a10-9f01-0000000000c2"
    title = "Wall 3 clashes with the services route"
    write(out / "second-app-full.bcf", full_topic(known, T1, V1, V2, C1, C2, title, NS), NS)
    write(out / "plain-full.bcf", full_topic(known, T1, V1, V2, C1, C2, title, ""), "")
    T2 = "5b3d9c1e-1111-4a10-9f01-0000000000a2"
    text_only = {f"{T2}/markup.bcf": markup(T2, "Question about the roof overhang", [], [], False, "A topic with no viewpoint at all (a question).", "").encode("utf-8")}
    write(out / "plain-no-viewpoint.bcf", text_only, "")
    T3, V3 = "5b3d9c1e-1111-4a10-9f01-0000000000a3", "5b3d9c1e-2222-4a10-9f01-0000000000b3"
    write(out / "plain-no-description.bcf", {f"{T3}/markup.bcf": markup(T3, "Door D01 swing", [(V3, "viewpoint.bcfv", None)], [], False, None, "").encode("utf-8"), f"{T3}/viewpoint.bcfv": viewpoint_ortho(V3, known, "").encode("utf-8")}, "")
    T4, V4 = "5b3d9c1e-1111-4a10-9f01-0000000000a4", "5b3d9c1e-2222-4a10-9f01-0000000000b4"
    write(out / "plain-no-ifcguid.bcf", {f"{T4}/markup.bcf": markup(T4, "Part named by tool id only", [(V4, "viewpoint.bcfv", None)], [], False, "The component has no IfcGuid.", "").encode("utf-8"), f"{T4}/viewpoint.bcfv": viewpoint_no_ifcguid(V4, "").encode("utf-8")}, "")
    T5, V5, V6, C3, C4 = "5b3d9c1e-1111-4a10-9f01-0000000000a5", "5b3d9c1e-2222-4a10-9f01-0000000000b5", "5b3d9c1e-2222-4a10-9f01-0000000000b6", "5b3d9c1e-3333-4a10-9f01-0000000000c3", "5b3d9c1e-3333-4a10-9f01-0000000000c4"
    both = full_topic(known, T5, V5, V6, C3, C4, "Good topic that arrives with a text-only one", "")
    both[f"{T2}/markup.bcf"] = text_only[f"{T2}/markup.bcf"]
    write(out / "plain-good-and-bad.bcf", both, "")
    print(json.dumps({"files": sorted(p.name for p in out.glob("*.bcf")), "unknownGuid": UNKNOWN}))


if __name__ == "__main__":
    main(Path(sys.argv[1]), json.loads(sys.argv[2]))
