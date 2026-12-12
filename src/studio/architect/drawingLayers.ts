import { z } from "zod";
import type { ArchitectProject } from "./model.ts";

/**
 * C-06: drawing layers. A layer is a named group of drawn objects that can be hidden, locked or shown on its own. It is not the build-up layer of a wall (`layers` on a wall is its material
 * layers, with a thickness; nothing here touches it): the table is `drawingLayers` and an object's membership is its optional `layerId`.
 *
 * - Membership: an object with no `layerId` is on the default layer, so every earlier design is valid and reads the same. Openings and the dimensions hosted by a wall follow the wall's layer
 *   until they are given one of their own. Hiding, locking and isolating change a layer's flags and nothing else: no object's record changes, so what is on which layer is the same before and after.
 * - Hidden: the plan, the picks, the marquee and the sheets do not draw the layer's objects. Nothing that is computed from the design changes (quantities, rooms, schedules, 3D).
 * - Locked: the objects are drawn and can be selected, but every change to one of them, a delete included, is refused with a message naming the object and the layer (see lockedViolations, used
 *   by `revise`). Undo and redo are not refused.
 * - Isolate: shows one layer and hides the others (a change to the flags, so it is one undo step; "show all" puts every layer back).
 */
export const DEFAULT_LAYER_ID = "layer-default";
export const DEFAULT_LAYER_NAME = "General";
export const MAX_DRAWING_LAYERS = 100;
export const MAX_LAYER_NAME = 60;

export const drawingLayerSchema = z
  .object({ id: z.string().min(1).max(100), name: z.string().trim().min(1).max(MAX_LAYER_NAME), visible: z.boolean(), locked: z.boolean() })
  .strict();
export type DrawingLayer = z.infer<typeof drawingLayerSchema>;

export const defaultLayer = (): DrawingLayer => ({ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true, locked: false });

/** The layer table of a design: the one it holds, or the single default layer that an earlier design implies. */
export const layersOf = (p: Pick<ArchitectProject, "drawingLayers">): DrawingLayer[] => p.drawingLayers ?? [defaultLayer()];

// ---- which object is on which layer -------------------------------------------------------------------------------------------------------------------------------------------------

type Member = { id: string; layerId?: string; wallId?: string };
/** The kinds that carry their own layer, and the two kinds that follow the wall that hosts them unless they carry one. */
const OWN = ["walls", "slabs", "roofs", "stairs", "lines", "circles", "arcs", "polylines", "splines", "blockInstances", "grids", "roomTags", "freeDimensions", "placedNotes"] as const;
const HOSTED = ["openings", "dimensions"] as const;
/** The one section line of a design has no record of its own: it is always on the default layer. */
const SECTION_ID = "section";
const records = (p: ArchitectProject, key: (typeof OWN)[number] | (typeof HOSTED)[number]) => (p[key] ?? []) as Member[];

/** Every stored object's layer, by id. A layer id that is not in the table (which validation refuses) is read as the default layer. */
export function layerIndex(p: ArchitectProject): Map<string, string> {
  const known = new Set(layersOf(p).map((l) => l.id)), out = new Map<string, string>();
  const own = (id: string | undefined) => (id && known.has(id) ? id : undefined);
  for (const key of OWN) for (const r of records(p, key)) out.set(r.id, own(r.layerId) ?? DEFAULT_LAYER_ID);
  for (const key of HOSTED) for (const r of records(p, key)) out.set(r.id, own(r.layerId) ?? (r.wallId ? out.get(r.wallId) : undefined) ?? DEFAULT_LAYER_ID);
  out.set(SECTION_ID, DEFAULT_LAYER_ID);
  return out;
}
export const layerIdOf = (p: ArchitectProject, id: string): string => layerIndex(p).get(id) ?? DEFAULT_LAYER_ID;

