import { DESIGNED_SOURCE_NAME } from "./architect/designedScene.ts";
import { modelMeshPrecisionMm, type MeasurementScaleEvidence, type MeshPrecisionInput } from "./modelMeasurement.ts";

/**
 * R-09 on an authored design. A design is built by X-Ray from the person's own drawing in millimetres, so its scale is known by construction;
 * no printed scale or calibration is needed. The scene it makes (designedScene.ts) is in metres, Y up, with every vertex rounded to 0.0001 m.
 * Nothing here says the design is what was built: only that a distance between two points of the displayed design is the design's own distance.
 */
export type DesignedSceneIdentity = { source: { name: string }; units: string; coordinateSystem: string };

/** designedScene.ts rounds every vertex coordinate to 0.0001 m, so each coordinate is within half of that step of the authored value. */
export const DESIGN_VERTEX_ROUNDING_MM = 0.05;

export function isDesignedScene(model: DesignedSceneIdentity): boolean {
  return model.source.name === DESIGNED_SOURCE_NAME && model.units === "m" && model.coordinateSystem.startsWith("Designed project metres");
}

/** The scale evidence for a design, or null for any other model (a reconstruction needs a verified scale) or for units other than metres. */
export function designMeasurementScale(model: DesignedSceneIdentity): MeasurementScaleEvidence | null {
  if (!isDesignedScene(model)) return null;
  return {
    label: "authored design, millimetre plan units",
    source: "authored-design",
    mmPerPt: 0,
    millimetresPerModelUnit: 1000,
    units: "m",
    accuracyEvidence: "The design is built from its own millimetre drawing, so its scale is exact by construction. Each vertex is rounded to 0.1 mm and drawn in Float32; the bound below covers both. It measures the design as drawn in X-Ray, not a survey or the built work.",
  };
}

/** Bound on a two-point distance in the design: the Float32 bound of the mesh plus the 0.05 mm rounding of each coordinate at both endpoints. */
export function designMeasurementAccuracyMm(meshes: readonly MeshPrecisionInput[]): number | null {
  const float = modelMeshPrecisionMm(meshes, 1000);
  if (float === null) return null;
  return float + 2 * DESIGN_VERTEX_ROUNDING_MM * Math.sqrt(3);
}

/**
 * Snap a click to the nearest corner of the face it hit, when that corner is within `thresholdPx` of the click on screen. A corner is exact in the design
 * (a wall end, a slab or roof corner); a point inside a face is only as exact as the pixel. Null leaves the surface point as picked.
 */
export function snapVertexOnScreen(
  vertices: readonly (readonly [number, number, number])[],
  project: (vertex: readonly [number, number, number]) => readonly [number, number],
  clickPx: readonly [number, number],
  thresholdPx: number,
): { vertex: [number, number, number]; pixels: number } | null {
  let best: { vertex: [number, number, number]; pixels: number } | null = null;
  for (const vertex of vertices) {
    const [px, py] = project(vertex);
    const pixels = Math.hypot(px - clickPx[0], py - clickPx[1]);
    if (pixels <= thresholdPx && (!best || pixels < best.pixels)) best = { vertex: [vertex[0], vertex[1], vertex[2]], pixels };
  }
  return best;
}
