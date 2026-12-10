import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { area as polygonAreaMm2, emptyProject, newWall, validateProject } from "./architect/model.ts";
import { exportIfc } from "./architect/ifc.ts";
import { designQuantities, slabHasSlope, slabSurfaceMetrics } from "./architect/geometry.ts";
import {
  designMaterialSyncBlockedReason,
  designSyncSummary,
  ifcViewerCoverageForDesign,
  syncDesignMaterials,
} from "./architect/materialBridge.ts";
import {
  attachMaterialSource,
  createProjectMaterials,
  newProjectMaterial,
  projectMaterialTotals,
  putProjectMaterial,
  type ProjectMaterials,
} from "./construction/projectMaterials.ts";
import { parseIfc, ifcToArchitectProject } from "./formats/ifcImport.ts";
import {
  buildIfcProjectMaterials,
  retireBuildingModelMaterials,
  tagArchitectProjectWithIfcSource,
} from "./formats/ifcMaterialBridge.ts";
import { loadUniversalModelFile } from "./formats/universalModelLoader.ts";
import {
  checkArchitectTakeoffSanity,
  checkIfcTakeoffSanity,
  computeScaledVolumeLimitM3,
  runTakeoffSanityCheck,
} from "./takeoffSanityCheck.ts";
import { offlineShellWorkerUrl } from "../lib/offline-shell.ts";
import { computeTakeoffTotals, takeoffItemsCsv, type TakeoffMeasurement } from "./takeoffItems.ts";
import { createDefaultJob } from "./domain.ts";
import { crossCheckPrintedScale, verifySheetScaleAgainstDimensions } from "./printedScaleText.ts";
import { auditPdfTitleBlocks, compareMeasuredAreaToPrinted } from "./drawingTitleBlockAudit.ts";
import { deriveAssistantStatusDisplay } from "./assistant/provider.ts";
import { externalMcpConfig } from "../lib/externalMcp.server.ts";
import { zipSync } from "fflate";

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

  // #170 Driveways 150 mm thick (~92.7 m² sloped surface total), Pad:Pad 1 excluded
  const driveways = arch.slabs.filter((s) => s.name.includes("Generic 150mm"));
  assert.equal(driveways.length, 2);
  for (const d of driveways) {
    assert.equal(d.thickness, 150);
    assert.equal(slabHasSlope(d), true);
  }
  const drivewayAreaM2 = driveways.reduce((s, d) => s + slabSurfaceMetrics(d, arch).areaM2, 0);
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

/** Helper: builds a stale 53-line 583 m³ project material register reproducing the pre-fix Ebden register (#196 / #176). */
function buildStale53Line583M3Register(projectId: string): ProjectMaterials {
  const oldSource = {
    sha256: "b".repeat(64),
    name: "Authored design revision 1.pdf",
    pageCount: 6,
    discipline: "Architectural" as const,
  };
  let reg = attachMaterialSource(createProjectMaterials(projectId), oldSource);

  const addLine = (
    idx: number,
    desc: string,
    category: string,
    qtyM2: number,
    volPerM2: number,
    physicalKey = `design:${projectId}:stale-${idx}`,
  ) => {
    const m = newProjectMaterial(oldSource, 1, crypto.randomUUID());
    m.physicalKey = physicalKey;
    m.stock.stockCode = `DES-STALE-${String(idx).padStart(3, "0")}`;
    m.stock.description = desc;
    m.stock.quantity = qtyM2;
    m.stock.unit = "m2";
    m.stock.reference = `${oldSource.name}, page 1`;
    m.discipline = "Architectural";
    m.category = category;
    m.building = "Authored design / RP20_039";
    m.floor = "Ground";
    m.location = desc;
    m.quantityBasis = "derived";
    m.calculation = `Design revision 1; ${qtyM2.toFixed(2)} m2 net geometry.`;
    m.materialVolumePerUnitM3 = volPerM2;
    m.volumeReference = `Legacy stale geometry ${(qtyM2 * volPerM2).toFixed(2)} m3 / ${qtyM2} m2`;
    reg = putProjectMaterial(reg, m);
  };

  // Line 1: old buggy 2,000 mm driveway (210 m² × 2.0 m = 420 m³)
  addLine(1, "Floor:Generic 150mm:1242629", "Slab", 210, 2.0);
  // Line 2: old Revit site excavation pad (154 m² × 0.305 m = 46.97 m³)
  addLine(2, "Pad:Pad 1:1241256", "Slab", 154, 0.305);
  // Line 3: timber floor (122 m² × 0.209 m = 25.498 m³)
  addLine(3, "Floor:Standard Timber-Wood Finish", "Slab", 122, 0.209);
  // Lines 4..53 (50 more stale building wall/roof/slab lines totalling ~90.532 m³ -> grand total ~583.0 m³)
  for (let i = 4; i <= 53; i++) {
    addLine(i, `Stale Building Layer ${i}`, "Wall layer", 10, 0.181064);
  }
  return reg;
}

