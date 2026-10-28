import { z } from "zod";
import { hvacRunIntersectsBeam } from "./hvacRunGeometry.ts";
import { coordinateHvacFittings, isFittingKind } from "./hvacFittings.ts";
import { HVAC_ESTIMATE_LABEL } from "./hvacPolicy.ts";

const id = z.string().trim().min(1).max(120);
const positive = z.number().finite().positive().max(1000000);
const coordinate = z.number().finite().min(-10000).max(10000);
export const hvacNodeSchema = z.object({ id, zone: id, kind: z.enum(["equipment", "junction", "reducer", "elbow", "tee", "damper", "diffuser", "pump", "valve", "pipe-terminal"]), x: coordinate, y: coordinate, z: coordinate,
  fitting: z.object({ reference: z.string().trim().max(120), radiusM: positive.nullable(), lengthM: positive.nullable() }).strict().optional(),
  lossPaths: z.array(z.object({ inletEdgeId: id, outletEdgeId: id, velocityEdgeId: id,
    coefficientK: z.number().finite().nonnegative().max(1000000).nullable(), reference: z.string().trim().max(1000) }).strict()).max(20).optional(),
  designAirflowLs: positive.nullable(), designPipeFlowLs: positive.nullable().optional(), measuredLs: z.number().finite().nonnegative().max(1000000).nullable().optional(), equipmentTag: z.string().max(120),
  // H-14: the equipment revision installed, and the revision, date and record of the test that
  // produced measuredLs. Blank means not stated; nothing is assumed to match.
  installedRevision: z.string().trim().max(120).optional(), testedRevision: z.string().trim().max(120).optional(),
  testedAt: z.string().trim().max(40).optional(), testReference: z.string().trim().max(1000).optional(),
  // H-05: the duty specified for this equipment beyond its design flow, and the unit selected
  // for it with its ratings and the source document they come from. Blank means not stated.
  specifiedPressurePa: positive.nullable().optional(), specifiedCoolingKw: positive.nullable().optional(), specifiedHeatingKw: positive.nullable().optional(),
  selectedManufacturer: z.string().trim().max(120).optional(), selectedModel: z.string().trim().max(120).optional(), selectionReference: z.string().trim().max(1000).optional(),
  ratedFlowLs: positive.nullable().optional(), ratedPressurePa: positive.nullable().optional(), ratedCoolingKw: positive.nullable().optional(), ratedHeatingKw: positive.nullable().optional() }).strict();
export const hvacEdgeSchema = z.object({ id, from: id, to: id, shape: z.enum(["rectangular", "round"]), widthM: positive, heightM: positive,
  service: z.enum(["duct", "pipe"]).optional(), innerDiameterM: positive.nullable().optional(), pipeFlowLs: positive.nullable().optional(),
  fluidDensityKgM3: positive.nullable().optional(), darcyFrictionFactor: z.number().finite().positive().max(1).nullable().optional(), pressureSourceReference: z.string().trim().max(1000).optional(),
  insulationM: z.number().finite().nonnegative().max(10), availablePlenumM: positive.nullable(), airflowLs: positive.nullable(), pressureAllowancePaPerM: positive.nullable(),
  // H-03: a checked design calculation's own figures for this run, the tolerance the designer
  // allows and the calculation's reference. Blank means not checked.
  checkedVelocityMs: positive.nullable().optional(), checkedLossPa: positive.nullable().optional(), checkedTolerancePercent: positive.nullable().optional(), checkedReference: z.string().trim().max(1000).optional() }).strict().superRefine((edge, ctx) => {
    if (edge.service !== "pipe") return;
    if (edge.shape !== "round") ctx.addIssue({ code: "custom", path: ["shape"], message: "Pipe runs require a round outside diameter." });
    if (edge.innerDiameterM != null && edge.innerDiameterM > edge.widthM) ctx.addIssue({ code: "custom", path: ["innerDiameterM"], message: "Inside diameter cannot exceed outside diameter." });
  });
export const hvacBeamSchema = z.object({ id, min: z.tuple([coordinate, coordinate, coordinate]), max: z.tuple([coordinate, coordinate, coordinate]) }).strict().refine(b => b.min.every((v, i) => v < b.max[i]), "Beam bounds must have positive dimensions.");
// H-12: a maintenance clearance is the access space a piece of equipment needs, declared as a box
// in the network's coordinates with the source it was taken from (a manufacturer's sheet, a plant
// layout). The tool selects no clearance and encodes no standard: the box is always the user's.
export const hvacClearanceSchema = z.object({ id, equipmentId: id, purpose: z.string().trim().min(1).max(200), reference: z.string().trim().min(1).max(1000),
  min: z.tuple([coordinate, coordinate, coordinate]), max: z.tuple([coordinate, coordinate, coordinate]) }).strict().refine(b => b.min.every((v, i) => v < b.max[i]), "Clearance bounds must have positive dimensions.");
