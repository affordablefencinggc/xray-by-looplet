import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { area as polygonAreaMm2, emptyProject, newWall, validateProject } from "./architect/model.ts";
import { designQuantities } from "./architect/geometry.ts";
import { designMaterialSyncBlockedReason } from "./architect/materialBridge.ts";
import { createProjectMaterials } from "./construction/projectMaterials.ts";
import { parseIfc, ifcToArchitectProject } from "./formats/ifcImport.ts";
import { buildIfcProjectMaterials } from "./formats/ifcMaterialBridge.ts";
import { loadUniversalModelFile } from "./formats/universalModelLoader.ts";
import { checkArchitectTakeoffSanity, checkIfcTakeoffSanity } from "./takeoffSanityCheck.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), "utf8");

test("P0 #2 sanity check blocks impossible 2,000 mm driveway / 583 m³ Ebden takeoff and site pad markers", () => {
  const p = emptyProject("ebden-broken-regression");
  const lvl = p.levels[0]!.id;
  // Normal 122 m² timber floor
  p.slabs.push({
    id: "floor-1",
    revision: 1,
    levelId: lvl,
    name: "Floor:Standard Timber-Wood Finish:857198",
    points: [[0, 0], [14510, 0], [14510, 8410], [0, 8410]],
    thickness: 209,
    offset: 0,
    material: "Floor:Standard Timber-Wood Finish",
    slabType: "timber-floor",
  });
  // Old buggy sloped driveway imported as 2,000 mm thick (420 m³!)
  p.slabs.push({
    id: "driveway-bug",
    revision: 1,
    levelId: lvl,
    name: "Floor:Generic 150mm:1242629",
    points: [[0, 0], [15000, 0], [15000, 14000], [0, 14000]],
    thickness: 2000,
    offset: 0,
    material: "Floor:Generic 150mm",
    slabType: "concrete",
  });
  // Old buggy Revit site excavation pad imported as concrete (47 m³!)
  p.slabs.push({
    id: "pad-bug",
    revision: 1,
    levelId: lvl,
    name: "Pad:Pad 1:1241256",
    points: [[0, 0], [14000, 0], [14000, 11000], [0, 11000]],
    thickness: 305,
    offset: 0,
    material: "Pad:Pad 1",
    slabType: "concrete",
  });
  // Extra oversized slab to push total past 583 m³
  p.slabs.push({
    id: "extra-bug",
    revision: 1,
    levelId: lvl,
    name: "Floor:Oversized Test Slab",
    points: [[0, 0], [12000, 0], [12000, 10000], [0, 10000]],
    thickness: 1000,
    offset: 0,
    material: "Concrete",
    slabType: "concrete",
  });

  const valid = validateProject(p);
  const report = checkArchitectTakeoffSanity(valid, { printedFloorAreaM2: 122.0 });
  assert.equal(report.ok, false);
  assert.ok(report.totalMaterialVolumeM3 > 500, `expected > 500 m³, got ${report.totalMaterialVolumeM3}`);
  assert.ok(report.blockers.some((b) => b.code === "slab-too-thick"));
  assert.ok(report.blockers.some((b) => b.code === "site-pad-in-slabs"));
  assert.ok(
    report.blockers.some(
      (b) => b.code === "volume-impossible-residential" || b.code === "volume-exceeds-envelope",
    ),
  );

  // Material bridge refuses sync with plain-English blocker reason
  const blockedReason = designMaterialSyncBlockedReason(valid);
  assert.ok(blockedReason && /Blocked by/i.test(blockedReason), `expected blocker message, got: ${blockedReason}`);
});