test("#176 & #196 whole-register sanity check blocks a 701.7 m³ mixed/stale register and retireBuildingModelMaterials clears it", () => {
  const projectId = "ebden-stale-register-701";
  const stale53 = buildStale53Line583M3Register(projectId);
  const staleTotals = projectMaterialTotals(stale53);
  assert.equal(stale53.materials.length, 53);
  assert.ok(
    Math.abs((staleTotals.materialVolume.value ?? 0) - 583.0) < 1.0,
    `expected ~583 m³ stale register, got ${staleTotals.materialVolume.value}`,
  );

  // Append 27 synthetic IFC lines totalling ~118.7 m³ directly (simulating the pre-#196 bug -> 80 lines, 701.7 m³)
  const ifcSource = {
    sha256: "c".repeat(64),
    name: "RP20_039_DA00_25.06.23.ifc",
    pageCount: 3,
    discipline: "Architectural" as const,
  };
  let mixed80 = attachMaterialSource(stale53, ifcSource);
  for (let i = 1; i <= 27; i++) {
    const m = newProjectMaterial(ifcSource, 1, crypto.randomUUID());
    m.physicalKey = `ifc:${ifcSource.sha256.slice(0, 12)}:ifcwall:assembly-${i}`;
    m.stock.stockCode = `IFC-CCCC-${String(i).padStart(3, "0")}`;
    m.stock.description = `IFC Assembly ${i} (IfcWall)`;
    m.stock.quantity = 10;
    m.stock.unit = "m2";
    m.discipline = "Architectural";
    m.category = "IfcWall";
    m.building = "RP20_039";
    m.floor = "3 levels";
    m.location = "1 element";
    m.quantityBasis = "scheduled";
    m.calculation = `IFC4 Qto takeoff assembly ${i}`;
    m.materialVolumePerUnitM3 = 0.43963; // 27 × 10 × 0.43963 = 118.70 m³ -> 583.0 + 118.7 = 701.7 m³
    m.volumeReference = "IFC IfcWall NetVolume";
    mixed80 = putProjectMaterial(mixed80, m);
  }
  assert.equal(mixed80.materials.length, 80);
  const mixedVol = projectMaterialTotals(mixed80).materialVolume.value ?? 0;
  assert.ok(Math.abs(mixedVol - 701.7) < 1.0, `expected ~701.7 m³ mixed register, got ${mixedVol}`);

  // Whole-register sanity check MUST BLOCK with explicit plain-English reasons!
  const blocked = runTakeoffSanityCheck(mixed80);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.totalMaterialVolumeM3 > 700, `expected > 700 m³, got ${blocked.totalMaterialVolumeM3}`);
  assert.ok(blocked.blockers.some((b) => b.code === "volume-impossible-residential"));
  assert.ok(blocked.blockers.some((b) => b.code === "duplicate-building-sources"));
  assert.ok(blocked.blockers.some((b) => b.code === "slab-too-thick"));
  assert.ok(blocked.blockers.some((b) => b.code === "site-pad-in-slabs"));
  assert.match(blocked.summary, /Blocked by \d+ whole-register takeoff sanity issue/i);

  // Clean retire action removes all 80 stale model lines and passes sanity check
  const cleaned = retireBuildingModelMaterials(mixed80);
  assert.equal(cleaned.retired, 80);
  assert.equal(cleaned.next.materials.length, 0);
  assert.equal(runTakeoffSanityCheck(cleaned.next).ok, true);
});

