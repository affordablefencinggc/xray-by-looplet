import {
  calculateStockCutLayout,
  type RequiredCut,
} from "./industries/roofing/stockNesting.ts";
import {
  calculatePitchSlopeFactor,
  calculateTruePitchArea,
  calculateUnequalPitchValleyIntersection,
} from "./industries/roofing/roofGeometry.ts";

export type { RequiredCut } from "./industries/roofing/stockNesting.ts";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

// ---------------------------------------------------------------------------
// SO-02: 1D Stock Nesting & Cut-List Packing
// ---------------------------------------------------------------------------

export interface StockCutNestingOptions {
  readonly availableStockLengthsM: number[];
  readonly kerfMm: number;
  readonly reusableOffcutThresholdM: number;
}

export type StockCutNestingResult = ReturnType<typeof calculateStockCutLayout> & {
  readonly exactConservationVerified: true;
  readonly kerfMm: number;
  readonly reusableOffcutThresholdM: number;
};

/**
 * SO-02: Wraps roofing's calculateStockCutLayout with explicit zero-silent-rounding
 * validation (>4 decimal places on cut lengths rejected before delegation),
 * <= 12.0 m cut-length bound validation, and sheet conservation verification.
 */
export function solveStockCutNesting(
  cuts: RequiredCut[],
  options: StockCutNestingOptions,
): StockCutNestingResult {
  if (
    !Array.isArray(options.availableStockLengthsM) ||
    options.availableStockLengthsM.length === 0
  ) {
    throw new Error("availableStockLengthsM must contain at least one stock length.");
  }
  for (const stockLen of options.availableStockLengthsM) {
    if (!Number.isFinite(stockLen) || stockLen <= 0) {
      throw new Error(
        `Invalid available stock length (${stockLen}); must be a positive finite number.`,
      );
    }
  }
  if (!Number.isFinite(options.kerfMm) || options.kerfMm < 0) {
    throw new Error("kerfMm must be a non-negative finite number.");
  }
  if (
    !Number.isFinite(options.reusableOffcutThresholdM) ||
    options.reusableOffcutThresholdM <= 0
  ) {
    throw new Error("reusableOffcutThresholdM must be a positive finite number.");
  }

  for (const cut of cuts) {
    if (!Number.isFinite(cut.lengthM) || cut.lengthM <= 0) {
      throw new Error(
        `Cut "${cut.label}" length (${cut.lengthM}) must be a positive finite number.`,
      );
    }
    // Zero silent rounding: reject cut lengths with more than 4 decimal places (0.1 mm resolution).
    if (Math.abs(cut.lengthM * 10000 - Math.round(cut.lengthM * 10000)) > 1e-9) {
      throw new Error(
        `Cut "${cut.label}" length ${cut.lengthM} m exceeds 4 decimal places; silent rounding is rejected.`,
      );
    }
    if (cut.lengthM > 12.0) {
      throw new Error(
        `Cut "${cut.label}" length ${cut.lengthM} m exceeds the 12.0 m maximum cut bound.`,
      );
    }
  }

  const layout = calculateStockCutLayout(cuts, {
    availableStockLengthsM: [...options.availableStockLengthsM],
    kerfMm: options.kerfMm,
    reusableOffcutThresholdM: options.reusableOffcutThresholdM,
  });

  for (const sheet of layout.sheets) {
    const residual = Math.abs(
      sheet.usedLengthM + sheet.kerfLossM + sheet.offcutLengthM - sheet.stockLengthM,
    );
    if (residual > 1e-3) {
      throw new Error(
        `Sheet conservation invariant violated on sheet ${sheet.sheetIndex}: residual=${residual}`,
      );
    }
  }

  return {
    ...layout,
    exactConservationVerified: true,
    kerfMm: options.kerfMm,
    reusableOffcutThresholdM: options.reusableOffcutThresholdM,
  };
}

// ---------------------------------------------------------------------------
// SO-03: 2D Sheet, Panel & Roll Layout Solver
// ---------------------------------------------------------------------------

const NANO_SCALE = 1_000_000_000n;

