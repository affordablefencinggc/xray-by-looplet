import test from "node:test";
import assert from "node:assert/strict";
import {
  solve2DSheetLayout,
  solveSlopeSetOut,
  solveStockCutNesting,
  solveTrueSurfaceDevelopment,
} from "./setOutSolvers.ts";
import {
  calculateTruePitchArea,
  calculateUnequalPitchValleyIntersection,
} from "./industries/roofing/roofGeometry.ts";

test("SO-02: wraps stock nesting, preserves sheet conservation, and rejects >4 decimals or >12.0 m cuts", () => {
  const res = solveStockCutNesting(
    [
      { id: "c1", label: "Bay 1", lengthM: 2.4125 },
      { id: "c2", label: "Bay 2", lengthM: 2.3825 },
      { id: "c3", label: "Bay 3", lengthM: 3.1 },
    ],
    {
      availableStockLengthsM: [3.6, 4.8, 6.0],
      kerfMm: 5,
      reusableOffcutThresholdM: 1.2,
    },
  );

  assert.equal(res.exactConservationVerified, true);
  assert.ok(res.totalStockSheets >= 2);
  for (const sheet of res.sheets) {
    assert.ok(
      Math.abs(
        sheet.usedLengthM + sheet.kerfLossM + sheet.offcutLengthM - sheet.stockLengthM,
      ) <= 1e-3,
    );
  }

  // Zero silent rounding: >4 decimal places rejected before delegation
  assert.throws(
    () =>
      solveStockCutNesting(
        [{ id: "bad-dec", label: "Too precise", lengthM: 2.40001 }],
        {
          availableStockLengthsM: [3.6, 4.8],
          kerfMm: 5,
          reusableOffcutThresholdM: 1.2,
        },
      ),
    /4 decimal places/i,
  );

  // >12.0 m bound rejected
  assert.throws(
    () =>
      solveStockCutNesting(
        [{ id: "too-long", label: "Over 12m", lengthM: 12.1 }],
        {
          availableStockLengthsM: [15.0],
          kerfMm: 5,
          reusableOffcutThresholdM: 1.2,
        },
      ),
    /12\.0 m/i,
  );

  // Cut exceeding max available stock throws UnfitCutError
  assert.throws(
    () =>
      solveStockCutNesting(
        [{ id: "unfit", label: "Too long for stock", lengthM: 7.5 }],
        {
          availableStockLengthsM: [3.6, 6.0],
          kerfMm: 5,
          reusableOffcutThresholdM: 1.2,
        },
      ),
    /exceeds maximum available stock length/i,
  );
});

test("SO-03: BigInt 9-decimal boundary, staggered odd columns, and lap vs trim area conservation", () => {
  // Exact 4 * 0.762 = 3.048 m (immune to IEEE-754 float division ceiling inflation)
  const exact4 = solve2DSheetLayout({
    surfaceWidthM: 3.048,
    surfaceLengthM: 3.6,
    effectiveCoverM: 0.762,
    fullSheetWidthM: 0.82,
    orderLengthM: 3.6,
    endLapM: 0.15,
    staggerOffsetM: 0,
  });
  assert.equal(exact4.columns, 4);
  assert.equal(exact4.staggeredJoints, false);

  // 1e-9 m over boundary forces 5th column
  const boundary5 = solve2DSheetLayout({
    surfaceWidthM: 3.048000001,
    surfaceLengthM: 3.6,
    effectiveCoverM: 0.762,
    fullSheetWidthM: 0.82,
    orderLengthM: 3.6,
    endLapM: 0.15,
    staggerOffsetM: 0,
  });
  assert.equal(boundary5.columns, 5);

  // Staggered odd column: rem = 7.0 - 1.5 = 5.5 -> ceil(5.5 / 3.45) = 2 -> 1 + 2 = 3 sheets
  // Even column: 1 + ceil((7.0 - 3.6) / 3.45) = 2 sheets
  const staggered = solve2DSheetLayout({
    surfaceWidthM: 1.5,
    surfaceLengthM: 7.0,
    effectiveCoverM: 0.762,
    fullSheetWidthM: 0.82,
    orderLengthM: 3.6,
    endLapM: 0.15,
    staggerOffsetM: 1.5,
  });
  assert.equal(staggered.columns, 2);
  assert.equal(staggered.staggeredJoints, true);
  assert.equal(staggered.columnLayouts[0].sheetCount, 2);
  assert.equal(staggered.columnLayouts[1].isStaggeredColumn, true);
  assert.equal(staggered.columnLayouts[1].remainingCourses, 2);
  assert.equal(staggered.columnLayouts[1].sheetCount, 3);
  assert.equal(staggered.totalOrderedSheets, 5);

  // Conservation: net + lap + offcutTrim === gross
  assert.ok(
    Math.abs(
      staggered.netSurfaceAreaM2 +
        staggered.lapOverlapAreaM2 +
        staggered.offcutTrimWasteAreaM2 -
        staggered.grossOrderedAreaM2,
    ) < 1e-6,
  );
  assert.ok(staggered.lapOverlapAreaM2 > 0);
  assert.ok(staggered.offcutTrimWasteAreaM2 > 0);

  // Edge case: odd column when surfaceLengthM <= staggerOffsetM -> remainingCourses = 0, sheetCount = 1
  const shortRunStagger = solve2DSheetLayout({
    surfaceWidthM: 1.5,
    surfaceLengthM: 1.0,
    effectiveCoverM: 0.762,
    fullSheetWidthM: 0.82,
    orderLengthM: 3.6,
    endLapM: 0.15,
    staggerOffsetM: 1.2,
  });
  assert.equal(shortRunStagger.columnLayouts[1].remainingCourses, 0);
  assert.equal(shortRunStagger.columnLayouts[1].sheetCount, 1);
});