test("#196 & #197 Ebden re-import retires old 53-line 583 m³ lines, double-import stays 27 assemblies (~120 m³), and Design recognises IFC one-source-of-truth", () => {
  const ebdenIfcPath = "C:\\Users\\danie\\Videos\\RP20_039_DA00_25.06.23.ifc";
  if (!existsSync(ebdenIfcPath)) return;

  const parsed = parseIfc(readFileSync(ebdenIfcPath, "utf8"));
  const projectId = "ebden-reimport-196-197";
  const ifcSource = {
    sha256: "d".repeat(64),
    name: "RP20_039_DA00_25.06.23.ifc",
    pageCount: Math.max(1, parsed.storeys.length),
    discipline: "Architectural" as const,
  };

  // (a) Double-importing Ebden on a fresh register leaves EXACTLY 27 assemblies & ~120 m³
  const first = buildIfcProjectMaterials(parsed, createProjectMaterials(projectId), ifcSource);
  assert.equal(first.added, 27);
  assert.equal(first.updated, 0);
  assert.equal(first.retired, 0);
  assert.equal(first.next.materials.length, 27);
  assert.equal(first.registerSanity.ok, true);
  const firstVol = projectMaterialTotals(first.next).materialVolume.value ?? 0;
  assert.ok(firstVol > 105 && firstVol < 130, `expected ~120 m³, got ${firstVol}`);

  const second = buildIfcProjectMaterials(parsed, first.next, ifcSource);
  assert.equal(second.added, 0);
  assert.equal(second.updated, 27);
  assert.equal(second.retired, 0);
  assert.equal(second.next.materials.length, 27);
  const secondVol = projectMaterialTotals(second.next).materialVolume.value ?? 0;
  assert.ok(Math.abs(secondVol - firstVol) < 0.01, `double import drifted volume: ${firstVol} vs ${secondVol}`);

  // Re-importing with a new file revision (different SHA-256) replaces the previous 27 lines -> STILL 27!
  const newSha = buildIfcProjectMaterials(parsed, second.next, {
    ...ifcSource,
    sha256: "e".repeat(64),
    name: "RP20_039_DA00_Rev2.ifc",
  });
  assert.equal(newSha.added, 27);
  assert.equal(newSha.retired, 27);
  assert.equal(newSha.next.materials.length, 27);
  assert.equal(newSha.registerSanity.ok, true);

  // (b) Importing Ebden onto an older stale 53-line 583 m³ project retires all 53 old lines -> EXACTLY 27 assemblies & ~120 m³ (NEVER 80 / 701.7 m³)
  const stale53 = buildStale53Line583M3Register(projectId);
  const replaced = buildIfcProjectMaterials(parsed, stale53, ifcSource);
  assert.equal(replaced.retired, 53);
  assert.equal(replaced.added, 27);
  assert.equal(replaced.next.materials.length, 27);
  assert.equal(replaced.registerSanity.ok, true);
  const replacedVol = projectMaterialTotals(replaced.next).materialVolume.value ?? 0;
  assert.ok(replacedVol > 105 && replacedVol < 130, `expected ~120 m³ after replacing 583 m³ stale register, got ${replacedVol}`);

  // Manual 2D takeoff items (`takeoff-item:*`) are preserved alongside the 27 IFC assemblies
  const manualSource = { sha256: "f".repeat(64), name: "site-plan.pdf", pageCount: 1, discipline: "Civil" as const };
  let withManual = attachMaterialSource(stale53, manualSource);
  const manualLine = newProjectMaterial(manualSource, 1, crypto.randomUUID());
  manualLine.physicalKey = "takeoff-item:fence-run-1";
  manualLine.stock.stockCode = "TKO-001";
  manualLine.stock.description = "Boundary Colorbond fence";
  manualLine.stock.quantity = 24;
  manualLine.stock.unit = "m";
  manualLine.discipline = "Civil";
  manualLine.category = "Fencing";
  manualLine.building = "Site";
  manualLine.floor = "Ground";
  manualLine.location = "North boundary";
  manualLine.quantityBasis = "measured";
  manualLine.calculation = "Measured on calibrated sheet 1";
  withManual = putProjectMaterial(withManual, manualLine);

  const replacedKeepManual = buildIfcProjectMaterials(parsed, withManual, ifcSource);
  assert.equal(replacedKeepManual.retired, 53);
  assert.equal(replacedKeepManual.next.materials.length, 28, "27 IFC assemblies + 1 preserved manual 2D takeoff line");
  assert.ok(replacedKeepManual.next.materials.some((m) => m.physicalKey === "takeoff-item:fence-run-1"));

  // (c) #197 One source of truth between IFC Viewer assemblies & Design Materials & cost
  const rawArch = ifcToArchitectProject(parsed, projectId);
  const taggedArch = tagArchitectProjectWithIfcSource(rawArch, {
    sha256: ifcSource.sha256,
    fileName: ifcSource.name,
  });

  const coverageTagged = ifcViewerCoverageForDesign(taggedArch, replaced.next);
  assert.ok(coverageTagged, "tagged IFC-derived design must be recognised as covered by IFC Viewer takeoff");
  assert.equal(coverageTagged.assemblyCount, 27);
  assert.equal(coverageTagged.sourceName, ifcSource.name);
  assert.match(coverageTagged.summary, /Already covered by IFC Viewer takeoff \(27 assemblies synced\)/);

  // Even without the explicit tag, matching IFC building name still detects coverage
  const coverageByName = ifcViewerCoverageForDesign(rawArch, replaced.next);
  assert.ok(coverageByName);
  assert.equal(coverageByName.assemblyCount, 27);

  // designSyncSummary reports 0 unsynced duplicates and syncDesignMaterials refuses to double-count
  const summary = designSyncSummary(taggedArch, replaced.next);
  assert.equal(summary.add, 0);
  assert.equal(summary.update, 0);
  assert.equal(summary.retire, 0);
  assert.equal(summary.ifcCovered?.assemblyCount, 27);
  assert.throws(
    () => syncDesignMaterials(taggedArch, replaced.next, {
      sha256: "9".repeat(64),
      name: "Authored design revision 1.pdf",
      pageCount: 2,
      discipline: "Architectural",
    }),
    /Already covered by IFC Viewer takeoff \(27 assemblies synced\)/,
  );

  // A normal user-authored design NOT covered by an IFC Viewer takeoff still syncs normally!
  const userDesign = emptyProject("user-authored-studio");
  userDesign.name = "Backyard Studio";
  userDesign.walls.push(newWall(userDesign, userDesign.levels[0]!.id, [0, 0], [5000, 0]));
  const userReg = createProjectMaterials("user-authored-studio");
  assert.equal(ifcViewerCoverageForDesign(userDesign, userReg), null);
  const userSummary = designSyncSummary(userDesign, userReg);
  assert.ok(userSummary.add > 0);
  assert.equal(userSummary.ifcCovered, undefined);

  // Verify UI wiring in SyncDesignMaterials, ArchitectWorkspace, UniversalModelImportPanel, and ProjectMaterialsPanel
  assert.match(read("architect/SyncDesignMaterials.tsx"), /data-testid="design-ifc-covered-badge"/);
  assert.match(read("architect/ArchitectWorkspace.tsx"), /ifcViewerCoverageForDesign\(p, register\)/);
  assert.match(read("formats/UniversalModelImportPanel.tsx"), /data-testid="ifc-retire-resync-btn"/);
  assert.match(read("formats/UniversalModelImportPanel.tsx"), /tagArchitectProjectWithIfcSource/);
  assert.match(read("ProjectMaterialsPanel.tsx"), /data-testid="register-sanity-blocker"/);
  assert.match(read("ProjectMaterialsPanel.tsx"), /data-testid="retire-stale-model-lines-btn"/);
});

