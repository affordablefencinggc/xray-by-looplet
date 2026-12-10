import test from "node:test";
import assert from "node:assert/strict";
import { demonstration } from "../architect/model.ts";
import { exportIfc } from "../architect/ifc.ts";
import { designSyncSummary, ifcViewerCoverageForDesign } from "../architect/materialBridge.ts";
import { createProjectMaterials, projectMaterialTotals } from "../construction/projectMaterials.ts";
import { ifcToArchitectProject, parseIfc } from "./ifcImport.ts";
import { buildIfcProjectMaterials, tagArchitectProjectWithIfcSource } from "./ifcMaterialBridge.ts";
import { inspectRevitFile, isOle2CompoundFile } from "./rvtInspector.ts";
import { parseLasPointCloud, parsePtsPointCloud, UNIVERSAL_MODEL_FORMATS } from "./universalModelLoader.ts";
import { convertRasterPlanImageToPdf, isRasterPlanImageName } from "./rasterPlanToPdf.ts";

/** Builds a minimal valid OLE2 Compound Binary File with BasicFileInfo + RevitPreview4.0 PNG + TransmissionData. */
function buildSyntheticRvtOle2(): Uint8Array {
  const sectorSize = 512;
  // Layout: Header (512B), Sec 0 = FAT, Sec 1 = Directory, Sec 2 = BasicFileInfo, Sec 3 = RevitPreview4.0, Sec 4 = TransmissionData
  const totalSectors = 5;
  const buf = new Uint8Array((totalSectors + 1) * sectorSize);
  const view = new DataView(buf.buffer);

  // OLE2 Magic
  [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].forEach((b, i) => { buf[i] = b; });
  view.setUint16(24, 0x003e, true); // minor
  view.setUint16(26, 0x0003, true); // major v3 (512B)
  view.setUint16(28, 0xfffe, true); // little-endian BOM
  view.setUint16(30, 9, true); // sector shift 512
  view.setUint16(32, 6, true); // mini sector shift 64
  view.setUint32(44, 1, true); // num FAT sectors
  view.setUint32(48, 1, true); // first dir sector = 1
  view.setUint32(56, 0, true); // mini stream cutoff = 0 (all streams in normal FAT)
  view.setUint32(60, 0xfffffffe, true); // first miniFAT = ENDOFCHAIN
  view.setUint32(68, 0xfffffffe, true); // first DIFAT = ENDOFCHAIN
  // DIFAT[0] = sector 0 (FAT)
  for (let i = 0; i < 109; i++) view.setUint32(76 + i * 4, i === 0 ? 0 : 0xffffffff, true);

  // Sec 0: FAT
  const fatOff = 1 * sectorSize;
  view.setUint32(fatOff + 0 * 4, 0xfffffffd, true); // FATSECT
  view.setUint32(fatOff + 1 * 4, 0xfffffffe, true); // Dir chain end
  view.setUint32(fatOff + 2 * 4, 0xfffffffe, true); // BasicFileInfo
  view.setUint32(fatOff + 3 * 4, 0xfffffffe, true); // RevitPreview4.0
  view.setUint32(fatOff + 4 * 4, 0xfffffffe, true); // TransmissionData
  for (let i = 5; i < 128; i++) view.setUint32(fatOff + i * 4, 0xffffffff, true);

  // Payload Sec 2: BasicFileInfo (UTF-16LE)
  const basicText =
    "Worksharing: Not enabled\r\nUsername: ArchitectA\r\nCentral Model Path: C:\\Models\\DA-House.rvt\r\nFormat: 2024\r\nBuild: 20240318_1515(x64)\r\nLocale when saved: ENU\r\n";
  const basicBytes = new Uint8Array(basicText.length * 2);
  for (let i = 0; i < basicText.length; i++) {
    const c = basicText.charCodeAt(i);
    basicBytes[i * 2] = c & 0xff;
    basicBytes[i * 2 + 1] = c >> 8;
  }
  buf.set(basicBytes, 3 * sectorSize);

  // Payload Sec 3: RevitPreview4.0 (minimal 1x1 PNG)
  const png1x1 = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=",
    "base64",
  );
  buf.set(png1x1, 4 * sectorSize);

  // Payload Sec 4: TransmissionData XML
  const xmlText = "<TransmissionData><ExternalFileReference><LastKnownPath>C:\\Site\\Survey.dwg</LastKnownPath></ExternalFileReference></TransmissionData>";
  const xmlBytes = new TextEncoder().encode(xmlText);
  buf.set(xmlBytes, 5 * sectorSize);

  // Sec 1: Directory entries (4 entries * 128B)
  const writeDir = (idx: number, name: string, objType: number, startSec: number, size: number) => {
    const base = 2 * sectorSize + idx * 128;
    for (let i = 0; i < name.length; i++) {
      buf[base + i * 2] = name.charCodeAt(i) & 0xff;
      buf[base + i * 2 + 1] = name.charCodeAt(i) >> 8;
    }
    view.setUint16(base + 64, (name.length + 1) * 2, true);
    buf[base + 66] = objType;
    view.setUint32(base + 116, startSec, true);
    view.setUint32(base + 120, size, true);
  };
  writeDir(0, "Root Entry", 5, 0xfffffffe, 0);
  writeDir(1, "BasicFileInfo", 2, 2, basicBytes.length);
  writeDir(2, "RevitPreview4.0", 2, 3, png1x1.length);
  writeDir(3, "TransmissionData", 2, 4, xmlBytes.length);

  return buf;
}