const EMPTY: ReadonlySet<string> = new Set();
function idsOnLayersWhere(p: ArchitectProject, flag: "visible" | "locked", wanted: boolean): ReadonlySet<string> {
  if (!p.drawingLayers) return EMPTY;
  const layers = new Set(p.drawingLayers.filter((l) => l[flag] === wanted).map((l) => l.id));
  if (!layers.size) return EMPTY;
  const out = new Set<string>();
  for (const [id, layer] of layerIndex(p)) if (layers.has(layer)) out.add(id);
  return out;
}
/** The ids of the objects on a hidden layer. */
export const hiddenIds = (p: ArchitectProject): ReadonlySet<string> => idsOnLayersWhere(p, "visible", false);
/** The ids of the objects on a locked layer. */
export const lockedIds = (p: ArchitectProject): ReadonlySet<string> => idsOnLayersWhere(p, "locked", true);

/** The design as the plan's snaps and picks should see it: without the objects on hidden layers. Nothing else is read from it (rooms, quantities and schedules use the whole design). */
export function withoutHidden(p: ArchitectProject): ArchitectProject {
  const hidden = hiddenIds(p);
  if (!hidden.size) return p;
  const keep = <T extends { id: string }>(list: T[]) => list.filter((e) => !hidden.has(e.id));
  return {
    ...p,
    ...(p.stairs ? { stairs: keep(p.stairs) } : {}),
    walls: keep(p.walls), openings: keep(p.openings), slabs: keep(p.slabs), roofs: keep(p.roofs), lines: keep(p.lines), circles: keep(p.circles), arcs: keep(p.arcs),
    grids: keep(p.grids), roomTags: keep(p.roomTags), dimensions: keep(p.dimensions), ...(p.freeDimensions ? { freeDimensions: keep(p.freeDimensions) } : {}), ...(p.placedNotes ? { placedNotes: keep(p.placedNotes) } : {}),
    ...(p.polylines ? { polylines: keep(p.polylines) } : {}), ...(p.splines ? { splines: keep(p.splines) } : {}), ...(p.blockInstances ? { blockInstances: keep(p.blockInstances) } : {}),
  };
}
/** How many objects each layer holds (a door that follows its wall counts on the wall's layer). */
export function layerCounts(p: ArchitectProject): Map<string, number> {
  const counts = new Map<string, number>(layersOf(p).map((l) => [l.id, 0]));
  for (const [id, layer] of layerIndex(p)) if (id !== SECTION_ID) counts.set(layer, (counts.get(layer) ?? 0) + 1);
  return counts;
}

// ---- validation ----------------------------------------------------------------------------------------------------------------------------------------------------------------

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The table holds the default layer, its ids and names are each used once (a name without regard to case), and every object's layer id is in it. */
export function validateDrawingLayers(p: ArchitectProject): void {
  const table = p.drawingLayers;
  if (table) {
    if (!table.some((l) => l.id === DEFAULT_LAYER_ID)) throw Error("The design's layers must include the default layer.");
    if (new Set(table.map((l) => l.id)).size !== table.length) throw Error("Layer identities must be unique.");
    if (new Set(table.map((l) => l.name.trim().toLowerCase())).size !== table.length) throw Error("Layer names must be unique.");
  }
  const known = new Set(layersOf(p).map((l) => l.id));
  for (const key of [...OWN, ...HOSTED]) for (const r of records(p, key)) if (r.layerId !== undefined && !known.has(r.layerId)) throw Error("An object refers to a layer that is not in the design.");
}

// ---- locked layers -------------------------------------------------------------------------------------------------------------------------------------------------------------

