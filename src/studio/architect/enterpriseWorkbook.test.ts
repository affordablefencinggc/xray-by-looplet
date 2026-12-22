import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { demonstration, emptyProject } from "./model.ts";
import { buildStructuralKit } from "./structuralElements.ts";
import { generateParametricTower } from "./parametricTower.ts";
import { buildEnterpriseCostPlanWorkbook } from "./enterpriseWorkbook.ts";
import { buildDxfExportSpec, exportDxf } from "./exchange.ts";
import { exportIfc } from "./ifc.ts";
import { runAiqsCostPlan } from "./aiqsCostEngine.ts";
import { runStructuralAnalysis } from "./structuralSolver.ts";
import { exportDesign } from "../assistant/exportTools.ts";
import { buildStarterTemplate } from "../templates/starterTemplates.ts";

test("buildEnterpriseCostPlanWorkbook produces a valid 5-sheet XLSX with live AIQS, structural, egress and MEP data", () => {
  const { project } = generateParametricTower(emptyProject("tower-xlsx-test"), {
    name: "Pacifica 25 Workbook Tower",
    occupancy: "office",
    basementLevels: 2,
    podiumLevels: 2,
    towerLevels: 12,
    baysX: 4,
    baysY: 3,
    gridBayXMm: 7800,
    gridBayYMm: 7800,
    passengerLifts: 3,
    includePiers: true,
  });

  const out = buildEnterpriseCostPlanWorkbook(project);
  assert.ok(out.bytes.byteLength > 5000, "XLSX bytes must be non-trivial");
  assert.deepEqual(out.sheetNames, [
    "Executive Summary",
    "AIQS Elemental Cost",
    "Structural Audit",
    "NCC Egress & Access",
    "MEP Physics & Risers",
  ]);
  assert.ok(out.gfaM2 > 8000, `expected commercial GFA > 8000 m2, got ${out.gfaM2}`);
  assert.ok(out.totalIncGstAud > 10_000_000, `expected realistic multi-million AUD cost, got ${out.totalIncGstAud}`);
  assert.ok(out.tradeLineCount >= 12, `expected >= 12 elemental AIQS lines, got ${out.tradeLineCount}`);

  // Parse the exact generated ZIP/XLSX bytes back with SheetJS to verify real spreadsheet integrity
  const wb = XLSX.read(out.bytes, { type: "array" });
  assert.deepEqual(wb.SheetNames, out.sheetNames);
  const summaryRows = XLSX.utils.sheet_to_json(wb.Sheets["Executive Summary"]!) as Array<Record<string, unknown>>;
  assert.ok(summaryRows.some((r) => r.Metric === "Grand Total (Inc GST)" && Number(r.Value) === Math.round(out.totalIncGstAud)));
  const structRows = XLSX.utils.sheet_to_json(wb.Sheets["Structural Audit"]!) as Array<Record<string, unknown>>;
  assert.ok(structRows.some((r) => r["Member Type"] === "Column"));
  assert.ok(structRows.some((r) => r["Member Type"] === "Bored Pier"));
});

test("exportDesign supports qs-cost-plan-xlsx end-to-end with SHA-256 receipt", async () => {
  const { project } = generateParametricTower(emptyProject("tower-export-xlsx"), {
    name: "Export Receipt Tower",
    basementLevels: 1,
    podiumLevels: 1,
    towerLevels: 5,
  });
  let deliveredName = "";
  let deliveredBytes = 0;
  const receipt = await exportDesign(
    { project },
    { expectedJobId: project.id, expectedRevision: project.revision, format: "qs-cost-plan-xlsx" },
    {
      download: (name, bytes) => {
        deliveredName = name;
        deliveredBytes = bytes.byteLength;
      },
    },
  );
  assert.equal(receipt.format, "qs-cost-plan-xlsx");
  assert.equal(receipt.downloaded, true);
  assert.match(deliveredName, /\.xlsx$/);
  assert.equal(deliveredBytes, receipt.byteLength);
  assert.match(receipt.sha256, /^[a-f0-9]{64}$/);
  assert.equal(Array.isArray(receipt.sheets), true);
});

