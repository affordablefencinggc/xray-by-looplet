import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const source = text;
const wholeNumber = (max = Number.MAX_SAFE_INTEGER) => z.object({ value: z.number().int().positive().max(max), sourceReference: source }).strict();
const wholeNonnegativeNumber = (max = Number.MAX_SAFE_INTEGER) => z.object({ value: z.number().int().nonnegative().max(max), sourceReference: source }).strict();
// Areas carry at most two decimals; factors at most three, so every comparison is exact integer arithmetic.
const area = z.object({
  value: z.number().finite().positive().max(1_000_000).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "At most two decimals."),
  sourceReference: source,
}).strict();
const factor = z.object({
  value: z.number().finite().positive().max(1).refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, "At most three decimals."),
  sourceReference: source,
}).strict();

const roomSchema = z.object({
  roomId: text,
  areaM2: area,
  // Maintained illuminance target for the room, as the designer or brief states it. Never defaulted.
  targetLux: wholeNumber(100_000),
  fixtureTypeId: text,
  fixtureCount: z.number().int().min(0).max(100_000),
  // Utilisation and maintenance factors come from the designer's calculation; absent leaves the result unknown.
  utilisationFactor: factor.optional(),
  maintenanceFactor: factor.optional(),
  // Optional person-supplied reference values. They are a comparison only, not a measured or calibrated plan.
  measuredAverageLux: wholeNonnegativeNumber().optional(),
  referenceToleranceLux: wholeNonnegativeNumber().optional(),
}).strict().superRefine((room, context) => {
  if ((room.measuredAverageLux === undefined) !== (room.referenceToleranceLux === undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Supply the measured average and its tolerance together.", path: [room.measuredAverageLux === undefined ? "measuredAverageLux" : "referenceToleranceLux"] });
  }
});

const fixtureTypeSchema = z.object({ fixtureTypeId: text, luminousFluxLm: wholeNumber(10_000_000) }).strict();
const fixtureTableSchema = z.object({ tableId: text, revision: text, sourceReference: source }).strict();

export const lightingInputSchema = z.object({
  fixtureTypes: z.array(fixtureTypeSchema).min(1),
  fixtureTable: fixtureTableSchema.optional(),
  rooms: z.array(roomSchema).min(1),
}).strict();

export type RoomReferenceComparison = {
  measuredAverageLux: number;
  measuredSourceReference: string;
  toleranceLux: number;
  toleranceSourceReference: string;
  differenceLux: number | null;
  withinTolerance: boolean | null;
};
export type RoomResult = { roomId: string; targetLux: number; averageLux: number | null; meetsTarget: boolean | null; referenceComparison: RoomReferenceComparison | null };

export type LightingIssue =
  | { kind: "duplicate-fixture-type-id"; fixtureTypeId: string }
  | { kind: "duplicate-room-id"; roomId: string }
  | { kind: "room-uses-unknown-fixture-type"; roomId: string; fixtureTypeId: string }
  | { kind: "average-lux-below-target"; roomId: string; averageLux: number; targetLux: number }
  | { kind: "factors-missing-result-unknown"; roomId: string }
  | { kind: "reference-average-lux-outside-tolerance"; roomId: string; averageLux: number; measuredAverageLux: number; toleranceLux: number }
  | { kind: "reference-average-lux-result-unknown"; roomId: string };

/**
 * Average maintained illuminance by the lumen method over supplied figures:
 *   lux = fixture count x lumens x utilisation factor x maintenance factor / room area.
 * Compared with the stated target by exact integer arithmetic (equal meets the target). With either factor
 * missing the average is unknown (null), never zero and never assumed to be 1. It is an average over the
 * room, not a point-by-point layout, uniformity or glare check, and holds no standard's recommended values.
 */
export function checkLightingDraft(input: unknown) {
  const parsed = lightingInputSchema.parse(input);
  const issues: LightingIssue[] = [];

  const fixtures = new Map<string, number>();
  for (const type of parsed.fixtureTypes) {
    if (fixtures.has(type.fixtureTypeId)) issues.push({ kind: "duplicate-fixture-type-id", fixtureTypeId: type.fixtureTypeId });
    else fixtures.set(type.fixtureTypeId, type.luminousFluxLm.value);
  }

  const roomIds = new Set<string>();
  const rooms = parsed.rooms.flatMap((room): RoomResult[] => {
    if (roomIds.has(room.roomId)) {
      issues.push({ kind: "duplicate-room-id", roomId: room.roomId });
      return [];
    }
    roomIds.add(room.roomId);
    const lumens = fixtures.get(room.fixtureTypeId);
    if (lumens === undefined) {
      issues.push({ kind: "room-uses-unknown-fixture-type", roomId: room.roomId, fixtureTypeId: room.fixtureTypeId });
      const referenceComparison = room.measuredAverageLux && room.referenceToleranceLux ? {
        measuredAverageLux: room.measuredAverageLux.value,
        measuredSourceReference: room.measuredAverageLux.sourceReference,
        toleranceLux: room.referenceToleranceLux.value,
        toleranceSourceReference: room.referenceToleranceLux.sourceReference,
        differenceLux: null,
        withinTolerance: null,
      } : null;
      if (referenceComparison) issues.push({ kind: "reference-average-lux-result-unknown", roomId: room.roomId });
      return [{ roomId: room.roomId, targetLux: room.targetLux.value, averageLux: null, meetsTarget: null, referenceComparison }];
    }
    if (!room.utilisationFactor || !room.maintenanceFactor) {
      issues.push({ kind: "factors-missing-result-unknown", roomId: room.roomId });
      const referenceComparison = room.measuredAverageLux && room.referenceToleranceLux ? {
        measuredAverageLux: room.measuredAverageLux.value,
        measuredSourceReference: room.measuredAverageLux.sourceReference,
        toleranceLux: room.referenceToleranceLux.value,
        toleranceSourceReference: room.referenceToleranceLux.sourceReference,
        differenceLux: null,
        withinTolerance: null,
      } : null;
      if (referenceComparison) issues.push({ kind: "reference-average-lux-result-unknown", roomId: room.roomId });
      return [{ roomId: room.roomId, targetLux: room.targetLux.value, averageLux: null, meetsTarget: null, referenceComparison }];
    }
    const uf = BigInt(Math.round(room.utilisationFactor.value * 1000));
    const mf = BigInt(Math.round(room.maintenanceFactor.value * 1000));
    const area100 = BigInt(Math.round(room.areaM2.value * 100));
    // lux x 1e8 = count x lumens x uf1000 x mf1000 x 100 / area100 (uf, mf in thousandths, area in hundredths)
    const numerator = BigInt(room.fixtureCount) * BigInt(lumens) * uf * mf * 100n;
    const meets = numerator >= BigInt(room.targetLux.value) * 1_000_000n * area100;
    const denominator = 1_000_000n * area100;
    const averageLux = Number(numerator) / Number(denominator);
    if (!meets) issues.push({ kind: "average-lux-below-target", roomId: room.roomId, averageLux, targetLux: room.targetLux.value });
    let referenceComparison: RoomReferenceComparison | null = null;
    if (room.measuredAverageLux && room.referenceToleranceLux) {
      const differenceNumerator = numerator - BigInt(room.measuredAverageLux.value) * denominator;
      const toleranceNumerator = BigInt(room.referenceToleranceLux.value) * denominator;
      const withinTolerance = differenceNumerator >= -toleranceNumerator && differenceNumerator <= toleranceNumerator;
      referenceComparison = {
        measuredAverageLux: room.measuredAverageLux.value,
        measuredSourceReference: room.measuredAverageLux.sourceReference,
        toleranceLux: room.referenceToleranceLux.value,
        toleranceSourceReference: room.referenceToleranceLux.sourceReference,
        differenceLux: Number(differenceNumerator) / Number(denominator),
        withinTolerance,
      };
      if (!withinTolerance) issues.push({
        kind: "reference-average-lux-outside-tolerance",
        roomId: room.roomId,
        averageLux,
        measuredAverageLux: room.measuredAverageLux.value,
        toleranceLux: room.referenceToleranceLux.value,
      });
    }
    return [{ roomId: room.roomId, targetLux: room.targetLux.value, averageLux, meetsTarget: meets, referenceComparison }];
  });

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-lighting-lumen-method-v1" as const,
    formula: "average lux = fixture count x lumens x utilisation factor x maintenance factor / room area (m2)",
    fixtureTable: parsed.fixtureTable ? { ...parsed.fixtureTable, fixtureTypeCount: parsed.fixtureTypes.length } : null,
    fixtureTypes: parsed.fixtureTypes.map((type) => ({
      fixtureTypeId: type.fixtureTypeId,
      luminousFluxLm: type.luminousFluxLm.value,
      sourceReference: type.luminousFluxLm.sourceReference,
    })),
    rooms,
    consistent: issues.length === 0,
    issues,
    exclusions: ["point-by-point layout", "uniformity", "glare", "emergency lighting", "recommended illuminance values", "energy limits"] as const,
  };
}