export type LockedViolation = { id: string; label: string; layerName: string; what: "changed" | "removed" | "added" };
const ALL = [...OWN, ...HOSTED] as const;
const KIND_WORD: Record<string, string> = { walls: "Wall", openings: "Opening", slabs: "Slab", roofs: "Roof", lines: "Reference line", circles: "Reference circle", arcs: "Curve", polylines: "Polyline", splines: "Spline", blockInstances: "Block", grids: "Grid line", roomTags: "Room tag", dimensions: "Dimension", freeDimensions: "Free dimension", placedNotes: "Note" };
/** The words that name one object: a wall's name, an opening's tag, a room tag's name, otherwise its kind. */
function labelOf(key: (typeof ALL)[number], r: Member & { name?: string; tag?: string; label?: string }): string {
  if (key === "stairs") return r.name ?? "Stair";
  if (key === "walls" || key === "slabs" || key === "roofs" || key === "roomTags") return r.name ?? KIND_WORD[key];
  if (key === "openings") return r.tag ?? KIND_WORD[key];
  if (key === "grids") return `Grid ${r.label ?? ""}`.trim();
  return KIND_WORD[key];
}

/**
 * What the change from `previous` to `draft` does to objects on a locked layer: an object that was on a locked layer in `previous` and is changed or gone in `draft`, and a new object that is
 * put on a locked layer. A change to the layer table itself (locking, unlocking, renaming) is not a change to an object. Nothing is returned when no layer is locked.
 */
export function lockedViolations(previous: ArchitectProject, draft: ArchitectProject): LockedViolation[] {
  const lockedBefore = lockedIds(previous), lockedAfter = lockedIds(draft);
  if (!lockedBefore.size && !lockedAfter.size) return [];
  const indexBefore = layerIndex(previous), indexAfter = layerIndex(draft);
  const nameOf = (table: DrawingLayer[], layerId: string) => table.find((l) => l.id === layerId)?.name ?? DEFAULT_LAYER_NAME;
  const found: LockedViolation[] = [];
  for (const key of ALL) {
    const now = new Map(records(draft, key).map((r) => [r.id, r]));
    for (const r of records(previous, key)) {
      if (!lockedBefore.has(r.id)) continue;
      const layerName = nameOf(layersOf(previous), indexBefore.get(r.id) ?? DEFAULT_LAYER_ID), after = now.get(r.id);
      if (!after) found.push({ id: r.id, label: labelOf(key, r), layerName, what: "removed" });
      else if (JSON.stringify({ ...r, revision: 0 }) !== JSON.stringify({ ...after, revision: 0 })) found.push({ id: r.id, label: labelOf(key, r), layerName, what: "changed" });
    }
    const before = new Set(records(previous, key).map((r) => r.id));
    for (const r of records(draft, key)) {
      if (before.has(r.id) || !lockedAfter.has(r.id)) continue;
      found.push({ id: r.id, label: labelOf(key, r), layerName: nameOf(layersOf(draft), indexAfter.get(r.id) ?? DEFAULT_LAYER_ID), what: "added" });
    }
  }
  return found;
}

/** The refusal in words: the first object and its layer by name, and how many more. */
export function describeLockedViolations(found: readonly LockedViolation[]): string {
  const [first] = found;
  if (!first) return "";
  if (found.length === 1) {
    if (first.what === "added") return `The layer "${first.layerName}" is locked, so nothing can be added to it. Unlock it or make another layer current.`;
    return `${first.label} is on the locked layer "${first.layerName}", so it cannot be ${first.what === "removed" ? "deleted" : "changed"}. Unlock the layer first.`;
  }
  const layers = [...new Set(found.map((f) => `"${f.layerName}"`))];
  const list = found.slice(0, 3).map((f) => f.label).join(", ") + (found.length > 3 ? ` and ${found.length - 3} more` : "");
  return `${found.length} objects are on the locked ${layers.length === 1 ? "layer" : "layers"} ${layers.join(", ")} and cannot be changed or deleted: ${list}. Unlock ${layers.length === 1 ? "it" : "them"} first.`;
}

// ---- changes to the layer table and to membership (each returns a draft for the caller to commit) -------------------------------------------------------------------------