export const hvacNetworkSchema = z.object({ reference: id, evidence: z.enum(["declared", "sample"]), occupancy: z.enum(["residential", "commercial"]),
  nodes: z.array(hvacNodeSchema).min(1).max(100), edges: z.array(hvacEdgeSchema).min(1).max(200), beams: z.array(hvacBeamSchema).max(100),
  clearances: z.array(hvacClearanceSchema).max(100).optional() }).strict();
export type HvacNetwork = z.infer<typeof hvacNetworkSchema>;
export type HvacEdge = HvacNetwork["edges"][number];
export type NetworkIssue = { code: "duplicate-id" | "missing-node" | "zero-length" | "disconnected" | "transition" | "plenum" | "beam" | "unknown-plenum" | "service" | "fitting" | "fitting-beam" | "fitting-plenum" | "clearance-obstructed" | "clearance-equipment"; target: string; message: string };
export type ClearanceObstruction = { kind: "run" | "fitting" | "beam" | "clearance"; id: string };
type Box = { min: readonly number[]; max: readonly number[] };
// Boxes that share any volume or a face: touching counts, as it does for the beam checks.
const boxesMeet = (a: Box, b: Box) => a.min.every((v, i) => v <= b.max[i] && a.max[i] >= b.min[i]);
export const isPipeNode = (kind: HvacNetwork["nodes"][number]["kind"]) => ["pump", "valve", "pipe-terminal"].includes(kind);
const supports = (kind: HvacNetwork["nodes"][number]["kind"], service: "duct" | "pipe") => kind === "junction" || isFittingKind(kind) || isPipeNode(kind) === (service === "pipe");