test("P0 #2 sanity check flags >10% floor area mismatch against printed drawing area, passes clean house", () => {
  const p = emptyProject("ebden-clean");
  const lvl = p.levels[0]!.id;
  p.walls.push(
    newWall(p, lvl, [0, 0], [14510, 0]),
    newWall(p, lvl, [14510, 0], [14510, 8410]),
    newWall(p, lvl, [14510, 8410], [0, 8410]),
    newWall(p, lvl, [0, 8410], [0, 0]),
  );
  p.slabs.push({
    id: "floor-clean",
    revision: 1,
    levelId: lvl,
    name: "Floor:Standard Timber-Wood Finish",
    points: [[0, 0], [14510, 0], [14510, 8410], [0, 8410]],
    thickness: 209,
    offset: 0,
    material: "Floor:Standard Timber-Wood Finish",
    slabType: "timber-floor",
  });
  // Deep concrete pier (1,000 mm deep) is a legitimate footing, NOT a slab blocker
  p.slabs.push({
    id: "pier-clean",
    revision: 1,
    levelId: lvl,
    name: "Floor:PIER:1119035",
    points: [[1000, 1000], [1450, 1000], [1450, 1450], [1000, 1450]],
    thickness: 1000,
    offset: -1000,
    material: "Concrete Pier Ø450 mm",
    slabType: "concrete",
  });

  const valid = validateProject(p);
  const okReport = checkArchitectTakeoffSanity(valid, { printedFloorAreaM2: 122.0 });
  assert.equal(okReport.ok, true, `unexpected blockers: ${JSON.stringify(okReport.blockers)}`);
  assert.equal(designMaterialSyncBlockedReason(valid), null);

  // Same floor (122 m²) vs printed drawing claiming 150 m² (>10% mismatch) -> blocked
  const mismatchReport = checkArchitectTakeoffSanity(valid, { printedFloorAreaM2: 150.0 });
  assert.equal(mismatchReport.ok, false);
  assert.ok(mismatchReport.blockers.some((b) => b.code === "area-mismatch-printed"));
});

test("#164 unsupported file type (.docx) dropped into UniversalModelImportPanel returns clear 'Unsupported file type' error", async () => {
  const docxFile = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "specification.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  await assert.rejects(
    () => loadUniversalModelFile(docxFile),
    /Unsupported file type/i,
  );

  // Panel has explicit drag-and-drop zone, persistence cache, ground & entourage toggles, and Takeoff sync button
  const panel = read("formats/UniversalModelImportPanel.tsx");
  assert.match(panel, /data-testid="universal-model-dropzone"/);
  assert.match(panel, /universalModelCache/);
  assert.match(panel, /data-testid="ifc-toggle-ground"/);
  assert.match(panel, /data-testid="ifc-toggle-entourage"/);
  assert.match(panel, /data-testid="ifc-open-in-takeoff"/);
  assert.match(panel, /data-testid="ifc-sanity-badge"/);

  // Universal document-level file drop enhancer mounted in Studio.tsx
  const studio = read("Studio.tsx");
  assert.match(studio, /installUniversalFileDrop\(\)/);

  // #174 Architect level selector shows "Elev +3.375 m" instead of repeated "FFL"
  const workspace = read("architect/ArchitectWorkspace.tsx");
  assert.match(workspace, /Elev \{l\.elevation >= 0 \? "\+" : ""\}\{\(l\.elevation \/ 1000\)\.toFixed\(3\)\} m/);
});