test("Round 9 fixes: Design wall volume matches Ebden IFC 24.78 m³ ±2%, scaled sanity + override, #199, #200, #201, #202, GST label, MCP Python & 2D/3D viewport controls", async () => {
  // 1. Ebden Design wall volume matches IFC 24.78 m³ ±2% while preserving External (113.38 m²) & Internal (93.84 m²) wall areas
  const ebdenIfcPath = "C:\\Users\\danie\\Videos\\RP20_039_DA00_25.06.23.ifc";
  if (existsSync(ebdenIfcPath)) {
    const parsed = parseIfc(readFileSync(ebdenIfcPath, "utf8"));
    const arch = ifcToArchitectProject(parsed, "ebden-vol-check");
    const q = designQuantities(arch);
    const wallRows = q.rows.filter((r) => r.layerId !== "slab" && r.layerId !== "roof" && r.layerId !== "fascia" && r.layerId !== "gutter");
    const totalWallVol = wallRows.reduce((s, r) => s + (r.materialVolumeM3 ?? 0), 0);
    const extArea = wallRows.filter((r) => /scyon|ext/i.test(r.name)).reduce((s, r) => s + r.areaM2, 0);
    const intArea = wallRows.filter((r) => !/scyon|ext/i.test(r.name)).reduce((s, r) => s + r.areaM2, 0);
    assert.ok(Math.abs(totalWallVol - 24.78) / 24.78 <= 0.02, `Design wall volume ${totalWallVol.toFixed(3)} m³ must be within ±2% of 24.78 m³`);
    assert.ok(Math.abs(extArea - 113.38) / 113.38 <= 0.02, `External wall area ${extArea.toFixed(2)} m² must stay within ±2% of 113.38 m²`);
    assert.ok(Math.abs(intArea - 93.84) / 93.84 <= 0.02, `Internal wall area ${intArea.toFixed(2)} m² must stay within ±2% of 93.84 m²`);
  }

  // 2. Building-scaled sanity limit + explicit override with reason
  assert.equal(computeScaledVolumeLimitM3(122), 500);
  assert.equal(computeScaledVolumeLimitM3(2000), 6000);
  const largeCommercial = emptyProject("commercial-2000m2");
  largeCommercial.slabs.push({
    id: crypto.randomUUID(),
    revision: 1,
    levelId: largeCommercial.levels[0]!.id,
    name: "Commercial Floor Slab",
    points: [[0, 0], [50000, 0], [50000, 40000], [0, 40000]],
    thickness: 300, // 2,000 m² × 0.3 m = 600 m³ (> 500 m³ old fixed cap, valid for a 2,000 m² building!)
    offset: 0,
    material: "Concrete",
  });
  const largeCheck = checkArchitectTakeoffSanity(largeCommercial);
  assert.equal(largeCheck.ok, true, `2,000 m² building at 600 m³ must not be false-blocked: ${largeCheck.summary}`);
  assert.equal(largeCheck.scaledVolumeLimitM3, 6000);

  const stale53 = buildStale53Line583M3Register("override-job");
  const blocked = runTakeoffSanityCheck(stale53);
  assert.equal(blocked.ok, false);
  const overridden = runTakeoffSanityCheck(stale53, { overrideReason: "Verified transfer slab pour per structural schedule" });
  assert.equal(overridden.ok, true);
  assert.equal(overridden.overriddenByReason, "Verified transfer slab pour per structural schedule");
  assert.ok(overridden.warnings.length >= blocked.blockers.length);

  // 3. #199 Build-tied offline service worker URL & cache-busting headers
  const commit = "a".repeat(40);
  assert.equal(offlineShellWorkerUrl({ VITE_XRAY_SOURCE_COMMIT: commit, VITE_XRAY_SOURCE_CHANGED_FILES: "0" }), `/xray-sw.js?v=${commit.slice(0, 12)}`);
  assert.equal(offlineShellWorkerUrl({}), "/xray-sw.js");
  assert.match(readFileSync(new URL("../../public/xray-sw.js", import.meta.url), "utf8"), /SHELL_BUILD/);
  assert.match(readFileSync(new URL("../../scripts/preview-built.mjs", import.meta.url), "utf8"), /no-store, no-cache, must-revalidate/);

  // 4. #200 Open in Architect CAD sets architect design mode & dispatches workspace switch
  const importerSrc = read("formats/UniversalModelImportPanel.tsx");
  assert.match(importerSrc, /writeDesignMode\(window\.localStorage, projectId, "architect"\)/);
  assert.match(importerSrc, /xray:open-architect-workspace/);

  // 5. #201 Wrong-file messages for .pdf and .zip containing .pdf (no ESRI Shapefile false error!)
  const pdfFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34])], "RP20_039_DA00.pdf", { type: "application/pdf" });
  const pdfResult = await loadUniversalModelFile(pdfFile);
  assert.equal(pdfResult.kind, "vector-2d-redirect");
  assert.match(pdfResult.vector2d?.reason ?? "", /This is a drawing, not a 3D model/i);
  assert.equal(pdfResult.vector2d?.drawingFile?.name, "RP20_039_DA00.pdf");

  const zippedPdfBytes = zipSync({ "RP20_039_DA00_Updated 27.06.23.pdf": new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]) });
  const zippedPdfFile = new File([zippedPdfBytes], "RP20_039_DA00_Updated 27.06.23.zip", { type: "application/zip" });
  const zipPdfResult = await loadUniversalModelFile(zippedPdfFile);
  assert.equal(zipPdfResult.kind, "vector-2d-redirect");
  assert.match(zipPdfResult.vector2d?.reason ?? "", /This is a drawing.*not a 3D model/i);
  assert.doesNotMatch(zipPdfResult.vector2d?.reason ?? "", /Shapefile/i);
  assert.equal(zipPdfResult.vector2d?.drawingFile?.name, "RP20_039_DA00_Updated 27.06.23.pdf");

  const emptyZipBytes = zipSync({ "notes.txt": new TextEncoder().encode("hello") });
  const emptyZipFile = new File([emptyZipBytes], "notes.zip", { type: "application/zip" });
  await assert.rejects(() => loadUniversalModelFile(emptyZipFile), /3D\/BIM model.*drawing.*ESRI Shapefile/i);

  // 6. #202 Live assistant header shows "AI is off for this project" when AI is off
  const offDisplay = deriveAssistantStatusDisplay({
    busy: false,
    status: { available: false, message: "No key" },
    connected: false,
    lastError: null,
    aiOff: true,
  });
  assert.equal(offDisplay.label, "AI is off for this project");
  assert.equal(offDisplay.ready, false);

  // 7. Permanent MCP Python resolver selects a valid Python executable without crashing
  const mcpCfg = externalMcpConfig(process.cwd());
  assert.ok(mcpCfg.mcpServers["xray-by-looplet"].command.length > 0);

  // 8. 2D/3D viewport zoom +/-, Link, click-to-activate, Snapshots folder & Tour dock intro flash wiring
  const archWs = read("architect/ArchitectWorkspace.tsx");
  assert.match(archWs, /data-testid="zoom-in-2d"/);
  assert.match(archWs, /data-testid="zoom-out-2d"/);
  assert.match(archWs, /data-testid="zoom-link-toggle"/);
  assert.match(archWs, /data-testid="snapshot-2d-btn"/);
  assert.match(archWs, /data-testid="snapshots-folder-btn"/);
  const arch3d = read("architect/Architect3D.tsx");
  assert.match(arch3d, /data-testid="zoom-in-3d"/);
  assert.match(arch3d, /data-testid="zoom-out-3d"/);
  assert.match(arch3d, /data-testid="snapshot-3d-btn"/);
  assert.match(read("tour/XRayGuidedTour.tsx"), /data-testid="xray-tour-dock-intro-banner"/);

  // 9. #206 BCF Create issue disabled hint & prominent styling + ModelReviewControls disabled hint
  assert.match(read("architect/BcfIssuesPanel.tsx"), /data-testid="bcf-create-hint"/);
  assert.match(read("architect/bcfIssuesPanel.css"), /\.bcf-hint\s*\{/);
  assert.match(read("ModelReviewControls.tsx"), /data-testid="model-issue-create-hint"/);
});

