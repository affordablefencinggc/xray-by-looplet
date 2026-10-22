import { z } from "zod";
import { PLUMBING_ESTIMATE_LABEL, PLUMBING_SCOPE_RULE } from "./plumbingPolicy.ts";

const text = z.string().trim().min(1);
const MAX = Number.MAX_SAFE_INTEGER;

// Every operand is a positive, finite quantity capped at the safe-integer ceiling and
// carries the reference the designer took it from.
const operand = z.object({
  value: z.number().finite().positive().max(MAX),
  sourceReference: text,
}).strict();

const riserSchema = z.object({
  riserId: text,
  // The service the riser serves, and the branch it belongs to.
  service: text,
  branchId: text,
  // The node the riser appears as in the schematic.
  nodeId: text,
  nominalDiameterMm: operand,
  insulationLengthM: operand.optional(),
}).strict();

const fixtureSchema = z.object({
  fixtureId: text,
  riserId: text,
  branchId: text,
  loadingUnits: operand,
}).strict();

const runSchema = z.object({
  runId: text,
  riserId: text,
  material: text,
  nominalDiameterMm: operand,
  lengthM: operand,
}).strict();

const schematicSchema = z.object({
  nodes: z.array(z.object({ nodeId: text }).strict()).min(1),
  pipes: z.array(z.object({ pipeId: text, fromNodeId: text, toNodeId: text }).strict()).min(1),
}).strict();

export const scheduleConsistencyInputSchema = z.object({
  risers: z.array(riserSchema).min(1),
  fixtures: z.array(fixtureSchema).min(1),
  runs: z.array(runSchema).min(1),
  schematic: schematicSchema,
}).strict();

export type ScheduleConsistencyIssue =
  | { kind: "duplicate-riser-id"; riserId: string }
  | { kind: "duplicate-fixture-id"; fixtureId: string }
  | { kind: "duplicate-run-id"; runId: string }
  | { kind: "fixture-on-undeclared-riser"; fixtureId: string; riserId: string }
  | { kind: "run-on-undeclared-riser"; runId: string; riserId: string }
  | { kind: "riser-without-fixtures-or-runs"; riserId: string }
  | { kind: "fixture-branch-disagrees"; fixtureId: string; riserBranchId: string; fixtureBranchId: string }
  | { kind: "run-diameter-disagrees"; runId: string; riserDiameterMm: number; runDiameterMm: number }
  | { kind: "riser-not-in-schematic"; riserId: string; nodeId: string }
  | { kind: "schematic-node-unused"; nodeId: string };

/**
 * Checks that the plumbing representations agree with each other: the riser schedule,
 * the fixture schedule, the pipe takeoff and the schematic. A change to a riser has to
 * show up in every representation, so a fixture on a riser the schedule does not declare,
 * a fixture whose branch disagrees with its riser's, a takeoff run whose diameter has
 * drifted from its riser's, a riser that never reaches the schematic and a schematic node
 * no riser claims are all reported.
 *
 * This is a consistency check over what the practitioner supplied. It does not design a
 * riser, does not select a pipe, and does not establish that any of the representations is
 * right.
 */
