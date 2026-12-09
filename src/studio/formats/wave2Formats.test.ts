import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, zlibSync } from "fflate";
import * as THREE from "three";
import { exportStepAp214Solid } from "../exchangeInterchange.ts";
import { emptyProject, newWall, validateProject } from "../architect/model.ts";
import { layersForWallPreset, loadProjectWallPresetId } from "../architect/wallPresets.ts";
import { createBcfFallbackSnapshotPngBase64 } from "../architect/bcfExchange.ts";
import { displayProjectName } from "../projectIdentity.ts";
import { parseE57PointCloud, isE57File } from "./e57Parser.ts";
import { parseLazPointCloud } from "./lazParser.ts";
import { parseStepOrIgesToThreeGroup, parseRhino3dmToThreeGroup } from "./cadBrepImport.ts";
import { parseKmlToThreeGroup, parseShapefileToThreeGroup, parseGeoTiffToThreeGroup } from "./gisFormats.ts";
import { inspectSketchUpFile, isSketchUpBinary } from "./skpInspector.ts";
import { UNIVERSAL_MODEL_FORMATS } from "./universalModelLoader.ts";

/** Writes logical bytes into 1024-byte ASTM-E57 physical pages (1020 payload + 4-byte CRC placeholder). */
function writeE57LogicalPages(
  buf: Uint8Array,
  startPhys: number,
  payload: Uint8Array,
  pageSize = 1024,
): number {
  const payloadPerPage = pageSize - 4;
  let phys = startPhys;
  let src = 0;
  while (src < payload.byteLength) {
    const pageOff = phys % pageSize;
    if (pageOff >= payloadPerPage) {
      phys += pageSize - pageOff;
      continue;
    }
    const take = Math.min(payload.byteLength - src, payloadPerPage - pageOff);
    buf.set(payload.subarray(src, src + take), phys);
    src += take;
    phys += take;
    if (phys % pageSize === payloadPerPage) phys += 4;
  }
  return phys;
}

