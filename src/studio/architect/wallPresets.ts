import { uuid, wallThickness, type ArchitectProject, type Layer } from "./model.ts";

export interface WallTypePreset {
  id: string;
  label: string;
  thicknessMm: number;
  summary: string;
  buildLayers: () => Layer[];
}

const makeLayer = (
  name: string,
  thickness: number,
  kind: Layer["kind"],
  hatch: Layer["hatch"],
): Layer => ({
  id: uuid(),
  name,
  thickness,
  kind,
  hatch,
  densityKgM3: null,
  rateM2: null,
  supplierReference: "",
  rateRevision: "",
  wastePercent: 0,
});

export const WALL_TYPE_PRESETS: readonly WallTypePreset[] = [
  {
    id: "timber-stud-90",
    label: "90 mm timber stud",
    thicknessMm: 90,
    summary: "90 mm single timber stud frame (internal / light frame)",
    buildLayers: () => [makeLayer("90 mm timber stud", 90, "solid", "timber")],
  },
  {
    id: "timber-stud-70",
    label: "70 mm timber stud",
    thicknessMm: 70,
    summary: "70 mm non-loadbearing timber stud partition",
    buildLayers: () => [makeLayer("70 mm timber stud", 70, "solid", "timber")],
  },
  {
    id: "single-brick-110",
    label: "110 mm single brick",
    thicknessMm: 110,
    summary: "110 mm single-skin clay brickwork",
    buildLayers: () => [makeLayer("Brickwork", 110, "solid", "brick")],
  },
  {
    id: "blockwork-140",
    label: "140 mm concrete block",
    thicknessMm: 140,
    summary: "140 mm core-filled masonry blockwork",
    buildLayers: () => [makeLayer("Concrete blockwork", 140, "solid", "concrete")],
  },
  {
    id: "concrete-200",
    label: "200 mm concrete wall",
    thicknessMm: 200,
    summary: "200 mm reinforced precast / in-situ concrete",
    buildLayers: () => [makeLayer("Concrete", 200, "solid", "concrete")],
  },
  {
    id: "double-brick-230",
    label: "230 mm double brick",
    thicknessMm: 230,
    summary: "110 mm brick + 10 mm cavity + 110 mm brick",
    buildLayers: () => [
      makeLayer("Outer brickwork", 110, "solid", "brick"),
      makeLayer("Cavity", 10, "void", "none"),
      makeLayer("Inner brickwork", 110, "solid", "brick"),
    ],
  },
  {
    id: "curtain-wall-150",
    label: "150 mm curtain wall (glazing)",
    thicknessMm: 150,
    summary: "24 mm double-glazed curtain wall + 126 mm aluminium mullion frame",
    buildLayers: () => [
      makeLayer("Curtain wall glazing", 24, "solid", "glass"),
      makeLayer("Aluminium mullion frame", 126, "assembly", "none"),
    ],
  },
  {
    id: "brick-veneer-260",
    label: "260 mm brick veneer",
    thicknessMm: 260,
    summary: "110 mm brick + 50 mm cavity + 90 mm stud + 10 mm plasterboard",
    buildLayers: () => [
      makeLayer("Brickwork", 110, "solid", "brick"),
      makeLayer("Cavity", 50, "void", "none"),
      makeLayer("Stud frame", 90, "assembly", "timber"),
      makeLayer("Plasterboard", 10, "solid", "none"),
    ],
  },
];

export const DEFAULT_WALL_PRESET_ID = "brick-veneer-260";

export function wallPresetStorageKey(projectId: string): string {
  return "xray:architect:wallPreset:v2:" + encodeURIComponent(projectId);
}

export function isValidWallPresetId(id: string | null | undefined): id is string {
  return Boolean(id && WALL_TYPE_PRESETS.some((p) => p.id === id));
}

export function wallPresetLabel(presetId: string): string {
  return WALL_TYPE_PRESETS.find((p) => p.id === presetId)?.label ?? WALL_TYPE_PRESETS[WALL_TYPE_PRESETS.length - 1]!.label;
}