function toNanoMetres(value: number, label: string, allowZero = false): bigint {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }
  if (allowZero ? value < 0 : value <= 0) {
    throw new Error(
      `${label} must be ${allowZero ? "non-negative" : "strictly positive"}.`,
    );
  }
  if (value > 10_000) {
    throw new Error(`${label} must not exceed 10,000 m.`);
  }
  const scaled = BigInt(Math.round(value * Number(NANO_SCALE)));
  if (!allowZero && scaled <= 0n) {
    throw new Error(`${label} must be at least 1e-9 m.`);
  }
  return scaled;
}

function ceilDivBigInt(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator;
}

export interface SheetLayout2DInput {
  readonly surfaceWidthM: number;
  readonly surfaceLengthM: number;
  readonly effectiveCoverM: number;
  readonly fullSheetWidthM: number;
  readonly orderLengthM: number;
  readonly endLapM: number;
  readonly staggerOffsetM: number;
}

export interface SheetColumnLayout {
  readonly columnIndex: number;
  readonly isStaggeredColumn: boolean;
  readonly starterLengthM: number;
  readonly remainingCourses: number;
  readonly sheetCount: number;
  readonly orderedLengthM: number;
  readonly endLapCount: number;
}

export interface SheetLayout2DResult {
  readonly columns: number;
  readonly columnLayouts: readonly SheetColumnLayout[];
  readonly totalOrderedSheets: number;
  readonly orderedLinearM: number;
  readonly netSurfaceAreaM2: number;
  readonly grossOrderedAreaM2: number;
  readonly lapOverlapAreaM2: number;
  readonly sideLapAreaM2: number;
  readonly endLapAreaM2: number;
  readonly offcutTrimWasteAreaM2: number;
  readonly cutWastePct: number;
  readonly staggeredJoints: boolean;
}

/**
 * SO-03: Exact 2D sheet/panel/roll layout solver using BigInt 9-decimal fixed-point
 * precision, staggered starter-course handling on odd columns, and explicit separation
 * of lap overlap area from offcut/trim waste area.
 */
