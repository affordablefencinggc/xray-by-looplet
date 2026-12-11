import { roofElevationAt } from "./geometry.ts";
import type { ArchitectProject, Point, RoofTruss } from "./model.ts";

/** Gap kept between the top of a truss member and the underside of the roof covering. */
export const TRUSS_ROOF_CLEARANCE_MM = 25;
/** Depth of the drawn bottom chord (90 × 35 pine, 90 mm on edge). */
export const TRUSS_CHORD_DEPTH_MM = 90;

/**
 * Top of a truss bottom chord, in mm above its level: the nominal top (plate + chord depth), but never above the
 * roof covering anywhere along the chord. The chord ends sit on the wall line, where the roof surface is at its
 * lowest, so a chord drawn at its nominal height stuck out through the roof on every roof type.
 */
export function trussChordTopMm(p: ArchitectProject, tr: Pick<RoofTruss, "a" | "b" | "levelId" | "elevationMm">): number {
  let top = tr.elevationMm + TRUSS_CHORD_DEPTH_MM;
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt: Point = [tr.a[0] + (tr.b[0] - tr.a[0]) * t, tr.a[1] + (tr.b[1] - tr.a[1]) * t];
    const roofRel = roofElevationAt(p, tr.levelId, pt, 60);
    if (roofRel !== null) top = Math.min(top, roofRel - TRUSS_ROOF_CLEARANCE_MM);
  }
  return top;
}

/** Top of the apex strut, in mm above its level: the nominal rise capped under the roof covering around the strut. */
export function trussPostTopMm(
  p: ArchitectProject,
  tr: Pick<RoofTruss, "a" | "b" | "levelId">,
  nominalTopMm: number,
  halfWidthMm = 45,
): number {
  const mx = (tr.a[0] + tr.b[0]) / 2, my = (tr.a[1] + tr.b[1]) / 2;
  let top = nominalTopMm;
  for (const [dx, dy] of [[0, 0], [halfWidthMm, halfWidthMm], [-halfWidthMm, halfWidthMm], [halfWidthMm, -halfWidthMm], [-halfWidthMm, -halfWidthMm]]) {
    const roofRel = roofElevationAt(p, tr.levelId, [mx + dx, my + dy], 0);
    if (roofRel !== null) top = Math.min(top, roofRel - TRUSS_ROOF_CLEARANCE_MM);
  }
  return top;
}