export function loadProjectWallPresetId(
  storage: Pick<Storage, "getItem"> | null | undefined,
  projectId: string,
  project?: ArchitectProject | null,
): string {
  const projectUniformPreset = (() => {
    const walls = project?.walls ?? [];
    if (!walls.length) return null;
    const detected = walls.map((w) => detectWallPresetId(w.layers));
    const first = detected[0]!;
    if (isValidWallPresetId(first) && detected.every((id) => id === first)) return first;
    const last = detected[detected.length - 1]!;
    return isValidWallPresetId(last) ? last : null;
  })();

  try {
    const saved = storage?.getItem(wallPresetStorageKey(projectId));
    if (isValidWallPresetId(saved)) {
      // If storage only holds the global default (260 mm brick veneer) while every existing wall
      // in this design uses another known wall type (e.g. 90 mm timber stud), follow the design.
      if (saved === DEFAULT_WALL_PRESET_ID && projectUniformPreset && projectUniformPreset !== DEFAULT_WALL_PRESET_ID) {
        return projectUniformPreset;
      }
      return saved;
    }
  } catch {
    /* Storage unavailable; inspect project walls or use default. */
  }
  if (projectUniformPreset) return projectUniformPreset;
  return DEFAULT_WALL_PRESET_ID;
}

export function saveProjectWallPresetId(
  storage: Pick<Storage, "setItem"> | null | undefined,
  projectId: string,
  presetId: string,
): void {
  if (!isValidWallPresetId(presetId)) return;
  try {
    storage?.setItem(wallPresetStorageKey(projectId), presetId);
  } catch {
    /* Storage unavailable. */
  }
}

/** Detect a known wall preset whenever a wall is added or its layers change in the inspector. */
export function resolveUpdatedWallPresetId(
  previous: ArchitectProject,
  next: ArchitectProject,
): string | null {
  const previousById = new Map(previous.walls.map((w) => [w.id, w]));
  for (let i = next.walls.length - 1; i >= 0; i--) {
    const wall = next.walls[i]!;
    const prev = previousById.get(wall.id);
    if (!prev || JSON.stringify(prev.layers) !== JSON.stringify(wall.layers)) {
      const detected = detectWallPresetId(wall.layers);
      if (isValidWallPresetId(detected)) return detected;
    }
  }
  return null;
}

export function layersForWallPreset(presetId: string): Layer[] {
  const preset = WALL_TYPE_PRESETS.find((p) => p.id === presetId) ?? WALL_TYPE_PRESETS[WALL_TYPE_PRESETS.length - 1]!;
  return preset.buildLayers();
}

export function detectWallPresetId(layers: readonly Layer[]): string {
  const total = layers.reduce((sum, l) => sum + l.thickness, 0);
  if (layers.some((l) => l.hatch === "glass" || /curtain\s*wall|glazing/i.test(l.name))) return "curtain-wall-150";
  if (Math.abs(total - 260) < 0.5 && (layers.length === 4 || layers[0]?.hatch === "brick")) return "brick-veneer-260";
  if (Math.abs(total - 230) < 0.5) return "double-brick-230";
  if (Math.abs(total - 90) < 0.5) return "timber-stud-90";
  if (Math.abs(total - 70) < 0.5) return "timber-stud-70";
  if (Math.abs(total - 110) < 0.5) return "single-brick-110";
  if (Math.abs(total - 140) < 0.5) return "blockwork-140";
  if (Math.abs(total - 200) < 0.5) return "concrete-200";
  return "custom";
}

/** Build a draft project with the chosen wall-type preset applied to every selected wall. */
export function applyWallPresetToSelection(
  project: ArchitectProject,
  wallIds: readonly string[],
  presetId: string,
): ArchitectProject {
  const wanted = new Set(wallIds);
  const next = structuredClone(project);
  for (const w of next.walls) {
    if (wanted.has(w.id)) {
      w.layers = layersForWallPreset(presetId);
    }
  }
  return next;
}

export function wallPresetSummaryForSelection(
  project: ArchitectProject,
  wallIds: readonly string[],
): { presetId: string; mixed: boolean; thicknessLabel: string } {
  const wanted = new Set(wallIds);
  const walls = project.walls.filter((w) => wanted.has(w.id));
  if (!walls.length) return { presetId: "custom", mixed: false, thicknessLabel: "" };
  const detected = walls.map((w) => detectWallPresetId(w.layers));
  const first = detected[0]!;
  const mixed = detected.some((id) => id !== first);
  const thicknesses = [...new Set(walls.map((w) => Math.round(wallThickness(w) * 10) / 10))];
  return {
    presetId: mixed ? "mixed" : first,
    mixed,
    thicknessLabel: thicknesses.length === 1 ? `${thicknesses[0]} mm` : `${Math.min(...thicknesses)}–${Math.max(...thicknesses)} mm`,
  };
}
