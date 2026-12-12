import { resolveColumnMaterialOnEdit, revise, type ArchitectProject } from "./model.ts";
import { describeDesignError } from "./designProblems.ts";
import { KIND_NAMES, SECTION_ID, collectionKey, entityLabel, groupByKind, type EntityKind } from "./selection.ts";
import { DEFAULT_LAYER_ID, DEFAULT_LAYER_NAME, layersOf } from "./drawingLayers.ts";
import { withoutConstraintsOn } from "./parameterSchema.ts";

/**
 * C-07 and U-10: editing and deleting a selection. A batch is built as a draft of the whole design, the draft is compared with the design to say what it would change, and only then is it
 * committed (one commit, so one undo). The comparison is the preview: it lists what the draft changes, not what was meant to change, so a wall deleted with the openings it hosts says so.
 */

/** A property the objects of one kind can be given together: the same fields the inspector edits on one object. */
export type BatchField = { key: string; label: string; type: "number" | "text"; step?: number };
export const BATCH_FIELDS: Partial<Record<EntityKind, readonly BatchField[]>> = {
  wall: [{ key: "height", label: "Wall height mm", type: "number" }],
  opening: [
    { key: "width", label: "Opening width mm", type: "number" },
    { key: "height", label: "Opening height mm", type: "number" },
    { key: "sill", label: "Sill height mm", type: "number" },
  ],
  slab: [
    { key: "thickness", label: "Slab thickness mm", type: "number" },
    { key: "offset", label: "Slab step / level offset mm", type: "number" },
    { key: "material", label: "Slab material", type: "text" },
  ],
  roof: [
    { key: "offset", label: "Roof bearing above level mm", type: "number" },
    { key: "eaves", label: "Eave overhang mm", type: "number" },
  ],
  column: [
    { key: "widthMm", label: "Column width mm", type: "number" },
    { key: "depthMm", label: "Column depth mm", type: "number" },
    { key: "heightMm", label: "Column height mm", type: "number" },
    { key: "material", label: "Column material", type: "text" },
  ],
  circle: [{ key: "radius", label: "Circle radius mm", type: "number" }],
  arc: [{ key: "radius", label: "Arc radius mm", type: "number" }],
  dimension: [{ key: "offset", label: "Dimension offset mm", type: "number" }],
  freeDimension: [{ key: "offset", label: "Free dimension offset mm", type: "number" }],
};

type Record_ = Record<string, unknown> & { id: string };
const listOf = (p: ArchitectProject, kind: EntityKind): Record_[] => {
  const key = collectionKey(kind);
  return key ? ((p[key] ?? []) as Record_[]) : [];
};

/** The value a field has across the selected objects of a kind: the shared value, or `mixed` when they differ. */
export type FieldSummary = { count: number; mixed: boolean; value: string | number | null };
export function fieldSummary(p: ArchitectProject, ids: readonly string[], kind: EntityKind, key: string): FieldSummary {
  const wanted = new Set(ids), rows = listOf(p, kind).filter((record) => wanted.has(record.id));
  if (!rows.length) return { count: 0, mixed: false, value: null };
  const first = rows[0][key], mixed = rows.some((record) => record[key] !== first);
  return { count: rows.length, mixed, value: mixed ? null : ((first ?? null) as string | number | null) };
}

/** A draft of the design with one field set on every selected object of a kind. The design given is not changed. */
export function editSelection(p: ArchitectProject, ids: readonly string[], kind: EntityKind, key: string, value: string | number): ArchitectProject {
  const q = structuredClone(p), wanted = new Set(ids);
  for (const record of listOf(q, kind)) {
    if (!wanted.has(record.id)) continue;
    if (kind === "column" && (key === "widthMm" || key === "depthMm") && typeof value === "number") {
      const shape = record.shape as "square" | "round" | "steel-shs" | "steel-uc";
      const prevW = Number(record.widthMm);
      const prevD = Number(record.depthMm);
      const nextW = key === "widthMm" ? value : prevW;
      const nextD = key === "depthMm" ? value : shape === "round" ? nextW : prevD;
      record.widthMm = nextW;
      record.depthMm = nextD;
      record.material = resolveColumnMaterialOnEdit(
        String(record.material ?? ""),
        shape,
        prevW,
        prevD,
        shape,
        nextW,
        nextD,
      );
    } else {
      record[key] = value;
    }
  }
  return q;
}

/**
 * A draft of the design with the selected objects removed, and what depends on them: a wall takes the openings and dimensions it hosts, and any element takes the free dimensions that follow it. The section line is never removed: a design always has one.
 */
