import { distance, type ArchitectProject, type Opening, type Skylight } from "./model.ts";

export type DoorOpeningType =
  | "hinged"
  | "double"
  | "sliding"
  | "stacker"
  | "cavity-slider"
  | "bifold"
  | "garage-sectional"
  | "cased-opening";

export type WindowOpeningType =
  | "sliding-window"
  | "awning"
  | "casement"
  | "fixed"
  | "louvre"
  | "bifold-window";

export type OpeningType = DoorOpeningType | WindowOpeningType;

export type SkylightKind = "skylight-pitched" | "skylight-flat" | "roof-window" | "sunroof-louvre";

export interface OpeningPreset {
  type: OpeningType;
  kind: "door" | "window";
  label: string;
  defaultWidth: number;
  defaultHeight: number;
  defaultSill: number;
  defaultPanels: number;
  glazed: boolean;
  hasSwing: boolean;
}

export const DOOR_TYPE_PRESETS: readonly OpeningPreset[] = [
  { type: "hinged", kind: "door", label: "Hinged single door", defaultWidth: 870, defaultHeight: 2100, defaultSill: 0, defaultPanels: 1, glazed: false, hasSwing: true },
  { type: "double", kind: "door", label: "Double hinged / French door", defaultWidth: 1640, defaultHeight: 2100, defaultSill: 0, defaultPanels: 2, glazed: true, hasSwing: true },
  { type: "sliding", kind: "door", label: "Sliding glass door", defaultWidth: 2400, defaultHeight: 2100, defaultSill: 0, defaultPanels: 2, glazed: true, hasSwing: false },
  { type: "stacker", kind: "door", label: "Multi-panel stacker slider", defaultWidth: 5300, defaultHeight: 2100, defaultSill: 0, defaultPanels: 4, glazed: true, hasSwing: false },
  { type: "cavity-slider", kind: "door", label: "Cavity / pocket slider", defaultWidth: 820, defaultHeight: 2100, defaultSill: 0, defaultPanels: 1, glazed: false, hasSwing: false },
  { type: "bifold", kind: "door", label: "Bi-fold glass door", defaultWidth: 3600, defaultHeight: 2100, defaultSill: 0, defaultPanels: 4, glazed: true, hasSwing: false },
  { type: "garage-sectional", kind: "door", label: "Garage sectional / roller door", defaultWidth: 4800, defaultHeight: 2150, defaultSill: 0, defaultPanels: 4, glazed: false, hasSwing: false },
  { type: "cased-opening", kind: "door", label: "Cased opening / archway (no leaf)", defaultWidth: 1200, defaultHeight: 2100, defaultSill: 0, defaultPanels: 0, glazed: false, hasSwing: false },
];

export const WINDOW_TYPE_PRESETS: readonly OpeningPreset[] = [
  { type: "sliding-window", kind: "window", label: "Sliding window", defaultWidth: 1800, defaultHeight: 1200, defaultSill: 900, defaultPanels: 2, glazed: true, hasSwing: false },
  { type: "awning", kind: "window", label: "Awning window", defaultWidth: 1200, defaultHeight: 1200, defaultSill: 900, defaultPanels: 1, glazed: true, hasSwing: false },
  { type: "casement", kind: "window", label: "Casement window", defaultWidth: 1200, defaultHeight: 1400, defaultSill: 900, defaultPanels: 2, glazed: true, hasSwing: false },
  { type: "fixed", kind: "window", label: "Fixed picture window", defaultWidth: 2400, defaultHeight: 1800, defaultSill: 600, defaultPanels: 1, glazed: true, hasSwing: false },
  { type: "louvre", kind: "window", label: "Louvre window", defaultWidth: 900, defaultHeight: 1400, defaultSill: 900, defaultPanels: 1, glazed: true, hasSwing: false },
  { type: "bifold-window", kind: "window", label: "Bi-fold servery window", defaultWidth: 2400, defaultHeight: 1200, defaultSill: 900, defaultPanels: 4, glazed: true, hasSwing: false },
];