test("IFC round-trip: exportIfc -> parseIfc -> 3D meshes, quantities & ifcToArchitectProject", () => {
  const demo = demonstration("ifc-rt-test");
  const ifcText = exportIfc(demo);
  const parsed = parseIfc(ifcText);

  assert.equal(parsed.schema, "IFC4");
  assert.equal(parsed.lengthUnitLabel, "mm");
  assert.equal(parsed.storeys.length, 1);
  assert.ok(parsed.parts.length >= 9, `expected >= 9 parts, got ${parsed.parts.length}`);
  assert.ok(parsed.totalTriangles > 100);
  assert.ok(parsed.totalSurfaceAreaM2 > 100);
  assert.ok(parsed.totalVolumeM3 > 5);

  const categories = new Set(parsed.categorySummary.map((c) => c.category));
  assert.ok(categories.has("Walls"));
  assert.ok(categories.has("Slabs & Floors"));
  assert.ok(categories.has("Roofs"));
  assert.ok(categories.has("Doors"));
  assert.ok(categories.has("Windows"));

  const restored = ifcToArchitectProject(parsed, "ifc-restored");
  assert.equal(restored.walls.length, demo.walls.length);
  assert.equal(restored.slabs.length, demo.slabs.length);
  assert.equal(restored.roofs.length, demo.roofs.length);
});

test("RVT OLE2 inspector extracts Revit version, central path, links, and embedded PNG preview", async () => {
  const rvtBytes = buildSyntheticRvtOle2();
  assert.equal(isOle2CompoundFile(rvtBytes), true);

  const result = await inspectRevitFile(rvtBytes, "DA-House.rvt");
  assert.equal(result.fileKind, "rvt");
  assert.equal(result.revitVersion, "Autodesk Revit 2024");
  assert.equal(result.username, "ArchitectA");
  assert.equal(result.centralModelPath, "C:\\Models\\DA-House.rvt");
  assert.deepEqual(result.linkedFiles, ["C:\\Site\\Survey.dwg"]);
  assert.ok(result.previewPngDataUrl?.startsWith("data:image/png;base64,"));
  assert.equal(result.streams.length, 4);
});

test("LAS binary & PTS ASCII point-cloud parsers decode coordinates cleanly", () => {
  const pts = parsePtsPointCloud("3\n0 0 0 100 255 0 0\n10 5 2 100 0 255 0\n20 10 4 100 0 0 255\n");
  assert.equal(pts.totalPoints, 3);
  assert.equal(pts.positions.length, 9);

  // Build minimal valid LAS 1.2 binary (227-byte header + 2 format-0 points of 20 bytes)
  const las = new Uint8Array(227 + 40);
  const view = new DataView(las.buffer);
  las.set([0x4c, 0x41, 0x53, 0x46], 0); // LASF
  view.setUint32(96, 227, true); // offset to point data
  view.setUint8(104, 0); // point format 0
  view.setUint16(105, 20, true); // record length 20
  view.setUint32(107, 2, true); // 2 points
  view.setFloat64(131, 0.01, true);
  view.setFloat64(139, 0.01, true);
  view.setFloat64(147, 0.01, true);
  view.setInt32(227, 100, true);
  view.setInt32(231, 200, true);
  view.setInt32(235, 300, true);
  view.setInt32(247, 500, true);
  view.setInt32(251, 600, true);
  view.setInt32(255, 900, true);
  const decoded = parseLasPointCloud(las);
  assert.equal(decoded.totalPoints, 2);
  assert.equal(decoded.positions.length, 6);
});