/** Put the table back to "no table" when it holds nothing but the untouched default layer, so a design that never used layers is stored as it always was. */
function tidy(p: ArchitectProject): ArchitectProject {
  const [only] = p.drawingLayers ?? [];
  if (p.drawingLayers?.length === 1 && only.id === DEFAULT_LAYER_ID && only.visible && !only.locked && only.name === DEFAULT_LAYER_NAME) delete p.drawingLayers;
  return p;
}
const withTable = (p: ArchitectProject, change: (table: DrawingLayer[]) => DrawingLayer[]): ArchitectProject => {
  const q = structuredClone(p);
  q.drawingLayers = change(structuredClone(layersOf(p)));
  return tidy(q);
};
const need = (p: ArchitectProject, id: string) => {
  const layer = layersOf(p).find((l) => l.id === id);
  if (!layer) throw Error("That layer is not in the design.");
  return layer;
};
function checkName(p: ArchitectProject, name: string, except?: string): string {
  const clean = name.trim();
  if (!clean) throw Error("Give the layer a name.");
  if (clean.length > MAX_LAYER_NAME) throw Error(`A layer name is at most ${MAX_LAYER_NAME} characters.`);
  if (layersOf(p).some((l) => l.id !== except && sameName(l.name, clean))) throw Error(`A layer called "${clean}" already exists.`);
  return clean;
}

export function addLayer(p: ArchitectProject, name: string, makeId: () => string = () => globalThis.crypto.randomUUID()): { draft: ArchitectProject; layerId: string } {
  if (layersOf(p).length >= MAX_DRAWING_LAYERS) throw Error(`A design has at most ${MAX_DRAWING_LAYERS} layers.`);
  const clean = checkName(p, name), layerId = makeId();
  return { draft: withTable(p, (table) => [...table, { id: layerId, name: clean, visible: true, locked: false }]), layerId };
}
export function renameLayer(p: ArchitectProject, id: string, name: string): ArchitectProject {
  need(p, id);
  if (id === DEFAULT_LAYER_ID) throw Error(`The default layer is always called ${DEFAULT_LAYER_NAME}; it cannot be renamed.`);
  const clean = checkName(p, name, id);
  return withTable(p, (table) => table.map((l) => (l.id === id ? { ...l, name: clean } : l)));
}
export function setLayerVisible(p: ArchitectProject, id: string, visible: boolean): ArchitectProject {
  need(p, id);
  return withTable(p, (table) => table.map((l) => (l.id === id ? { ...l, visible } : l)));
}
export function setLayerLocked(p: ArchitectProject, id: string, locked: boolean): ArchitectProject {
  need(p, id);
  return withTable(p, (table) => table.map((l) => (l.id === id ? { ...l, locked } : l)));
}
/** Show this layer and hide every other one. The locks are left as they are. */
export function isolateLayer(p: ArchitectProject, id: string): ArchitectProject {
  need(p, id);
  return withTable(p, (table) => table.map((l) => ({ ...l, visible: l.id === id })));
}
export const showAllLayers = (p: ArchitectProject): ArchitectProject => withTable(p, (table) => table.map((l) => ({ ...l, visible: true })));

/** Delete a layer that holds nothing. The default layer cannot be deleted, and objects are never deleted or moved to make room: move them first. */
export function removeLayer(p: ArchitectProject, id: string): ArchitectProject {
  const layer = need(p, id);
  if (id === DEFAULT_LAYER_ID) throw Error("The default layer cannot be deleted.");
  const held = layerCounts(p).get(id) ?? 0;
  if (held) throw Error(`The layer "${layer.name}" holds ${held} ${held === 1 ? "object" : "objects"}. Move ${held === 1 ? "it" : "them"} to another layer first.`);
  return withTable(p, (table) => table.filter((l) => l.id !== id));
}

/** Put objects on a layer: the same objects, the same records but for `layerId`. The default layer is stored as no layer id; a door or hosted dimension that would follow its wall to the layer stores none either. */
export function moveToLayer(p: ArchitectProject, ids: readonly string[], layerId: string): ArchitectProject {
  need(p, layerId);
  const q = structuredClone(p), wanted = new Set(ids);
  for (const key of OWN) for (const r of records(q, key)) if (wanted.has(r.id)) { if (layerId === DEFAULT_LAYER_ID) delete r.layerId; else r.layerId = layerId; }
  const index = layerIndex(q); // after the walls moved: a door follows its wall's new layer
  for (const key of HOSTED) for (const r of records(q, key)) {
    if (!wanted.has(r.id)) continue;
    if (layerId === (index.get(r.wallId ?? "") ?? DEFAULT_LAYER_ID)) delete r.layerId;
    else r.layerId = layerId;
  }
  return q;
}

