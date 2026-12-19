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

export const batchProjectSchema = z.object({
  schema: z.literal("xray.service-batch/v1"),
  id,
  revision: z.number().int().positive(),
  units: z.literal("mm"),
  zones: z.array(z.object({
    id,
    request: routingSpecSchema,
  }).strict()).min(1).max(64),
}).strict();
export type BatchProjectSpec = z.infer<typeof batchProjectSchema>;
export type BatchZoneSpec = BatchProjectSpec["zones"][number];

const batchComparisonChangeSchema = z.object({
  label: z.string().min(1),
  change: z.enum(["unchanged", "changed", "status", "added", "removed"]),
  before: z.string().nullable(),
  after: z.string().nullable(),
  beforeMm: z.number().int().nonnegative().nullable(),
  afterMm: z.number().int().nonnegative().nullable(),
  deltaMm: z.number().int().nullable(),
});

export const serviceBatchReportSchema = z.object({
  schema: z.literal("xray.service-batch-report/v1"),
  id: z.string().min(1),
  revision: z.number().int().positive(),
  units: z.literal("mm"),
  hashBasis: z.string().optional(),
  inputSha256: z.string().optional(),
  designSha256: z.string().nullish(),
  design: z.object({ id: z.string(), revision: z.number().int().positive() }).nullish(),
  unmodelledLists: z.record(z.string(), z.number().int().nonnegative()).optional(),
  bounds: box.nullable(),
  status: z.enum(["routed", "incomplete", "failed"]),
  blocked: z.array(z.string()),
  failed: z.array(z.string()),
  routedCount: z.number().int().nonnegative(),
  routedLengthMm: z.number().int().nonnegative().nullable(),
  routedLengthMmByTrade: z.record(z.string(), z.number().int().nonnegative()).optional(),
  scope: z.string(),
  sha256: z.record(z.string(), z.string()).optional(),
  obstacles: z.array(z.object({
    id: z.string(),
    box: z.array(z.array(z.number().int()).length(3)).length(2),
    trade: z.string().optional(),
  })),
  zones: z.array(z.object({
    id: z.string().min(1),
    status: z.enum(["routed", "incomplete", "failed"]),
    bounds: box.optional(),
    clearance: mm.nonnegative().optional(),
    routedLengthMm: z.number().int().nonnegative().nullable().optional(),
    report: z.string().optional(),
    reason: z.string().optional(),
    obstacleReferences: z.record(z.string(), z.string()).optional(),
  })).min(1).max(64),
  services: z.array(z.object({
    id,
    zone: id,
    label: z.string().min(1),
    trade: trade.nullable(),
    status: z.enum(["routed", "blocked", "failed"]),
    start: point.optional(),
    end: point.optional(),
    via,
    size: size.optional(),
    points: routePoints.optional(),
    lengthMm: z.number().int().nonnegative().nullable(),
    bends: z.number().int().nonnegative().nullable().optional(),
    detourMm: z.number().int().nullable().optional(),
    manhattanMm: z.number().int().nonnegative().optional(),
    reason: z.string().nullish(),
    terminalBlockers: z.array(z.string()).optional(),
    nearestPrevious: z.object({ id: z.string(), gapMm: z.number().int().nonnegative() }).nullable().optional(),
  })).min(1).max(64 * 32),
  comparison: z.object({
    revision: z.number().int().positive(),
    reportSha256: z.string(),
    comparableCount: z.number().int().nonnegative(),
    comparableDeltaMm: z.number().int(),
    changes: z.array(batchComparisonChangeSchema),
  }).optional(),
});
export type ServiceBatchReport = z.infer<typeof serviceBatchReportSchema>;

const topLevelBatchFiles = new Set(["report.json", "schedule.csv", "delta.csv", "coordination.dxf", "coordination.glb"]);
const zoneBatchFilePattern = /^zone-[a-zA-Z][a-zA-Z0-9_-]{0,19}\/(report\.json|schedule\.csv|sheet\.svg|coordination\.dxf|coordination\.glb|request\.json)$/;

const batchEnvelopeSchema = z.object({
  ok: z.literal(true),
  schema: z.literal("xray.service-batch-report/v1"),
  report: serviceBatchReportSchema,
  files: z.record(z.string(), encoded),
});

export type ServiceBatchResult = z.infer<typeof batchEnvelopeSchema>;

export const batchDownloads = {
  "report.json": "application/json",
  "schedule.csv": "text/csv",
  "delta.csv": "text/csv",
  "coordination.dxf": "application/dxf",
  "coordination.glb": "model/gltf-binary",
} as const;