export function checkScheduleConsistencyDraft(input: unknown) {
  const parsed = scheduleConsistencyInputSchema.parse(input);
  const issues: ScheduleConsistencyIssue[] = [];

  const seenRisers = new Set<string>();
  const risers = new Map<string, typeof parsed.risers[number]>();
  for (const riser of parsed.risers) {
    if (seenRisers.has(riser.riserId)) {
      issues.push({ kind: "duplicate-riser-id", riserId: riser.riserId });
      continue;
    }
    seenRisers.add(riser.riserId);
    risers.set(riser.riserId, riser);
  }

  const seenFixtures = new Set<string>();
  const fixtures: Array<{
    fixtureId: string;
    riserId: string;
    branchId: string;
    loadingUnits: number;
    onDeclaredRiser: boolean;
  }> = [];
  for (const fixture of parsed.fixtures) {
    if (seenFixtures.has(fixture.fixtureId)) {
      issues.push({ kind: "duplicate-fixture-id", fixtureId: fixture.fixtureId });
      continue;
    }
    seenFixtures.add(fixture.fixtureId);
    const riser = risers.get(fixture.riserId);
    if (!riser) {
      issues.push({ kind: "fixture-on-undeclared-riser", fixtureId: fixture.fixtureId, riserId: fixture.riserId });
    } else if (riser.branchId !== fixture.branchId) {
      issues.push({
        kind: "fixture-branch-disagrees",
        fixtureId: fixture.fixtureId,
        riserBranchId: riser.branchId,
        fixtureBranchId: fixture.branchId,
      });
    }
    fixtures.push({
      fixtureId: fixture.fixtureId,
      riserId: fixture.riserId,
      branchId: fixture.branchId,
      loadingUnits: fixture.loadingUnits.value,
      onDeclaredRiser: riser !== undefined,
    });
  }

  const seenRuns = new Set<string>();
  const runs: Array<{
    runId: string;
    riserId: string;
    material: string;
    nominalDiameterMm: number;
    lengthM: number;
    onDeclaredRiser: boolean;
  }> = [];
  for (const run of parsed.runs) {
    if (seenRuns.has(run.runId)) {
      issues.push({ kind: "duplicate-run-id", runId: run.runId });
      continue;
    }
    seenRuns.add(run.runId);
    const riser = risers.get(run.riserId);
    if (!riser) {
      issues.push({ kind: "run-on-undeclared-riser", runId: run.runId, riserId: run.riserId });
    } else if (riser.nominalDiameterMm.value !== run.nominalDiameterMm.value) {
      issues.push({
        kind: "run-diameter-disagrees",
        runId: run.runId,
        riserDiameterMm: riser.nominalDiameterMm.value,
        runDiameterMm: run.nominalDiameterMm.value,
      });
    }
    runs.push({
      runId: run.runId,
      riserId: run.riserId,
      material: run.material,
      nominalDiameterMm: run.nominalDiameterMm.value,
      lengthM: run.lengthM.value,
      onDeclaredRiser: riser !== undefined,
    });
  }

  // A riser that neither a fixture nor a run reaches carries nothing.
  for (const riser of risers.values()) {
    const used = fixtures.some((fixture) => fixture.riserId === riser.riserId) || runs.some((run) => run.riserId === riser.riserId);
    if (!used) issues.push({ kind: "riser-without-fixtures-or-runs", riserId: riser.riserId });
  }

  // The schematic has to know the risers, and a node no riser claims and no pipe
  // touches is a leftover.
  const schematicNodeIds = new Set(parsed.schematic.nodes.map((node) => node.nodeId));
  const pipeNodeIds = new Set(parsed.schematic.pipes.flatMap((pipe) => [pipe.fromNodeId, pipe.toNodeId]));
  const claimedNodeIds = new Set<string>();
  for (const riser of risers.values()) {
    claimedNodeIds.add(riser.nodeId);
    if (!schematicNodeIds.has(riser.nodeId)) {
      issues.push({ kind: "riser-not-in-schematic", riserId: riser.riserId, nodeId: riser.nodeId });
    }
  }
  for (const nodeId of schematicNodeIds) {
    if (!claimedNodeIds.has(nodeId) && !pipeNodeIds.has(nodeId)) issues.push({ kind: "schematic-node-unused", nodeId });
  }

  const riserList = [...risers.values()].map((riser) => {
    const riserFixtures = fixtures.filter((fixture) => fixture.riserId === riser.riserId);
    const riserRuns = runs.filter((run) => run.riserId === riser.riserId);
    return {
      riserId: riser.riserId,
      service: riser.service,
      branchId: riser.branchId,
      nodeId: riser.nodeId,
      nominalDiameterMm: riser.nominalDiameterMm.value,
      insulationLengthM: riser.insulationLengthM?.value ?? null,
      fixtureIds: riserFixtures.map((fixture) => fixture.fixtureId),
      runIds: riserRuns.map((run) => run.runId),
      totalLoadingUnits: riserFixtures.reduce((sum, fixture) => sum + fixture.loadingUnits, 0),
      totalPipeLengthM: riserRuns.reduce((sum, run) => sum + run.lengthM, 0),
    };
  });

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-schedule-consistency-v1" as const,
    risers: riserList,
    fixtures,
    runs,
    schematic: {
      nodeIds: [...schematicNodeIds].sort(),
      pipeCount: parsed.schematic.pipes.length,
    },
    totals: {
      riserCount: riserList.length,
      fixtureCount: fixtures.length,
      runCount: runs.length,
      totalLoadingUnits: fixtures.reduce((sum, fixture) => sum + fixture.loadingUnits, 0),
      totalPipeLengthM: runs.reduce((sum, run) => sum + run.lengthM, 0),
    },
    consistent: issues.length === 0,
    issues,
    exclusions: [
      "riser design, stack sizing and drainage stack capacity",
      "pipe material selection and support spacing",
      "schematic generation, connectivity analysis and clash detection",
      "fixture selection, hydraulic design and demand factors",
      "certification that any representation matches the installed work",
    ] as const,
  };
}
