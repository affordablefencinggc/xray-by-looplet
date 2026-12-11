import { uuid, type ArchitectProject, type Point } from "../architect/model.ts";

type Rec = Record<string, unknown> & { id: string };

/** The element arrays whose entries carry a plan position that must move with an inserted template. */
const PLAN_ARRAYS = [
  "walls",
  "slabs",
  "roofs",
  "skylights",
  "stairs",
  "columns",
  "beams",
  "balustrades",
  "servicePoints",
  "footings",
  "trusses",
  "lines",
  "circles",
  "roomTags",
] as const;

/** Arrays copied across with fresh identities and a re-pointed host (no plan position of their own). */
const HOSTED_ARRAYS = ["openings", "dimensions"] as const;

const SKIPPED_BY_TEMPLATES = [
  "arcs",
  "grids",
  "polylines",
  "splines",
  "freeDimensions",
  "placedNotes",
  "blockInstances",
  "underlays",
] as const;

function list(p: ArchitectProject, key: string): Rec[] {
  const v = (p as unknown as Record<string, unknown>)[key];
  return Array.isArray(v) ? (v as Rec[]) : [];
}

/** True when nothing has been drawn yet, so a template can simply become the design. */
export function designIsEmpty(p: ArchitectProject): boolean {
  for (const key of [...PLAN_ARRAYS, ...HOSTED_ARRAYS, ...SKIPPED_BY_TEMPLATES]) {
    if (list(p, key).length > 0) return false;
  }
  return true;
}

function pointsOf(p: ArchitectProject): Point[] {
  const out: Point[] = [];
  for (const w of p.walls) out.push(w.a, w.b);
  for (const s of p.slabs) out.push(...s.points);
  for (const r of p.roofs) out.push(...r.points);
  for (const c of p.columns ?? []) out.push(c.center);
  for (const b of p.beams ?? []) out.push(b.a, b.b);
  for (const f of p.footings ?? []) {
    if (f.center) out.push(f.center);
    if (f.a) out.push(f.a);
    if (f.b) out.push(f.b);
  }
  for (const l of p.lines) out.push(l.a, l.b);
  return out;
}

export function designBounds(p: ArchitectProject): { min: Point; max: Point } | null {
  const pts = pointsOf(p);
  if (!pts.length) return null;
  return {
    min: [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1]))],
    max: [Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))],
  };
}

/** Where a template goes by default: beside the existing design (3 m to its right, same top edge). */
export function defaultTemplateOffset(existing: ArchitectProject, template: ArchitectProject): Point {
  const eb = designBounds(existing);
  const tb = designBounds(template);
  if (!eb || !tb) return [0, 0];
  const GAP = 3000;
  return [Math.round(eb.max[0] + GAP - tb.min[0]), Math.round(eb.min[1] - tb.min[1])];
}

const shift = (pt: Point, d: Point): Point => [Math.round(pt[0] + d[0]), Math.round(pt[1] + d[1])];

/** Next tag in a series that does not collide with `taken`: D01 -> D02, DP1 -> DP5, "Tank" -> "Tank-2". */
function nextTag(tag: string, taken: Set<string>): string {
  if (!taken.has(tag)) {
    taken.add(tag);
    return tag;
  }
  const m = /^(.*?)(\d+)$/.exec(tag);
  if (m) {
    const [, prefix, digits] = m as unknown as [string, string, string];
    let max = 0;
    for (const t of taken) {
      const mm = /^(.*?)(\d+)$/.exec(t);
      if (mm && mm[1] === prefix) max = Math.max(max, Number(mm[2]));
    }
    const next = `${prefix}${String(max + 1).padStart(digits.length, "0")}`;
    taken.add(next);
    return next;
  }
  let n = 2;
  while (taken.has(`${tag}-${n}`)) n++;
  taken.add(`${tag}-${n}`);
  return `${tag}-${n}`;
}

export type TemplateInsertResult = {
  design: ArchitectProject;
  added: number;
  newLevels: number;
  offset: Point;
};