test("#203 Design IFC export preserves columns, railing, skylight, and pier footings on Ebden IFC round-trip", () => {
  const ebdenIfcPath = "C:\\Users\\danie\\Videos\\RP20_039_DA00_25.06.23.ifc";
  if (!existsSync(ebdenIfcPath)) return;
  const parsed = parseIfc(readFileSync(ebdenIfcPath, "utf8"));
  const arch = ifcToArchitectProject(parsed, "ebden-203-export");
  const ifc = exportIfc(arch);
  const count = (entity: string) =>
    ifc.split("\n").filter((line) => new RegExp(`^#\\d+=${entity}\\(`).test(line)).length;
  assert.equal(count("IFCBUILDINGSTOREY"), 6);
  assert.equal(count("IFCWALL"), 18);
  assert.equal(count("IFCDOOR"), 10);
  assert.equal(count("IFCWINDOW"), 8, "7 wall windows + 1 roof skylight");
  assert.equal(count("IFCCOLUMN"), 22);
  assert.equal(count("IFCRAILING"), 1);
  assert.equal(count("IFCFOOTING"), 21);
  assert.equal(count("IFCROOF"), 1);
  const reParsed = parseIfc(ifc);
  assert.equal(reParsed.elementCounts.columns, 22);
  assert.equal(reParsed.elementCounts.railings, 1);
  assert.equal(reParsed.elementCounts.windows, 8);
  assert.equal(reParsed.elementCounts.footings, 21);
});