test("SO-04: delegates 90 deg to roofGeometry and solves oblique 60 deg & 120 deg intersections", () => {
  const ortho = solveTrueSurfaceDevelopment({
    projectedPlanAreaM2: 120,
    pitch1Deg: 22.5,
    pitch2Deg: 30,
    planAngleDeg: 90,
    elevationRiseM: 2.5,
  });
  const refValley = calculateUnequalPitchValleyIntersection(22.5, 30, 90, 2.5);
  const refArea = calculateTruePitchArea(120, 22.5);

  assert.ok(Math.abs(ortho.trueSlopeAreaM2 - refArea) < 1e-9);
  assert.ok(Math.abs(ortho.valleyPitchDeg - refValley.valleyPitchDeg) < 1e-9);
  assert.ok(Math.abs(ortho.valleySlopeFactor - refValley.valleySlopeFactor) < 1e-9);
  assert.ok(Math.abs(ortho.trueIntersectionLengthM - refValley.trueValleyLengthM) < 1e-9);
  assert.ok(
    Math.abs(ortho.planIntersectionAngle1Deg - refValley.planIntersectionAngle1Deg) < 1e-9,
  );

  // Equal pitch 30/30 at 60 deg bisects cleanly at 30 deg / 30 deg
  const oblique60Equal = solveTrueSurfaceDevelopment({
    projectedPlanAreaM2: 80,
    pitch1Deg: 30,
    pitch2Deg: 30,
    planAngleDeg: 60,
    elevationRiseM: 2.0,
  });
  assert.ok(Math.abs(oblique60Equal.planIntersectionAngle1Deg - 30) < 1e-9);
  assert.ok(Math.abs(oblique60Equal.planIntersectionAngle2Deg - 30) < 1e-9);

  // Unequal pitch 22.5/30 at 60 deg & 120 deg satisfy both plane equations z1 = z2 = rise
  for (const alpha of [60, 120]) {
    const res = solveTrueSurfaceDevelopment({
      projectedPlanAreaM2: 100,
      pitch1Deg: 22.5,
      pitch2Deg: 30,
      planAngleDeg: alpha,
      elevationRiseM: 2.5,
    });
    const theta1 = (22.5 * Math.PI) / 180;
    const theta2 = (30 * Math.PI) / 180;
    const alphaRad = (alpha * Math.PI) / 180;
    const phi1 = (res.planIntersectionAngle1Deg * Math.PI) / 180;
    const x = res.planIntersectionLengthM * Math.cos(phi1);
    const y = res.planIntersectionLengthM * Math.sin(phi1);
    const z1 = y * Math.tan(theta1);
    const z2 = (x * Math.sin(alphaRad) - y * Math.cos(alphaRad)) * Math.tan(theta2);
    assert.ok(Math.abs(z1 - 2.5) < 1e-9, `alpha=${alpha}: z1=${z1}`);
    assert.ok(Math.abs(z2 - 2.5) < 1e-9, `alpha=${alpha}: z2=${z2}`);
    assert.ok(
      Math.abs(
        res.trueIntersectionLengthM -
          Math.hypot(res.planIntersectionLengthM, res.elevationRiseM),
      ) < 1e-9,
    );
  }
});

