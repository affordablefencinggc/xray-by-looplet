import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyProject, type ArchitectProject } from "./model.ts";
import {
  createEmptySiteSurvey,
  createLot412BenchmarkDraft,
  effectiveBoundaryPolygon,
  parseCoordinateLinesToMm,
  polygonAreaM2,
  polygonFromBearings,
  saveSiteSurvey,
  loadSiteSurvey,
  summarizeContours,
  validateBackedUpSiteSurvey,
} from "./siteSurvey.ts";
import { evaluateSiteCompliance } from "./siteComplianceCheck.ts";

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

function projectWithBox(
  projectId: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  opts: { wallHeightMm?: number; roofEavesMm?: number; roofPitchDeg?: number } = {},
): ArchitectProject {
  const base = emptyProject(projectId);
  const lvId = base.levels[0]!.id;
  const h = opts.wallHeightMm ?? 2700;
  const rect: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return {
    ...base,
    walls: [
      { id: "w-n", levelId: lvId, name: "North wall", a: rect[0]!, b: rect[1]!, height: h, layers: [], justification: "center", exterior: true },
      { id: "w-e", levelId: lvId, name: "East wall", a: rect[1]!, b: rect[2]!, height: h, layers: [], justification: "center", exterior: true },
      { id: "w-s", levelId: lvId, name: "South wall", a: rect[2]!, b: rect[3]!, height: h, layers: [], justification: "center", exterior: true },
      { id: "w-w", levelId: lvId, name: "West wall", a: rect[3]!, b: rect[0]!, height: h, layers: [], justification: "center", exterior: true },
    ] as unknown as ArchitectProject["walls"],
    slabs: [
      { id: "s-1", levelId: lvId, name: "Ground slab", points: rect, thickness: 150, offset: 0 },
    ] as unknown as ArchitectProject["slabs"],
    roofs: opts.roofEavesMm !== undefined
      ? ([
          {
            id: "r-1",
            levelId: lvId,
            name: "Main roof",
            points: rect,
            offset: h,
            eaves: opts.roofEavesMm,
            fasciaHeight: 180,
            edges: rect.map(() => ({ pitch: opts.roofPitchDeg ?? 22, gable: false })),
          },
        ] as unknown as ArchitectProject["roofs"])
      : [],
  };
}

test("Australian survey bearings close Lot 412 RP214890 to exact 812.00 m² with 0 mm misclose", () => {
  const draft = createLot412BenchmarkDraft("proj-lot412");
  const poly = effectiveBoundaryPolygon(draft);
  assert.equal(poly.verticesMm.length, 4);
  assert.equal(poly.miscloseMm, 0);
  assert.equal(poly.areaM2, 812);
  assert.equal(draft.surveySigned, false, "benchmark draft must stay unsigned until surveyor sign-off");

  const openTraverse = polygonFromBearings([0, 0], [
    { bearingDeg: 90, distanceM: 20 },
    { bearingDeg: 180, distanceM: 30 },
    { bearingDeg: 270, distanceM: 19.5 },
    { bearingDeg: 0, distanceM: 30 },
  ]);
  assert.equal(openTraverse.miscloseMm, 500, "500 mm traverse error is measured accurately");
});

test("coordinate paste and contour slope summary compute exact mm vertices and fall", () => {
  const verts = parseCoordinateLinesToMm("# Lot corners (m)\n0, 0\n20 0\n20, 30\n0 30\n");
  assert.equal(verts.length, 4);
  assert.equal(polygonAreaM2(verts), 600);

  const summary = summarizeContours([
    { id: "c1", xMm: 0, yMm: 0, rlAhdM: 24.0 },
    { id: "c2", xMm: 0, yMm: 40000, rlAhdM: 18.0 },
  ]);
  assert.equal(summary.minRlM, 18);
  assert.equal(summary.maxRlM, 24);
  assert.equal(summary.fallM, 6);
  assert.equal(summary.maxSlopePct, 15);
});

test("Gate H1 stays HELD when survey is unsigned and detects site-cover eave excess + 450 mm trim math", () => {
  const survey = createLot412BenchmarkDraft("proj-c1");
  // Build a 14.0 m x 19.2 m footprint (268.8 m²) with 450 mm eaves:
  // roof projection = 268.8 + (66.4 * 0.45) + (4 * 0.2025) = 299.49 m² (~36.9% > 35% cap 284.20 m²)
  const overCoverProject = projectWithBox("proj-c1", 2000, 6500, 16000, 25700, { roofEavesMm: 450 });
  const report = evaluateSiteCompliance(survey, overCoverProject);

  assert.equal(report.lotAreaM2, 812);
  assert.equal(report.maxAllowedCoverM2, 284.2);
  assert.equal(report.overallStatus, "fail");
  assert.ok(report.findings.some((f) => f.id === "survey-unsigned-hold"), "unsigned survey raises Gate H1 hold");
  assert.ok(report.findings.some((f) => f.id === "site-cover-exceeded"), "eave-inclusive cover over 35% fails");
  assert.ok(report.excessCoverM2 > 14 && report.excessCoverM2 < 16);
  assert.ok((report.minTrimPerimeterFor450MmEaveM ?? 0) > 30);
});