test("#207 assigned rectangle omits derived perimeter from unassigned summary CSV rows", () => {
  const job = createDefaultJob();
  job.takeoffItems = [{ id: "item-floor", name: "Timber floor", kind: "area", wastePercent: 0, note: "" }];
  const measurements: TakeoffMeasurement[] = [
    {
      entityType: "area",
      entityId: "rect-1",
      label: "Rectangle",
      sheet: 7,
      kind: "area",
      unit: "m²",
      quantityOrigin: "manual",
      quantity: 116.084,
      reason: null,
      itemId: "item-floor",
    },
    {
      entityType: "perimeter",
      entityId: "rect-1",
      label: "Rectangle perimeter",
      sheet: 7,
      kind: "length",
      unit: "m",
      quantityOrigin: "manual",
      quantity: 44.992,
      reason: null,
      itemId: null,
    },
  ];
  const totals = computeTakeoffTotals(job, measurements);
  assert.equal(totals.unassigned.length, 0, "derived perimeter of an assigned area is not listed as unassigned");
  const csv = takeoffItemsCsv(totals, "RP20_039.pdf", undefined, { rowMode: "totals-only" });
  assert.equal(csv.includes("(unassigned)"), false, "Summary CSV contains no (unassigned) row for a fully assigned rectangle");
  assert.match(csv, /"Timber floor","area","m²","all",1,116\.084/);
});