test("SO-05: validates finiteness on all inputs and checks unrounded slope before display rounding", () => {
  assert.throws(
    () =>
      solveSlopeSetOut({
        totalRunMm: 4800,
        elevationDeltaMm: Number.NaN,
        maxBayWidthMm: 2400,
        maxRakingAngleDeg: 10,
        maxStepGapMm: 150,
      }),
    /finite/i,
  );
  assert.throws(
    () =>
      solveSlopeSetOut({
        totalRunMm: 4800,
        elevationDeltaMm: Number.POSITIVE_INFINITY,
        maxBayWidthMm: 2400,
        maxRakingAngleDeg: 10,
        maxStepGapMm: 150,
      }),
    /finite/i,
  );

  // 10.004 deg rounds to 10.00 for display, but unrounded > 10 deg MUST choose "stepping"
  const deltaJustOver = 4800 * Math.tan((10.004 * Math.PI) / 180);
  const boundary = solveSlopeSetOut({
    totalRunMm: 4800,
    elevationDeltaMm: deltaJustOver,
    maxBayWidthMm: 2400,
    maxRakingAngleDeg: 10,
    maxStepGapMm: 500,
  });
  assert.equal(boundary.slopeAngleDeg, 10);
  assert.ok(boundary.rawSlopeAngleDeg > 10);
  assert.equal(boundary.mode, "stepping");
  assert.ok(boundary.maxGroundGapMm > 0);

  // Gentle slope within raking limit -> raking with 0 ground gap
  const gentle = solveSlopeSetOut({
    totalRunMm: 4800,
    elevationDeltaMm: 400,
    maxBayWidthMm: 2400,
    maxRakingAngleDeg: 10,
    maxStepGapMm: 150,
  });
  assert.equal(gentle.mode, "raking");
  assert.equal(gentle.maxGroundGapMm, 0);
  assert.equal(gentle.minGroundGapMm, 0);
  assert.equal(gentle.stepHeightMm, 0);
  assert.equal(gentle.exceedsMaxStepGap, false);

  // Steep slope -> stepping with gap exceedance flag
  const steep = solveSlopeSetOut({
    totalRunMm: 4800,
    elevationDeltaMm: 1800,
    maxBayWidthMm: 2400,
    maxRakingAngleDeg: 10,
    maxStepGapMm: 150,
  });
  assert.equal(steep.mode, "stepping");
  assert.equal(steep.bayCount, 2);
  assert.equal(steep.maxGroundGapMm, 900);
  assert.equal(steep.stepHeightMm, 900);
  assert.equal(steep.exceedsMaxStepGap, true);
});