export function solve2DSheetLayout(
  input: SheetLayout2DInput,
): SheetLayout2DResult {
  const widthN = toNanoMetres(input.surfaceWidthM, "surfaceWidthM");
  const runN = toNanoMetres(input.surfaceLengthM, "surfaceLengthM");
  const coverN = toNanoMetres(input.effectiveCoverM, "effectiveCoverM");
  const fullWidthN = toNanoMetres(input.fullSheetWidthM, "fullSheetWidthM");
  const orderN = toNanoMetres(input.orderLengthM, "orderLengthM");
  const lapN = toNanoMetres(input.endLapM, "endLapM", true);
  const staggerN = toNanoMetres(input.staggerOffsetM, "staggerOffsetM", true);

  if (fullWidthN < coverN) {
    throw new Error("fullSheetWidthM must be >= effectiveCoverM.");
  }
  if (lapN >= orderN) {
    throw new Error("endLapM must be strictly less than orderLengthM.");
  }
  if (staggerN >= orderN) {
    throw new Error("staggerOffsetM must be strictly less than orderLengthM.");
  }

  const columnsBig = ceilDivBigInt(widthN, coverN);
  const columns = Number(columnsBig);
  const netStepN = orderN - lapN;

  const columnLayouts: SheetColumnLayout[] = [];
  let totalOrderedSheets = 0;
  let totalEndLaps = 0;

  for (let col = 0; col < columns; col++) {
    const isStaggeredColumn = staggerN > 0n && col % 2 === 1;
    let sheetCount: number;
    let remainingCourses: number;
    let starterLengthM: number;

    if (!isStaggeredColumn) {
      const coursesBig =
        runN <= orderN ? 1n : 1n + ceilDivBigInt(runN - orderN, netStepN);
      sheetCount = Number(coursesBig);
      remainingCourses = Math.max(0, sheetCount - 1);
      starterLengthM = 0;
    } else {
      const remN = runN - staggerN;
      const remainingBig = remN > 0n ? ceilDivBigInt(remN, netStepN) : 0n;
      remainingCourses = Number(remainingBig);
      sheetCount = 1 + remainingCourses;
      starterLengthM = input.staggerOffsetM;
    }

    const endLapCount = Math.max(0, sheetCount - 1);
    totalOrderedSheets += sheetCount;
    totalEndLaps += endLapCount;

    columnLayouts.push({
      columnIndex: col,
      isStaggeredColumn,
      starterLengthM,
      remainingCourses,
      sheetCount,
      orderedLengthM: round4(sheetCount * input.orderLengthM),
      endLapCount,
    });
  }

  const orderedLinearM = round4(
    Number(BigInt(totalOrderedSheets) * orderN) / Number(NANO_SCALE),
  );
  const netSurfaceAreaM2 = round6(input.surfaceWidthM * input.surfaceLengthM);
  const grossOrderedAreaM2 = round6(
    totalOrderedSheets * input.fullSheetWidthM * input.orderLengthM,
  );
  const sideLapAreaM2 = round6(
    (columns - 1) *
      (input.fullSheetWidthM - input.effectiveCoverM) *
      input.surfaceLengthM,
  );
  const endLapAreaM2 = round6(
    totalEndLaps * input.endLapM * input.effectiveCoverM,
  );
  const lapOverlapAreaM2 = round6(sideLapAreaM2 + endLapAreaM2);
  const offcutTrimWasteAreaM2 = round6(
    Math.max(0, grossOrderedAreaM2 - netSurfaceAreaM2 - lapOverlapAreaM2),
  );
  const cutWastePct =
    grossOrderedAreaM2 > 0
      ? round2((offcutTrimWasteAreaM2 / grossOrderedAreaM2) * 100)
      : 0;

  return {
    columns,
    columnLayouts,
    totalOrderedSheets,
    orderedLinearM,
    netSurfaceAreaM2,
    grossOrderedAreaM2,
    lapOverlapAreaM2,
    sideLapAreaM2,
    endLapAreaM2,
    offcutTrimWasteAreaM2,
    cutWastePct,
    staggeredJoints: input.staggerOffsetM > 0,
  };
}

// ---------------------------------------------------------------------------
// SO-04: True Surface Geometric Development
// ---------------------------------------------------------------------------

export interface TrueSurfaceDevelopmentInput {
  readonly projectedPlanAreaM2: number;
  readonly pitch1Deg: number;
  readonly pitch2Deg: number;
  readonly planAngleDeg?: number;
  readonly elevationRiseM: number;
}

export interface TrueSurfaceDevelopmentResult {
  readonly projectedPlanAreaM2: number;
  readonly pitch1Deg: number;
  readonly pitch2Deg: number;
  readonly planAngleDeg: number;
  readonly elevationRiseM: number;
  readonly slopeFactor: number;
  readonly trueSlopeAreaM2: number;
  readonly planRunPerUnitRise: number;
  readonly valleyPitchDeg: number;
  readonly valleySlopeFactor: number;
  readonly planIntersectionLengthM: number;
  readonly trueIntersectionLengthM: number;
  readonly planIntersectionAngle1Deg: number;
  readonly planIntersectionAngle2Deg: number;
}

/**
 * SO-04: True surface development wrapping roofGeometry's slope/area primitives and
 * unequal-pitch 90-degree intersection, extended with exact oblique-eave intersection
 * trigonometry for any planAngleDeg in (0, 180) degrees.
 */
