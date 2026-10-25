/**
 * Which part of Design the person was in, remembered per project on this browser: drawing the building (the architectural workspace) or annotating a source plan.
 * A project with no source plan, or whose open drawing is X-Ray's own export of the design, opens on the architectural workspace; a damaged value is ignored.
 */
export const DESIGN_MODE_KEY = "xray:design-mode:v1:";
export type DesignMode = "architect" | "source";
type StorageLike = Pick<Storage, "getItem" | "setItem">;

const keyFor = (projectId: string) => DESIGN_MODE_KEY + projectId;
export const isDesignMode = (value: unknown): value is DesignMode => value === "architect" || value === "source";

export function readDesignMode(storage: Pick<Storage, "getItem"> | undefined, projectId: string): DesignMode | null {
  try {
    if (!storage || !projectId || projectId.length > 300) return null;
    const value = storage.getItem(keyFor(projectId));
    return isDesignMode(value) ? value : null;
  } catch { return null; }
}

/** False when the choice could not be saved; the person still sees what they chose. */
export function writeDesignMode(storage: StorageLike | undefined, projectId: string, mode: DesignMode): boolean {
  try {
    if (!storage || !projectId || projectId.length > 300 || !isDesignMode(mode)) return false;
    storage.setItem(keyFor(projectId), mode);
    return true;
  } catch { return false; }
}

/** What Design opens on: the remembered part, else the architectural workspace when there is no source plan to annotate, else the source annotations. */
export function initialDesignMode(remembered: DesignMode | null, hasSourcePlan: boolean, sourceIsAuthoredExport: boolean): DesignMode {
  return remembered ?? (!hasSourcePlan || sourceIsAuthoredExport ? "architect" : "source");
}