test("SO-02..SO-05: boundary precision, stock-end conservation, oblique obtuse intersection, and slope limits", () => {
  // SO-02: exact 12.0 m cap accepted; 12.0001 m (4 decimals) rejected; exact stock-end conservation
  const exactEnd = solveStockCutNesting(
    [
      { id: "cap", label: "Max 12m", lengthM: 12.0 },
      { id: "end", label: "Exact 4.8m", lengthM: 4.8 },
      { id: "p1", label: "Pair A", lengthM: 2.4 },
      { id: "p2", label: "Pair B", lengthM: 2.395 },
    ],
    {
      availableStockLengthsM: [4.8, 12.0],
      kerfMm: 5,
      reusableOffcutThresholdM: 1.2,
    },
  );
  assert.equal(exactEnd.totalStockSheets, 3);
  for (const sheet of exactEnd.sheets) {
    assert.ok(
      Math.abs(
        sheet.usedLengthM + sheet.kerfLossM + sheet.offcutLengthM - sheet.stockLengthM,
      ) < 1e-9,
    );
    assert.equal(sheet.offcutLengthM, 0);
  }
  assert.throws(
    () =>
      solveStockCutNesting(
        [{ id: "over-4dec", label: "Over 12m 4dec", lengthM: 12.0001 }],
        {
          availableStockLengthsM: [15.0],
          kerfMm: 5,
          reusableOffcutThresholdM: 1.2,
        },
      ),
    /12\.0 m/i,
  );

  // SO-03: BigInt precision on 0.762 * 3 = 2.286 and exact surfaceLengthM === staggerOffsetM (rem === 0)
  const exact3 = solve2DSheetLayout({
    surfaceWidthM: 2.286,
    surfaceLengthM: 1.2,
    effectiveCoverM: 0.762,
    fullSheetWidthM: 0.82,
    orderLengthM: 3.6,
    endLapM: 0.15,
    staggerOffsetM: 1.2,
  });
  assert.equal(exact3.columns, 3);
  assert.equal(exact3.columnLayouts[1].isStaggeredColumn, true);
  assert.equal(exact3.columnLayouts[1].remainingCourses, 0);
  assert.equal(exact3.columnLayouts[1].sheetCount, 1);
  assert.equal(exact3.columnLayouts[1].endLapCount, 0);
  assert.ok(
    Math.abs(
      exact3.netSurfaceAreaM2 +
        exact3.lapOverlapAreaM2 +
        exact3.offcutTrimWasteAreaM2 -
        exact3.grossOrderedAreaM2,
    ) < 1e-9,
  );

  const over3 = solve2DSheetLayout({
    surfaceWidthM: 2.286000001,
    surfaceLengthM: 3.6,
    effectiveCoverM: 0.762,
    fullSheetWidthM: 0.82,
    orderLengthM: 3.6,
    endLapM: 0.15,
    staggerOffsetM: 0,
  });
  assert.equal(over3.columns, 4);

  // SO-04: obtuse 120 deg asymmetric pitches (15 deg / 60 deg where xu < 0) satisfy both plane equations
  const obtuseAsym = solveTrueSurfaceDevelopment({
    projectedPlanAreaM2: 90,
    pitch1Deg: 15,
    pitch2Deg: 60,
    planAngleDeg: 120,
    elevationRiseM: 3.0,
  });
  const t1 = (15 * Math.PI) / 180;
  const t2 = (60 * Math.PI) / 180;
  const aRad = (120 * Math.PI) / 180;
  const phi1 = (obtuseAsym.planIntersectionAngle1Deg * Math.PI) / 180;
  const x = obtuseAsym.planIntersectionLengthM * Math.cos(phi1);
  const y = obtuseAsym.planIntersectionLengthM * Math.sin(phi1);
  assert.ok(Math.abs(y * Math.tan(t1) - 3.0) < 1e-9);
  assert.ok(Math.abs((x * Math.sin(aRad) - y * Math.cos(aRad)) * Math.tan(t2) - 3.0) < 1e-9);
  assert.ok(
    Math.abs(
      obtuseAsym.planIntersectionAngle1Deg + obtuseAsym.planIntersectionAngle2Deg - 120,
    ) < 1e-9,
  );

  // SO-05: -Infinity, exact 10 deg boundary ("raking"), downhill negative delta, and maxStepGap equality
  assert.throws(
    () =>
      solveSlopeSetOut({
        totalRunMm: 4800,
        elevationDeltaMm: Number.NEGATIVE_INFINITY,
        maxBayWidthMm: 2400,
        maxRakingAngleDeg: 10,
        maxStepGapMm: 150,
      }),
    /finite/i,
  );
  const exactTen = solveSlopeSetOut({
    totalRunMm: 4800,
    elevationDeltaMm: 4800 * Math.tan((10 * Math.PI) / 180),
    maxBayWidthMm: 2400,
    maxRakingAngleDeg: 10,
    maxStepGapMm: 150,
  });
  assert.equal(exactTen.mode, "raking");
  assert.equal(exactTen.maxGroundGapMm, 0);

  const downhillExactCap = solveSlopeSetOut({
    totalRunMm: 4800,
    elevationDeltaMm: -1800,
    maxBayWidthMm: 2400,
    maxRakingAngleDeg: 10,
    maxStepGapMm: 900,
  });
  assert.equal(downhillExactCap.mode, "stepping");
  assert.equal(downhillExactCap.maxGroundGapMm, 900);
  assert.equal(downhillExactCap.exceedsMaxStepGap, false);
});
