import { z } from "zod";

export const scaleZonePageRotationSchema = z.union([
  z.literal(0),
  z.literal(90),
  z.literal(180),
  z.literal(270),
]);
export type ScaleZonePageRotationDeg = z.infer<typeof scaleZonePageRotationSchema>;

const finiteNumber = z.number().finite();
const normalizedUnit = z.number().finite().min(0).max(1);
const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);

export const scaleZonePointSchema = z.object({
  x: finiteNumber,
  y: finiteNumber,
});
export type ScaleZonePoint = z.infer<typeof scaleZonePointSchema>;

/** Normalized [0..1] box in the source page's rotated view frame under `pageRotationDeg`. */
export const scaleZoneBoxSchema = z
  .object({
    x0: normalizedUnit,
    y0: normalizedUnit,
    x1: normalizedUnit,
    y1: normalizedUnit,
  })
  .strict()
  .superRefine((box, context) => {
    if (box.x1 <= box.x0) {
      context.addIssue({
        code: "custom",
        path: ["x1"],
        message: "Scale zone box must have positive width (x1 > x0).",
      });
    }
    if (box.y1 <= box.y0) {
      context.addIssue({
        code: "custom",
        path: ["y1"],
        message: "Scale zone box must have positive height (y1 > y0).",
      });
    }
  });
export type ScaleZoneBox = z.infer<typeof scaleZoneBoxSchema>;

export const calibratedScaleZoneSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    kind: z.literal("calibrated"),
    label: z.string().trim().min(1).max(120),
    sheet: z.number().int().nonnegative(),
    documentId: z.string().trim().min(1).max(200),
    sourceSha256: sha256Schema,
    pageRotationDeg: scaleZonePageRotationSchema.default(0),
    box: scaleZoneBoxSchema,
    metresPerUnit: z.number().positive().finite(),
    locked: z.literal(true),
    evidenceKind: z.enum(["two-point", "printed-scale"]),
    evidence: z.string().trim().min(1).max(1000),
    knownDistanceM: z.number().positive().finite().nullable().default(null),
    points: z.tuple([scaleZonePointSchema, scaleZonePointSchema]).nullable().default(null),
    printedDenominator: z.number().positive().finite().nullable().default(null),
    calibrationRevision: z.number().int().positive().default(1),
  })
  .strict()
  .superRefine((zone, context) => {
    if (zone.evidenceKind === "two-point") {
      if (!zone.points || zone.knownDistanceM === null) {
        context.addIssue({
          code: "custom",
          message: "Two-point calibrated scale zones require two distinct points and a positive known distance.",
        });
      } else if (Math.hypot(zone.points[1].x - zone.points[0].x, zone.points[1].y - zone.points[0].y) <= Number.EPSILON) {
        context.addIssue({
          code: "custom",
          path: ["points"],
          message: "Scale zone calibration points must be distinct.",
        });
      }
    }
    if (zone.evidenceKind === "printed-scale" && zone.printedDenominator === null) {
      context.addIssue({
        code: "custom",
        path: ["printedDenominator"],
        message: "Printed-scale zones require a positive scale denominator.",
      });
    }
  });
export type CalibratedScaleZone = z.infer<typeof calibratedScaleZoneSchema>;

export const ntsScaleZoneSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    kind: z.literal("nts"),
    label: z.string().trim().min(1).max(120),
    sheet: z.number().int().nonnegative(),
    documentId: z.string().trim().min(1).max(200),
    sourceSha256: sha256Schema,
    pageRotationDeg: scaleZonePageRotationSchema.default(0),
    box: scaleZoneBoxSchema,
    locked: z.literal(false).default(false),
    reason: z.string().trim().min(1).max(500).default("Not to scale (NTS)"),
    calibrationRevision: z.number().int().positive().default(1),
  })
  .strict();
export type NtsScaleZone = z.infer<typeof ntsScaleZoneSchema>;

export const scaleZoneSchema = z.discriminatedUnion("kind", [
  calibratedScaleZoneSchema,
  ntsScaleZoneSchema,
]);
export type ScaleZone = z.infer<typeof scaleZoneSchema>;

export const measurementZoneBindingSchema = z
  .object({
    entityType: z.enum(["run", "sketch", "area", "perimeter", "marker"]),
    entityId: z.string().min(1).max(200),
    zoneId: z.string().min(1).max(120),
    calibrationRevision: z.number().int().positive(),
  })
  .strict();
export type MeasurementZoneBinding = z.infer<typeof measurementZoneBindingSchema>;

export type PageBounds = { x: number; y: number; width: number; height: number };

