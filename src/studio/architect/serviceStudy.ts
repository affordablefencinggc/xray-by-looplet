import { z } from "zod";
import { sha256Hex } from "../sha256Hex.ts";
import type { ArchitectProject } from "./model.ts";
import {
  requestedService, routePoints, routingSpecSchema, serviceBatchReportSchema, serviceReportSchema, serviceRoutingBody, type BatchProjectSpec, type RoutingSpec,
} from "./serviceRouting.ts";

const digest = z.string().regex(/^[0-9a-f]{64}$/);
const routeSchema = requestedService.pick({ id: true, trade: true, size: true }).extend({
  points: routePoints, lengthMm: z.number().int().positive(), bends: z.number().int().nonnegative(),
}).strict();
const batchRouteSchema = z.object({
  id: z.string().min(1).max(48),
  trade: requestedService.shape.trade,
  size: requestedService.shape.size,
  points: routePoints,
  lengthMm: z.number().int().positive(),
  bends: z.number().int().nonnegative(),
}).strict();
const singleStudySchema = z.object({
  schema: z.literal("xray.service-study/v1"),
  designId: z.string().min(1).max(100), sourceRevision: z.number().int().positive().safe(),
  geometrySha256: digest, inputSha256: digest, contentSha256: digest,
  spec: routingSpecSchema, routes: z.array(routeSchema).min(1).max(32),
}).strict();
const batchStudySchema = z.object({
  schema: z.literal("xray.service-batch-study/v1"),
  designId: z.string().min(1).max(100), sourceRevision: z.number().int().positive().safe(),
  geometrySha256: digest, inputSha256: digest, contentSha256: digest,
  zoneCount: z.number().int().min(1).max(64),
  spec: routingSpecSchema, routes: z.array(batchRouteSchema).min(1).max(512),
}).strict();
const studySchema = z.discriminatedUnion("schema", [singleStudySchema, batchStudySchema]);
export type SavedStudy = z.infer<typeof studySchema>;

function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw Error(reason);
}

// Match service_protocol.py's sort_keys, compact separators and ensure_ascii.
// Request fields are integer mm. Design coordinates may use Python's short exponent form.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return "{" + Object.keys(record).filter(k => record[k] !== undefined).sort()
      .map(k => canonical(k) + ":" + canonical(record[k])).join(",") + "}";
  }
  if (typeof value === "number" && value !== 0 && Math.abs(value) < 0.0001)
    return value.toExponential().replace(/e-(\d)$/, "e-0$1");
  return JSON.stringify(value).replace(/[^\x20-\x7e]/g, char => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"));
}
const hash = (value: unknown) => sha256Hex(canonical(value));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Include physical elements outside the current solver's four obstacle categories:
// a later stair, roof or fixture also calls for review. Drafting and sheet annotations do not.
const physical = ["levels", "walls", "columns", "beams", "slabs", "openings", "roofs", "skylights",
  "stairs", "elevators", "balustrades", "trusses", "footings", "servicePoints"] as const;
const metadata = new Set(["name", "revision", "layerId", "notes", "material", "tag", "typeMark", "instanceMark",
  "supplierReference", "repairBasis", "concreteGrade", "reinforcement"]);
export function serviceGeometryFingerprint(project: ArchitectProject): string {
  return hash(physical.map(key => [key, (project[key] ?? []).map(item => {
    const shape = Object.fromEntries(Object.entries(item).filter(([k]) => !metadata.has(k)));
    if ("layers" in item) shape.layers = item.layers.map(layer => layer.thickness);
    if ("lifecycle" in item) shape.lifecycle = item.lifecycle?.status;
    return shape;
  }).sort((a, b) => a.id === b.id ? 0 : a.id < b.id ? -1 : 1)]));
}

export function serviceStudyCurrent(study: SavedStudy, project: ArchitectProject): boolean {
  return study.designId === project.id && study.geometrySha256 === serviceGeometryFingerprint(project);
}

