import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  createScaleCalibrationCandidate,
  createUnverifiedCalibration,
  lockCalibration,
  type Calibration,
} from "./calibration.ts";
import { calculatePolylineDistanceM, calculateRunLengths } from "./tracing.ts";
import { curvedWallArcGeometry, wallTrueLength } from "./architect/curvedWall.ts";
import { polygonArea as archPolygonArea } from "./architect/geometry.ts";
import {
  angleAt,
  arcThrough,
  buildShape,
  circleRing,
  polygonArea,
  ringLength,
} from "./shapes.ts";
import { BUILTIN_ASSEMBLIES, evaluateAssembly } from "./pricing/quoteTemplates.ts";
import { bomBuildRequestSchema, computeBomInputDigest } from "./bomContract.ts";
import { buildBom, deriveBomFacts } from "./bomRules.ts";
import { calculateSheetCoverage } from "./industries/roofing/sheetCoverage.ts";
import { computeTakeoffTotals } from "./takeoffItems.ts";
import { createDefaultJob, type FencingJob } from "./domain.ts";

function assertWithinTolerance(actual: number, expected: number, label: string, relTol = 0.001) {
  const denom = Math.max(Math.abs(expected), 1e-9);
  const relErr = Math.abs(actual - expected) / denom;
  assert.ok(
    relErr <= relTol,
    `${label}: actual=${actual}, expected=${expected}, relErr=${(relErr * 100).toFixed(4)}% > ${(relTol * 100).toFixed(2)}%`,
  );
}

function makeLockedCalibration(metresPerUnit = 0.05): Calibration {
  const base = createUnverifiedCalibration(0);
  const candidate = createScaleCalibrationCandidate({
    id: "cand-declared",
    source: "declared",
    metresPerUnit,
    confidence: 1,
    provenance: {
      method: "declared-scale",
      evidence: "1:100 @ test scale",
      documentId: "doc-matrix",
      sourceSha256: "a".repeat(64),
    },
  });
  return lockCalibration({
    ...base,
    coordinateSpace: "source-page-v1",
    candidates: [candidate],
    selectedCandidateId: candidate.id,
  });
}