function buildSyntheticE57(): Uint8Array {
  const pageSize = 1024;
  // Section starts at physical offset 1024 (page 1), XML starts at physical offset 2048 (page 2)
  const secPhys = 1024;
  const dataPhys = secPhys + 32;
  const xmlPhys = 2048;

  // Build 4 float32 points (x, y, z) + uint8 RGB
  const xs = new Float32Array([0, 5, 5, 0]);
  const ys = new Float32Array([0, 0, 4, 4]);
  const zs = new Float32Array([0, 1.5, 3, 1.5]);
  const rs = new Uint8Array([255, 0, 0, 255]);
  const gs = new Uint8Array([0, 255, 0, 255]);
  const bs = new Uint8Array([0, 0, 255, 0]);

  const streams = [
    new Uint8Array(xs.buffer),
    new Uint8Array(ys.buffer),
    new Uint8Array(zs.buffer),
    rs,
    gs,
    bs,
  ];
  const pktLen = 6 + streams.length * 2 + streams.reduce((a, s) => a + s.byteLength, 0);
  const pkt = new Uint8Array(pktLen);
  const pv = new DataView(pkt.buffer);
  pkt[0] = 1; // DataPacket
  pv.setUint16(2, pktLen - 1, true);
  pv.setUint16(4, streams.length, true);
  streams.forEach((s, idx) => pv.setUint16(6 + idx * 2, s.byteLength, true));
  let cur = 6 + streams.length * 2;
  for (const s of streams) {
    pkt.set(s, cur);
    cur += s.byteLength;
  }

  const secHdr = new Uint8Array(32);
  const sv = new DataView(secHdr.buffer);
  secHdr[0] = 1; // CompressedVectorSectionHeader
  sv.setUint32(8, 32 + pktLen, true); // sectionLogicalLength
  sv.setUint32(16, dataPhys, true); // dataPhysicalOffset

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<e57Root type="Structure">
  <guid type="String">{test-e57-root}</guid>
  <data3D type="Vector">
    <vectorChild type="Structure">
      <guid type="String">{scan-1}</guid>
      <name type="String">Site Scan 01</name>
      <sensorVendor type="String">Leica</sensorVendor>
      <sensorModel type="String">BLK360</sensorModel>
      <points type="CompressedVector" fileOffset="${secPhys}" recordCount="4">
        <prototype type="Structure">
          <cartesianX type="Float" precision="single"/>
          <cartesianY type="Float" precision="single"/>
          <cartesianZ type="Float" precision="single"/>
          <colorRed type="Integer" minimum="0" maximum="255"/>
          <colorGreen type="Integer" minimum="0" maximum="255"/>
          <colorBlue type="Integer" minimum="0" maximum="255"/>
        </prototype>
      </points>
    </vectorChild>
  </data3D>
</e57Root>`;
  const xmlBytes = new TextEncoder().encode(xml);

  const fileBytes = new Uint8Array(4096);
  for (let i = 0; i < 8; i++) fileBytes[i] = "ASTM-E57".charCodeAt(i);
  const hv = new DataView(fileBytes.buffer);
  hv.setUint32(8, 1, true); // major
  hv.setUint32(12, 0, true); // minor
  hv.setUint32(16, fileBytes.byteLength, true);
  hv.setUint32(24, xmlPhys, true);
  hv.setUint32(32, xmlBytes.byteLength, true);
  hv.setUint32(40, pageSize, true);

  const secLogical = new Uint8Array(32 + pktLen);
  secLogical.set(secHdr, 0);
  secLogical.set(pkt, 32);
  writeE57LogicalPages(fileBytes, secPhys, secLogical, pageSize);
  writeE57LogicalPages(fileBytes, xmlPhys, xmlBytes, pageSize);
  return fileBytes;
}

function buildSyntheticShapefileZip(): Uint8Array {
  // ESRI Shapefile Polygon (type 5): 20 m x 30 m rectangle in projected metres
  const contentWords = (4 + 32 + 4 + 4 + 4 + 5 * 16) / 2; // 128 bytes = 64 words
  const totalBytes = 100 + 8 + contentWords * 2;
  const shp = new Uint8Array(totalBytes);
  const v = new DataView(shp.buffer);
  v.setInt32(0, 9994, false); // file code big-endian
  v.setInt32(24, totalBytes / 2, false); // file length in 16-bit words
  v.setInt32(28, 1000, true); // version
  v.setInt32(32, 5, true); // Polygon
  v.setFloat64(36, 500000, true); // Xmin (projected MGA metres)
  v.setFloat64(44, 6900000, true); // Ymin
  v.setFloat64(52, 500020, true); // Xmax
  v.setFloat64(60, 6900030, true); // Ymax

  // Record 1 header
  v.setInt32(100, 1, false);
  v.setInt32(104, contentWords, false);
  const c = 108;
  v.setInt32(c, 5, true); // Polygon
  v.setFloat64(c + 4, 500000, true);
  v.setFloat64(c + 12, 6900000, true);
  v.setFloat64(c + 20, 500020, true);
  v.setFloat64(c + 28, 6900030, true);
  v.setInt32(c + 36, 1, true); // numParts
  v.setInt32(c + 40, 5, true); // numPoints
  v.setInt32(c + 44, 0, true); // part 0 start
  const ring: Array<[number, number]> = [
    [500000, 6900000],
    [500020, 6900000],
    [500020, 6900030],
    [500000, 6900030],
    [500000, 6900000],
  ];
  ring.forEach(([x, y], idx) => {
    v.setFloat64(c + 48 + idx * 16, x, true);
    v.setFloat64(c + 48 + idx * 16 + 8, y, true);
  });

  // Minimal dBASE III (.dbf) with 1 record: LOT = "Lot 12 DP88412"
  const dbf = new Uint8Array(65 + 1 + 16);
  const dv = new DataView(dbf.buffer);
  dbf[0] = 0x03;
  dv.setUint32(4, 1, true); // 1 record
  dv.setUint16(8, 65, true); // header len
  dv.setUint16(10, 17, true); // record len (1 flag + 16 field)
  dbf.set(new TextEncoder().encode("LOT"), 32);
  dbf[32 + 11] = "C".charCodeAt(0);
  dbf[32 + 16] = 16;
  dbf[64] = 0x0d; // terminator
  dbf[65] = 0x20; // active record
  dbf.set(new TextEncoder().encode("Lot 12 DP88412  "), 66);

  return zipSync({ "cadastre.shp": shp, "cadastre.dbf": dbf });
}

function buildSyntheticDemGeoTiff(): Uint8Array {
  // 4x4 float32 DEM with Deflate compression + GeoTIFF ModelPixelScaleTag (2m x 2m pixels)
  const w = 4, h = 4;
  const raw = new Float32Array([
    10.0, 10.5, 11.0, 11.5,
    10.2, 11.0, 12.0, 12.5,
    10.5, 11.8, 13.0, 14.0,
    11.0, 12.2, 13.5, 15.0,
  ]);
  const compressed = zlibSync(new Uint8Array(raw.buffer));

  // Layout: Header (8B) | IFD (2 + 10*12 + 4 = 126B @ 8) | PixelScale (24B @ 140) | StripData (@ 170)
  const ifdOff = 8;
  const scaleOff = 140;
  const stripOff = 170;
  const out = new Uint8Array(stripOff + compressed.byteLength);
  const v = new DataView(out.buffer);

  out[0] = 0x49; out[1] = 0x49; // "II" little-endian
  v.setUint16(2, 42, true);
  v.setUint32(4, ifdOff, true);

  const entries: Array<[number, number, number, number]> = [
    [256, 4, 1, w],
    [257, 4, 1, h],
    [258, 3, 1, 32], // 32 bits/sample
    [259, 3, 1, 8], // Deflate compression
    [273, 4, 1, stripOff],
    [277, 3, 1, 1], // 1 band
    [278, 4, 1, h],
    [279, 4, 1, compressed.byteLength],
    [339, 3, 1, 3], // IEEE float SampleFormat
    [33550, 12, 3, scaleOff], // ModelPixelScaleTag (3 doubles)
  ];
  v.setUint16(ifdOff, entries.length, true);
  entries.forEach(([tag, type, count, val], idx) => {
    const b = ifdOff + 2 + idx * 12;
    v.setUint16(b, tag, true);
    v.setUint16(b + 2, type, true);
    v.setUint32(b + 4, count, true);
    v.setUint32(b + 8, val, true);
  });
  v.setFloat64(scaleOff, 2.0, true);
  v.setFloat64(scaleOff + 8, 2.0, true);
  v.setFloat64(scaleOff + 16, 1.0, true);
  out.set(compressed, stripOff);
  return out;
}

function buildSyntheticSkp(): Uint8Array {
  const magic = [
    0xff, 0xfe, 0xff, 0x0e,
    0x53, 0x00, 0x6b, 0x00, 0x65, 0x00, 0x74, 0x00, 0x63, 0x00, 0x68, 0x00, 0x55, 0x00, 0x70, 0x00,
    0x20, 0x00, 0x4d, 0x00, 0x6f, 0x00, 0x64, 0x00, 0x65, 0x00, 0x6c, 0x00,
  ];
  const verStr = "{24.0.484}";
  const verUtf16 = new Uint8Array(verStr.length * 2);
  for (let i = 0; i < verStr.length; i++) verUtf16[i * 2] = verStr.charCodeAt(i);
  const png1x1 = new Uint8Array(
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  const buf = new Uint8Array(magic.length + 16 + verUtf16.length + 16 + png1x1.length);
  buf.set(magic, 0);
  buf.set(verUtf16, magic.length + 8);
  buf.set(png1x1, magic.length + 16 + verUtf16.length + 8);
  return buf;
}

test("Wave 2 format registry includes E57, LAZ, STEP/STP, IGES/IGS, 3DM, SKP, KML, SHP/ZIP, TIF/TIFF", () => {
  const exts = new Set(UNIVERSAL_MODEL_FORMATS.map((f) => f.ext));
  for (const required of [".e57", ".laz", ".step", ".stp", ".iges", ".igs", ".3dm", ".skp", ".kml", ".shp", ".zip", ".tif", ".tiff"]) {
    assert.ok(exts.has(required), `Missing required Wave 2 extension ${required}`);
  }
});

test("ASTM E57 parser reads CRC-framed pages, XML scan metadata, and 3D Cartesian point packets", () => {
  const e57Bytes = buildSyntheticE57();
  assert.equal(isE57File(e57Bytes), true);
  const parsed = parseE57PointCloud(e57Bytes);
  assert.equal(parsed.version, "1.0");
  assert.equal(parsed.scans.length, 1);
  assert.equal(parsed.scans[0]!.sensorVendor, "Leica");
  assert.equal(parsed.scans[0]!.sensorModel, "BLK360");
  assert.equal(parsed.totalPoints, 4);
  assert.equal(parsed.positions.length, 12);
  // Bounding box check: 5 m wide, 3 m tall, 4 m deep
  const box = new THREE.Box3();
  for (let i = 0; i < 4; i++) {
    box.expandByPoint(new THREE.Vector3(parsed.positions[i * 3]!, parsed.positions[i * 3 + 1]!, parsed.positions[i * 3 + 2]!));
  }
  const size = box.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x - 5) < 0.01);
  assert.ok(Math.abs(size.y - 3) < 0.01);
  assert.ok(Math.abs(size.z - 4) < 0.01);
});

test("LAZ decoder handles uncompressed LAS-in-LAZ fallback cleanly and rejects truncated files", async () => {
  const las = new Uint8Array(227 + 40);
  const view = new DataView(las.buffer);
  las.set([0x4c, 0x41, 0x53, 0x46], 0);
  view.setUint32(96, 227, true);
  view.setUint8(104, 0);
  view.setUint16(105, 20, true);
  view.setUint32(107, 2, true);
  view.setFloat64(131, 0.01, true);
  view.setFloat64(139, 0.01, true);
  view.setFloat64(147, 0.01, true);
  view.setInt32(227, 100, true);
  view.setInt32(231, 200, true);
  view.setInt32(235, 300, true);
  view.setInt32(247, 600, true);
  view.setInt32(251, 900, true);
  view.setInt32(255, 1200, true);
  const out = await parseLazPointCloud(las);
  assert.equal(out.totalPoints, 2);
  assert.equal(out.wasCompressed, false);
  await assert.rejects(() => parseLazPointCloud(new Uint8Array(10)), /truncated/i);
});

test("STEP AP214 round-trip: exportStepAp214Solid -> OpenCASCADE WASM tessellation", async () => {
  const stepText = exportStepAp214Solid({ id: "BRK-1", name: "BracketBox", widthMm: 2000, depthMm: 1000, heightMm: 500, toleranceMm: 0.01 });
  const bytes = new TextEncoder().encode(stepText);
  const { group } = await parseStepOrIgesToThreeGroup(bytes, ".step", "bracket.step");
  let tris = 0;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const idx = obj.geometry.getIndex();
      tris += idx ? idx.count / 3 : obj.geometry.getAttribute("position").count / 3;
    }
  });
  assert.ok(tris >= 12, `Expected at least 12 triangles for STEP box solid, got ${tris}`);
  const box = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  assert.ok(Math.abs(box.x - 2.0) < 0.05 && Math.abs(box.y - 1.0) < 0.05 && Math.abs(box.z - 0.5) < 0.05);
});

test("Rhino 3D (.3dm) round-trip via OpenNURBS rhino3dm WASM", async () => {
  const rhinoMod = await import("rhino3dm");
  const rhinoFn = (rhinoMod.default ?? rhinoMod) as unknown as () => Promise<any>;
  const rhino = await rhinoFn();
  const doc = new rhino.File3dm();
  doc.settings().modelUnitSystem = rhino.UnitSystem.Millimeters;
  const layer = new rhino.Layer();
  layer.name = "Facade Panel";
  doc.layers().add(layer);
  const mesh = new rhino.Mesh();
  mesh.vertices().add(0, 0, 0);
  mesh.vertices().add(2000, 0, 0);
  mesh.vertices().add(2000, 1000, 0);
  mesh.vertices().add(0, 1000, 0);
  mesh.faces().addQuadFace(0, 1, 2, 3);
  doc.objects().addMesh(mesh, null);
  const bytes = doc.toByteArray() as Uint8Array;
  doc.delete();

  const { group } = await parseRhino3dmToThreeGroup(bytes, "facade.3dm");
  let meshes = 0;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) meshes++;
  });
  assert.equal(meshes, 1);
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x - 2.0) < 0.02 && Math.abs(size.z - 1.0) < 0.02);
});

test("GIS formats: KML polygon/line/point, Zipped ESRI Shapefile + DBF, and GeoTIFF DEM terrain", () => {
  const kml = `<?xml version="1.0" encoding="UTF-8"?>
  <kml xmlns="http://www.opengis.net/kml/2.2"><Document>
    <Placemark><name>27 Ebden Lot</name><Polygon><outerBoundaryIs><LinearRing>
      <coordinates>147.2500,-42.7900,10 147.2503,-42.7900,10 147.2503,-42.7902,10 147.2500,-42.7902,10 147.2500,-42.7900,10</coordinates>
    </LinearRing></outerBoundaryIs></Polygon></Placemark>
    <Placemark><name>Survey Pin</name><Point><coordinates>147.2501,-42.7901,10</coordinates></Point></Placemark>
  </Document></kml>`;
  const kmlRes = parseKmlToThreeGroup(kml, "site.kml");
  assert.equal(kmlRes.featureCount, 2);
  const kmlSize = new THREE.Box3().setFromObject(kmlRes.group).getSize(new THREE.Vector3());
  assert.ok(kmlSize.x > 15 && kmlSize.z > 15, `Expected metric parcel span, got ${kmlSize.x}x${kmlSize.z}`);

  const shpZip = buildSyntheticShapefileZip();
  const shpRes = parseShapefileToThreeGroup(shpZip, "cadastre.zip");
  assert.equal(shpRes.featureCount, 1);
  let foundLotLabel = false;
  shpRes.group.traverse((o) => {
    if (o.name === "Lot 12 DP88412") foundLotLabel = true;
  });
  assert.equal(foundLotLabel, true);
  const shpSize = new THREE.Box3().setFromObject(shpRes.group).getSize(new THREE.Vector3());
  assert.ok(Math.abs(shpSize.x - 20) < 0.05 && Math.abs(shpSize.z - 30) < 0.05);

  const tifBytes = buildSyntheticDemGeoTiff();
  const tifRes = parseGeoTiffToThreeGroup(tifBytes, "site-dem.tif");
  assert.equal(tifRes.mode, "dem-terrain");
  assert.equal(tifRes.widthPx, 4);
  assert.equal(tifRes.heightPx, 4);
  assert.equal(tifRes.spanMetres.minElev, 10);
  assert.equal(tifRes.spanMetres.maxElev, 15);
  assert.equal(tifRes.spanMetres.width, 8);
});

test("SketchUp (.skp) binary inspector extracts version, embedded PNG preview, and open-format guide", async () => {
  const skpBytes = buildSyntheticSkp();
  assert.equal(isSketchUpBinary(skpBytes), true);
  const res = await inspectSketchUpFile(skpBytes, "house-concept.skp");
  assert.equal(res.validSignature, true);
  assert.equal(res.sketchUpVersion, "24.0.484");
  assert.equal(res.sketchUpYear, "SketchUp 2024");
  assert.ok(res.previewImageDataUrl?.startsWith("data:image/png;base64,"));
  assert.match(res.geometryNote, /\.dae|\.ifc|\.obj/i);
});

test("Round 4 regression checks: 90mm wall preset detection, 480x360 BCF snapshot, unified Untitled project name", () => {
  // #133: uniform 90 mm stud project wins over stale default 260 mm brick veneer in storage
  const p = emptyProject("r4-wall-default");
  const lvl = p.levels[0]!.id;
  p.walls = [
    newWall(p, lvl, [0, 0], [5000, 0], layersForWallPreset("timber-stud-90")),
    newWall(p, lvl, [5000, 0], [5000, 4000], layersForWallPreset("timber-stud-90")),
  ];
  const fakeStorage = {
    getItem: () => "brick-veneer-260",
  };
  assert.equal(loadProjectWallPresetId(fakeStorage, "r4-wall-default", validateProject(p)), "timber-stud-90");

  // #125: BCF fallback snapshot is 480x360 PNG with architectural floor-plan walls
  const pngB64 = createBcfFallbackSnapshotPngBase64(validateProject(p), [p.walls[0]!.id]);
  const pngBuf = Buffer.from(pngB64, "base64");
  assert.equal(pngBuf.readUInt32BE(16), 480);
  assert.equal(pngBuf.readUInt32BE(20), 360);

  // #137: canonical display name maps "New project" to "Untitled project"
  assert.equal(displayProjectName("New project"), "Untitled project");
});