test("a cut-off element list in a setback or boundary finding says it is cut off", () => {
  const survey = { ...createLot412BenchmarkDraft("proj-c1"), surveySigned: true, surveyorRef: "Cadastral Cert #412" };
  // Four walls and a slab hard against the corner: five elements, only four names.
  const tight = evaluateSiteCompliance(survey, projectWithBox("proj-c1", 0, 0, 8000, 8000));
  assert.match(tight.findings.find((f) => f.id === "setback-encroachment")?.detail ?? "", /^5 element\(s\) .*…\)\.$/);
  const outside = evaluateSiteCompliance(survey, projectWithBox("proj-c1", -20000, 0, -12000, 8000));
  assert.match(outside.findings.find((f) => f.id === "boundary-outside")?.detail ?? "", /…\)\.$/);
});

test("TPZ zero-works encroachment, Energex easement overlap, and compliant signed lot pass", () => {
  const survey = { ...createLot412BenchmarkDraft("proj-c1"), surveySigned: true, surveyorRef: "Cadastral Cert #412" };

  // Building pushed into the 6.4 m Tallowwood TPZ at (17800, 32500) and into the 2 m Energex rear easement (y >= 38000)
  const encroaching = projectWithBox("proj-c1", 12000, 28000, 18500, 39000);
  const bad = evaluateSiteCompliance(survey, encroaching);
  assert.equal(bad.overallStatus, "fail");
  assert.ok(bad.tpzViolations > 0, "TPZ encroachment caught");
  assert.ok(bad.easementViolations > 0, "Energex easement overlap caught");

  // Clean compliant building inside setbacks, clear of TPZ and easement, <= 35% site cover, <= 9 m height
  const clean = projectWithBox("proj-c1", 2000, 6500, 14000, 22500, { wallHeightMm: 5400, roofEavesMm: 450, roofPitchDeg: 20 });
  const good = evaluateSiteCompliance(survey, clean);
  assert.equal(good.tpzViolations, 0);
  assert.equal(good.easementViolations, 0);
  assert.equal(good.boundaryViolations, 0);
  assert.equal(good.setbackViolations, 0);
  assert.equal(good.excessCoverM2, 0);
  assert.equal(good.overallStatus, "pass");
  assert.equal(good.findings.length, 0);
});

test("site survey storage and backup validation round-trip cleanly and reject wrong project or corrupt JSON", () => {
  const storage = makeMemoryStorage();
  const saved = saveSiteSurvey("proj-a", createLot412BenchmarkDraft("proj-a"), storage);
  const loaded = loadSiteSurvey("proj-a", storage);
  assert.equal(loaded?.lotPlan, saved.lotPlan);
  assert.equal(loaded?.tpzZones.length, 1);

  const raw = JSON.stringify(saved);
  assert.equal(validateBackedUpSiteSurvey(raw, "proj-a")?.lotPlan, "Lot 412 RP214890");
  assert.throws(() => validateBackedUpSiteSurvey(raw, "proj-b"), /different project/i);
  assert.throws(() => validateBackedUpSiteSurvey("{bad json", "proj-a"), /valid JSON/i);
  assert.equal(validateBackedUpSiteSurvey(null, "proj-a"), null);
  assert.equal(createEmptySiteSurvey("proj-a").projectId, "proj-a");
});

test("JEV-STAT-01: NGL-based height gate catches sloped-site over-height and populates 7-clause NCC/QLD matrix", async () => {
  const { interpolateNglAhdM } = await import("./siteComplianceCheck.ts");
  const survey = { ...createLot412BenchmarkDraft("proj-c1-ngl"), surveySigned: true, surveyorRef: "Cadastral Cert #412" };
  const midRl = interpolateNglAhdM([10150, 20000], survey.contours);
  assert.ok(midRl !== null && midRl > 20.5 && midRl < 21.1, `interpolated mid-lot RL expected ~20.8 m, got ${midRl}`);

  // 8.2 m above FFL fits <= 9.0 m on flat ground, but on Lot 412's 6 m sloped fall it exceeds 9.0 m above NGL!
  const tallSloped = projectWithBox("proj-c1-ngl", 2000, 6500, 14000, 22500, { wallHeightMm: 6000, roofEavesMm: 450, roofPitchDeg: 22 });
  const report = evaluateSiteCompliance(survey, tallSloped);
  assert.ok(report.maxBuildingHeightM < 9.0, `height above FFL is ${report.maxBuildingHeightM} m < 9.0 m`);
  assert.ok(report.maxHeightAboveNglM !== null && report.maxHeightAboveNglM > 9.0, `height above NGL ${report.maxHeightAboveNglM} m exceeds 9.0 m cap`);
  assert.ok(report.findings.some((f) => f.id === "building-height-exceeded" && /above NGL/i.test(f.title)));
  assert.equal(report.clauseMatrix.length, 7);
  assert.equal(report.clauseMatrix.find((c) => c.id === "clause-ngl-height")?.status, "fail");
});