describe("Items #8 & #13: Geometry accuracy matrix (±0.1%) and waste / supplier pack rounding", () => {
  it("matches straight run & gate-deducted polyline lengths within ±0.1% of hand formulas", () => {
    const cal = makeLockedCalibration(0.1); // 1 canvas unit = 0.1 m
    // 3-4-5 right triangle leg + return: (30,40) from (0,0) = 50 units (5.0 m) + 120 units (12.0 m) = 17.0 m
    const pts = [
      { x: 0, y: 0 },
      { x: 30, y: 40 },
      { x: 150, y: 40 },
    ];
    const polyM = calculatePolylineDistanceM(pts, cal);
    assertWithinTolerance(polyM, 17.0, "3-4-5 + straight run");

    // 82.12 m straight run (821.2 units) with a 3.60 m double driveway gate centred at 40 m
    const runPts = [
      { x: 0, y: 0 },
      { x: 821.2, y: 0 },
    ];
    const summary = calculateRunLengths(
      { id: "run-1", sheet: 0, points: runPts },
      [
        {
          id: "gate-1",
          runId: "run-1",
          sheet: 0,
          point: { x: 400, y: 0 },
          widthM: 3.6,
        } as never,
      ],
      cal,
    );
    assertWithinTolerance(summary.grossLengthM, 82.12, "gross fence length");
    assertWithinTolerance(summary.gateDeductionM, 3.6, "gate deduction");
    assertWithinTolerance(summary.netLengthM, 78.52, "net fence length");
  });

  it("matches curved bulgeMm wall arc length within ±0.1% of analytic circular-arc formula", () => {
    const cases = [
      { a: [0, 0] as [number, number], b: [6000, 0] as [number, number], bulgeMm: 250, label: "shallow arch" },
      { a: [0, 0] as [number, number], b: [6000, 0] as [number, number], bulgeMm: 1500, label: "deep drum" },
      { a: [1000, 2000] as [number, number], b: [5000, 5000] as [number, number], bulgeMm: -800, label: "negative sagitta diagonal" },
    ];
    for (const c of cases) {
      const chord = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]);
      const halfChord = chord / 2;
      const absS = Math.abs(c.bulgeMm);
      const R = (halfChord * halfChord + absS * absS) / (2 * absS);
      const sweep = 2 * Math.asin(halfChord / R);
      const handArcLen = R * sweep;

      const arc = curvedWallArcGeometry(c.a, c.b, c.bulgeMm);
      assert.ok(arc, `${c.label}: arc geometry must resolve`);
      assertWithinTolerance(arc.radius, R, `${c.label} radius`, 1e-6);
      assertWithinTolerance(arc.arcLength, handArcLen, `${c.label} arcLength`);
      assertWithinTolerance(
        wallTrueLength({ a: c.a, b: c.b, bulgeMm: c.bulgeMm }),
        handArcLen,
        `${c.label} wallTrueLength`,
      );
    }
  });

  it("matches polygon area, circle, arc, and angle measurements within ±0.1% of hand formulas", () => {
    // 1. Polygon area: rectangle (12.5 x 8.4 = 105.0) & L-shape (10*8 - 4*3 = 68.0)
    const rect = [
      { x: 0, y: 0 },
      { x: 12.5, y: 0 },
      { x: 12.5, y: 8.4 },
      { x: 0, y: 8.4 },
    ];
    assertWithinTolerance(polygonArea(rect), 105.0, "rectangle polygonArea");
    assertWithinTolerance(
      archPolygonArea([[[
        [0, 0],
        [10000, 0],
        [10000, 5000],
        [6000, 5000],
        [6000, 8000],
        [0, 8000],
      ]]]),
      68_000_000,
      "L-shape architect polygonArea",
    );

    // 2. Circle: r = 7.5 m -> area = pi * 7.5^2, circumference = 2 * pi * 7.5
    const r = 7.5;
    const circle = circleRing({ x: 10, y: 20 }, { x: 10 + r, y: 20 });
    assert.ok(circle);
    assertWithinTolerance(polygonArea(circle.ring), Math.PI * r * r, "circle area");
    assertWithinTolerance(ringLength(circle.ring), 2 * Math.PI * r, "circle circumference");
    const builtCircle = buildShape("circle", [
      { x: 0, y: 0 },
      { x: 0, y: 12 },
    ]);
    assert.ok("type" in builtCircle && builtCircle.type === "ring");
    if ("type" in builtCircle && builtCircle.type === "ring") {
      assertWithinTolerance(builtCircle.areaDoc, Math.PI * 144, "buildShape circle area");
    }

    // 3. Arc: quarter-circle of radius 10 through (10,0) -> (10*cos45, 10*sin45) -> (0,10)
    const R = 10;
    const quarterPts = [
      { x: R, y: 0 },
      { x: R * Math.SQRT1_2, y: R * Math.SQRT1_2 },
      { x: 0, y: R },
    ] as const;
    const handQuarterLen = 0.5 * Math.PI * R;
    const arc = arcThrough(quarterPts[0], quarterPts[1], quarterPts[2]);
    assert.ok(arc);
    assertWithinTolerance(arc.radius, R, "quarter arc radius", 1e-6);
    assertWithinTolerance(arc.length, handQuarterLen, "quarter arc exact length", 1e-6);
    const builtArc = buildShape("arc", [...quarterPts]);
    assert.ok("type" in builtArc && builtArc.type === "polyline");
    if ("type" in builtArc && builtArc.type === "polyline") {
      assertWithinTolerance(builtArc.lengthDoc, handQuarterLen, "quarter arc chorded length");
    }

    // 4. Angle: 45 deg, 90 deg, 135 deg
    const a45 = angleAt({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 10 });
    const a90 = angleAt({ x: 5, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 5 });
    const a135 = angleAt({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: -10, y: 10 });
    assert.ok(a45 !== null && a90 !== null && a135 !== null);
    assertWithinTolerance(a45, 45, "45 deg angle", 1e-6);
    assertWithinTolerance(a90, 90, "90 deg angle", 1e-6);
    assertWithinTolerance(a135, 135, "135 deg angle", 1e-6);
    const builtAngle = buildShape("angle", [
      { x: 10, y: 0 },
      { x: 0, y: 0 },
      { x: -10, y: 10 },
    ]);
    assert.ok("type" in builtAngle && builtAngle.type === "angle");
    if ("type" in builtAngle && builtAngle.type === "angle") {
      assertWithinTolerance(builtAngle.degrees, 135, "buildShape 135 deg angle", 1e-6);
    }
  });

  it("verifies fence + gate counts (ceil(L / spacing) + 1), rails, concrete bags, waste factors & supplier pack rounding", async () => {
    // 1. Colorbond 1.8m Fence Assembly: L = 40.0 m, spacing = 2.365 m, 1 double gate, 2 single gates
    const colorbond = BUILTIN_ASSEMBLIES.find((a) => a.id === "colorbond-fence-1800")!;
    const L = 40.0;
    const spacing = 2.365;
    const railsPerBay = 2;
    const sheetsPerBay = 3;
    const bagsPerPost = 1.5;
    const bays = Math.ceil(L / spacing); // ceil(40 / 2.365) = 17
    const expectedPosts = bays + 1; // ceil(L / spacing) + 1 = 18
    const expectedRails = bays * railsPerBay; // 34
    const expectedSheets = bays * sheetsPerBay; // 51
    const expectedBags = Math.ceil(expectedPosts * bagsPerPost); // ceil(18 * 1.5) = 27 whole bags

    const evalCb = evaluateAssembly(colorbond, { L, H: 1.8, double_gates: 1, single_gates: 2 });
    const qtyOf = (key: string) => Number(evalCb.lines.find((l) => l.spec.key === key)?.quantity ?? "0");
    assert.equal(qtyOf("posts"), expectedPosts, "Colorbond posts = ceil(L / spacing) + 1");
    assert.equal(qtyOf("rails"), expectedRails, "Colorbond rails = bays * rails_per_bay");
    assert.equal(qtyOf("sheets"), expectedSheets, "Colorbond infill sheets = bays * sheets_per_bay");
    assert.equal(qtyOf("concrete"), expectedBags, "Concrete bags rounded up to whole supplier bags");
    assert.equal(qtyOf("double_gate"), 1);
    assert.equal(qtyOf("single_gate"), 2);

    // 2. Roofing assembly waste factor & whole-unit pack rounding (A = 145.35 m2, 10% waste, 0.9m batten spacing)
    const roofing = BUILTIN_ASSEMBLIES.find((a) => a.id === "metal-roof-batten")!;
    const evalRoof = evaluateAssembly(roofing, { A: 145.35, P: 56.0 });
    const roofQty = (key: string) => Number(evalRoof.lines.find((l) => l.spec.key === key)?.quantity ?? "0");
    assertWithinTolerance(roofQty("sheeting"), 145.35 * 1.1, "roof sheeting with 10% waste");
    assert.equal(roofQty("battens"), Math.ceil(145.35 / 0.9), "roof battens ceil(A / spacing)");
    assert.equal(roofQty("sarking"), Math.ceil(145.35 * 1.08), "roof sarking ceil(A * 1.08)");

    // 3. Roofing sheet coverage exact supplier sheet count (columns x courses with end lap)
    const cov = calculateSheetCoverage({
      developedWidthM: "9.15", // ceil(9.15 / 0.762) = 13 sheets wide
      developedRunM: "7.50", // order 4.00 m, endLap 0.15 m -> 1 + ceil(3.5 / 3.85) = 2 courses
      effectiveCoverM: "0.762",
      orderLengthM: "4.00",
      endLapM: "0.15",
      measurementReference: "Roof bay 1",
      supplierReference: "Custom Orb 0.42 BMT",
    });
    assert.equal(cov.columns, 13);
    assert.equal(cov.courses, 2);
    assert.equal(cov.sheets, 26);

    // 4. BOM rules engine: fence + gate counts, rails, and concrete waste/pack rounding
    const req = bomBuildRequestSchema.parse(
      JSON.parse(readFileSync(new URL("../../engine/fixtures/bom-contract/colorbond.request.json", import.meta.url), "utf8")),
    );
    const recipe = req.recipeSet.recipes[0]!;
    recipe.bayLayout = "full-bays-terminal-cut";
    recipe.components.push({
      id: "cb-concrete",
      itemCode: "CB-CONCRETE",
      description: "Post footing concrete",
      unit: "m3",
      basis: "concrete-m3",
      factor: "1",
      assumptionIds: ["a-footing"],
    });
    recipe.allowances.push({
      id: "allow-concrete",
      componentIds: ["cb-concrete"],
      percent: "10",
      roundingIncrement: "0.1",
      roundingUnit: "m3",
      source: "Site footing over-order allowance",
      effectiveAt: "2026-09-04T00:00:00.000Z",
      status: "accepted",
      acceptedBy: "Estimator",
      acceptedAt: "2026-09-04T00:00:00.000Z",
      assumptionIds: ["a-footing"],
    });
    req.runs[0]!.segments[0]!.lengthMm = 12000;
    req.gates[0]!.widthMm = 2000;
    recipe.gateHardwareModels[0]!.widthMm = 2000;
    req.runs[0]!.storedLengths = { grossMm: 12000, gateDeductionMm: 2000, netMm: 10000 };
    req.inputDigest = await computeBomInputDigest(req);

    const facts = deriveBomFacts(req).get(recipe.id)!;
    assert.equal(facts.bayLengthsMm.reduce((a, b) => a + b, 0), 10000);
    assert.equal(facts.gateOpenings, 1);
    assert.equal(facts.railCuts, facts.bays * 2);

    const bom = await buildBom(req);
    assert.equal(bom.ok, true);
    if (bom.ok) {
      const concreteLine = bom.bom.lines.find((l) => l.category === "concrete");
      assert.ok(concreteLine, "BOM emits concrete line with waste allowance and increment rounding");
      // Raw concrete = 2*pi*(0.125^2)*0.6 (end) + 2*pi*(0.15^2)*0.8 (gate) + ordinary posts*pi*(0.125^2)*0.6;
      // with +10% waste and ceil to 0.1 m3 increment
      const ordPosts = facts.postRoles.ordinary;
      const rawM3 =
        (2 + ordPosts) * Math.PI * 0.125 * 0.125 * 0.6 +
        2 * Math.PI * 0.15 * 0.15 * 0.8;
      const expectedOrdered = Math.ceil((rawM3 * 1.1) / 0.1) * 0.1;
      assertWithinTolerance(Number(concreteLine.quantity.value), expectedOrdered, "BOM concrete m3 with 10% waste + 0.1 m3 pack rounding");
    }

    // 5. Takeoff totals waste factor: orderQuantity = quantity * (1 + wastePercent / 100)
    const job = createDefaultJob("2026-12-14T00:00:00.000Z") as FencingJob;
    job.documents[0] = {
      ...job.documents[0]!,
      id: "doc-waste",
      source: "web",
      sha256: "b".repeat(64),
    };
    job.activeDocumentId = "doc-waste";
    job.takeoffItems = [{ id: "ti-1", name: "Boundary Fence", kind: "length", wastePercent: 10, note: "" }];
    job.takeoffAssignments = [{ entityType: "run", entityId: "run-w", itemId: "ti-1" }];
    const totals = computeTakeoffTotals(job, [
      {
        entityType: "run",
        entityId: "run-w",
        label: "North fence",
        sheet: 0,
        kind: "length",
        unit: "m",
        quantity: 45.5,
        reason: null,
        itemId: "ti-1",
      },
    ]);
    assertWithinTolerance(totals.items[0]!.quantity, 45.5, "measured takeoff quantity");
    assertWithinTolerance(totals.items[0]!.orderQuantity, 45.5 * 1.1, "takeoff orderQuantity with 10% waste");
  });
});