export function deleteSelection(p: ArchitectProject, ids: readonly string[]): ArchitectProject {
  const q = structuredClone(p), gone = new Set(ids.filter((id) => id !== SECTION_ID));
  q.walls = q.walls.filter((w) => !gone.has(w.id));
  q.openings = q.openings.filter((o) => !gone.has(o.id) && !gone.has(o.wallId));
  q.dimensions = q.dimensions.filter((d) => !gone.has(d.id) && !gone.has(d.wallId));
  // A free dimension that follows an element goes with it (C-12).
  if (q.freeDimensions) q.freeDimensions = q.freeDimensions.filter((d) => !gone.has(d.id) && !(d.aRef && gone.has(d.aRef.id)) && !(d.bRef && gone.has(d.bRef.id)));
  for (const key of ["slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags"] as const)
    (q[key] as { id: string }[]) = (q[key] as { id: string }[]).filter((e) => !gone.has(e.id));
  if (q.stairs) q.stairs = q.stairs.filter((e) => !gone.has(e.id));
  if (q.columns) q.columns = q.columns.filter((e) => !gone.has(e.id));
  // C-01, C-02: a selection that holds a polyline or a spline deletes it too.
  if (q.polylines) q.polylines = q.polylines.filter((e) => !gone.has(e.id));
  // C-12: a note goes with a selection that holds it (it follows no element, so nothing else goes with it).
  if (q.placedNotes) q.placedNotes = q.placedNotes.filter((e) => !gone.has(e.id));
  if (q.splines) q.splines = q.splines.filter((e) => !gone.has(e.id));
  // C-10: a block instance goes with a selection that holds it (its definition stays).
  if (q.blockInstances) q.blockInstances = q.blockInstances.filter((e) => !gone.has(e.id));
  // C-11: a constraint goes with a wall it drives or offsets from; the other walls it drove stay, as ordinary walls.
  withoutConstraintsOn(q, gone);
  return q;
}

/** One object a draft would change, with what would happen to it. */
export type Affected = { id: string; kind: EntityKind; label: string; effect: "changed" | "removed" | "added"; detail: string };

const stable = (value: unknown) => JSON.stringify(value, (_key, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const shown = (value: unknown) => (typeof value === "number" ? String(Math.round(value * 1000) / 1000) : typeof value === "string" ? `"${value}"` : String(value));
/** A position, as a wall end, a room tag or a circle centre stores one: two numbers. The preview shows where it was and where it would be. */
/** C-06: a layer as the preview names it, by its name in that design (an object with no layer id is on the default layer). */
const layerShown = (p: ArchitectProject, id: unknown) => `"${layersOf(p).find((l) => l.id === (id ?? DEFAULT_LAYER_ID))?.name ?? DEFAULT_LAYER_NAME}"`;
const isPoint = (value: unknown): value is [number, number] => Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === "number");

/** What a draft changes: every object removed, added, or changed in a field other than its revision number, in the order of the design's lists. */
export function diffDesigns(before: ArchitectProject, after: ArchitectProject): Affected[] {
  const out: Affected[] = [];
  for (const kind of Object.keys(KIND_NAMES) as EntityKind[]) {
    if (!collectionKey(kind)) continue;
    const was = new Map(listOf(before, kind).map((record) => [record.id, record])), now = new Map(listOf(after, kind).map((record) => [record.id, record]));
    for (const [id, old] of was) {
      const next = now.get(id);
      if (!next) { out.push({ id, kind, label: entityLabel(before, id), effect: "removed", detail: "removed" }); continue; }
      const keys = [...new Set([...Object.keys(old), ...Object.keys(next)])].filter((key) => key !== "revision" && stable(old[key]) !== stable(next[key]));
      if (!keys.length) continue;
      const detail = keys.map((key) => (key === "layerId" ? `layer ${layerShown(before, old[key])} → ${layerShown(after, next[key])}` : isPoint(old[key]) && isPoint(next[key]) ? `${key} ${shown(old[key][0])}, ${shown(old[key][1])} → ${shown(next[key][0])}, ${shown(next[key][1])}` : typeof old[key] === "object" || typeof next[key] === "object" ? `${key} changed` : `${key} ${shown(old[key])} → ${shown(next[key])}`)).join(", ");
      out.push({ id, kind, label: entityLabel(after, id), effect: "changed", detail });
    }
    for (const [id] of now) if (!was.has(id)) out.push({ id, kind, label: entityLabel(after, id), effect: "added", detail: "added" });
  }
  return out;
}

/** What a draft would do: the objects it changes and, when the design refuses it, the reason in words. A refused draft cannot be applied. */
export type BatchPreview = { items: Affected[]; refusal: string | null; notes: string[]; draft: ArchitectProject };
export function previewDraft(p: ArchitectProject, draft: ArchitectProject, notes: string[] = []): BatchPreview {
  try {
    const next = revise(p, draft);
    return { items: diffDesigns(p, next), refusal: null, notes, draft };
  } catch (error) {
    return { items: diffDesigns(p, draft), refusal: describeDesignError(error, draft), notes, draft };
  }
}

/** The preview of setting one field on the selected objects of a kind. */
export function previewEdit(p: ArchitectProject, ids: readonly string[], kind: EntityKind, key: string, value: string | number): BatchPreview {
  return previewDraft(p, editSelection(p, ids, kind, key, value));
}
/** The preview of deleting the selection, with what depends on it. */
export function previewDelete(p: ArchitectProject, ids: readonly string[]): BatchPreview {
  const notes = ids.includes(SECTION_ID) ? ["The section line stays: a design always has one."] : [];
  return previewDraft(p, deleteSelection(p, ids), notes);
}

/** "Set Wall height mm to 3000 on 3 walls" */
export function describeEdit(p: ArchitectProject, ids: readonly string[], kind: EntityKind, field: BatchField, value: string | number): string {
  const count = groupByKind(p, ids).find((g) => g.kind === kind)?.ids.length ?? 0;
  return `Set ${field.label} to ${value} on ${count} ${KIND_NAMES[kind][count === 1 ? 0 : 1]}`;
}