export const SKYLIGHT_PRESETS: readonly {
  kind: SkylightKind;
  label: string;
  defaultWidth: number;
  defaultLength: number;
  operable: boolean;
}[] = [
  { kind: "skylight-pitched", label: "Pitched roof skylight", defaultWidth: 980, defaultLength: 1180, operable: false },
  { kind: "skylight-flat", label: "Flat roof skylight / lantern", defaultWidth: 1200, defaultLength: 1200, operable: false },
  { kind: "roof-window", label: "Operable roof window (Velux)", defaultWidth: 780, defaultLength: 1400, operable: true },
  { kind: "sunroof-louvre", label: "Operable louvred sunroof / pergola", defaultWidth: 3600, defaultLength: 4200, operable: true },
];

export function effectiveOpeningType(o: Opening): OpeningType {
  if (o.openingType) return o.openingType;
  if (o.kind === "window") return "sliding-window";
  return "hinged";
}

export function effectivePanelCount(o: Opening): number {
  if (o.panelCount !== undefined) return o.panelCount;
  const t = effectiveOpeningType(o);
  if (t === "cased-opening") return 0;
  if (t === "sliding" || t === "stacker") return o.width >= 3600 ? 4 : o.width >= 2600 ? 3 : 2;
  if (t === "bifold" || t === "bifold-window") return Math.max(2, Math.round(o.width / 800));
  if (t === "double" || t === "sliding-window" || t === "casement") return 2;
  return 1;
}

export function isOpeningGlazed(o: Opening): boolean {
  if (o.glazed !== undefined) return o.glazed;
  if (o.kind === "window") return true;
  if (o.kind === "void") return false;
  const t = effectiveOpeningType(o);
  return t === "sliding" || t === "stacker" || t === "bifold" || t === "double";
}

export function openingHasSwing(o: Opening): boolean {
  if (o.kind !== "door") return false;
  const t = effectiveOpeningType(o);
  return t === "hinged" || t === "double";
}

export function openingTypeLabel(o: Opening): string {
  if (o.kind === "void") return "Aperture / void";
  const t = effectiveOpeningType(o);
  const preset = [...DOOR_TYPE_PRESETS, ...WINDOW_TYPE_PRESETS].find((p) => p.type === t);
  return preset?.label ?? o.kind;
}

export function skylightKindLabel(kind: SkylightKind): string {
  return SKYLIGHT_PRESETS.find((p) => p.kind === kind)?.label ?? kind;
}

/** CR-07: Never show "left / in" on windows, sliders, stackers, cavity sliders, bifolds, garage doors, or cased openings. */
export function openingOperationLabel(o: Opening): string {
  if (o.kind === "void") return "—";
  const t = effectiveOpeningType(o);
  const panels = effectivePanelCount(o);
  if (o.kind === "door") {
    if (t === "hinged") return `${o.hinge} / ${o.swing}`;
    if (t === "double") return `Double / ${o.swing}`;
    if (t === "sliding" || t === "stacker") return `Sliding (${panels}-panel)`;
    if (t === "cavity-slider") return "Cavity slider";
    if (t === "bifold") return `Bi-fold (${panels}-panel)`;
    if (t === "garage-sectional") return "Overhead sectional";
    if (t === "cased-opening") return "Cased opening (—)";
  }
  if (t === "sliding-window") return "Sliding";
  if (t === "awning") return "Awning";
  if (t === "casement") return "Casement";
  if (t === "fixed") return "Fixed";
  if (t === "louvre") return "Louvre";
  if (t === "bifold-window") return `Bi-fold (${panels}-panel)`;
  return "—";
}

export function effectiveTypeMark(o: Opening): string {
  return (o.typeMark?.trim() || o.tag.trim()).toUpperCase();
}

export interface OpeningInstanceRow {
  id: string;
  typeMark: string;
  instanceMark: string;
  kind: "door" | "window" | "skylight";
  typeLabel: string;
  levelName: string;
  hostName: string;
  distFromWallEndMm: number | null;
  width: number;
  height: number;
  sill: number;
  head: number;
  operation: string;
  glazed: boolean;
}

