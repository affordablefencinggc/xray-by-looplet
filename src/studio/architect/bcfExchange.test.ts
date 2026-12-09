import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { strToU8, unzipSync, zipSync } from "fflate";
import { demonstration } from "./model.ts";
import { exportIfc, ifcGlobalId } from "./ifc.ts";
import {
  addBcfComment,
  createBcfIssue,
  exportBcf21,
  importBcf21,
  loadBcfIssues,
  mergeBcfIssues,
  saveBcfIssues,
} from "./bcfExchange.ts";

const TOPIC_GUID = "9a21d0bf-80ef-4c56-9c5a-12aebfd2c001";
const VIEWPOINT_GUID = "43c11d32-76c8-4788-b8e1-1d7f403c2011";
const COMMENT_GUID = "a3c11d32-76c8-4788-b8e1-1d7f403c2022";

class MemoryStorage {
  readonly values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

test("BCF component GUIDs are the same stable IFC GlobalIds written by the IFC export", () => {
  const project = demonstration("bcf-guid-match"),
    wall = project.walls[0],
    globalId = ifcGlobalId(wall.id),
    ifc = exportIfc(project);
  assert.match(globalId, /^[0-9A-Za-z_$]{22}$/);
  assert.ok(ifc.includes(`IFCWALL('${globalId}'`), "BCF uses the wall's exported IFC GlobalId");
  assert.ok(ifc.includes(`IFCPROJECT('${ifcGlobalId(project.id)}'`), "BCF header can reference the exported IFC project");
});

test("BCF issues persist in a project-scoped store and survive a BCF 2.1 package round trip", () => {
  const project = demonstration("bcf-roundtrip"),
    wall = project.walls[0],
    viewpointGuid = VIEWPOINT_GUID,
    foreignIfcGuid = "AAAAAAAAAAAAAAAAAAAAAA",
    issue = createBcfIssue(project, {
      guid: TOPIC_GUID,
      viewpointGuid,
      title: "Opening clearance & coordination",
      description: "Review this door with the adjacent wall; retain Ω notes.",
      topicType: "Issue",
      topicStatus: "Open",
      createdAt: "2026-10-30T08:00:00.000Z",
      createdBy: "X-Ray reviewer",
      componentRefs: [
        { ifcGuid: ifcGlobalId(wall.id), elementId: wall.id, label: wall.name },
        { ifcGuid: foreignIfcGuid, elementId: null, label: "External IFC part" },
      ],
    }),
    withComment = addBcfComment(issue, {
      guid: COMMENT_GUID,
      date: "2026-10-30T08:02:00.000Z",
      author: "X-Ray reviewer",
      text: "Keep the opening clear & compare it with the IFC element.",
      viewpointGuid,
    }),
    storage = new MemoryStorage();

  saveBcfIssues(project.id, [withComment], storage);
  assert.deepEqual(loadBcfIssues(project.id, storage), [withComment]);
  assert.deepEqual(loadBcfIssues("another-project", storage), []);

  const rootFile = { path: "project.bcfp", base64: Buffer.from("<Project ProjectId=\"test\"><Name>Coordination</Name></Project>").toString("base64") },
    archive = exportBcf21(project, loadBcfIssues(project.id, storage), [rootFile]),
    files = unzipSync(archive),
    markupPath = `${TOPIC_GUID}/markup.bcf`,
    viewpointPath = `${TOPIC_GUID}/viewpoint.bcfv`;
  assert.ok(files["bcf.version"]);
  assert.ok(files[`${TOPIC_GUID}/`], "BCF topic folders are explicit ZIP directory entries");
  assert.ok(files[markupPath]);
  assert.ok(files[viewpointPath]);
  assert.match(new TextDecoder().decode(files["bcf.version"]), /VersionId="2\.1"/);
  const viewpointXml = new TextDecoder().decode(files[viewpointPath]),
    scale = Number(/<ViewToWorldScale>([^<]+)<\/ViewToWorldScale>/.exec(viewpointXml)?.[1]),
    cameraX = Number(/<CameraViewPoint><X>([^<]+)<\/X>/.exec(viewpointXml)?.[1]),
    cameraY = Number(/<CameraViewPoint><X>[^<]+<\/X><Y>([^<]+)<\/Y>/.exec(viewpointXml)?.[1]);
  assert.equal(scale, 9.9, "the 9,000 mm demonstration width becomes a 9.9 m view scale");
  assert.equal(cameraX, 4.5, "the camera center converts millimetres to metres");
  assert.equal(cameraY, -3, "the camera is in the IFC file's frame, where plan y is negated: the 6,000 mm demonstration depth centres at y = -3 m, not +3 m");

  const importedPackage = importBcf21(archive, project),
    imported = importedPackage.issues;
  assert.equal(imported.length, 1);
  assert.equal(imported[0].guid, TOPIC_GUID);
  assert.equal(imported[0].title, issue.title);
  assert.equal(imported[0].description, issue.description);
  assert.equal(imported[0].comments[0].text, withComment.comments[0].text);
  assert.equal(imported[0].comments[0].author, "X-Ray reviewer");
  assert.equal(imported[0].comments[0].viewpointGuid, VIEWPOINT_GUID);
  assert.equal(imported[0].componentRefs[0].ifcGuid, ifcGlobalId(wall.id));
  assert.equal(imported[0].componentRefs[0].elementId, wall.id, "the BCF part maps back to the current design by IFC GlobalId");
  assert.equal(imported[0].componentRefs[1].ifcGuid, foreignIfcGuid, "unmatched IFC references remain in the issue record");
  assert.equal(imported[0].componentRefs[1].elementId, null);
  assert.deepEqual(imported[0].viewpoints[0].componentGuids, [ifcGlobalId(wall.id), foreignIfcGuid]);
  assert.deepEqual(importedPackage.rootFiles, [rootFile]);

  const exportedAgain = exportBcf21(project, imported, importedPackage.rootFiles),
    importedAgainPackage = importBcf21(exportedAgain, project),
    importedAgain = importedAgainPackage.issues;
  assert.equal(importedAgain[0].comments.length, 1);
  assert.equal(importedAgain[0].comments[0].text, withComment.comments[0].text);
  assert.equal(importedAgain[0].componentRefs[0].elementId, wall.id);
  assert.deepEqual(importedAgainPackage.rootFiles, [rootFile]);
});

test("adding a discussion comment to an imported topic retains its earlier comments and viewpoint", () => {
  const project = demonstration("bcf-comment-roundtrip"),
    wall = project.walls[0],
    issue = createBcfIssue(project, {
      guid: TOPIC_GUID,
      viewpointGuid: VIEWPOINT_GUID,
      title: "Wall review",
      description: "Check the wall reference.",
      topicType: "Issue",
      topicStatus: "Open",
      createdAt: "2026-10-30T08:00:00.000Z",
      createdBy: "Designer",
      componentRefs: [{ ifcGuid: ifcGlobalId(wall.id), elementId: wall.id, label: wall.name }],
    }),
    firstComment = addBcfComment(issue, {
      guid: COMMENT_GUID,
      date: "2026-10-30T08:02:00.000Z",
      author: "Designer",
      text: "Original discussion item.",
      viewpointGuid: VIEWPOINT_GUID,
    }),
    imported = importBcf21(exportBcf21(project, [firstComment]), project).issues[0],
    updated = addBcfComment(imported, {
      guid: "b3c11d32-76c8-4788-b8e1-1d7f403c2033",
      date: "2026-10-30T08:04:00.000Z",
      author: "Reviewer",
      text: "Follow-up discussion.",
      viewpointGuid: VIEWPOINT_GUID,
    }),
    roundTripped = importBcf21(exportBcf21(project, [updated]), project).issues[0];
  assert.deepEqual(roundTripped.comments.map(({ text }) => text), ["Original discussion item.", "Follow-up discussion."]);
  assert.equal(roundTripped.viewpoints[0].guid, VIEWPOINT_GUID);
  assert.equal(roundTripped.componentRefs[0].ifcGuid, ifcGlobalId(wall.id));
});

test("merging an updated BCF topic preserves existing fields and adds a distinct viewpoint and comment", () => {
  const project = demonstration("bcf-merge-topic"),
    wall = project.walls[0],
    first = createBcfIssue(project, {
      guid: TOPIC_GUID,
      viewpointGuid: VIEWPOINT_GUID,
      title: "Original title",
      description: "Keep the original topic text.",
      createdAt: "2026-10-30T08:00:00.000Z",
      createdBy: "Designer",
      componentRefs: [{ ifcGuid: ifcGlobalId(wall.id), elementId: wall.id, label: wall.name }],
    }),
    firstComment = addBcfComment(first, {
      guid: COMMENT_GUID,
      date: "2026-10-30T08:02:00.000Z",
      author: "Designer",
      text: "Original comment.",
      viewpointGuid: VIEWPOINT_GUID,
    }),
    existing = importBcf21(exportBcf21(project, [firstComment]), project).issues[0],
    secondViewGuid = "c3c11d32-76c8-4788-b8e1-1d7f403c2044",
    incoming = createBcfIssue(project, {
      guid: TOPIC_GUID,
      viewpointGuid: secondViewGuid,
      title: "Changed title from another export",
      description: "Replacement text must not overwrite the saved topic.",
      createdAt: "2026-10-30T08:03:00.000Z",
      createdBy: "Other author",
      componentRefs: [{ ifcGuid: ifcGlobalId(wall.id), elementId: wall.id, label: wall.name }],
    }),
    incomingComment = addBcfComment(incoming, {
      guid: "d4c11d32-76c8-4788-b8e1-1d7f403c2055",
      date: "2026-10-30T08:04:00.000Z",
      author: "Reviewer",
      text: "Added comment.",
      viewpointGuid: secondViewGuid,
    }),
    merged = mergeBcfIssues([existing], [incomingComment])[0];

  assert.equal(merged.title, "Original title");
  assert.equal(merged.description, "Keep the original topic text.");
  assert.deepEqual(merged.comments.map(({ text }) => text), ["Original comment.", "Added comment."]);
  assert.equal(merged.viewpoints.length, 2);
  assert.equal(new Set(merged.viewpoints.map((view) => view.fileName.toLowerCase())).size, 2);
  const mergedArchive = exportBcf21(project, [merged]),
    mergedMarkup = new TextDecoder().decode(unzipSync(mergedArchive)[`${TOPIC_GUID}/markup.bcf`]),
    reread = importBcf21(mergedArchive, project).issues[0];
  assert.equal(reread.title, "Original title");
  assert.deepEqual(reread.comments.map(({ text }) => text), ["Original comment.", "Added comment."]);
  assert.deepEqual(reread.viewpoints.map(({ guid }) => guid), [VIEWPOINT_GUID, secondViewGuid]);
  assert.deepEqual([...mergedMarkup.matchAll(/<Index>(\d+)<\/Index>/g)].map((match) => Number(match[1])), [0, 1]);
});

test("BCF import rejects unsupported versions and leaves existing project issues untouched", () => {
  const project = demonstration("bcf-unsupported-version"),
    storage = new MemoryStorage(),
    existing = createBcfIssue(project, {
      guid: TOPIC_GUID,
      viewpointGuid: VIEWPOINT_GUID,
      title: "Existing issue",
      description: "Keep me.",
      topicType: "Issue",
      topicStatus: "Open",
      createdAt: "2026-10-30T08:00:00.000Z",
      createdBy: "Designer",
      componentRefs: [],
    }),
    unsupported = zipSync({
      "bcf.version": strToU8('<?xml version="1.0"?><Version VersionId="3.0"/>'),
    });
  saveBcfIssues(project.id, [existing], storage);
  assert.throws(() => importBcf21(unsupported, project), /BCF 2\.1/);
  const unsafePath = zipSync({ "../outside.txt": strToU8("no") });
  assert.throws(() => importBcf21(unsafePath, project), /unsafe file path/);
  assert.throws(() => importBcf21(new Uint8Array(22), project), /no end record/);
  const entityDeclaration = zipSync({
    "bcf.version": strToU8('<!DOCTYPE Version [<!ENTITY x "expanded">]><Version VersionId="2.1"/>'),
  });
  assert.throws(() => importBcf21(entityDeclaration, project), /declares entities/);
  assert.deepEqual(loadBcfIssues(project.id, storage), [existing]);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// BCF fix (chief GO 2026-11-10, I-04 finding 1): the viewpoint camera is written in the IFC file's frame, where the export negates plan y.

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
function sampleIssue(project: ReturnType<typeof demonstration>) {
  const wall = project.walls[0];
  return createBcfIssue(project, {
    guid: TOPIC_GUID, viewpointGuid: VIEWPOINT_GUID, title: "Namespace and camera sample", description: "Synthetic.", topicType: "Issue", topicStatus: "Open",
    createdAt: "2026-11-10T08:00:00.000Z", createdBy: "X-Ray reviewer", componentRefs: [{ ifcGuid: ifcGlobalId(wall.id), elementId: wall.id, label: wall.name }],
  });
}

test("the viewpoint camera sits over the centre of the exported IFC's footprint, in the IFC file's own frame, within 50 mm", () => {
  const project = demonstration("bcf-camera-frame"),
    ifc = exportIfc(project),
    outline = [...ifc.matchAll(/^#\d+=IFCCARTESIANPOINT\(\(([-0-9.eE]+),([-0-9.eE]+)\)\);$/gm)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(outline.length >= 20, "the two-coordinate points of the IFC are the wall, opening and slab outlines");
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]),
    footprintCentre = [(Math.min(...xs) + Math.max(...xs)) / 2000, (Math.min(...ys) + Math.max(...ys)) / 2000]; // millimetres to metres
  const archive = exportBcf21(project, [sampleIssue(project)]),
    viewpoint = text(unzipSync(archive)[`${TOPIC_GUID}/viewpoint.bcfv`]),
    camera = /<CameraViewPoint><X>([^<]+)<\/X><Y>([^<]+)<\/Y><Z>([^<]+)<\/Z><\/CameraViewPoint>/.exec(viewpoint),
    scale = Number(/<ViewToWorldScale>([^<]+)<\/ViewToWorldScale>/.exec(viewpoint)?.[1]);
  assert.ok(camera, "the viewpoint has a camera point");
  const [cx, cy] = [Number(camera[1]), Number(camera[2])];
  assert.ok(footprintCentre[1] < 0, "in the IFC file the demonstration lies at negative y (the export negates plan y)");
  assert.ok(Math.abs(cx - footprintCentre[0]) <= 0.05, `camera x ${cx} m is within 50 mm of the footprint centre ${footprintCentre[0]} m`);
  assert.ok(Math.abs(cy - footprintCentre[1]) <= 0.05, `camera y ${cy} m is within 50 mm of the footprint centre ${footprintCentre[1]} m (the footprint spans y ${Math.min(...ys) / 1000} to ${Math.max(...ys) / 1000} m)`);
  const half = scale / 2, [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map((v) => v / 1000);
  assert.ok(cx - half <= minX && cx + half >= maxX && cy - half <= minY && cy + half >= maxY, "a square of side ViewToWorldScale centred on the camera holds the whole footprint, the most generous reading of the scale");
  assert.match(viewpoint, /<CameraDirection><X>0<\/X><Y>0<\/Y><Z>-1<\/Z><\/CameraDirection><CameraUpVector><X>0<\/X><Y>1<\/Y><Z>0<\/Z><\/CameraUpVector>/, "looks straight down, north (+y in the IFC frame) up");
});

// ---------------------------------------------------------------------------------------------------------------------------------
// BCF fix (chief GO 2026-11-10, I-04 finding 2): the xml namespace declarations other applications put on the root elements
// (xmlns:xsi, xmlns:xsd) are accepted; every other namespace is refused in words that say what is wrong.

const XSI = "http://www.w3.org/2001/XMLSchema-instance", XSD = "http://www.w3.org/2001/XMLSchema";
type Root = "version" | "markup" | "viewpoint";
/** The same archive with attributes added to the root elements (Version, Markup, VisualizationInfo), as another application writes them. */
function withRootAttributes(archive: Uint8Array, attributes: string, only: Root[] = ["version", "markup", "viewpoint"]) {
  const files = unzipSync(archive), out: Record<string, Uint8Array> = {};
  for (const [name, bytes] of Object.entries(files)) {
    let xml = text(bytes);
    if (name === "bcf.version" && only.includes("version")) xml = xml.replace(/<Version /, `<Version ${attributes} `);
    else if (name.endsWith("/markup.bcf") && only.includes("markup")) xml = xml.replace(/<Markup>/, `<Markup ${attributes}>`);
    else if (name.endsWith(".bcfv") && only.includes("viewpoint")) xml = xml.replace(/<VisualizationInfo /, `<VisualizationInfo ${attributes} `);
    out[name] = name.endsWith("/") ? bytes : strToU8(xml);
  }
  return zipSync(out);
}

test("the xml namespace declarations xmlns:xsi and xmlns:xsd on the root elements are accepted, and kept when the topic is exported again", () => {
  const project = demonstration("bcf-namespaces"), issue = sampleIssue(project),
    archive = withRootAttributes(exportBcf21(project, [issue]), `xmlns:xsi="${XSI}" xmlns:xsd="${XSD}"`);
  const imported = importBcf21(archive, project);
  assert.equal(imported.issues.length, 1);
  assert.equal(imported.issues[0].title, issue.title);
  assert.deepEqual(imported.issues[0].viewpoints[0].componentGuids, issue.viewpoints[0].componentGuids);
  const again = unzipSync(exportBcf21(project, imported.issues, imported.rootFiles));
  assert.match(text(again[`${TOPIC_GUID}/markup.bcf`]), /<Markup [^>]*xmlns:xsi="http:\/\/www\.w3\.org\/2001\/XMLSchema-instance"[^>]*xmlns:xsd="http:\/\/www\.w3\.org\/2001\/XMLSchema"/, "the root's declarations survive the next export unchanged");
  const commented = addBcfComment(imported.issues[0], { guid: COMMENT_GUID, date: "2026-11-10T08:05:00.000Z", author: "X-Ray reviewer", text: "A comment after the import.", viewpointGuid: VIEWPOINT_GUID });
  const withComment = unzipSync(exportBcf21(project, [commented], imported.rootFiles));
  assert.match(text(withComment[`${TOPIC_GUID}/markup.bcf`]), /<Markup [^>]*xmlns:xsi=/, "also when a comment is added and the markup is written again");
  assert.equal(importBcf21(exportBcf21(project, [commented], imported.rootFiles), project).issues[0].comments.length, 1);
  // each root on its own, and the order the two declarations come in, does not matter
  for (const only of [["version"], ["markup"], ["viewpoint"]] as Root[][])
    assert.equal(importBcf21(withRootAttributes(exportBcf21(project, [issue]), `xmlns:xsd="${XSD}" xmlns:xsi="${XSI}"`, only), project).issues.length, 1);
});

test("every other namespace is refused in words that say what is wrong, and nothing is stored", () => {
  const project = demonstration("bcf-namespace-refusals"), storage = new MemoryStorage(), existing = sampleIssue(project), base = exportBcf21(project, [existing]);
  saveBcfIssues(project.id, [existing], storage);
  const refuse = (attributes: string, pattern: RegExp, only?: Root[]) => {
    const archive = withRootAttributes(base, attributes, only);
    assert.throws(() => importBcf21(archive, project), (error: Error) => {
      assert.match(error.message, pattern, attributes);
      assert.doesNotMatch(error.message, /equals sign/, "the message is not the parser's accidental one");
      assert.doesNotMatch(error.message, /[<>]/, "a hostile value never reaches the message as markup");
      return true;
    });
  };
  refuse(`xmlns:xsi="http://evil.example/ns"`, /prefix "xsi".*http:\/\/evil\.example\/ns.*only http:\/\/www\.w3\.org\/2001\/XMLSchema-instance is accepted/, ["markup"]); // a hostile namespace URI for an allowed prefix
  refuse(`xmlns:xsd="${XSI}"`, /prefix "xsd".*only http:\/\/www\.w3\.org\/2001\/XMLSchema is accepted/, ["viewpoint"]);                                                   // prefix collision: xsd bound to the xsi URI
  refuse(`xmlns:xsi="${XSD}"`, /prefix "xsi".*only http:\/\/www\.w3\.org\/2001\/XMLSchema-instance is accepted/, ["version"]);                                                // and the other way round
  refuse(`xmlns:foo="${XSI}"`, /prefix "foo".*only xmlns:xsi and xmlns:xsd/, ["markup"]);                                                                                    // another prefix bound to an allowed URI
  refuse(`xmlns:bcf="http://example.com/bcf"`, /prefix "bcf".*http:\/\/example\.com\/bcf.*only xmlns:xsi and xmlns:xsd/);                                                       // any other namespace
  refuse(`xmlns="http://example.com/default"`, /default namespace.*http:\/\/example\.com\/default/, ["markup"]);                                                                // a default namespace
  refuse(`xmlns:xsi="${XSI}" xmlns:xsi="${XSI}"`, /repeats an attribute/, ["markup"]);                                                                                         // the same declaration twice
  refuse(`xsi:schemaLocation="http://example.com/x x.xsd"`, /attribute "xsi:schemaLocation" uses a namespace prefix/, ["markup"]);                                              // a prefixed attribute
  refuse(`xmlns:xsi="http://evil.example/&lt;script&gt;alert(1)&lt;/script&gt;"`, /prefix "xsi"/, ["markup"]);                                                                  // a hostile value, shown without its markup
  // a declaration on a nested element, and a prefixed element name
  const files = unzipSync(base), nested: Record<string, Uint8Array> = { ...files };
  nested[`${TOPIC_GUID}/markup.bcf`] = strToU8(text(files[`${TOPIC_GUID}/markup.bcf`]).replace(/<Topic /, `<Topic xmlns:xsi="${XSI}" `));
  assert.throws(() => importBcf21(zipSync(nested), project), /prefix "xsi" on the nested element "Topic"/);
  const prefixed: Record<string, Uint8Array> = { ...files };
  prefixed[`${TOPIC_GUID}/markup.bcf`] = strToU8(text(files[`${TOPIC_GUID}/markup.bcf`]).replace(/<Topic /, "<bcf:Topic ").replace(/<\/Topic>/, "</bcf:Topic>"));
  assert.throws(() => importBcf21(zipSync(prefixed), project), /element "bcf:Topic" uses a namespace prefix/);
  assert.deepEqual(loadBcfIssues(project.id, storage), [existing], "the saved issues are as they were");
});

test("hostile-input controls stay refused: a DOCTYPE and entity in any of the three xml files, an oversized archive, a signature-only archive and a truncated one", () => {
  const project = demonstration("bcf-hostile-controls"), base = exportBcf21(project, [sampleIssue(project)]), files = unzipSync(base);
  const entity = `<!DOCTYPE X [<!ENTITY x "expanded">]>`;
  for (const name of ["bcf.version", `${TOPIC_GUID}/markup.bcf`, `${TOPIC_GUID}/viewpoint.bcfv`]) {
    const hostile = { ...files, [name]: strToU8(entity + text(files[name]).replace(/^<\?xml[^>]*\?>/, "")) };
    assert.throws(() => importBcf21(zipSync(hostile), project), /declares entities/, name);
  }
  assert.throws(() => importBcf21(new Uint8Array(20 * 1024 * 1024 + 1), project), /not a supported ZIP archive/, "an archive over 20 MB");
  assert.throws(() => importBcf21(Uint8Array.of(0x50, 0x4b, 0x03, 0x04), project), /not a supported ZIP archive/, "a four-byte zip signature alone");
  assert.throws(() => importBcf21(Uint8Array.of(0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), project), /bcf\.version|no supported topics/, "the end-of-directory record of an empty zip alone");
  assert.throws(() => importBcf21(base.slice(0, base.length - 40), project), /ZIP/, "a package cut short");
  assert.throws(() => importBcf21(base.slice(0, Math.floor(base.length / 2)), project), /ZIP/, "half a package");
});

test("BCF topics bundle a valid snapshot.png and <Snapshot>snapshot.png</Snapshot> in markup.bcf Viewpoints", () => {
  const project = demonstration("bcf-snapshot-check");
  const issue = sampleIssue(project);
  assert.equal(issue.viewpoints[0]?.snapshotFileName, "snapshot.png");
  const snapAttachment = issue.attachments.find((a) => a.path === "snapshot.png");
  assert.ok(snapAttachment && snapAttachment.base64.length > 20, "fallback snapshot PNG is attached on issue creation");

  const zip = exportBcf21(project, [issue]);
  const files = unzipSync(zip);
  const markupXml = text(files[`${TOPIC_GUID}/markup.bcf`]);
  assert.match(markupXml, /<Viewpoints[^>]*>[\s\S]*<Snapshot>snapshot\.png<\/Snapshot>[\s\S]*<\/Viewpoints>/);

  const pngBytes = files[`${TOPIC_GUID}/snapshot.png`];
  assert.ok(pngBytes && pngBytes.length > 30, "topic snapshot.png is bundled in BCF archive");
  assert.deepEqual([...pngBytes.slice(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "snapshot.png has valid PNG header");

  const reimported = importBcf21(zip, project);
  assert.equal(reimported.issues[0]?.viewpoints[0]?.snapshotFileName, "snapshot.png");
  assert.ok(reimported.issues[0]?.attachments.some((a) => a.path === "snapshot.png"));
});