test("#208 & #209 printed scale cross-check and printed area comparison work synthetically and on Ebden PDF", async () => {
  // Synthetic #208 check: 14510 mm printed, 411.307 pt horizontal line -> exact 1:100
  const linePt = 14.51 / (100 * 0.0254 / 72);
  const synLines = [100, 200, 100 + linePt, 200];
  const synDims = [{ text: "14510", mm: 14510, x: 100 + linePt / 2, y: 192, vertical: false }];
  const okCheck = crossCheckPrintedScale(synDims, synLines, 100 * 0.0254 / 72, [{ denominator: 100, count: 2 }, { denominator: 200, count: 1 }]);
  assert.equal(okCheck?.status, "confirmed");
  assert.equal(okCheck?.message, "14510 printed, 14.5 m measured: scale confirmed");

  const badCheck = crossCheckPrintedScale(synDims, synLines, 200 * 0.0254 / 72, [{ denominator: 100, count: 2 }, { denominator: 200, count: 1 }]);
  assert.equal(badCheck?.status, "warning");
  assert.equal(badCheck?.suggestedDenominator, 100);
  assert.match(badCheck?.message ?? "", /Scale warning: 14510 printed, 29\.0 m measured \(\+100% off\)/);

  // Synthetic #209 check
  const cmp = compareMeasuredAreaToPrinted("Timber floor", 116.08, [
    { page: 8, sheetLabel: "Sheet 8", metricKey: "floor-area", metricLabel: "Floor area", value: 122, unit: "m²", rawText: "Floor area 122 m²" },
  ], 8);
  assert.equal(cmp?.message, "116.08 m² measured vs 122 m² printed (−4.9%)");
  assert.equal(cmp?.severity, "info");

  // Real Ebden PDF check when present
  const ebdenPdf = "C:\\Users\\danie\\.gemini\\antigravity\\brain\\7ae6602f-612a-4d26-838e-30faa2e39d39\\.user_uploaded\\media_1796857977641_1c4c7d63.pdf";
  if (existsSync(ebdenPdf)) {
    const bytes = new Uint8Array(readFileSync(ebdenPdf));
    const realOk = await verifySheetScaleAgainstDimensions({ bytes, kind: "pdf" }, 7, 100 * 0.0254 / 72);
    assert.equal(realOk?.status, "confirmed");
    assert.equal(realOk?.message, "14510 printed, 14.5 m measured: scale confirmed");
    const realBad = await verifySheetScaleAgainstDimensions({ bytes, kind: "pdf" }, 7, 200 * 0.0254 / 72);
    assert.equal(realBad?.status, "warning");
    assert.equal(realBad?.suggestedDenominator, 100);
    const tb = await auditPdfTitleBlocks(bytes);
    const realFloor = compareMeasuredAreaToPrinted("Timber floor", 116.08, tb.areas, 8);
    assert.equal(realFloor?.message, "116.08 m² measured vs 122 m² printed (−4.9%)");
  }
});