export interface GroupedOpeningScheduleRow {
  typeMark: string;
  count: number;
  summaryLabel: string;
  kind: "door" | "window" | "skylight";
  typeLabel: string;
  width: number;
  height: number;
  sill: number;
  operation: string;
  instanceMarks: string[];
}

/** CR-08: Builds both per-instance rows (with unique instance marks + distance from wall end) and grouped-by-type summary ("D04 × 3"). */
export function buildOpeningSchedule(p: ArchitectProject): {
  instances: OpeningInstanceRow[];
  grouped: GroupedOpeningScheduleRow[];
} {
  const seenCount = new Map<string, number>();
  const instances: OpeningInstanceRow[] = [];

  for (const o of p.openings) {
    if (o.kind === "void") continue;
    const w = p.walls.find((wall) => wall.id === o.wallId);
    const levelName = (w && p.levels.find((l) => l.id === w.levelId)?.name) ?? "";
    const mark = effectiveTypeMark(o);
    const count = (seenCount.get(mark) ?? 0) + 1;
    seenCount.set(mark, count);
    const totalOfMark = p.openings.filter((x) => x.kind !== "void" && effectiveTypeMark(x) === mark).length;
    const instanceMark = o.instanceMark?.trim() || (totalOfMark > 1 ? `${mark}-${count}` : mark);
    const wallLen = w ? distance(w.a, w.b) : null;
    const distFromWallEndMm =
      wallLen !== null ? Math.round(Math.max(0, o.offset - o.width / 2) * 10) / 10 : null;

    instances.push({
      id: o.id,
      typeMark: mark,
      instanceMark,
      kind: o.kind,
      typeLabel: openingTypeLabel(o),
      levelName,
      hostName: w?.name ?? "",
      distFromWallEndMm,
      width: o.width,
      height: o.height,
      sill: o.sill,
      head: o.sill + o.height,
      operation: openingOperationLabel(o),
      glazed: isOpeningGlazed(o),
    });
  }

  for (const sk of (p.skylights ?? []) as Skylight[]) {
    const roof = p.roofs.find((r) => r.id === sk.roofId);
    const levelName = p.levels.find((l) => l.id === sk.levelId)?.name ?? "";
    const mark = (sk.typeMark?.trim() || sk.tag.trim()).toUpperCase();
    const count = (seenCount.get(mark) ?? 0) + 1;
    seenCount.set(mark, count);
    const totalOfMark = (p.skylights ?? []).filter(
      (x) => (x.typeMark?.trim() || x.tag.trim()).toUpperCase() === mark,
    ).length;
    const instanceMark = totalOfMark > 1 ? `${mark}-${count}` : mark;
    instances.push({
      id: sk.id,
      typeMark: mark,
      instanceMark,
      kind: "skylight",
      typeLabel: skylightKindLabel(sk.kind),
      levelName,
      hostName: roof?.name ?? "Roof",
      distFromWallEndMm: null,
      width: sk.width,
      height: sk.length,
      sill: 0,
      head: 0,
      operation: sk.kind === "sunroof-louvre" ? "Operable louvred sunroof" : sk.operable ? "Operable roof window" : "Fixed skylight",
      glazed: sk.kind !== "sunroof-louvre",
    });
  }

  const groupMap = new Map<string, GroupedOpeningScheduleRow>();
  for (const row of instances) {
    const existing = groupMap.get(row.typeMark);
    if (existing) {
      existing.count++;
      existing.summaryLabel = `${existing.typeMark} × ${existing.count}`;
      existing.instanceMarks.push(row.instanceMark);
    } else {
      groupMap.set(row.typeMark, {
        typeMark: row.typeMark,
        count: 1,
        summaryLabel: `${row.typeMark} × 1`,
        kind: row.kind,
        typeLabel: row.typeLabel,
        width: row.width,
        height: row.height,
        sill: row.sill,
        operation: row.operation,
        instanceMarks: [row.instanceMark],
      });
    }
  }

  return {
    instances,
    grouped: [...groupMap.values()],
  };
}
