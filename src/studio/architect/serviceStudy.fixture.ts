import { createHash } from "node:crypto";
import { emptyProject } from "./model.ts";
import { serviceRoutingBody, type RoutingSpec } from "./serviceRouting.ts";
import { createServiceStudy, parseServiceStudy } from "./serviceStudy.ts";

// Separate implementation of the protocol's sorted ASCII request digest for these integer fixtures.
function digest(value: unknown) {
  const text = JSON.stringify(value, (_, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
  return createHash("sha256").update(text.replace(/[^\x20-\x7e]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"))).digest("hex");
}

export function serviceFixture(project = emptyProject("room-Δ"), endY = 800) {
  const spec: RoutingSpec = {
    schema: "xray.services/v1", units: "mm", bounds: [[0, 0, 0], [1000, 1000, 1000]], clearance: 20, bendCost: 10,
    obstacles: [], services: [{ id: "H1", trade: "hvac", size: [100, 100, 80],
      start: [100, 200, 300], via: [[300, 200, 300], [500, 200, 300]], end: [700, endY, 300] }],
  };
  const s = spec.services[0];
  const row = { ...s, status: "routed", points: [s.start, ...s.via!, [700, 200, 300], s.end], bends: 1, lengthMm: 400 + endY };
  const { request } = serviceRoutingBody(spec, project);
  const report = {
    schema: "xray.service-report/v1", units: "mm", design: { id: project.id, revision: project.revision },
    hashBasis: "canonical-json-sorted-ascii", inputSha256: digest(request), designSha256: digest(project),
    bounds: spec.bounds, clearance: spec.clearance, bendCost: spec.bendCost, scope: "Study", status: "routed",
    blocked: [], obstacles: [], services: [row], routedLengthMm: row.lengthMm,
  };
  return { project, spec, report, row };
}

export function validatedStudy(project: ReturnType<typeof emptyProject>, endY = 800) {
  const { spec, report } = serviceFixture(project, endY);
  return parseServiceStudy(JSON.parse(JSON.stringify(createServiceStudy(project, spec, report))));
}