test("Real 20.9 MB Revit LT 2026 Ebden Street IFC4 full regression (#165-#172, P0 #1 & P0 #2) when present", () => {
  const ebdenIfcPath = "C:\\Users\\danie\\Videos\\RP20_039_DA00_25.06.23.ifc";
  if (!existsSync(ebdenIfcPath)) return;

  const raw = readFileSync(ebdenIfcPath, "utf8");
  const parsed = parseIfc(raw);

  // #165 Volumes realistic & well within bounding box
  const sanity = checkIfcTakeoffSanity(parsed, { printedFloorAreaM2: 122.0 });
  assert.equal(sanity.ok, true, `Ebden IFC failed sanity check: ${sanity.summary}`);
  assert.ok(parsed.totalVolumeM3 > 90 && parsed.totalVolumeM3 < 150, `expected ~120 m³, got ${parsed.totalVolumeM3}`);

  // #166 Exact IFC quantities (< 1% error)
  const scyon = parsed.typeQuantities.find((t) => /Scyon Axon/i.test(t.typeName));
  const internalWalls = parsed.typeQuantities.find((t) => /Internal Wall/i.test(t.typeName));
  const floor = parsed.typeQuantities.find((t) => /Standard Timber-Wood Finish/i.test(t.typeName));
  const decks = parsed.typeQuantities.find((t) => /Decking/i.test(t.typeName));
  const roof = parsed.classQuantities.find((c) => c.ifcClass === "IfcRoof");
  const gutter = parsed.classQuantities.find((c) => c.ifcClass === "IfcPipeSegment");

  assert.ok(scyon && Math.abs(scyon.areaM2 - 113.38) / 113.38 < 0.01, `Scyon walls: ${scyon?.areaM2}`);
  assert.ok(internalWalls && Math.abs(internalWalls.areaM2 - 93.84) / 93.84 < 0.01, `Internal walls: ${internalWalls?.areaM2}`);
  assert.ok(floor && Math.abs(floor.areaM2 - 122.0) / 122.0 < 0.01, `Floor: ${floor?.areaM2}`);
  assert.ok(decks && Math.abs(decks.areaM2 - 50.8) / 50.8 < 0.01, `Decks: ${decks?.areaM2}`);
  assert.ok(roof && Math.abs(roof.areaM2 - 145.35) / 145.35 < 0.01, `Roof: ${roof?.areaM2}`);
  assert.equal(parsed.elementCounts.doors, 10);
  assert.equal(parsed.elementCounts.windows, 8);

  // #167 0 entourage in takeoff, 14.58 m gutter, terrain meshes extracted
  assert.equal(parsed.elementCounts.furnitureInTakeoff, 0);
  assert.ok(parsed.terrainParts.length >= 2, `expected terrain parts, got ${parsed.terrainParts.length}`);
  assert.ok(parsed.entourageParts.length >= 35, `expected visual-only entourage parts, got ${parsed.entourageParts.length}`);
  assert.ok(gutter && Math.abs(gutter.lengthM - 14.58) < 0.05, `Gutter length: ${gutter?.lengthM}`);

  // #168-#172 Open in Architect CAD
  const arch = ifcToArchitectProject(parsed, "ebden-real-regression");
  assert.equal(arch.walls.length, 18);
  assert.equal(arch.openings.length + (arch.skylights?.length ?? 0), 18);
  assert.equal(arch.columns?.length, 22);
  assert.equal(arch.balustrades?.length, 1);

  // #168 External net wall area within 1% of 113.38 m²
  const dq = designQuantities(arch);
  const extNetM2 = dq.rows
    .filter((r) => /Scyon Axon/i.test(r.name))
    .reduce((s, r) => s + r.areaM2, 0);
  assert.ok(Math.abs(extNetM2 - 113.38) / 113.38 < 0.01, `Architect CAD Scyon net area ${extNetM2} m² vs 113.38 m²`);

  // #169 Slab materials preserved (timber-floor + timber-deck)
  const timberSlab = arch.slabs.find((s) => s.name.includes("Standard Timber"));
  assert.equal(timberSlab?.slabType, "timber-floor");
  assert.ok(Math.abs(timberSlab!.offset) < 10, `expected timber floor offset near 0 mm, got ${timberSlab?.offset}`);
  assert.ok(arch.slabs.filter((s) => s.slabType === "timber-deck").length >= 3);

  // #170 Driveways 150 mm thick (~92.7 m² total), Pad:Pad 1 excluded
  const driveways = arch.slabs.filter((s) => s.name.includes("Generic 150mm"));
  assert.equal(driveways.length, 2);
  for (const d of driveways) assert.equal(d.thickness, 150);
  const drivewayAreaM2 = driveways.reduce((s, d) => s + polygonAreaMm2(d.points) / 1_000_000, 0);
  assert.ok(Math.abs(drivewayAreaM2 - 92.71) < 0.5, `Driveway area: ${drivewayAreaM2}`);
  assert.equal(arch.slabs.some((s) => /Pad:Pad/i.test(s.name)), false);

  // #171 Round piers Ø450 mm -> 0.159 m²
  const piers = arch.slabs.filter((s) => s.name.includes("PIER"));
  assert.equal(piers.length, 21);
  const samplePierArea = polygonAreaMm2(piers[0]!.points) / 1_000_000;
  assert.ok(Math.abs(samplePierArea - 0.159) < 0.002, `Pier area: ${samplePierArea}`);

  // P0 #2 Architect CAD sanity check passes cleanly on fixed Ebden model
  const archSanity = checkArchitectTakeoffSanity(arch, { printedFloorAreaM2: 122.0 });
  assert.equal(archSanity.ok, true, `Fixed Ebden Architect CAD failed sanity check: ${archSanity.summary}`);

  // P0 #1 Direct IFC -> Project material takeoff sync populates valid ProjectMaterials register
  const baseReg = createProjectMaterials("ebden-real-regression");
  const synced = buildIfcProjectMaterials(parsed, baseReg, {
    sha256: "a".repeat(64),
    name: "RP20_039_DA00_25.06.23.ifc",
    pageCount: parsed.storeys.length,
    discipline: "Architectural",
  });
  assert.ok(synced.added >= 15, `expected >= 15 synced IFC assemblies, got ${synced.added}`);
  assert.equal(synced.skippedSitePads, 1);
  assert.equal(
    synced.next.materials.some((m) => /Pad:Pad|furniture|car|sofa/i.test(m.stock.description)),
    false,
  );
  const syncedFloor = synced.next.materials.find((m) => /Standard Timber-Wood Finish/i.test(m.stock.description));
  assert.equal(syncedFloor?.stock.unit, "m2");
  assert.equal(syncedFloor?.stock.quantity, 122);
});
