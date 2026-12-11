import type { ArchitectProject } from "./model.ts";
import { dimensionsFollowing } from "./dimensionAnchors.ts";

type EntityRecord = { id: string; revision?: number; kind?: string };
type EntityBucket = { key: keyof ArchitectProject; singular: string; plural: string };

const ENTITY_BUCKETS: EntityBucket[] = [
  { key: "levels", singular: "level", plural: "levels" },
  { key: "walls", singular: "wall", plural: "walls" },
  { key: "openings", singular: "opening", plural: "openings" },
  { key: "slabs", singular: "slab", plural: "slabs" },
  { key: "roofs", singular: "roof", plural: "roofs" },
  { key: "skylights", singular: "skylight", plural: "skylights" },
  { key: "stairs", singular: "stair", plural: "stairs" },
  { key: "columns", singular: "column", plural: "columns" },
  { key: "beams", singular: "beam", plural: "beams" },
  { key: "balustrades", singular: "balustrade", plural: "balustrades" },
  { key: "servicePoints", singular: "service point", plural: "service points" },
  { key: "footings", singular: "footing", plural: "footings" },
  { key: "trusses", singular: "truss", plural: "trusses" },
  { key: "lines", singular: "line", plural: "lines" },
  { key: "circles", singular: "circle", plural: "circles" },
  { key: "arcs", singular: "arc", plural: "arcs" },
  { key: "polylines", singular: "polyline", plural: "polylines" },
  { key: "splines", singular: "spline", plural: "splines" },
  { key: "blockInstances", singular: "block", plural: "blocks" },
  { key: "grids", singular: "grid", plural: "grids" },
  { key: "roomTags", singular: "room tag", plural: "room tags" },
  { key: "dimensions", singular: "dimension", plural: "dimensions" },
  { key: "freeDimensions", singular: "free dimension", plural: "free dimensions" },
  { key: "placedNotes", singular: "note", plural: "notes" },
];

function entities(project: ArchitectProject, key: keyof ArchitectProject): EntityRecord[] {
  const value = (project as unknown as Record<string, unknown>)[key];
  return Array.isArray(value) ? value as EntityRecord[] : [];
}

function stableValue(record: EntityRecord) {
  const { revision: _revision, ...value } = record;
  return JSON.stringify(value);
}