export const UNSUPPORTED_SERVICE_ROUTING_MESSAGE =
  "Routing needs the local X-Ray server and Python engine. This host cannot calculate routes.";
export const UNSUPPORTED_SERVICE_BATCH_MESSAGE =
  "Live multi-zone batch routing needs the local X-Ray server and Python engine. Showing the precomputed baseline.";
export const TAURI_SERVICE_FALLBACK_MESSAGE =
  "Local service routing is not bundled in this desktop build.";

function sanitizeSafeMessage(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(/[\r\n\t]+/g, " ").replace(/[\x00-\x1f\x7f]/g, "").trim();
  if (!cleaned) return fallback;
  if (cleaned.startsWith("{") || cleaned.startsWith("[") || /\btraceback\b|\bat\s+[A-Z]:\\/i.test(cleaned)) {
    return fallback;
  }
  return cleaned.slice(0, 240);
}

function extractFailureMessage(value: unknown, fallback: string): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.ok === false) {
    const err = record.error;
    if (err && typeof err === "object" && !Array.isArray(err)) {
      return sanitizeSafeMessage((err as Record<string, unknown>).safeMessage, fallback);
    }
    return sanitizeSafeMessage(err, fallback);
  }
  if (typeof record.error === "string") {
    return sanitizeSafeMessage(record.error, fallback);
  }
  if (record.error && typeof record.error === "object" && !Array.isArray(record.error)) {
    return sanitizeSafeMessage((record.error as Record<string, unknown>).safeMessage, fallback);
  }
  return null;
}

export function parseServiceBatchResult(raw: unknown): ServiceBatchResult {
  const failure = extractFailureMessage(raw, "The local batch routing engine could not complete this request.");
  if (failure !== null) throw Error(failure);

  const parsed = batchEnvelopeSchema.safeParse(raw);
  if (!parsed.success) {
    throw Error("The local batch routing engine returned an invalid result. No files were opened.");
  }

  const { files, report } = parsed.data;
  if (!Object.hasOwn(files, "report.json") || !Object.hasOwn(files, "schedule.csv")) {
    throw Error("The local batch routing engine returned an incomplete file package.");
  }
  for (const key of Object.keys(files)) {
    if (!topLevelBatchFiles.has(key) && !zoneBatchFilePattern.test(key)) {
      throw Error("The local batch routing engine returned an unexpected file key.");
    }
  }

  const labels = new Set<string>();
  const expectedBlocked: string[] = [];
  const expectedFailed: string[] = [];
  let expectedRouted = 0;

  for (const row of report.services) {
    const upper = row.label.toUpperCase();
    if (labels.has(upper)) {
      throw Error("The batch routing results contain duplicate service labels.");
    }
    labels.add(upper);
    if (row.status === "blocked") {
      if (row.lengthMm !== null) throw Error("Blocked batch routes cannot carry a measured length.");
      expectedBlocked.push(row.label);
    } else if (row.status === "failed") {
      if (row.lengthMm !== null) throw Error("Failed batch routes cannot carry a measured length.");
      expectedFailed.push(row.label);
    } else {
      if (row.lengthMm === null) throw Error("Routed batch routes must carry a measured length.");
      expectedRouted++;
    }
  }

  const expectedStatus = expectedFailed.length > 0 ? "failed" : expectedBlocked.length > 0 ? "incomplete" : "routed";
  if (
    report.routedCount !== expectedRouted ||
    report.status !== expectedStatus ||
    report.blocked.length !== expectedBlocked.length ||
    report.failed.length !== expectedFailed.length ||
    expectedBlocked.some(l => !report.blocked.includes(l)) ||
    expectedFailed.some(l => !report.failed.includes(l))
  ) {
    throw Error("The batch routing results and blocked route list disagree. Recalculate before using this schedule.");
  }

  return parsed.data;
}

export type TauriServiceMode = "service-routing" | "service-batch";
export type TauriServiceInvoker = (
  command: string,
  args: { mode: TauriServiceMode; requestJson: string },
) => Promise<unknown>;

export type ServiceTransportOptions = {
  signal?: AbortSignal;
  fetcher?: typeof fetch;
  hostWindow?: unknown;
  tauriInvoker?: TauriServiceInvoker;
};