type Box = number[][];
function separated(a: Box, b: Box, gap: number) {
  return a[0].some((low, i) => low - b[1][i] >= gap || b[0][i] - a[1][i] >= gap);
}

/** Check lengths and turns from the vertices, including mandatory collinear pins. */
function verifyRoutes(spec: RoutingSpec, routes: SavedStudy["routes"], occupied: Box[]) {
  check(routes.length === spec.services.length, "A requested route is missing.");
  check(routes.reduce((n, r) => n + r.points.length, 0) <= 4096, "Split this study into smaller zones.");
  routes.forEach((route, index) => {
    const { id, trade, size, start, end, via = [] } = spec.services[index];
    const { points } = route;
    const message = `Route ${id} does not match the request or measured geometry. Calculate again.`;
    check(route.id === id && route.trade === trade && same(route.size, size) &&
      same(points[0], start) && same(points.at(-1), end), message);
    const half = size.map(n => Math.ceil(n / 2));
    const pins = [start, ...via, end];
    const stops = new Set(pins.map(p => p.join(",")));
    check(same(points.filter(p => stops.has(p.join(","))), pins), message);
    let length = 0, bends = 0, lastAxis = -1;
    const legs: Box[] = [];
    for (let j = 1; j < points.length; j++) {
      const a = points[j - 1], b = points[j];
      const axis = a.findIndex((n, i) => n !== b[i]);
      check(axis >= 0 && a.every((n, i) => i === axis || n === b[i]), message);
      if (axis === lastAxis) check((b[axis] - a[axis]) * (a[axis] - points[j - 2][axis]) > 0, message);
      else if (j > 1) bends++;
      length += Math.abs(a[axis] - b[axis]);
      const box = [a.map((n, i) => Math.min(n, b[i]) - half[i]), a.map((n, i) => Math.max(n, b[i]) + half[i])];
      check(half.every((_, i) => spec.bounds[0][i] <= box[0][i] && box[1][i] <= spec.bounds[1][i]), message);
      check(occupied.every(other => separated(box, other, spec.clearance)), message);
      // A collinear waypoint splits one physical run into two measured legs.
      if (axis === lastAxis) {
        const side = a[axis] < b[axis] ? 1 : 0;
        legs[legs.length - 1][side][axis] = box[side][axis];
      } else legs.push(box);
      lastAxis = axis;
    }
    if (via.length) legs.forEach((leg, i) => {
      for (let k = 0; k < i - 1; k++) check(separated(leg, legs[k], spec.clearance), message);
    });
    check(route.lengthMm === length && route.bends === bends, message);
    occupied.push(...legs);
  });
}

/** Bound readback. Integrity checks detect damage, not authorship. The caller separately
 * checks current geometry so an obsolete study can still be inspected and recalculated. */
export function parseServiceStudy(value: unknown): SavedStudy {
  const parsed = studySchema.safeParse(value);
  check(parsed.success, "The saved service study is incomplete or malformed.");
  const { contentSha256, ...content } = parsed.data;
  check(hash(content) === contentSha256, "The saved service study has changed. Calculate again.");
  if (parsed.data.schema === "xray.service-study/v1") {
    const { designId, sourceRevision, spec, routes } = parsed.data;
    const { request } = serviceRoutingBody(spec);
    check(hash({ ...request, design: { id: designId, revision: sourceRevision } }) === parsed.data.inputSha256,
      "The saved service study has changed. Calculate again.");
    verifyRoutes(spec, routes, spec.obstacles.map(o => o.box));
  }
  return parsed.data;
}