export function solveTrueSurfaceDevelopment(
  input: TrueSurfaceDevelopmentInput,
): TrueSurfaceDevelopmentResult {
  const planAngleDeg = input.planAngleDeg ?? 90;

  if (
    !Number.isFinite(input.projectedPlanAreaM2) ||
    !Number.isFinite(input.pitch1Deg) ||
    !Number.isFinite(input.pitch2Deg) ||
    !Number.isFinite(planAngleDeg) ||
    !Number.isFinite(input.elevationRiseM)
  ) {
    throw new Error("All true surface development inputs must be finite numbers.");
  }
  if (input.projectedPlanAreaM2 < 0) {
    throw new Error("projectedPlanAreaM2 must be non-negative.");
  }
  if (input.pitch1Deg <= 0 || input.pitch1Deg >= 90) {
    throw new Error("pitch1Deg must lie strictly within (0, 90) degrees.");
  }
  if (input.pitch2Deg <= 0 || input.pitch2Deg >= 90) {
    throw new Error("pitch2Deg must lie strictly within (0, 90) degrees.");
  }
  if (planAngleDeg <= 0 || planAngleDeg >= 180) {
    throw new Error("planAngleDeg must lie strictly within (0, 180) degrees.");
  }
  if (input.elevationRiseM <= 0) {
    throw new Error("elevationRiseM must be strictly positive.");
  }

  const slopeFactor = calculatePitchSlopeFactor(input.pitch1Deg);
  const trueSlopeAreaM2 = calculateTruePitchArea(
    input.projectedPlanAreaM2,
    input.pitch1Deg,
  );

  if (planAngleDeg === 90) {
    const ortho = calculateUnequalPitchValleyIntersection(
      input.pitch1Deg,
      input.pitch2Deg,
      90,
      input.elevationRiseM,
    );
    const planRunPerUnitRise = Math.sqrt(
      Math.max(0, ortho.valleySlopeFactor * ortho.valleySlopeFactor - 1),
    );
    return {
      projectedPlanAreaM2: input.projectedPlanAreaM2,
      pitch1Deg: input.pitch1Deg,
      pitch2Deg: input.pitch2Deg,
      planAngleDeg,
      elevationRiseM: input.elevationRiseM,
      slopeFactor,
      trueSlopeAreaM2,
      planRunPerUnitRise,
      valleyPitchDeg: ortho.valleyPitchDeg,
      valleySlopeFactor: ortho.valleySlopeFactor,
      planIntersectionLengthM: input.elevationRiseM * planRunPerUnitRise,
      trueIntersectionLengthM: ortho.trueValleyLengthM,
      planIntersectionAngle1Deg: ortho.planIntersectionAngle1Deg,
      planIntersectionAngle2Deg: ortho.planIntersectionAngle2Deg,
    };
  }

  const rad1 = (input.pitch1Deg * Math.PI) / 180;
  const rad2 = (input.pitch2Deg * Math.PI) / 180;
  const alphaRad = (planAngleDeg * Math.PI) / 180;

  const cot1 = 1 / Math.tan(rad1);
  const cot2 = 1 / Math.tan(rad2);
  const sinAlpha = Math.sin(alphaRad);
  const cosAlpha = Math.cos(alphaRad);

  const yu = cot1;
  const xu = (cot2 + cot1 * cosAlpha) / sinAlpha;

  const planRunPerUnitRise = Math.hypot(xu, yu);
  const valleyPitchDeg =
    (Math.atan(1 / planRunPerUnitRise) * 180) / Math.PI;
  const valleySlopeFactor = Math.sqrt(1 + planRunPerUnitRise * planRunPerUnitRise);
  const planIntersectionLengthM = input.elevationRiseM * planRunPerUnitRise;
  const trueIntersectionLengthM = input.elevationRiseM * valleySlopeFactor;
  const planIntersectionAngle1Deg = (Math.atan2(yu, xu) * 180) / Math.PI;
  const planIntersectionAngle2Deg = planAngleDeg - planIntersectionAngle1Deg;

  return {
    projectedPlanAreaM2: input.projectedPlanAreaM2,
    pitch1Deg: input.pitch1Deg,
    pitch2Deg: input.pitch2Deg,
    planAngleDeg,
    elevationRiseM: input.elevationRiseM,
    slopeFactor,
    trueSlopeAreaM2,
    planRunPerUnitRise,
    valleyPitchDeg,
    valleySlopeFactor,
    planIntersectionLengthM,
    trueIntersectionLengthM,
    planIntersectionAngle1Deg,
    planIntersectionAngle2Deg,
  };
}

