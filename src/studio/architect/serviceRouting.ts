import { z } from "zod";
import type { ArchitectProject } from "./model.ts";

export const serviceTrades = { hvac: "HVAC", plumbing: "Plumbing", electrical: "Electrical", fire: "Fire" };
const trade = z.enum(["hvac", "plumbing", "electrical", "fire"]);
const mm = z.number().int().min(-10_000_000).max(10_000_000);
const point = z.array(mm).length(3);
const box = z.array(point).length(2);
const id = z.string().regex(/^(?!XR-)[a-z][a-z0-9_-]{0,19}$/i);
const via = z.array(point).max(8).optional();
const size = z.array(mm.positive()).length(3);
export const routePoints = z.array(point).min(2).max(4096);
export const requestedService = z.object({ id, trade, start: point, end: point, size, via }).strict();
export const routingSpecSchema = z.object({
  schema: z.literal("xray.services/v1"), units: z.literal("mm"),
  bounds: box, clearance: mm.nonnegative(), bendCost: mm.nonnegative(),
  obstacles: z.array(z.object({ id, box }).strict()).max(256),
  services: z.array(requestedService).min(1).max(32),
}).strict();
export type RoutingSpec = z.infer<typeof routingSpecSchema>;

/** Build the project reference from the current revision only. An example has neither field. */
export function serviceRoutingBody(spec: unknown, project?: ArchitectProject) {
  const parsed = routingSpecSchema.safeParse(spec);
  if (!parsed.success) {
    const { path } = parsed.error.issues[0];
    if (path.includes("id")) throw Error("Start IDs with a letter. Use up to 20 letters, numbers, underscores or hyphens. XR- is reserved.");
    if (path.includes("via")) throw Error("Add up to eight waypoints per route. Give each a whole X, Y and Z coordinate in mm.");
    throw Error("Use whole millimetres between −10,000,000 and 10,000,000. Sizes must be positive. Clearance and bend cost must be zero or more.");
  }
  const request = parsed.data;
  const names = new Set<string>();
  for (const item of [...request.services, ...request.obstacles]) {
    if (names.has(item.id.toUpperCase())) throw Error(`Give each route and obstacle a unique ID. Check ${item.id}.`);
    names.add(item.id.toUpperCase());
  }
  for (const [low, high] of [request.bounds, ...request.obstacles.map(item => item.box)]) {
    if (low.some((n, i) => n >= high[i])) throw Error("Each zone and obstacle minimum must be below its maximum on every axis.");
  }
  for (const item of request.services) {
    const pins = [item.start, ...(item.via ?? []), item.end];
    if (new Set(pins.map(p => p.join(","))).size !== pins.length) throw Error(`Choose distinct start, waypoint and end coordinates for ${item.id}.`);
  }
  if (!project) return { request };
  return { request: { ...request, design: { id: project.id, revision: project.revision } }, design: project };
}

export const routingDownloads = {
  "sheet.svg": "image/svg+xml", "schedule.csv": "text/csv", "coordination.dxf": "application/dxf",
  "coordination.glb": "model/gltf-binary", "report.json": "application/json",
};
const encoded = z.string().min(1).regex(/^[a-zA-Z0-9+/]+={0,2}$/).refine(s => s.length % 4 === 0);
const responseSchema = z.object({
  report: z.object({
    schema: z.literal("xray.service-report/v1").optional(), units: z.literal("mm").optional(),
    hashBasis: z.string().optional(), inputSha256: z.string().optional(), designSha256: z.string().nullish(),
    design: z.object({ id: z.string(), revision: z.number().int().positive() }).nullish(),
    bounds: box.optional(), clearance: mm.optional(), bendCost: mm.optional(),
    obstacles: z.array(z.object({ id: z.string(), box: z.array(z.array(z.number().int()).length(3)).length(2) })).max(256).optional(),
    status: z.enum(["incomplete", "routed"]), blocked: z.array(id), scope: z.string(),
    routedLengthMm: z.number().int().nonnegative().nullable(),
    services: z.array(z.object({
      id, trade, status: z.enum(["routed", "blocked"]), reason: z.string().optional(),
      size: size.optional(), start: point.optional(), end: point.optional(), via, points: routePoints.optional(),
      lengthMm: z.number().int().nonnegative().nullable(), bends: z.number().int().nonnegative().nullable(),
    })).min(1).max(32),
  }),
  files: z.object({
    "schedule.csv": encoded, "sheet.svg": encoded, "report.json": encoded,
    "coordination.dxf": encoded.optional(), "coordination.glb": encoded.optional(),
  }),
});

export const serviceReportSchema = responseSchema.shape.report;

export function parseServiceRoutingResult(value: unknown) {
  const result = responseSchema.safeParse(value);
  if (!result.success) throw Error("The local routing engine returned an invalid result. No files were opened.");
  const { services, blocked, status } = result.data.report;
  const expected = services.filter(row => row.status === "blocked");
  if (new Set(services.map(row => row.id.toUpperCase())).size !== services.length ||
      expected.length !== blocked.length || expected.some(row => !blocked.includes(row.id)) ||
      (status === "incomplete") !== (blocked.length > 0) ||
      services.some(row => row.status === "blocked"
        ? row.lengthMm !== null || row.bends !== null
        : row.lengthMm === null || row.bends === null)) {
    throw Error("The routing results and blocked route list disagree. Recalculate before using this schedule.");
  }
  return result.data;
}