export function createBatchServiceStudy(
  project: ArchitectProject,
  batchSpec: BatchProjectSpec,
  report: unknown,
  extraRoutes: SavedStudy["routes"] = [],
): SavedStudy {
  const parsed = serviceBatchReportSchema.safeParse(report);
  check(parsed.success, "Invalid multi-storey service batch report. Calculate routes again.");
  const r = parsed.data;
  check(r.zones.length > 0 && batchSpec.zones.length > 0, "Batch study requires at least one routed zone.");
  const routedRows = r.services.filter(
    (s): s is typeof s & { trade: "hvac" | "plumbing" | "electrical" | "fire"; size: number[]; points: number[][]; lengthMm: number } =>
      s.status === "routed" && Boolean(s.trade) && Array.isArray(s.size) && Array.isArray(s.points) && s.points.length >= 2 && typeof s.lengthMm === "number" && s.lengthMm > 0,
  );
  check(routedRows.length + extraRoutes.length > 0, "No routed services available to persist in 3D.");
  const floorRoutes = routedRows.slice(0, Math.max(1, 512 - extraRoutes.length)).map((row) =>
    batchRouteSchema.parse({
      id: `${row.zone}-${row.id}`.slice(0, 48),
      trade: row.trade,
      size: row.size,
      points: row.points,
      lengthMm: row.lengthMm,
      bends: Math.max(0, row.bends ?? 0),
    }),
  );
  const validatedExtras = extraRoutes.map((er) => batchRouteSchema.parse(er));
  const routes = [...floorRoutes, ...validatedExtras];
  const inputSha256 = r.inputSha256 && /^[0-9a-f]{64}$/.test(r.inputSha256)
    ? r.inputSha256
    : hash({ batch: batchSpec, design: { id: project.id, revision: project.revision } });
  const content = {
    schema: "xray.service-batch-study/v1" as const,
    designId: project.id,
    sourceRevision: project.revision,
    geometrySha256: serviceGeometryFingerprint(project),
    inputSha256,
    zoneCount: r.zones.length,
    spec: batchSpec.zones[0]!.request,
    routes,
  };
  return batchStudySchema.parse({ ...content, contentSha256: hash(content) });
}

export function createServiceStudy(project: ArchitectProject, spec: RoutingSpec, report: unknown): SavedStudy {
  const { request } = serviceRoutingBody(spec, project);
  const parsed = serviceReportSchema.safeParse(report);
  check(parsed.success, "Invalid service report. Calculate routes again.");
  const r = parsed.data;
  check(r.schema === "xray.service-report/v1" && r.units === "mm" && r.status === "routed" &&
    !r.blocked.length && r.services.length === spec.services.length, "Resolve blocked or missing routes before saving.");
  check(r.design?.id === project.id && r.design.revision === project.revision &&
    r.hashBasis === "canonical-json-sorted-ascii" && r.inputSha256 === hash(request) && r.designSha256 === hash(project) &&
    r.bendCost === spec.bendCost && r.clearance === spec.clearance && same(r.bounds, spec.bounds),
    "The inputs or design revision have changed. Calculate routes again.");
  const routes = r.services.map((row, index) => {
    const item = spec.services[index];
    check(row.status === "routed" && same(row.start, item.start) && same(row.end, item.end) &&
      same(row.via ?? [], item.via ?? []), "The report has missing or mismatched terminals or waypoints.");
    return routeSchema.parse({ id: row.id, trade: row.trade, size: row.size, points: row.points, lengthMm: row.lengthMm, bends: row.bends });
  });
  check(r.routedLengthMm === routes.reduce((sum, row) => sum + row.lengthMm, 0), "The total length does not match the schedule.");
  check(r.obstacles && spec.obstacles.every((o, i) => o.id === r.obstacles?.[i]?.id && same(o.box, r.obstacles[i].box)),
    "The report is missing routing obstacles.");
  verifyRoutes(spec, routes, r.obstacles.map(o => o.box));
  const content = {
    schema: "xray.service-study/v1", designId: project.id, sourceRevision: project.revision,
    geometrySha256: serviceGeometryFingerprint(project), inputSha256: r.inputSha256, spec, routes,
  };
  return studySchema.parse({ ...content, contentSha256: hash(content) });
}