export function hasTauriServiceBridge(
  hostWindow: unknown = typeof window === "undefined" ? undefined : window,
): boolean {
  if (!hostWindow || typeof hostWindow !== "object") return false;
  try {
    const internals = (hostWindow as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    return !!internals && typeof internals === "object" && typeof (internals as { invoke?: unknown }).invoke === "function";
  } catch {
    return false;
  }
}

export function unwrapTauriServiceEnvelope(raw: unknown, fallback = TAURI_SERVICE_FALLBACK_MESSAGE): unknown {
  let value: unknown = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      throw Error(fallback);
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw Error(fallback);
  }
  const envelope = value as Record<string, unknown>;
  if (envelope.ok === false) {
    const err = envelope.error;
    if (err && typeof err === "object" && !Array.isArray(err)) {
      throw Error(sanitizeSafeMessage((err as Record<string, unknown>).safeMessage, fallback));
    }
    throw Error(fallback);
  }
  if (envelope.ok === true) {
    if (envelope.result && typeof envelope.result === "object") return envelope.result;
    if (envelope.response && typeof envelope.response === "object") return envelope.response;
    return envelope;
  }
  throw Error(fallback);
}

async function invokeTauriServiceRouting(
  mode: TauriServiceMode,
  requestJson: string,
  options: ServiceTransportOptions = {},
): Promise<unknown> {
  const fallback = TAURI_SERVICE_FALLBACK_MESSAGE;
  let invoker = options.tauriInvoker;
  if (!invoker) {
    const tauri = await import("@tauri-apps/api/core");
    invoker = (command, args) => tauri.invoke(command, args);
  }
  let raw: unknown;
  try {
    raw = await invoker("xray_run_service_routing", { mode, requestJson });
  } catch (err) {
    const msg = err instanceof Error ? err.message : typeof err === "string" ? err : undefined;
    throw Error(sanitizeSafeMessage(msg, fallback));
  }
  return unwrapTauriServiceEnvelope(raw, fallback);
}

function assertLocalHttpHost(fallback: string) {
  if (
    typeof location === "undefined" ||
    location.protocol !== "http:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  ) {
    throw Error(fallback);
  }
}

export async function requestServiceRouting(
  spec: unknown,
  project?: ArchitectProject,
  options: ServiceTransportOptions = {},
) {
  const body = serviceRoutingBody(spec, project);
  if (options.tauriInvoker || hasTauriServiceBridge(options.hostWindow)) {
    const payload = await invokeTauriServiceRouting("service-routing", JSON.stringify(body), options);
    return parseServiceRoutingResult(payload);
  }
  if (!options.fetcher) assertLocalHttpHost(UNSUPPORTED_SERVICE_ROUTING_MESSAGE);
  const doFetch = options.fetcher ?? fetch;
  const response = await doFetch("/api/service-routing", {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    cache: "no-store",
    signal: options.signal,
    headers: {
      "Content-Type": "application/json",
      "X-Xray-Client": "service-routing",
      "Sec-Fetch-Site": "same-origin",
    },
    body: JSON.stringify(body),
  }).catch((err) => {
    if (options.signal?.aborted) throw err;
    throw Error(UNSUPPORTED_SERVICE_ROUTING_MESSAGE);
  });
  const contentType = response.headers?.get?.("content-type");
  if (contentType !== undefined && contentType !== null && !contentType.includes("application/json")) {
    throw Error(UNSUPPORTED_SERVICE_ROUTING_MESSAGE);
  }
  const data = await response.json().catch(() => {
    throw Error(UNSUPPORTED_SERVICE_ROUTING_MESSAGE);
  });
  if (!response.ok) {
    const msg = extractFailureMessage(data, UNSUPPORTED_SERVICE_ROUTING_MESSAGE);
    throw Error(msg ?? UNSUPPORTED_SERVICE_ROUTING_MESSAGE);
  }
  return parseServiceRoutingResult(data);
}

export type ServiceBatchRequestInput = {
  project: BatchProjectSpec;
  design?: ArchitectProject | null;
  previous?: ServiceBatchReport | null;
};

