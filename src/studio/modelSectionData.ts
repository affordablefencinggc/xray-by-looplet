export type SectionVector = readonly [number, number, number];
export type ModelBounds = Readonly<{ min: SectionVector; max: SectionVector }>;
export type ModelSectionPlane = Readonly<{ normal: SectionVector; constant: number }>;
export type ModelSection = Readonly<{
  box: Readonly<{ enabled: boolean; min: SectionVector; max: SectionVector }>;
  plane: Readonly<{ enabled: boolean; axis: "x" | "y" | "z"; offset: number; keep: "positive" | "negative" }>;
}>;
export type SectionCapSurface = Readonly<{ planeIndex: number; positions: number[]; indices: number[] }>;
export type SectionStorage = Pick<Storage, "getItem" | "setItem">;
export const MODEL_SECTION_STORAGE_KEY = "xray.model-section/v1:";

const finiteVector = (value: unknown): value is SectionVector =>
  Array.isArray(value) && value.length === 3 && value.every((coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate) && Math.abs(coordinate) <= 1e12);

function assertBounds(value: unknown): asserts value is ModelBounds {
  if (!value || typeof value !== "object") throw Error("Invalid model section bounds");
  const bounds = value as ModelBounds;
  if (!finiteVector(bounds.min) || !finiteVector(bounds.max) || bounds.min.some((minimum, axis) => minimum >= bounds.max[axis]!)) throw Error("Invalid model section bounds");
}

export function createModelSection(bounds: ModelBounds): ModelSection {
  assertBounds(bounds);
  return Object.freeze({
    box: Object.freeze({ enabled: false, min: Object.freeze([...bounds.min]) as unknown as SectionVector, max: Object.freeze([...bounds.max]) as unknown as SectionVector }),
    plane: Object.freeze({ enabled: false, axis: "y" as const, offset: (bounds.min[1] + bounds.max[1]) / 2, keep: "positive" as const }),
  });
}

/** Replace the v3/v4 migration placeholder with this viewer's actual model bounds. */
export function sectionForModelBounds(value: ModelSection, bounds: ModelBounds): ModelSection {
  const section = normaliseModelSection(value);
  const placeholder = !section.box.enabled && !section.plane.enabled &&
    section.box.min.every((coordinate) => coordinate === 0) && section.box.max.every((coordinate) => coordinate === 1);
  return placeholder ? createModelSection(bounds) : section;
}

export function normaliseModelSection(value: unknown): ModelSection {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid model section");
  const raw = value as { box?: { enabled?: unknown; min?: unknown; max?: unknown }; plane?: { enabled?: unknown; axis?: unknown; offset?: unknown; keep?: unknown } };
  const box = raw.box, plane = raw.plane;
  if (!box || typeof box.enabled !== "boolean") throw Error("Invalid model section bounds");
  const minimums = box.min, maximums = box.max;
  if (!finiteVector(minimums) || !finiteVector(maximums) || minimums.some((minimum, axis) => minimum >= maximums[axis]!)) throw Error("Invalid model section bounds");
  if (!plane || typeof plane.enabled !== "boolean" || !["x", "y", "z"].includes(String(plane.axis)) || typeof plane.offset !== "number" || !Number.isFinite(plane.offset) || Math.abs(plane.offset) > 1e12 || !["positive", "negative"].includes(String(plane.keep))) throw Error("Invalid model section plane");
  return Object.freeze({
    box: Object.freeze({ enabled: box.enabled, min: Object.freeze([...minimums]) as unknown as SectionVector, max: Object.freeze([...maximums]) as unknown as SectionVector }),
    plane: Object.freeze({ enabled: plane.enabled, axis: plane.axis as "x" | "y" | "z", offset: plane.offset, keep: plane.keep as "positive" | "negative" }),
  });
}

/** Three.js clipping keeps the positive side of each plane. Box faces therefore point into the box. */
export function modelSectionPlanes(section: ModelSection): ModelSectionPlane[] {
  const planes: ModelSectionPlane[] = [];
  if (section.box.enabled) for (let axis = 0; axis < 3; axis++) {
    const minimumNormal = [0, 0, 0], maximumNormal = [0, 0, 0];
    minimumNormal[axis] = 1; maximumNormal[axis] = -1;
    const minimumConstant = -section.box.min[axis]!;
    planes.push({ normal: minimumNormal as unknown as SectionVector, constant: minimumConstant === 0 ? 0 : minimumConstant });
    planes.push({ normal: maximumNormal as unknown as SectionVector, constant: section.box.max[axis]! });
  }
  if (section.plane.enabled) {
    const normal = [0, 0, 0];
    normal["xyz".indexOf(section.plane.axis)] = section.plane.keep === "positive" ? 1 : -1;
    const constant = section.plane.keep === "positive" ? -section.plane.offset : section.plane.offset;
    planes.push({ normal: normal as unknown as SectionVector, constant: constant === 0 ? 0 : constant });
  }
  return planes;
}

const sectionKey = (projectId: string, revision: number) => MODEL_SECTION_STORAGE_KEY + `${encodeURIComponent(projectId)}:${revision}`;
/** Architect3D sections are isolated by authored project revision. A changed model receives an uncut box until the person sets it again. */
export function readStoredModelSection(storage: Pick<Storage, "getItem"> | null, projectId: string, revision: number, bounds: ModelBounds): ModelSection {
  const fallback = createModelSection(bounds);
  if (!storage || !projectId || projectId.length > 300 || !Number.isSafeInteger(revision) || revision < 0) return fallback;
  try {
    const raw = storage.getItem(sectionKey(projectId, revision));
    if (!raw || raw.length > 8000) return fallback;
    const value = JSON.parse(raw) as { schema?: unknown; projectId?: unknown; revision?: unknown; section?: unknown };
    if (value.schema !== "xray.model-section/v1" || value.projectId !== projectId || value.revision !== revision) return fallback;
    return normaliseModelSection(value.section);
  } catch { return fallback; }
}
export function writeStoredModelSection(storage: SectionStorage | null, projectId: string, revision: number, section: ModelSection): boolean {
  try {
    if (!storage || !projectId || projectId.length > 300 || !Number.isSafeInteger(revision) || revision < 0) return false;
    const value = JSON.stringify({ schema: "xray.model-section/v1", projectId, revision, section: normaliseModelSection(section) });
    if (value.length > 8000) return false;
    storage.setItem(sectionKey(projectId, revision), value);
    return true;
  } catch { return false; }
}