test("Raster plan image converter wraps PNG into valid calibrated 1-page PDF", async () => {
  assert.equal(isRasterPlanImageName("floor-plan.png"), true);
  assert.equal(isRasterPlanImageName("site.JPG"), true);
  assert.equal(isRasterPlanImageName("plan.pdf"), false);

  const png1x1 = new Uint8Array(
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  const out = await convertRasterPlanImageToPdf("scan-sheet.png", png1x1, "image/png");
  assert.equal(out.pdfName, "scan-sheet.pdf");
  assert.equal(out.pixelWidth, 1);
  assert.equal(out.pixelHeight, 1);
  assert.equal(new TextDecoder().decode(out.pdfBytes.subarray(0, 5)), "%PDF-");
  assert.ok(UNIVERSAL_MODEL_FORMATS.length >= 24);
});

test(".ifczip and .zip archives containing an .ifc file auto-extract and parse full BIM geometry & quantities", async () => {
  const { zipSync } = await import("fflate");
  const { loadUniversalModelFile } = await import("./universalModelLoader.ts");
  const demo = demonstration("ifc-zip-test");
  const ifcText = exportIfc(demo);
  const zipped = zipSync({ "RP20_039_DA00_25.06.23.ifc": new TextEncoder().encode(ifcText) });

  for (const fileName of ["RP20_039_DA00_25.06.23.ifczip", "RP20_039_DA00_25.06.23.zip"]) {
    const file = new File([zipped], fileName, { type: "application/zip" });
    const loaded = await loadUniversalModelFile(file);
    assert.equal(loaded.kind, "three-scene");
    assert.ok(loaded.ifc, `${fileName} must produce parsed IFC model`);
    assert.equal(loaded.ifc.elementCounts.walls, demo.walls.length);
    assert.ok(loaded.stats.warnings.some((w) => w.includes("Extracted RP20_039_DA00_25.06.23.ifc")));
  }
});

test("#196 & #197 synthetic IFC double-import and Design coverage keep one source of truth", () => {
  const demo = demonstration("synth-196");
  const parsed = parseIfc(exportIfc(demo));
  const source1 = { sha256: "1".repeat(64), name: "demo-v1.ifc", pageCount: 1, discipline: "Architectural" as const };
  const source2 = { sha256: "2".repeat(64), name: "demo-v2.ifc", pageCount: 1, discipline: "Architectural" as const };

  const first = buildIfcProjectMaterials(parsed, createProjectMaterials(demo.id), source1);
  const count = first.next.materials.length;
  assert.ok(count > 0);
  const firstVol = projectMaterialTotals(first.next).materialVolume.value ?? 0;

  // Double-import same SHA updates in place with 0 duplicates
  const same = buildIfcProjectMaterials(parsed, first.next, source1);
  assert.equal(same.next.materials.length, count);
  assert.equal(same.added, 0);
  assert.equal(same.updated, count);
  assert.equal(projectMaterialTotals(same.next).materialVolume.value ?? 0, firstVol);

  // Re-import different SHA retires all prior IFC lines and keeps exact count
  const replaced = buildIfcProjectMaterials(parsed, same.next, source2);
  assert.equal(replaced.retired, count);
  assert.equal(replaced.next.materials.length, count);

  // Open in Architect CAD tagged with IFC source reports 0 unsynced duplicates
  const arch = tagArchitectProjectWithIfcSource(ifcToArchitectProject(parsed, demo.id), {
    sha256: source2.sha256,
    fileName: source2.name,
  });
  assert.equal(ifcViewerCoverageForDesign(arch, replaced.next)?.assemblyCount, count);
  assert.equal(designSyncSummary(arch, replaced.next).add, 0);
});

test("IFCINDEXEDPOLYGONALFACEWITHVOIDS punches real window cutouts through wall meshes", () => {
  // 10 m x 3 m single-face wall panel (30 m²) with a 2 m x 1.5 m window cutout (3 m²) -> 27 m² net mesh area.
  const ifcWithVoid = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
    "FILE_NAME('void-wall.ifc','2026-12-10T00:00:00',(''),(''),'','','');",
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
    "#1=IFCPROJECT('0000000000000000000001',$,'VoidTest',$,$,$,$,$,#2);",
    "#2=IFCUNITASSIGNMENT((#3));",
    "#3=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);",
    "#10=IFCCARTESIANPOINT((0.,0.,0.));",
    "#11=IFCAXIS2PLACEMENT3D(#10,$,$);",
    "#12=IFCLOCALPLACEMENT($,#11);",
    "#20=IFCCARTESIANPOINTLIST3D(((0.,0.,0.),(10.,0.,0.),(10.,0.,3.),(0.,0.,3.),(2.,0.,1.),(4.,0.,1.),(4.,0.,2.5),(2.,0.,2.5)));",
    "#21=IFCINDEXEDPOLYGONALFACEWITHVOIDS((1,2,3,4),((5,6,7,8)));",
    "#22=IFCPOLYGONALFACESET(#20,.F.,(#21),$);",
    "#23=IFCSHAPEREPRESENTATION($,'Body','Tessellation',(#22));",
    "#24=IFCPRODUCTDEFINITIONSHAPE($,$,(#23));",
    "#30=IFCWALL('0000000000000000000030',$,'Basic Wall:Exterior',$,'Basic Wall:Exterior',#12,#24,'30',.STANDARD.);",
    "ENDSEC;",
    "END-ISO-10303-21;",
  ].join("\n");

  const parsed = parseIfc(ifcWithVoid);
  const wall = parsed.parts.find((p) => p.ifcClass === "IfcWall");
  assert.ok(wall, "expected parsed wall");
  assert.ok(wall.indices.length / 3 >= 8, `expected >= 8 void-triangulated triangles, got ${wall.indices.length / 3}`);
  assert.ok(
    Math.abs(wall.surfaceAreaM2 - 27) < 0.05,
    `expected void-punched wall face area = 27.0 m² (30 - 3 window cutout), got ${wall.surfaceAreaM2.toFixed(3)} m²`,
  );
});