// ---------------------------------------------------------------------------
// SO-05: Slope Set-Out & Clearance Solver
// ---------------------------------------------------------------------------

export interface SlopeSetOutInput {
  readonly totalRunMm: number;
  readonly elevationDeltaMm: number;
  readonly maxBayWidthMm: number;
  readonly maxRakingAngleDeg: number;
  readonly maxStepGapMm: number;
}

export interface SlopeBaySetOut {
  readonly bayIndex: number;
  readonly startRunMm: number;
  readonly endRunMm: number;
  readonly stepHeightMm: number;
  readonly groundGapMm: number;
}

export interface SlopeSetOutResult {
  readonly mode: "raking" | "stepping";
  readonly rawSlopeAngleDeg: number;
  readonly slopeAngleDeg: number;
  readonly bayCount: number;
  readonly bayRunMm: number;
  readonly perBayDropMm: number;
  readonly stepHeightMm: number;
  readonly maxGroundGapMm: number;
  readonly minGroundGapMm: number;
  readonly exceedsMaxStepGap: boolean;
  readonly bays: readonly SlopeBaySetOut[];
}

/**
 * SO-05: Slope set-out & ground clearance solver.
 * Validates finiteness on all inputs and compares unrounded rawSlopeAngleDeg against
 * maxRakingAngleDeg prior to display rounding to avoid boundary misclassification.
 */
export function solveSlopeSetOut(input: SlopeSetOutInput): SlopeSetOutResult {
  if (
    !Number.isFinite(input.totalRunMm) ||
    !Number.isFinite(input.elevationDeltaMm) ||
    !Number.isFinite(input.maxBayWidthMm) ||
    !Number.isFinite(input.maxRakingAngleDeg) ||
    !Number.isFinite(input.maxStepGapMm)
  ) {
    throw new Error("All slope set-out inputs must be finite numbers.");
  }
  if (input.totalRunMm <= 0) {
    throw new Error("totalRunMm must be strictly positive.");
  }
  if (input.maxBayWidthMm <= 0) {
    throw new Error("maxBayWidthMm must be strictly positive.");
  }
  if (input.maxRakingAngleDeg < 0 || input.maxRakingAngleDeg >= 90) {
    throw new Error("maxRakingAngleDeg must lie within [0, 90) degrees.");
  }
  if (input.maxStepGapMm < 0) {
    throw new Error("maxStepGapMm must be non-negative.");
  }

  const absDeltaMm = Math.abs(input.elevationDeltaMm);
  const rawSlopeAngleDeg =
    (Math.atan2(absDeltaMm, input.totalRunMm) * 180) / Math.PI;
  const slopeAngleDeg = round2(rawSlopeAngleDeg);
  const mode: "raking" | "stepping" =
    rawSlopeAngleDeg <= input.maxRakingAngleDeg ? "raking" : "stepping";

  const bayCount = Math.ceil(input.totalRunMm / input.maxBayWidthMm);
  const bayRunMm = input.totalRunMm / bayCount;
  const perBayDropMm = absDeltaMm / bayCount;

  const isStepping = mode === "stepping";
  const stepHeightMm = isStepping ? round2(perBayDropMm) : 0;
  const maxGroundGapMm = isStepping ? round2(perBayDropMm) : 0;
  const minGroundGapMm = 0;
  const exceedsMaxStepGap = isStepping && maxGroundGapMm > input.maxStepGapMm;

  const bays: SlopeBaySetOut[] = [];
  for (let i = 0; i < bayCount; i++) {
    bays.push({
      bayIndex: i + 1,
      startRunMm: round2(i * bayRunMm),
      endRunMm: round2((i + 1) * bayRunMm),
      stepHeightMm,
      groundGapMm: maxGroundGapMm,
    });
  }

  return {
    mode,
    rawSlopeAngleDeg,
    slopeAngleDeg,
    bayCount,
    bayRunMm: round2(bayRunMm),
    perBayDropMm: round2(perBayDropMm),
    stepHeightMm,
    maxGroundGapMm,
    minGroundGapMm,
    exceedsMaxStepGap,
    bays,
  };
}
