import test from "node:test";
import assert from "node:assert/strict";
import {
  buildWeldmentCutList,
  calculateSheetMetalFlatPattern,
  evaluateAssemblyMotionAndInterference,
  evaluateMetrologyInspection,
  generateCabinetManufacturePackage,
  generateFanucGcode,
  nestSheetPartsWithGrain,
  regenerateParametricPlate,
  releaseManufacturingPackage,
  resolveVariantBom,
  simulateAndVerifyGcode,
  validateAdditiveBuildPrep,
  validateFixtureSetup,
  validateGdtCallout,
  verifyReleasedPackage,
  verifyWeldMapTraceability,
} from "./manufacturingCad.ts";

test("M-01: regenerateParametricPlate validates features and computes steel volume and mass", () => {
  const okRes = regenerateParametricPlate({
    lengthMm: 200,
    widthMm: 100,
    thicknessMm: 10,
    holeDiameterMm: 20,
    edgeMarginMm: 15,
    filletRadiusMm: 10,
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    const expectedArea = 200 * 100 - (4 - Math.PI) * 100 - Math.PI * 100;
    assert.ok(Math.abs(okRes.netAreaMm2 - expectedArea) < 1e-9);
    assert.ok(Math.abs(okRes.volumeMm3 - expectedArea * 10) < 1e-9);
    assert.ok(Math.abs(okRes.massKg - ((expectedArea * 10) / 1e9) * 7850) < 1e-9);
  }

  const holeFail = regenerateParametricPlate({
    lengthMm: 200,
    widthMm: 100,
    thicknessMm: 10,
    holeDiameterMm: 75,
    edgeMarginMm: 15,
    filletRadiusMm: 10,
  });
  assert.equal(holeFail.ok, false);
  if (!holeFail.ok) {
    assert.equal(holeFail.failedFeature, "through-hole");
  }

  const filletFail = regenerateParametricPlate({
    lengthMm: 200,
    widthMm: 100,
    thicknessMm: 10,
    holeDiameterMm: 20,
    edgeMarginMm: 15,
    filletRadiusMm: 50,
  });
  assert.equal(filletFail.ok, false);
  if (!filletFail.ok) {
    assert.equal(filletFail.failedFeature, "corner-fillet");
  }

  assert.throws(() =>
    regenerateParametricPlate({
      lengthMm: -10,
      widthMm: 100,
      thicknessMm: 10,
      holeDiameterMm: 20,
      edgeMarginMm: 15,
      filletRadiusMm: 10,
    }),
  );
});

test("M-02: evaluateAssemblyMotionAndInterference detects collision and 3D Euclidean AABB clearance", () => {
  const colliding = evaluateAssemblyMotionAndInterference(
    { id: "A", size: { x: 100, y: 50, z: 40 }, origin: { x: 0, y: 0, z: 0 } },
    { id: "B", size: { x: 50, y: 50, z: 40 }, baseOrigin: { x: 0, y: 0, z: 0 }, slideAxis: "x", slideTravelMm: 75 },
  );
  assert.equal(colliding.colliding, true);
  assert.equal(colliding.clearanceMm, 0);
  assert.deepEqual(colliding.penetrationMm, [25, 50, 40]);

  // Diagonal 3D gap: gapX = 30, gapY = 40, gapZ = 0 -> hypot(30, 40, 0) = 50
  const clear3D = evaluateAssemblyMotionAndInterference(
    { id: "A", size: { x: 100, y: 50, z: 40 }, origin: { x: 0, y: 0, z: 0 } },
    { id: "B", size: { x: 50, y: 50, z: 40 }, baseOrigin: { x: 130, y: 90, z: 0 }, slideAxis: "z", slideTravelMm: 0 },
  );
  assert.equal(clear3D.colliding, false);
  assert.deepEqual(clear3D.penetrationMm, [0, 0, 0]);
  assert.ok(Math.abs(clear3D.clearanceMm - 50) < 1e-9);
});

test("M-03: validateGdtCallout enforces datum rules, feature binding, and datum !== featureId", () => {
  const validReport = validateGdtCallout(
    [
      { calloutId: "C-1", featureId: "F-PLANE", symbol: "flatness", toleranceMm: 0.05, datumRefs: [], materialCondition: "RFS" },
      { calloutId: "C-2", featureId: "F-BORE", symbol: "position", toleranceMm: 0.1, datumRefs: ["A", "B"], materialCondition: "MMC" },
    ],
    ["F-PLANE", "F-BORE"],
    ["A", "B"],
  );
  assert.equal(validReport.valid, true);
  assert.equal(validReport.validCount, 2);

  const invalidReport = validateGdtCallout(
    [
      { calloutId: "C-1", featureId: "F-PLANE", symbol: "flatness", toleranceMm: 0.05, datumRefs: ["A"], materialCondition: "RFS" },
      { calloutId: "C-2", featureId: "A", symbol: "perpendicularity", toleranceMm: 0.1, datumRefs: ["A"], materialCondition: "RFS" },
      { calloutId: "C-3", featureId: "MISSING", symbol: "concentricity", toleranceMm: 0.05, datumRefs: [], materialCondition: "LMC" },
    ],
    ["F-PLANE", "A"],
    ["A"],
  );
  assert.equal(invalidReport.valid, false);
  assert.equal(invalidReport.invalidCount, 3);
  assert.throws(() =>
    validateGdtCallout(
      [{ calloutId: "C-1", featureId: "F-PLANE", symbol: "flatness", toleranceMm: 0, datumRefs: [], materialCondition: "RFS" }],
      ["F-PLANE"],
      ["A"],
    ),
  );
});

test("M-04: calculateSheetMetalFlatPattern computes 90deg and obtuse bends and rejects leg <= outsideSetbackMm", () => {
  const bend90 = calculateSheetMetalFlatPattern({
    leg1OutsideMm: 50,
    leg2OutsideMm: 40,
    thicknessMm: 2,
    insideRadiusMm: 2,
    bendAngleDeg: 90,
    kFactor: 0.4,
  });
  // outsideSetback = tan(45)*(2+2) = 4; BA = (pi/2)*(2 + 0.8) = 4.3982297...; BD = 8 - BA
  assert.ok(Math.abs(bend90.outsideSetbackMm - 4) < 1e-9);
  const expectedBa = (Math.PI / 2) * (2 + 0.4 * 2);
  assert.ok(Math.abs(bend90.bendAllowanceMm - expectedBa) < 1e-9);
  assert.ok(Math.abs(bend90.flatPatternLengthMm - (90 - (8 - expectedBa))) < 1e-9);

  // Obtuse 135 deg: tan(67.5) * 4 = 9.656854... mm
  const obtuseOk = calculateSheetMetalFlatPattern({
    leg1OutsideMm: 30,
    leg2OutsideMm: 25,
    thicknessMm: 2,
    insideRadiusMm: 2,
    bendAngleDeg: 135,
    kFactor: 0.4,
  });
  assert.ok(obtuseOk.outsideSetbackMm > 9.65 && obtuseOk.outsideSetbackMm < 9.66);
  assert.ok(obtuseOk.leg1FlatMm > 0 && obtuseOk.leg2FlatMm > 0);

  // Obtuse violation where leg <= outsideSetbackMm (even though leg > thickness+radius = 4)
  assert.throws(
    () =>
      calculateSheetMetalFlatPattern({
        leg1OutsideMm: 8,
        leg2OutsideMm: 25,
        thicknessMm: 2,
        insideRadiusMm: 2,
        bendAngleDeg: 135,
        kFactor: 0.4,
      }),
    /outsideSetbackMm/,
  );
});

test("M-05: buildWeldmentCutList computes mitre allowance and consolidates BOM quantities", () => {
  const res = buildWeldmentCutList([
    { memberId: "M1", profile: "100x50 RHS", centerLengthMm: 1000, startAngleDeg: 45, endAngleDeg: 45, profileDepthMm: 100 },
    { memberId: "M2", profile: "100x50 RHS", centerLengthMm: 1000, startAngleDeg: 45, endAngleDeg: 45, profileDepthMm: 100 },
    { memberId: "M3", profile: "100x50 RHS", centerLengthMm: 600, startAngleDeg: 0, endAngleDeg: 0, profileDepthMm: 100 },
  ]);
  // M1, M2: mitreAllowance = 0.5 * 100 * (1 + 1) = 100 -> cutLength = 1100
  assert.ok(Math.abs(res.members[0].cutLengthMm - 1100) < 1e-9);
  assert.equal(res.consolidatedBom.length, 2);
  assert.equal(res.consolidatedBom[0].qty, 2);
  assert.ok(Math.abs(res.totalCutLengthMm - (1100 + 1100 + 600)) < 1e-9);
});

test("M-06: generateCabinetManufacturePackage reconciles panels, edging, hardware, and 32mm drilling", () => {
  const pkg = generateCabinetManufacturePackage({
    widthMm: 800,
    heightMm: 1400,
    depthMm: 560,
    boardThickMm: 18,
    shelfCount: 2,
    doorCount: 2,
  });
  // 2 gables + 1 top + 1 bottom + 1 back + 2 shelves + 2 doors = 9 panels
  assert.equal(pkg.totalPanelCount, 9);
  // height > 1200 -> 3 hinges per door * 2 doors = 6
  assert.equal(pkg.hardware.hinges, 6);
  assert.equal(pkg.hardware.shelfPins, 8);
  assert.equal(pkg.hardware.camLocks, 8);
  assert.ok(pkg.drillingPoints32mm.length > 0);
  const sumPanelTape = pkg.panels.reduce((s, p) => s + p.totalEdgeTapeMm, 0);
  assert.equal(pkg.totalEdgeTapeLengthMm, sumPanelTape);
});

test("M-07: resolveVariantBom includes base and selected variants with zero duplicates", () => {
  const catalog = [
    { partNumber: "BASE-1", name: "Base Chassis", qty: 1, optionGroup: "base", optionValue: null },
    { partNumber: "CLR-BLK", name: "Black Paint", qty: 1, optionGroup: "color", optionValue: "black" },
    { partNumber: "CLR-RED", name: "Red Paint", qty: 1, optionGroup: "color", optionValue: "red" },
  ];
  const resolved = resolveVariantBom(catalog, { color: "red" });
  assert.equal(resolved.totalLines, 2);
  assert.equal(resolved.excludedCount, 1);
  assert.deepEqual(
    resolved.items.map((i) => i.partNumber),
    ["BASE-1", "CLR-RED"],
  );
});

test("M-08: nestSheetPartsWithGrain supports multi-sheet packing, grain locking, and exact area conservation", () => {
  // Two grain-locked parts that cannot fit on one 1000x600 sheet must open 2 sheets
  const multi = nestSheetPartsWithGrain(
    [
      { id: "A", widthMm: 900, heightMm: 500, grainLocked: true },
      { id: "B", widthMm: 900, heightMm: 500, grainLocked: true },
      { id: "C", widthMm: 400, heightMm: 800, grainLocked: false }, // rotated -> 800x400? wait: 400x800 rotated is 800x400 <= 1000x600!
    ],
    { widthMm: 1000, heightMm: 600, kerfMm: 5, minRemnantAreaMm2: 100000 },
  );
  assert.equal(multi.sheetCount, 3);
  assert.equal(multi.placements.length, 3);
  assert.ok(multi.areaConservationDeltaMm2 < 1e-6);
  assert.equal(multi.placements.find((p) => p.partId === "C")?.rotated90, true);

  // Rejects grain-locked part that only fits if rotated
  assert.throws(
    () =>
      nestSheetPartsWithGrain(
        [{ id: "LOCKED-TALL", widthMm: 400, heightMm: 800, grainLocked: true }],
        { widthMm: 1000, heightMm: 600, kerfMm: 4, minRemnantAreaMm2: 50000 },
      ),
    /exceeds sheet bounds/,
  );

  // Multi-part single sheet conservation check with kerf & remnant vs scrap
  const packed = nestSheetPartsWithGrain(
    [
      { id: "P1", widthMm: 500, heightMm: 400, grainLocked: false },
      { id: "P2", widthMm: 400, heightMm: 300, grainLocked: false },
      { id: "P3", widthMm: 900, heightMm: 400, grainLocked: true },
    ],
    { widthMm: 1200, heightMm: 1000, kerfMm: 5, minRemnantAreaMm2: 100000 },
  );
  const sum =
    packed.totalPartAreaMm2 +
    packed.kerfAreaMm2 +
    packed.reusableRemnantMm2 +
    packed.scrapMm2;
  assert.ok(Math.abs(sum - packed.sheetCount * packed.sheetAreaMm2) < 1e-6);
  assert.ok(packed.yieldPct > 0 && packed.yieldPct <= 100);
});

test("M-09: generateFanucGcode & simulateAndVerifyGcode enforce machineId, stock minX/minY, modal F>0, and G00 safeZ checks", () => {
  const postConfig = {
    machineId: "OKUMA-MB46",
    safeZMm: 20,
    maxFeedMmMin: 2000,
    stockBounds: { minX: 100, minY: 50, maxX: 400, maxY: 250, minZ: -12 },
  };
  const goodGcode = generateFanucGcode(
    [
      { type: "rapid", x: 120, y: 80, z: 20 },
      { type: "feed", x: 120, y: 80, z: -5, feedMmMin: 500 },
      { type: "feed", x: 220, y: 80, z: -5 },
    ],
    postConfig,
  );
  const okReport = simulateAndVerifyGcode(goodGcode, postConfig);
  assert.equal(okReport.ok, true);
  assert.equal(okReport.machineIdFound, true);
  assert.ok(Math.abs(okReport.cutDistanceMm - 125) < 1e-6);
  assert.ok(okReport.cycleTimeMin > 0);

  // Rejects G01 without modal F > 0
  assert.throws(
    () => generateFanucGcode([{ type: "feed", x: 120, y: 80, z: -5 }], postConfig),
    /modal F > 0/,
  );

  // Simulator catches G00 plunge below safeZMm inside stock minX..maxX, minY..maxY
  const plungeReport = simulateAndVerifyGcode(
    ["%", "O0001 (OKUMA-MB46)", "G00 Z20.000", "G00 X150.000 Y100.000 Z-1.000", "M30", "%"].join("\n"),
    postConfig,
  );
  assert.equal(plungeReport.ok, false);
  assert.ok(plungeReport.violations.some((v) => v.includes("safeZMm")));

  // Simulator catches G00 horizontal move while Z < safeZMm
  const dragReport = simulateAndVerifyGcode(
    [
      "%",
      "O0001 (OKUMA-MB46)",
      "G00 Z20.000",
      "G00 X150.000 Y100.000 Z20.000",
      "G01 Z-4.000 F400",
      "G00 X200.000 Y100.000",
      "M30",
      "%",
    ].join("\n"),
    postConfig,
  );
  assert.equal(dragReport.ok, false);
  assert.ok(dragReport.violations.some((v) => v.includes("Unsafe G00")));

  // Simulator catches machineId mismatch and out-of-bounds minX
  const badMetaReport = simulateAndVerifyGcode(
    ["%", "O0001 (WRONG-CNC)", "G00 Z20.000", "G00 X50.000 Y100.000 Z20.000", "M30", "%"].join("\n"),
    postConfig,
  );
  assert.equal(badMetaReport.ok, false);
  assert.equal(badMetaReport.machineIdFound, false);
  assert.ok(badMetaReport.violations.some((v) => v.includes("stock bounds")));
});

test("M-10: validateAdditiveBuildPrep transforms orientation flat-XY vs upright-Z and checks wall & overhangs", () => {
  const printer = { maxX: 220, maxY: 180, maxZ: 260, processMinWallMm: 1.0, supportThresholdDeg: 45 };
  const flat = validateAdditiveBuildPrep(
    { xMm: 180, yMm: 240, zMm: 100, minWallMm: 1.4, maxOverhangDeg: 50, buildOrientation: "flat-XY" },
    printer,
  );
  assert.equal(flat.fitsVolume, false); // yMm=240 > maxY=180
  assert.equal(flat.supportsRequired, true);

  const upright = validateAdditiveBuildPrep(
    { xMm: 180, yMm: 240, zMm: 100, minWallMm: 1.4, maxOverhangDeg: 40, buildOrientation: "upright-Z" },
    printer,
  );
  assert.deepEqual(upright.orientedSizeMm, { x: 180, y: 100, z: 240 });
  assert.equal(upright.fitsVolume, true);
  assert.equal(upright.wallThicknessOk, true);
  assert.equal(upright.supportsRequired, false);
  assert.equal(upright.printable, true);
});

test("M-11: validateFixtureSetup checks 3D cross-product non-collinearity and clamp clearance", () => {
  const valid = validateFixtureSetup({
    fixtureId: "FIX-1",
    datumPoints: [
      { x: 0, y: 0, z: 0 },
      { x: 100, y: 0, z: 10 },
      { x: 0, y: 100, z: 20 },
    ],
    clamps: [{ id: "CL-1", boxMin: { x: 0, y: 0, z: 0 }, boxMax: { x: 20, y: 20, z: 20 } }],
    toolSweptBox: { min: { x: 50, y: 40, z: 0 }, max: { x: 150, y: 140, z: 50 } },
    minClearanceMm: 15,
  });
  assert.equal(valid.datumPlaneValid, true);
  assert.equal(valid.ok, true);

  // Collinear in 3D diagonal (0,0,0), (10,20,30), (20,40,60)
  const collinear = validateFixtureSetup({
    fixtureId: "FIX-2",
    datumPoints: [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 20, z: 30 },
      { x: 20, y: 40, z: 60 },
    ],
    clamps: [{ id: "CL-1", boxMin: { x: 0, y: 0, z: 0 }, boxMax: { x: 20, y: 20, z: 20 } }],
    toolSweptBox: { min: { x: 50, y: 40, z: 0 }, max: { x: 150, y: 140, z: 50 } },
    minClearanceMm: 15,
  });
  assert.equal(collinear.datumPlaneValid, false);
  assert.equal(collinear.ok, false);
});

