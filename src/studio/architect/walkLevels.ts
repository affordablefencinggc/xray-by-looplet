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
