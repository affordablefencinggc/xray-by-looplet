import type * as THREE from "three";
import { createWalkCollisionWorld } from "../walkCollision.ts";
import type { ArchitectProject } from "./model";

type Level = ArchitectProject["levels"][number];

/**
 * The floors a walk can start on. The 3D scene holds the floors of the level on screen (or every level when "All levels in 3D" is on), and a start on a
 * floor that is not in the scene has nothing to stand on, so the picker offers only the floors that are in it and says how to bring in the others.
 */
export function walkableLevels(project: Pick<ArchitectProject, "levels">, scene: string): { levels: Level[]; hidden: Level[] } {
  const inScene = scene === "all" ? project.levels : project.levels.filter((level) => level.id === scene);
  const levels = inScene.length ? inScene : project.levels;
  return { levels, hidden: project.levels.filter((level) => !levels.includes(level)) };
}

export function hiddenFloorsNote(hidden: Level[]): string | null {
  if (!hidden.length) return null;
  return `${hidden.map((level) => level.name).join(", ")} ${hidden.length === 1 ? "is" : "are"} not in the 3D view. Turn on All levels in 3D to walk ${hidden.length === 1 ? "it" : "them"}.`;
}

/** The roof meshes of the Design 3D scene carry this mark, so a refused walk start can be tested again without them. */
export const ROOF_KIND = "roof";
export const isRoofMesh = (object: THREE.Object3D) => object.userData.kind === ROOF_KIND;

/**
 * True when a walk start is refused only because of the roof: the landing is not clear with the roof in the scene and is clear with the roof taken out.
 * (A start that is refused for another reason, such as no floor under it or a wall on it, stays a plain refusal.)
 */
export function roofBlocksWalkStart({ solids, supports, feet }: { solids: readonly THREE.Mesh[]; supports: readonly THREE.Mesh[]; feet: THREE.Vector3 }): boolean {
  const withRoof = createWalkCollisionWorld({ solids: () => solids, supports: () => supports });
  if (withRoof.validStart(feet.clone())) return false;
  const withoutRoof = createWalkCollisionWorld({ solids: () => solids.filter((mesh) => !isRoofMesh(mesh)), supports: () => supports });
  return withoutRoof.validStart(feet.clone());
}

export const ROOF_BLOCKS_START_MESSAGE = "The roof is in the way of this walking start. Hide the roof to start on this level, or choose another start.";