/**
 * New objects drawn with the tools go on the current layer: every object of `draft` that `previous` does not have and that carries no layer id is put on `layerId`. Doors, windows and
 * hosted dimensions follow their wall, so they are left alone. A copy carries the layer of what it was copied from and is never touched by this.
 */
export function placeOnCurrentLayer(previous: ArchitectProject, draft: ArchitectProject, layerId: string): ArchitectProject {
  if (layerId === DEFAULT_LAYER_ID || !layersOf(draft).some((l) => l.id === layerId)) return draft;
  const before = new Set<string>();
  for (const key of ALL) for (const r of records(previous, key)) before.add(r.id);
  let touched = false;
  const q = structuredClone(draft);
  for (const key of OWN) for (const r of records(q, key)) if (!before.has(r.id) && r.layerId === undefined) { r.layerId = layerId; touched = true; }
  return touched ? q : draft;
}

// ---- what the layers panel shows -----------------------------------------------------------------------------------------------------------------------------------------------

/** The layer new objects are drawn on: the one asked for when the design has it, otherwise the default layer (a layer that was deleted, a design that was replaced). */
export const currentLayerOf = (p: ArchitectProject, id: string | undefined): string => (id && layersOf(p).some((l) => l.id === id) ? id : DEFAULT_LAYER_ID);

export type LayerRow = {
  layer: DrawingLayer;
  /** How many objects the layer holds. */
  objects: number;
  /** How many of the selected objects are on it. */
  selected: number;
  /** New objects are drawn on it. */
  current: boolean;
  /** It is the only layer shown, and the design has more than one. */
  isolated: boolean;
};
export function layerRows(p: ArchitectProject, selection: readonly string[], currentLayerId?: string): LayerRow[] {
  const table = layersOf(p), counts = layerCounts(p), index = layerIndex(p), current = currentLayerOf(p, currentLayerId), shown = table.filter((l) => l.visible), picked = new Map<string, number>();
  for (const id of new Set(selection)) {
    const layer = id === SECTION_ID ? undefined : index.get(id);
    if (layer) picked.set(layer, (picked.get(layer) ?? 0) + 1);
  }
  return table.map((layer) => ({ layer, objects: counts.get(layer.id) ?? 0, selected: picked.get(layer.id) ?? 0, current: layer.id === current, isolated: table.length > 1 && shown.length === 1 && shown[0]!.id === layer.id }));
}

/** Why drawing on the current layer would not do what a person expects, or null: a hidden layer shows nothing that is drawn on it, and nothing can be added to a locked one. */
export function currentLayerWarning(p: ArchitectProject, currentLayerId?: string): string | null {
  const layer = layersOf(p).find((l) => l.id === currentLayerOf(p, currentLayerId))!;
  if (!layer.visible) return `New objects are going onto the hidden layer "${layer.name}", so they will not show. Show the layer or make another one current.`;
  if (layer.locked) return `The current layer "${layer.name}" is locked, so nothing can be added to it. Unlock it or make another layer current.`;
  return null;
}

/** Move the selected objects to a layer. `moved` counts every object that changes layer, the doors and dimensions that follow a moved wall included; it is 0 when they are all there already. */
export function moveSelectionToLayer(p: ArchitectProject, selection: readonly string[], layerId: string): { draft: ArchitectProject; moved: number } {
  const before = layerIndex(p), draft = moveToLayer(p, [...selection], layerId), after = layerIndex(draft);
  let moved = 0;
  for (const [id, layer] of before) if (id !== SECTION_ID && after.get(id) !== layer) moved++;
  return { draft, moved };
}