test("M-12: verifyWeldMapTraceability rejects empty welds and enforces NDT acceptance & traceability", () => {
  assert.throws(() => verifyWeldMapTraceability([]), /at least one weld/);
  assert.throws(() =>
    verifyWeldMapTraceability([
      {
        weldId: "W1",
        wpsNumber: "",
        welderStamp: "WS-1",
        materialHeatNo: "H-1",
        serialNo: "S-1",
        ndtMethod: "VT",
        ndtStatus: "accepted",
      },
    ]),
  );

  const rejected = verifyWeldMapTraceability([
    {
      weldId: "W1",
      wpsNumber: "WPS-1",
      welderStamp: "WS-1",
      materialHeatNo: "H-1",
      serialNo: "S-1",
      ndtMethod: "VT",
      ndtStatus: "accepted",
    },
    {
      weldId: "W2",
      wpsNumber: "WPS-1",
      welderStamp: "WS-1",
      materialHeatNo: "H-1",
      serialNo: "S-1",
      ndtMethod: "UT",
      ndtStatus: "pending",
    },
  ]);
  assert.equal(rejected.releaseAllowed, false);
  assert.deepEqual(rejected.pendingWeldIds, ["W2"]);
});

test("M-13: evaluateMetrologyInspection rejects empty features and handles 1e-9 floating-point boundary tolerance", () => {
  assert.throws(() => evaluateMetrologyInspection([]), /at least one feature/);

  // 25.03 - 25.0 in IEEE-754 float is 0.030000000000001137 > 0.03, must still pass within 1e-9
  const report = evaluateMetrologyInspection([
    { featureId: "BORE", nominalMm: 25.0, lowerTolMm: -0.02, upperTolMm: 0.03, measuredMm: 25.03 },
    { featureId: "SLOT", nominalMm: 10.0, lowerTolMm: -0.05, upperTolMm: 0.05, measuredMm: 9.94 },
  ]);
  assert.equal(report.features[0].pass, true);
  assert.equal(report.features[1].pass, false);
  assert.equal(report.passCount, 1);
  assert.equal(report.allPassed, false);
});

test("M-14: releaseManufacturingPackage deep-freezes snapshot and verifyReleasedPackage detects tampering", () => {
  const draftBom = [{ partNumber: "PN-1", qty: 2 }];
  const pkg = releaseManufacturingPackage("Rev A", draftBom, "%\nM30\n%");
  draftBom[0].qty = 999;

  assert.equal(pkg.bomItems[0].qty, 2);
  assert.equal(Object.isFrozen(pkg), true);
  assert.equal(Object.isFrozen(pkg.bomItems), true);
  assert.equal(Object.isFrozen(pkg.bomItems[0]), true);
  assert.equal(verifyReleasedPackage(pkg).valid, true);

  const tampered = { ...pkg, partRev: "Rev B" };
  assert.equal(verifyReleasedPackage(tampered).valid, false);
});