export function validPageBounds(bounds: PageBounds | null | undefined): bounds is PageBounds {
  return Boolean(
    bounds &&
      Number.isFinite(bounds.x) &&
      Number.isFinite(bounds.y) &&
      Number.isFinite(bounds.width) &&
      Number.isFinite(bounds.height) &&
      bounds.width > 0 &&
      bounds.height > 0,
  );
}

/** Normalize a point in source-page coordinates into [0..1] view coordinates under `pageRotationDeg`. */
export function normalizePointInBounds(point: ScaleZonePoint, bounds: PageBounds): { nx: number; ny: number } {
  if (!validPageBounds(bounds)) {
    throw new Error("Source page bounds must have positive finite dimensions to resolve scale zones.");
  }
  return {
    nx: (point.x - bounds.x) / bounds.width,
    ny: (point.y - bounds.y) / bounds.height,
  };
}

export function pointInScaleZoneBox(
  nx: number,
  ny: number,
  box: ScaleZoneBox,
  strictInterior = false,
): boolean {
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return false;
  if (strictInterior) {
    return nx > box.x0 && nx < box.x1 && ny > box.y0 && ny < box.y1;
  }
  return nx >= box.x0 && nx <= box.x1 && ny >= box.y0 && ny <= box.y1;
}

export function measurementCentroid(points: readonly ScaleZonePoint[]): ScaleZonePoint {
  if (!points.length) {
    throw new Error("At least one point is required to resolve a scale zone.");
  }
  let sx = 0;
  let sy = 0;
  for (const point of points) {
    sx += point.x;
    sy += point.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

export function scaleZoneBoxArea(box: ScaleZoneBox): number {
  return (box.x1 - box.x0) * (box.y1 - box.y0);
}

export function ntsBlockedMessage(zone: Pick<NtsScaleZone, "label" | "reason">): string {
  return `Cannot measure inside Not to Scale (NTS) zone "${zone.label}" (${zone.reason}). Move outside the NTS zone or remove its NTS flag to calibrate this region.`;
}

export type ScaleZoneResolution =
  | { status: "nts-blocked"; zone: NtsScaleZone; message: string }
  | { status: "ambiguity-blocked"; zones: CalibratedScaleZone[]; message: string }
  | { status: "calibrated-zone"; zone: CalibratedScaleZone }
  | { status: "sheet-fallback" };

/**
 * Resolves a measurement's points (centroid + vertices) against active scale zones for `(sheet, documentId, sourceSha256)`
 * under `pageRotationDeg`. Fails closed if the centroid or any interior vertex falls inside an NTS zone, or if two equal-area
 * overlapping calibrated zones disagree on scale. Falls back to sheet-level calibration outside any zone.
 */
export function resolveMeasurementScaleZone(input: {
  points: readonly ScaleZonePoint[];
  zones: readonly ScaleZone[] | undefined;
  sheet: number;
  documentId: string;
  sourceSha256: string;
  pageRotationDeg: ScaleZonePageRotationDeg;
  bounds: PageBounds | null | undefined;
}): ScaleZoneResolution {
  const activeZones = (input.zones ?? []).filter(
    (zone) =>
      zone.sheet === input.sheet &&
      zone.documentId === input.documentId &&
      zone.sourceSha256 === input.sourceSha256 &&
      zone.pageRotationDeg === input.pageRotationDeg,
  );
  if (activeZones.length === 0) {
    return { status: "sheet-fallback" };
  }

  const centroid = measurementCentroid(input.points);
  const allNormalized = [centroid, ...input.points].map((pt) => {
    if (validPageBounds(input.bounds)) return normalizePointInBounds(pt, input.bounds);
    if (pt.x >= 0 && pt.x <= 1 && pt.y >= 0 && pt.y <= 1) return { nx: pt.x, ny: pt.y };
    throw new Error("Open the drawing sheet view before measuring inside scale zones.");
  });

  const normalizedCentroid = allNormalized[0]!;
  const normalizedVertices = allNormalized.slice(1);

  const ntsZones = activeZones.filter((zone): zone is NtsScaleZone => zone.kind === "nts");
  for (const nts of ntsZones) {
    const centroidHits = pointInScaleZoneBox(normalizedCentroid.nx, normalizedCentroid.ny, nts.box, false);
    const interiorVertexHits = normalizedVertices.some((v) => pointInScaleZoneBox(v.nx, v.ny, nts.box, true));
    if (centroidHits || interiorVertexHits) {
      return {
        status: "nts-blocked",
        zone: nts,
        message: ntsBlockedMessage(nts),
      };
    }
  }

  const calibratedMatches = activeZones
    .filter((zone): zone is CalibratedScaleZone => zone.kind === "calibrated")
    .filter((zone) => pointInScaleZoneBox(normalizedCentroid.nx, normalizedCentroid.ny, zone.box, false))
    .sort((a, b) => scaleZoneBoxArea(a.box) - scaleZoneBoxArea(b.box) || a.id.localeCompare(b.id));

  if (calibratedMatches.length === 0) {
    return { status: "sheet-fallback" };
  }

  const smallest = calibratedMatches[0]!;
  const smallestArea = scaleZoneBoxArea(smallest.box);
  const equalAreaMatches = calibratedMatches.filter(
    (zone) => Math.abs(scaleZoneBoxArea(zone.box) - smallestArea) <= 1e-9,
  );
  if (equalAreaMatches.length > 1) {
    const disagrees = equalAreaMatches.some((other) => {
      const rel = Math.abs(other.metresPerUnit - smallest.metresPerUnit) / Math.max(other.metresPerUnit, smallest.metresPerUnit);
      return rel > 0.005;
    });
    if (disagrees) {
      return {
        status: "ambiguity-blocked",
        zones: equalAreaMatches,
        message: `Overlapping calibrated zones (${equalAreaMatches.map((z) => `"${z.label}"`).join(", ")}) disagree at this location. Narrow or remove one zone before measuring.`,
      };
    }
  }

  return { status: "calibrated-zone", zone: smallest };
}

export function createCalibratedScaleZone(input: {
  id: string;
  label: string;
  sheet: number;
  documentId: string;
  sourceSha256: string;
  pageRotationDeg: ScaleZonePageRotationDeg;
  box: ScaleZoneBox;
  metresPerUnit: number;
  evidenceKind: "two-point" | "printed-scale";
  evidence: string;
  knownDistanceM?: number | null;
  points?: [ScaleZonePoint, ScaleZonePoint] | null;
  printedDenominator?: number | null;
  calibrationRevision?: number;
}): CalibratedScaleZone {
  return calibratedScaleZoneSchema.parse({
    id: input.id,
    kind: "calibrated",
    label: input.label,
    sheet: input.sheet,
    documentId: input.documentId,
    sourceSha256: input.sourceSha256,
    pageRotationDeg: input.pageRotationDeg,
    box: input.box,
    metresPerUnit: input.metresPerUnit,
    locked: true,
    evidenceKind: input.evidenceKind,
    evidence: input.evidence,
    knownDistanceM: input.knownDistanceM ?? null,
    points: input.points ?? null,
    printedDenominator: input.printedDenominator ?? null,
    calibrationRevision: input.calibrationRevision ?? 1,
  });
}

export function createNtsScaleZone(input: {
  id: string;
  label: string;
  sheet: number;
  documentId: string;
  sourceSha256: string;
  pageRotationDeg: ScaleZonePageRotationDeg;
  box: ScaleZoneBox;
  reason?: string;
  calibrationRevision?: number;
}): NtsScaleZone {
  return ntsScaleZoneSchema.parse({
    id: input.id,
    kind: "nts",
    label: input.label,
    sheet: input.sheet,
    documentId: input.documentId,
    sourceSha256: input.sourceSha256,
    pageRotationDeg: input.pageRotationDeg,
    box: input.box,
    locked: false,
    reason: input.reason?.trim() || "Not to scale (NTS)",
    calibrationRevision: input.calibrationRevision ?? 1,
  });
}

/** Validate scale zones persisted inside a project's calibrations against the project's document identities. */
export function validateBackedUpScaleZones(
  calibrations: readonly {
    sheet: number;
    pageRotationDeg: ScaleZonePageRotationDeg;
    scaleZones?: readonly ScaleZone[];
  }[],
  documents: readonly { id: string; sha256: string | null; source: string }[],
): void {
  const seenIds = new Set<string>();
  for (const calibration of calibrations) {
    for (const zone of calibration.scaleZones ?? []) {
      const parsed = scaleZoneSchema.parse(zone);
      if (seenIds.has(parsed.id)) {
        throw Error(`Duplicate scale zone ID in backup: ${parsed.id}.`);
      }
      seenIds.add(parsed.id);
      if (parsed.sheet !== calibration.sheet) {
        throw Error(`Scale zone "${parsed.label}" sheet (${parsed.sheet}) does not match its sheet calibration (${calibration.sheet}).`);
      }
      if (parsed.pageRotationDeg !== calibration.pageRotationDeg) {
        throw Error(`Scale zone "${parsed.label}" rotation (${parsed.pageRotationDeg}°) does not match its sheet orientation.`);
      }
      const doc = documents.find((d) => d.id === parsed.documentId);
      if (!doc || doc.source === "sample" || !doc.sha256 || doc.sha256 !== parsed.sourceSha256) {
        throw Error(`Scale zone "${parsed.label}" does not match a verified source drawing in this backup.`);
      }
    }
  }
}
