export interface ClashBoxElement {
  readonly id: string;
  readonly label: string;
  readonly category: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Optional host id (e.g. an opening hosted inside a wall) — never clashes with its own host. */
  readonly hostId?: string;
  /** Optional connected element ids (e.g. walls meeting at a shared corner) — excluded from hard/clearance clash. */
  readonly connectedIds?: readonly string[];
}

export type ClashKind = "hard" | "clearance";

export interface ClashFinding {
  readonly pairKey: string;
  readonly kind: ClashKind;
  readonly elementAId: string;
  readonly elementALabel: string;
  readonly elementBId: string;
  readonly elementBLabel: string;
  /** Positive overlap penetration depth (mm) for hard clashes; 0 for clearance clashes. */
  readonly penetrationMm: number;
  /** Minimum 3D separation distance (mm) between boxes; 0 for hard clashes. */
  readonly clearanceGapMm: number;
  /** Required minimum clearance (mm) used for the check. */
  readonly requiredClearanceMm: number;
}

export interface ClashCheckOptions {
  /** Penetration threshold (mm) above which an overlap counts as a hard clash. Default 1 mm. */
  readonly hardToleranceMm?: number;
  /** Minimum required separation (mm) below which non-overlapping elements raise a clearance clash. Default 0 (disabled). */
  readonly clearanceMm?: number;
}

export interface ClashCheckReport {
  readonly checkedElements: number;
  readonly hardCount: number;
  readonly clearanceCount: number;
  readonly findings: readonly ClashFinding[];
}

function axisGap(minA: number, maxA: number, minB: number, maxB: number): number {
  if (maxA < minB) return minB - maxA;
  if (maxB < minA) return minA - maxB;
  return -(Math.min(maxA, maxB) - Math.max(minA, minB));
}

function roundMm(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function isExcludedPair(a: ClashBoxElement, b: ClashBoxElement): boolean {
  if (a.id === b.id) return true;
  if (a.hostId && a.hostId === b.id) return true;
  if (b.hostId && b.hostId === a.id) return true;
  if (a.connectedIds?.includes(b.id) || b.connectedIds?.includes(a.id)) return true;
  return false;
}

/**
 * Deterministic 3D AABB hard-clash and clearance checker (millimetres).
 * Every unordered pair (A, B) is evaluated at most once and deduplicated by canonical pairKey.
 */
export function detectClashes(
  elements: readonly ClashBoxElement[],
  options: ClashCheckOptions = {},
): ClashCheckReport {
  const hardToleranceMm = options.hardToleranceMm ?? 1;
  const clearanceMm = options.clearanceMm ?? 0;
  if (!Number.isFinite(hardToleranceMm) || hardToleranceMm < 0) {
    throw new Error("hardToleranceMm must be a non-negative finite number.");
  }
  if (!Number.isFinite(clearanceMm) || clearanceMm < 0) {
    throw new Error("clearanceMm must be a non-negative finite number.");
  }

  const seenPairs = new Set<string>();
  const findings: ClashFinding[] = [];

  for (let i = 0; i < elements.length; i++) {
    for (let j = i + 1; j < elements.length; j++) {
      const rawA = elements[i];
      const rawB = elements[j];
      if (isExcludedPair(rawA, rawB)) continue;
      const [a, b] = rawA.id < rawB.id ? [rawA, rawB] : [rawB, rawA];
      const pairKey = `${a.id}::${b.id}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const gx = axisGap(a.minX, a.maxX, b.minX, b.maxX);
      const gy = axisGap(a.minY, a.maxY, b.minY, b.maxY);
      const gz = axisGap(a.minZ, a.maxZ, b.minZ, b.maxZ);

      // Overlap on all 3 axes -> negative gaps on all 3 axes
      if (gx < 0 && gy < 0 && gz < 0) {
        const penetration = Math.min(-gx, -gy, -gz);
        if (penetration > hardToleranceMm) {
          findings.push({
            pairKey,
            kind: "hard",
            elementAId: a.id,
            elementALabel: a.label,
            elementBId: b.id,
            elementBLabel: b.label,
            penetrationMm: roundMm(penetration),
            clearanceGapMm: 0,
            requiredClearanceMm: clearanceMm,
          });
        }
        continue;
      }

      if (clearanceMm > 0) {
        const dx = Math.max(0, gx);
        const dy = Math.max(0, gy);
        const dz = Math.max(0, gz);
        const dist = Math.hypot(dx, dy, dz);
        if (dist < clearanceMm) {
          findings.push({
            pairKey,
            kind: "clearance",
            elementAId: a.id,
            elementALabel: a.label,
            elementBId: b.id,
            elementBLabel: b.label,
            penetrationMm: 0,
            clearanceGapMm: roundMm(dist),
            requiredClearanceMm: clearanceMm,
          });
        }
      }
    }
  }

  findings.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "hard" ? -1 : 1;
    if (a.kind === "hard" && b.penetrationMm !== a.penetrationMm) return b.penetrationMm - a.penetrationMm;
    if (a.kind === "clearance" && a.clearanceGapMm !== b.clearanceGapMm) return a.clearanceGapMm - b.clearanceGapMm;
    return a.pairKey.localeCompare(b.pairKey);
  });

  return {
    checkedElements: elements.length,
    hardCount: findings.filter((f) => f.kind === "hard").length,
    clearanceCount: findings.filter((f) => f.kind === "clearance").length,
    findings,
  };
}