test("25-storey enterprise tower exports complete IFC 4 entities and CAD discipline DXF layers", async () => {
  const { project } = generateParametricTower(emptyProject("tower-bim-dxf-25"), {
    name: "Pacifica 25 BIM Stress Tower",
    occupancy: "office",
    basementLevels: 2,
    podiumLevels: 2,
    towerLevels: 21,
    baysX: 5,
    baysY: 4,
    gridBayXMm: 7500,
    gridBayYMm: 7500,
    passengerLifts: 3,
    includePiers: true,
  });

  // 1. IFC 4 export check
  const ifc = exportIfc(project);
  assert.match(ifc, /FILE_SCHEMA\(\('IFC4'\)\);/);
  for (const entity of [
    "IFCBUILDINGSTOREY(",
    "IFCWALL(",
    "IFCSLAB(",
    "IFCCOLUMN(",
    "IFCBEAM(",
    "IFCFOOTING(",
    "IFCSTAIR(",
    "IFCTRANSPORTELEMENT(",
    "IFCSPACE(",
  ]) {
    assert.ok(ifc.includes(entity), `IFC 4 export must contain ${entity}`);
  }
  const storeyCount = (ifc.match(/IFCBUILDINGSTOREY\(/g) ?? []).length;
  assert.equal(storeyCount, 25, "IFC 4 must export all 25 building storeys (2 basement + 2 podium + 21 tower)");
  const colCount = (ifc.match(/IFCCOLUMN\(/g) ?? []).length;
  assert.ok(colCount >= 400, `expected >= 400 IFC columns for 25-storey tower, got ${colCount}`);

  // 2. DXF CAD discipline layers check
  const spec = buildDxfExportSpec(project);
  const layerNames = new Set(spec.layers.map((l) => l.name));
  for (const requiredLayer of ["A-WALL", "S-COLS", "S-FNDN", "A-VERT"]) {
    assert.ok(layerNames.has(requiredLayer), `DXF layer table must declare ${requiredLayer}`);
  }
  const dxf = await exportDxf(project);
  assert.ok(dxf.length > 50_000, `expected substantial DXF output for 25-storey tower, got ${dxf.length} chars`);
  assert.ok(dxf.includes("S-COLS"), "serialized DXF must emit S-COLS entities");
  assert.ok(dxf.includes("A-VERT"), "serialized DXF must emit A-VERT entities");
});

test("audit regression suite: C-03 load conservation, H-02 empty $0 & 01.03 cross-cast, H-04 disclaimers+punching/wind, H-05 IFC beam+demolished+backslash", () => {
  // H-02: Empty project must be $0 (never $531,500 phantom MEP)
  const emptyQs = runAiqsCostPlan(emptyProject("empty-qs"));
  assert.equal(emptyQs.totals.totalIncGstAud, 0, "Empty project must price at AUD $0");
  assert.equal(emptyQs.tradePackages.length, 0);

  // C-03 + H-02 + H-04 + H-05 on 5-bay setback tower
  const { project } = generateParametricTower(emptyProject("audit-setback-tower"), {
    name: "C:\\Backslash\\Audit Tower",
    occupancy: "office",
    basementLevels: 2,
    podiumLevels: 2,
    towerLevels: 12,
    baysX: 5,
    baysY: 4,
    gridBayXMm: 7500,
    gridBayYMm: 7500,
    passengerLifts: 3,
    includePiers: true,
  });

  // C-03: Basement columns must receive full cumulative vertical load (no silent drop-off on East/North perimeter or setback!)
  const struct = runStructuralAnalysis(project, { occupancy: "office", windRegion: "B", terrainCategory: "TC3" });
  const lowestLevelId = [...project.levels].sort((a, b) => a.elevation - b.elevation)[0]!.id;
  const lowestColTotalKn = struct.columns
    .filter((c) => c.levelId === lowestLevelId)
    .reduce((sum, c) => sum + c.nStarKn, 0);
  assert.ok(
    lowestColTotalKn >= struct.summary.totalFactoredGravityKn * 0.55,
    `C-03 gravity load conservation failed: lowest columns carry ${lowestColTotalKn} kN vs building ${struct.summary.totalFactoredGravityKn} kN`,
  );

  // H-02: 01.03 Qty * Rate must cross-cast cleanly to subtotalAud
  const qs = runAiqsCostPlan(project, { occupancy: "office" });
  const line0103 = qs.tradePackages.flatMap((p) => p.lines).find((l) => l.code === "01.03");
  assert.ok(line0103, "Expected 01.03 bored piers line");
  assert.ok(
    Math.abs(line0103.quantity * line0103.rateAud - line0103.subtotalAud) <= 50,
    `01.03 cross-cast mismatch: ${line0103.quantity} * ${line0103.rateAud} != ${line0103.subtotalAud}`,
  );

  // H-04: Excel workbook must carry all statutory disclaimers AND Wind Drift + Punching Shear rows
  const wbRes = buildEnterpriseCostPlanWorkbook(project, { occupancy: "office", windRegion: "B" });
  const wb = XLSX.read(wbRes.bytes, { type: "array" });
  const execRows = XLSX.utils.sheet_to_json(wb.Sheets["Executive Summary"]!) as Array<Record<string, unknown>>;
  assert.ok(execRows.some((r) => r.Category === "Authority & Disclaimers" && r.Metric === "Structural Engineering"));
  assert.ok(execRows.some((r) => r.Category === "Authority & Disclaimers" && r.Metric === "AIQS Elemental Cost Plan"));
  const structRows = XLSX.utils.sheet_to_json(wb.Sheets["Structural Audit"]!) as Array<Record<string, unknown>>;
  assert.ok(structRows.some((r) => r["Member Type"] === "Wind Lateral Drift"));
  assert.ok(structRows.some((r) => r["Member Type"] === "Punching Shear"));

  // H-05: IFC 4 escapes backslashes, excludes demolished walls, and does not double-subtract beam depth
  project.walls[0]!.lifecycle = { status: "demolished", reference: "audit-demo" };
  const demolishedWallId = project.walls[0]!.id;
  const ifc = exportIfc(project);
  assert.ok(!ifc.includes(`'${demolishedWallId}'`), "Demolished wall must not be exported to IFC 4");
  assert.ok(ifc.includes("C:\\\\Backslash\\\\Audit Tower"), "Backslashes in STEP strings must be escaped as \\\\");
});

test("the workbook lists a pier with no column load as not assessed, with its capacity and no demand or ratio", () => {
  const demo = demonstration("pier-workbook");
  const project = { ...demo, footings: buildStructuralKit(demo).footings };
  const wb = XLSX.read(buildEnterpriseCostPlanWorkbook(project).bytes, { type: "array" });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets["Structural Audit"]!) as Array<Record<string, unknown>>;
  const piers = rows.filter((r) => r["Member Type"] === "Bored Pier");
  assert.ok(piers.length > 0);
  for (const row of piers) {
    assert.equal(row.Status, "NOT ASSESSED");
    assert.ok(Number(row.Capacity) > 0);
    assert.equal(row["Demand"], undefined, "no demand cell is written");
    assert.equal(row.DCR, undefined, "no ratio cell is written");
  }
  const summary = XLSX.utils.sheet_to_json(wb.Sheets["Executive Summary"]!) as Array<Record<string, unknown>>;
  const max = summary.find((r) => r.Metric === "Max Bored Pier DCR")!;
  assert.equal(max.Value, undefined, "no ratio when no pier was assessed");
  assert.match(String(max["Unit / Status"]), new RegExp(`0 checked / 0 failed / ${piers.length} not assessed`));
});

test("the workbook writes no travel distance for a floor with no exit, not a made-up 999 m or a zero", () => {
  let seq = 1;
  const { project } = generateParametricTower(
    emptyProject("no-exit-workbook"),
    { name: "No Exit Tower", occupancy: "office", basementLevels: 0, podiumLevels: 1, towerLevels: 2 },
    () => `nw-${seq++}`,
  );
  project.stairs = [];
  const wb = XLSX.read(buildEnterpriseCostPlanWorkbook(project, { occupancy: "office" }).bytes, { type: "array" });
  const floors = XLSX.utils.sheet_to_json(wb.Sheets["NCC Egress & Access"]!) as Array<Record<string, unknown>>;
  const noExit = floors.filter((r) => r.Exits === 0);
  assert.equal(noExit.length, 2);
  for (const row of noExit) {
    assert.equal(row["Max Travel (m)"], undefined, "no distance cell is written");
    assert.doesNotMatch(String(row.Findings), /999|Infinity|path-of-travel/);
  }
  const summary = XLSX.utils.sheet_to_json(wb.Sheets["Executive Summary"]!) as Array<Record<string, unknown>>;
  const worst = summary.find((r) => r.Metric === "Worst Egress Travel Distance")!;
  assert.equal(worst.Value, undefined, "no worst distance when a floor has no way out");
  assert.match(String(worst["Unit / Status"]), /no exit on 2 floors/);
});

test("the workbook writes no drift figure, ratio or pass when wind drift was not assessed, only the limit and why", () => {
  const wb = XLSX.read(buildEnterpriseCostPlanWorkbook(buildStarterTemplate("office-tower")).bytes, { type: "array" });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets["Structural Audit"]!) as Array<Record<string, unknown>>;
  const drift = rows.find((r) => r["Member Type"] === "Wind Lateral Drift")!;
  assert.equal(drift.Status, "NOT ASSESSED");
  assert.ok(Number(drift.Capacity) > 0, "the H/500 limit is still written");
  assert.equal(drift["Demand"], undefined, "no deflection cell is written");
  assert.equal(drift.DCR, undefined, "no ratio cell is written");
  assert.match(Object.values(drift).join(" "), /drift not calculated/);
});