export function evaluateHvacNetwork(input: unknown) {
  const network = hvacNetworkSchema.parse(input);
  const issues: NetworkIssue[] = [];
  const add = (code: NetworkIssue["code"], target: string, message: string) => issues.push({ code, target, message });
  for (const collection of [network.nodes, network.edges, network.beams, network.clearances ?? []]) {
    const seen = new Set<string>();
    for (const item of collection) { if (seen.has(item.id)) add("duplicate-id", item.id, "Identifiers must be unique within each schedule."); seen.add(item.id); }
  }
  const nodes = new Map(network.nodes.map(n => [n.id, n]));
  const coordinated = coordinateHvacFittings(network);
  for (const issue of coordinated.issues) add("fitting", issue.target, issue.message);
  for (const fitting of coordinated.fittings) {
    for (const beam of network.beams) if (beam.min.every((v, i) => v <= fitting.bounds.max[i] && beam.max[i] >= fitting.bounds.min[i])) {
      fitting.clash = true; add("fitting-beam", fitting.id, `Potential fitting clash with beam ${beam.id}; conservative fitting bounds require review.`);
    }
    const clearances = network.edges.filter(e => fitting.ports.some(p => p.edgeId === e.id)).map(e => e.availablePlenumM);
    if (clearances.some(v => v === null)) add("unknown-plenum", fitting.id, "Fitting ceiling void is incomplete; full clearance has not been checked.");
    const known = clearances.filter((v): v is number => v !== null);
    if (known.length && fitting.bounds.max[1] - fitting.bounds.min[1] > Math.min(...known)) {
      fitting.clash = true; add("fitting-plenum", fitting.id, "Conservative fitting height exceeds an entered ceiling void; review the fitting clearance.");
    }
  }
  const adjacency = new Map(network.nodes.map(n => [n.id, [] as { id: string; service: "duct" | "pipe" }[]]));
  const runs = network.edges.map(edge => {
    const a = nodes.get(edge.from), b = nodes.get(edge.to);
    const height = edge.shape === "round" ? edge.widthM : edge.heightM;
    const service = edge.service ?? "duct";
    const areaM2 = service === "pipe" ? edge.innerDiameterM == null ? null : Math.PI * edge.innerDiameterM ** 2 / 4 : edge.shape === "round" ? Math.PI * edge.widthM ** 2 / 4 : edge.widthM * height;
    const lengthM = a && b ? Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : null;
    const start = a ? coordinated.ports.get(a.id)?.get(edge.id) ?? [a.x, a.y, a.z] as [number, number, number] : null;
    const end = b ? coordinated.ports.get(b.id)?.get(edge.id) ?? [b.x, b.y, b.z] as [number, number, number] : null;
    if (!a || !b) add("missing-node", edge.id, "Both ends must reference existing nodes.");
    else {
      if (supports(a.kind, service) && supports(b.kind, service)) {
        adjacency.get(a.id)!.push({ id: b.id, service }); adjacency.get(b.id)!.push({ id: a.id, service });
      } else add("service", edge.id, "Run service does not match its connected equipment or terminal.");
      if (!lengthM) add("zero-length", edge.id, "Run endpoints must occupy different positions.");
      for (const beam of network.beams) {
        if (hvacRunIntersectsBeam(start!, end!, edge.widthM, height, edge.insulationM, beam)) add("beam", edge.id, edge.shape === "round"
          ? `Potential clash with beam ${beam.id}; round run checked with a conservative enclosing box.`
          : `Insulated rectangular envelope intersects beam ${beam.id} (including touching faces). Review declared geometry.`);
      }
    }
    if (edge.availablePlenumM === null) add("unknown-plenum", edge.id, "Ceiling void is unknown; clearance has not been checked.");
    else if (height + 2 * edge.insulationM > edge.availablePlenumM) add("plenum", edge.id, "Insulated run height exceeds the entered ceiling void.");
    return { ...edge, lengthM, areaM2, outerHeightM: height + 2 * edge.insulationM, start, end, straightLengthM: start && end ? Math.hypot(...end.map((v, i) => v - start[i])) : null };
  });
  // H-12: each declared maintenance clearance against the run envelopes, fitting bounds, beams
  // and the other declared clearances. Equipment with no declared clearance is listed as not
  // checked rather than passed.
  const clearances = network.clearances ?? [];
  const zones = clearances.map(zone => {
    const obstructions: ClearanceObstruction[] = [];
    const equipment = nodes.get(zone.equipmentId);
    if (!equipment || equipment.kind !== "equipment" && equipment.kind !== "pump") add("clearance-equipment", zone.id, `Clearance names ${zone.equipmentId}, which is not declared equipment or a pump; it is not tied to anything.`);
    for (const run of runs) if (run.start && run.end && hvacRunIntersectsBeam(run.start, run.end, run.widthM, run.shape === "round" ? run.widthM : run.heightM, run.insulationM, { min: zone.min, max: zone.max })) obstructions.push({ kind: "run", id: run.id });
    for (const fitting of coordinated.fittings) if (boxesMeet(fitting.bounds, zone)) obstructions.push({ kind: "fitting", id: fitting.id });
    for (const beam of network.beams) if (boxesMeet(beam, zone)) obstructions.push({ kind: "beam", id: beam.id });
    for (const other of clearances) if (other !== zone && other.id !== zone.id && boxesMeet(other, zone)) obstructions.push({ kind: "clearance", id: other.id });
    if (obstructions.length) add("clearance-obstructed", zone.id, `Maintenance clearance for ${zone.equipmentId} (${zone.purpose}) is entered by ${obstructions.map(o => `${o.kind} ${o.id}`).join(", ")}.`);
    return { id: zone.id, equipmentId: zone.equipmentId, purpose: zone.purpose, reference: zone.reference, min: zone.min, max: zone.max, obstructions, status: obstructions.length ? "obstructed" as const : "clear" as const };
  });
  const declaredFor = new Set(clearances.map(zone => zone.equipmentId));
  const maintenance = { zones, undeclaredEquipment: network.nodes.filter(n => (n.kind === "equipment" || n.kind === "pump") && !declaredFor.has(n.id)).map(n => n.id) };
  const reached = new Set<string>();
  for (const service of ["duct", "pipe"] as const) {
    const visited = new Set<string>();
    const queue = network.nodes.filter(n => n.kind === (service === "pipe" ? "pump" : "equipment")).map(n => n.id);
    for (let i = 0; i < queue.length; i++) { const current = queue[i]; if (visited.has(current)) continue; visited.add(current); reached.add(current); queue.push(...(adjacency.get(current) ?? []).filter(next => next.service === service && !visited.has(next.id)).map(next => next.id)); }
  }
  for (const node of network.nodes) {
    if (!reached.has(node.id)) add("disconnected", node.id, "Node has no connection to matching air equipment or a pump.");
    const attached = network.edges.filter(e => e.from === node.id || e.to === node.id);
    if (new Set(attached.map(e => e.service ?? "duct")).size > 1) add("service", node.id, "Duct and pipe runs cannot share a fluid connection; use separate nodes.");
    const dimensions = new Set(attached.map(e => `${e.shape}:${e.widthM}:${e.shape === "round" ? e.widthM : e.heightM}`));
    if (dimensions.size > 1 && node.kind !== "reducer") add("transition", node.id, "Different duct dimensions meet without an explicit reducer.");
  }
  return { status: "draft-unverified" as const, estimateLabel: HVAC_ESTIMATE_LABEL, verifiedQuoteEligible: false as const, network, runs, fittings: coordinated.fittings, maintenance, issues };
}
