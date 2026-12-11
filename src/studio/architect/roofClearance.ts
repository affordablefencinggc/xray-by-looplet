import { roofElevationAt } from "./geometry.ts";
import { wallThickness, type ArchitectProject, type Point, type RoofTruss } from "./model.ts";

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

/**
 * How far (mm) the roof covering is drawn above the top of the wall plate, in the 3D viewers only. The roof surface
 * is authored through the wall line, so at the outer face of a thick wall it is already lower than the wall top by
 * tan(pitch) × half the wall thickness; without this lift the top of every wall poked through the sloping roof as a thin
 * rail along the eaves, on every pitched roof.
 */
export function roofCoveringLiftMm(p: ArchitectProject, roof: ArchitectProject["roofs"][number]): number {
  const tanMax = Math.max(0, ...roof.edges.filter((e) => !e.gable && e.pitch > 0).map((e) => Math.tan((e.pitch * Math.PI) / 180)));
  if (tanMax === 0) return 0;
  const maxThickness = Math.max(0, ...p.walls.filter((w) => w.levelId === roof.levelId).map((w) => wallThickness(w)));
  return Math.min(150, Math.round(tanMax * (maxThickness / 2) + 10));
}