/**
 * #242: ADD a template beside an existing design instead of replacing it.
 *
 * - every inserted element gets a new identity, so nothing already drawn is touched;
 * - template levels are matched to existing levels by elevation (ground joins ground); unmatched ones are appended;
 * - all plan positions move by `offset` (default: 3 m beside the existing design);
 * - tags (D01, W03, DP1 ...) continue the existing series instead of repeating it.
 */
export function addTemplateToDesign(existing: ArchitectProject, template: ArchitectProject, offset: Point): TemplateInsertResult {
  const next = structuredClone(existing) as ArchitectProject & Record<string, unknown>;
  const tpl = structuredClone(template) as ArchitectProject & Record<string, unknown>;

  // --- levels: match by elevation, append the rest
  const levelMap = new Map<string, string>();
  let newLevels = 0;
  for (const lv of tpl.levels) {
    const same = next.levels.find((e) => Math.abs(e.elevation - lv.elevation) <= 50);
    if (same) {
      levelMap.set(lv.id, same.id);
    } else {
      const id = uuid();
      const names = new Set(next.levels.map((e) => e.name));
      next.levels.push({ ...lv, id, name: names.has(lv.name) ? `${lv.name} (template)` : lv.name });
      levelMap.set(lv.id, id);
      newLevels++;
    }
  }

  // --- identities
  const idMap = new Map<string, string>();
  const fresh = (oldId: string) => {
    const nid = uuid();
    idMap.set(oldId, nid);
    return nid;
  };
  for (const key of [...PLAN_ARRAYS, ...HOSTED_ARRAYS]) for (const e of list(tpl, key)) fresh(e.id);

  const remapLevel = (e: Rec) => {
    if (typeof e.levelId === "string") e.levelId = levelMap.get(e.levelId) ?? e.levelId;
    if (typeof e.toLevelId === "string") e.toLevelId = levelMap.get(e.toLevelId) ?? e.toLevelId;
  };
  const remapRef = (e: Rec, field: string) => {
    const v = e[field];
    if (typeof v === "string") e[field] = idMap.get(v) ?? v;
  };

  // --- plan positions
  const movePts = (e: Rec, ...fields: string[]) => {
    for (const f of fields) {
      const v = e[f];
      if (Array.isArray(v) && v.length === 2 && typeof v[0] === "number") e[f] = shift(v as Point, offset);
    }
  };
  const moveRing = (e: Rec, field: string) => {
    const v = e[field];
    if (Array.isArray(v)) e[field] = (v as Point[]).map((q) => shift(q, offset));
  };

  let added = 0;
  const taken = {
    openings: new Set(next.openings.map((o) => o.tag)),
    servicePoints: new Set((next.servicePoints ?? []).map((s) => s.tag)),
    footings: new Set((next.footings ?? []).map((s) => s.tag)),
    trusses: new Set((next.trusses ?? []).map((s) => s.tag)),
    skylights: new Set((next.skylights ?? []).map((s) => s.tag)),
  };

  const target = next as unknown as Record<string, Rec[] | undefined>;
  const push = (key: string, e: Rec) => {
    (target[key] ??= []).push(e);
    added++;
  };

  for (const key of PLAN_ARRAYS) {
    for (const e of list(tpl, key)) {
      e.id = idMap.get(e.id)!;
      remapLevel(e);
      movePts(e, "a", "b", "center", "origin", "point");
      moveRing(e, "points");
      if (key === "servicePoints") {
        remapRef(e, "hostId");
        e.tag = nextTag(String(e.tag), taken.servicePoints);
      }
      if (key === "footings") e.tag = nextTag(String(e.tag), taken.footings);
      if (key === "trusses") e.tag = nextTag(String(e.tag), taken.trusses);
      if (key === "skylights") {
        remapRef(e, "roofId");
        e.tag = nextTag(String(e.tag), taken.skylights);
      }
      push(key, e);
    }
  }
  for (const key of HOSTED_ARRAYS) {
    for (const e of list(tpl, key)) {
      e.id = idMap.get(e.id)!;
      remapRef(e, "wallId");
      if (key === "openings") e.tag = nextTag(String(e.tag), taken.openings);
      push(key, e);
    }
  }
  return { design: next as ArchitectProject, added, newLevels, offset };
}
