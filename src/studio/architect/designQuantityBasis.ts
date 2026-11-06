import { roofSurface } from "./geometry.ts";
import { area, type ArchitectProject } from "./model.ts";

/**
 * T-05: what the area of one Design quantities row rests on, in the words the exported file prints beside it. A roof covering's
 * quantity is its sloped surface (every face measured on the slope from the authored pitch of its edge); the plan area of the same
 * faces is smaller, is stated, and is said not to be the quantity. A wall's quantity is its vertical face, net of openings. A slab
 * has no slope in the model, so its plan area is also its surface. A roof trim's area is the face area of its authored profile.
 * The same sloped-versus-plan vocabulary as the area basis of the measured takeoff ("this is the quantity").
 */
export type DesignRowAreaBasis = { text: string; planAreaM2: number | null };

const degrees = (value: number) => String(Number(value.toFixed(2)));

export function designRowAreaBasis(p: ArchitectProject, row: { wallId: string; layerId: string }): DesignRowAreaBasis {
  if (row.layerId === "roof") {
    const roof = p.roofs.find((candidate) => candidate.id === row.wallId);
    if (!roof) return { text: "basis not established", planAreaM2: null };
    const surface = roofSurface(roof);
    const pitch = surface.minPitchDeg === null || surface.maxPitchDeg === null
      ? "an unspecified pitch"
      : surface.minPitchDeg === surface.maxPitchDeg ? `${degrees(surface.minPitchDeg)} deg pitch` : `${degrees(surface.minPitchDeg)} to ${degrees(surface.maxPitchDeg)} deg pitch`;
    const flat = Math.abs(surface.slopedAreaM2 - surface.projectedAreaM2) < 1e-9;
    return {
      text: flat
        ? `roof surface at ${pitch}, flat, so equal to the plan area (this is the quantity)`
        : `sloped roof surface at ${pitch} (this is the quantity; the plan area is smaller and is not the quantity)`,
      planAreaM2: surface.projectedAreaM2,
    };
  }
  if (row.layerId === "fascia" || row.layerId === "gutter") {
    return p.roofs.some((candidate) => candidate.id === row.wallId)
      ? { text: "trim face area from the authored profile (not the roof surface)", planAreaM2: null }
      : { text: "basis not established", planAreaM2: null };
  }
  if (row.layerId === "slab") {
    const slab = p.slabs.find((candidate) => candidate.id === row.wallId);
    if (!slab) return { text: "basis not established", planAreaM2: null };
    return { text: "plan area of a flat slab (the slab has no slope, so this is also its surface)", planAreaM2: area(slab.points) / 1e6 };
  }
  return p.walls.some((candidate) => candidate.id === row.wallId)
    ? { text: "wall face, net of openings (a vertical surface)", planAreaM2: null }
    : { text: "basis not established", planAreaM2: null };
}