function list(items: string[]) {
  if (items.length < 2) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** Names the saved design change represented by the edge between two history snapshots. */
export function describeArchitectChange(before: ArchitectProject, after: ArchitectProject): string {
  const changes = new Map<string, { verb: "add" | "remove" | "edit"; singular: string; plural: string; count: number }>();
  const add = (verb: "add" | "remove" | "edit", singular: string, plural: string) => {
    const key = `${verb}:${singular}`;
    const current = changes.get(key);
    if (current) current.count++;
    else changes.set(key, { verb, singular, plural, count: 1 });
  };

  // C-10: the same blocks with other shapes or attributes is a redefinition, named so even though it takes the shapes it was made from out of the drawing (and a new block is "add block").
  if (before.blockDefinitions?.length && before.blockDefinitions.length === after.blockDefinitions?.length && before.blockDefinitions.every((d, i) => d.id === after.blockDefinitions![i]!.id) && JSON.stringify(before.blockDefinitions) !== JSON.stringify(after.blockDefinitions)) return "change block definitions";

  // C-11: a constraint added, a constraint taken away with its walls left as they were, or a parameter changed (which moves the walls it drives) is named for what it is.
  const constraintsBefore = before.constraints?.length ?? 0, constraintsAfter = after.constraints?.length ?? 0;
  if (constraintsAfter > constraintsBefore) return "add constraint";
  if (constraintsAfter < constraintsBefore && JSON.stringify(before.walls) === JSON.stringify(after.walls)) return "remove constraint";
  if (constraintsAfter === constraintsBefore && JSON.stringify(before.parameters ?? null) !== JSON.stringify(after.parameters ?? null)) return "change parameters";

  for (const bucket of ENTITY_BUCKETS) {
    const oldRecords = new Map(entities(before, bucket.key).map(record => [record.id, record]));
    const newRecords = new Map(entities(after, bucket.key).map(record => [record.id, record]));
    for (const [id, record] of oldRecords) {
      const next = newRecords.get(id);
      const kind = bucket.key === "openings" && (record.kind === "door" || record.kind === "window")
        ? record.kind
        : bucket.singular;
      const plural = kind === "door" ? "doors" : kind === "window" ? "windows" : bucket.plural;
      if (!next) add("remove", kind, plural);
      else if (stableValue(record) !== stableValue(next)) add("edit", kind, plural);
    }
    for (const [id, record] of newRecords) {
      if (oldRecords.has(id)) continue;
      const kind = bucket.key === "openings" && (record.kind === "door" || record.kind === "window")
        ? record.kind
        : bucket.singular;
      const plural = kind === "door" ? "doors" : kind === "window" ? "windows" : bucket.plural;
      add("add", kind, plural);
    }
  }

  if (!changes.size) {
    // C-06: hiding, locking, isolating, adding or renaming a layer changes the table and no object.
    if (JSON.stringify(before.drawingLayers ?? null) !== JSON.stringify(after.drawingLayers ?? null)) return "change layers";
    // C-05: the project origin and the local origins change no object.
    if (JSON.stringify(before.coordinateSystems ?? null) !== JSON.stringify(after.coordinateSystems ?? null)) return "change coordinate systems";
    // D-12: the cross-sheet references are part of the design (and so is moving older ones in).
    // C-10: a block definition changes no object: redefining one changes every instance of it.
    if (JSON.stringify(before.blockDefinitions ?? null) !== JSON.stringify(after.blockDefinitions ?? null)) return "change block definitions";
    if (JSON.stringify(before.sheetReferences ?? null) !== JSON.stringify(after.sheetReferences ?? null)) return "change cross-sheet references";
    if (JSON.stringify(before.calloutPlacements ?? null) !== JSON.stringify(after.calloutPlacements ?? null)) {
      // A smaller paper brings the sheet's callouts inside its frame in the same step (D-12), so that step is named for both.
      const layoutChanged = JSON.stringify(before.sheet) !== JSON.stringify(after.sheet) || JSON.stringify(before.sheetSet ?? null) !== JSON.stringify(after.sheetSet ?? null);
      return layoutChanged ? "change sheet layout and callouts" : "change callouts";
    }
    if (before.name !== after.name) return "rename design";
    if (JSON.stringify(before.plotStyles ?? null) !== JSON.stringify(after.plotStyles ?? null)) return "change plot styles";
    // C-11: a constraint that changed in place (a room let go of its floor slab or its roof) changes no object.
    if (JSON.stringify(before.constraints ?? null) !== JSON.stringify(after.constraints ?? null)) return "change constraints";
    return "change design settings";
  }

  if (changes.size > 4) {
    if (changes.has("add:level") && changes.has("remove:level")) return "replace design";
    const all = [...changes.values()];
    // #242: adding a whole group of things (a template inserted beside the design) is named for what it is.
    if (all.every((c) => c.verb === "add")) return `add ${all.reduce((s, c) => s + c.count, 0)} objects`;
    return "edit multiple objects";
  }

  return (["add", "remove", "edit"] as const)
    .flatMap(verb => {
      const items = [...changes.values()]
        .filter(change => change.verb === verb)
        .map(change => `${change.count === 1 ? "" : `${change.count} `}${change.count === 1 ? change.singular : change.plural}`);
      return items.length ? [`${verb} ${list(items)}`] : [];
    })
    .join("; ");
}

export function wallDeletionEffects(project: ArchitectProject, wallId: string) {
  const wall = project.walls.find(item => item.id === wallId);
  if (!wall) return null;
  const openings = project.openings.filter(item => item.wallId === wallId);
  return {
    wallName: wall.name?.trim() || "this wall",
    doors: openings.filter(item => item.kind === "door").length,
    windows: openings.filter(item => item.kind === "window").length,
    // The dimensions the wall hosts and the free dimensions that follow one of its ends: both go with it.
    dimensions: project.dimensions.filter(item => item.wallId === wallId).length + dimensionsFollowing(project, new Set([wallId])).length,
    levelId: wall.levelId,
  };
}

type RoomBoundary = { ring: Array<readonly [number, number]> };

function pointKey(point: readonly [number, number]) {
  return point.map(value => Number(value.toFixed(3))).join(",");
}

function roomBoundaryKey(room: RoomBoundary) {
  const points = room.ring.map(pointKey);
  const edges = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    return point < next ? `${point}|${next}` : `${next}|${point}`;
  });
  return edges.sort().join(";");
}

/** Compares boundary geometry independently of room IDs, ring start and winding direction. */
export function roomBoundariesChanged(before: RoomBoundary[], after: RoomBoundary[]) {
  const signature = (rooms: RoomBoundary[]) => rooms.map(roomBoundaryKey).sort().join("||");
  return signature(before) !== signature(after);
}