export async function requestServiceBatch(
  input: ServiceBatchRequestInput,
  options: ServiceTransportOptions = {},
): Promise<ServiceBatchResult> {
  const parsedProject = batchProjectSchema.safeParse(input.project);
  if (!parsedProject.success) {
    throw Error("Invalid multi-zone service batch project specification.");
  }
  const boundProject = input.design
    ? {
        ...parsedProject.data,
        zones: parsedProject.data.zones.map((z) => ({
          ...z,
          request: {
            ...z.request,
            design: { id: input.design!.id, revision: input.design!.revision },
          },
        })),
      }
    : parsedProject.data;
  const payload = {
    project: boundProject,
    ...(input.design !== undefined ? { design: input.design } : {}),
    ...(input.previous !== undefined ? { previous: input.previous } : {}),
  };
  if (options.tauriInvoker || hasTauriServiceBridge(options.hostWindow)) {
    const raw = await invokeTauriServiceRouting("service-batch", JSON.stringify(payload), options);
    return parseServiceBatchResult(raw);
  }
  if (!options.fetcher) assertLocalHttpHost(UNSUPPORTED_SERVICE_BATCH_MESSAGE);
  const doFetch = options.fetcher ?? fetch;
  const response = await doFetch("/api/service-batch", {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    cache: "no-store",
    signal: options.signal,
    headers: {
      "Content-Type": "application/json",
      "X-Xray-Client": "service-batch",
      "Sec-Fetch-Site": "same-origin",
    },
    body: JSON.stringify(payload),
  }).catch((err) => {
    if (options.signal?.aborted) throw err;
    throw Error(UNSUPPORTED_SERVICE_BATCH_MESSAGE);
  });
  const contentType = response.headers?.get?.("content-type");
  if (contentType !== undefined && contentType !== null && !contentType.includes("application/json")) {
    throw Error(UNSUPPORTED_SERVICE_BATCH_MESSAGE);
  }
  const data = await response.json().catch(() => {
    throw Error(UNSUPPORTED_SERVICE_BATCH_MESSAGE);
  });
  if (!response.ok) {
    const msg = extractFailureMessage(data, UNSUPPORTED_SERVICE_BATCH_MESSAGE);
    throw Error(msg ?? UNSUPPORTED_SERVICE_BATCH_MESSAGE);
  }
  return parseServiceBatchResult(data);
}

/** Deterministic 8-storey synthetic office coordination batch input (matching `service_batch_office.py`). */
export function buildOfficeBatchProject(revision: 1 | 2): BatchProjectSpec {
  const run = (
    runId: string,
    runTrade: RoutingSpec["services"][number]["trade"],
    start: [number, number, number],
    end: [number, number, number],
    runSize: [number, number, number],
  ): RoutingSpec["services"][number] => ({ id: runId, trade: runTrade, start, end, size: runSize });

  const zone = (
    zoneId: string,
    bounds: [[number, number, number], [number, number, number]],
    services: RoutingSpec["services"],
    obstacles: RoutingSpec["obstacles"],
    clearance = 50,
  ): BatchZoneSpec => ({
    id: zoneId,
    request: {
      schema: "xray.services/v1",
      units: "mm",
      bounds,
      clearance,
      bendCost: 100,
      services,
      obstacles,
    },
  });

  const zones: BatchZoneSpec[] = [
    zone(
      "Shaft",
      [[2700, 2500, 0], [3700, 3500, 28800]],
      [run("R1", "plumbing", [3200, 3000, 300], [3200, 3000, 28500], [260, 260, 260])],
      [],
      75,
    ),
  ];

  for (let floor = 1; floor <= 8; floor++) {
    const z = (floor - 1) * 3600 + 2900;
    const west = [
      run("D1", "hvac", [600, 3000, z], [7600, 3000, z], [400, 400, 240]),
      run("E1", "electrical", [500, 1400, z], [7500, 1400, z], [160, 160, 100]),
    ];
    const east = [
      run("P1", "plumbing", [6500, 400, z], [6500, 7700, z], [90, 90, 90]),
      run("F1", "fire", [8800, 400, z], [8800, 7700, z], [80, 80, 80]),
    ];
    const obstacles: RoutingSpec["obstacles"] = [];
    if (revision === 2 && floor === 4) {
      obstacles.push({ id: "Beam", box: [[5600, 2250, z - 500], [6000, 3750, z + 500]] });
    }
    if (revision === 2 && floor === 7) {
      obstacles.push({ id: "TerminalBlock", box: [[8600, 200, z - 150], [9000, 600, z + 150]] });
    }
    const levelTag = "L" + String(floor).padStart(2, "0");
    zones.push(zone(`${levelTag}-W`, [[0, 0, z - 500], [8000, 8000, z + 500]], west, []));
    zones.push(zone(`${levelTag}-E`, [[5500, 0, z - 500], [12000, 8000, z + 500]], east, obstacles));
  }

  return {
    schema: "xray.service-batch/v1",
    id: "SyntheticOffice",
    revision,
    units: "mm",
    zones,
  };
}

export function decodeBase64Utf8(base64: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(base64, "base64").toString("utf8");
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder("utf-8").decode(bytes);
}
