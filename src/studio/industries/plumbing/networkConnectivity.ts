import { z } from "zod";
import { PLUMBING_ESTIMATE_LABEL, PLUMBING_SCOPE_RULE } from "./plumbingPolicy.ts";

const text = z.string().trim().min(1);

// A node is only ever a node id. Nothing else is known about it: no level, no
// fixture, no demand. A pipe is only a pair of node ids, so the module stays a
// graph check with no hydraulics in it at all.
const nodeSchema = z.object({
  nodeId: text,
}).strict();

const pipeSchema = z.object({
  pipeId: text,
  fromNodeId: text,
  toNodeId: text,
}).strict();

export const plumbingNetworkInputSchema = z.object({
  nodes: z.array(nodeSchema).min(1),
  pipes: z.array(pipeSchema).min(1),
}).strict();

export type PlumbingNetworkInput = z.infer<typeof plumbingNetworkInputSchema>;

export type PlumbingNetworkComponent = {
  nodeIds: string[];
};

export type PlumbingNetworkIssue =
  | { kind: "duplicate-node-id"; nodeId: string }
  | { kind: "duplicate-pipe-id"; pipeId: string }
  | { kind: "unknown-node"; pipeId: string; nodeId: string }
  | { kind: "self-loop"; pipeId: string; nodeId: string }
  | { kind: "disconnected-components"; componentCount: number; components: PlumbingNetworkComponent[] };

// The identity kinds are the ones that describe a fault in the supplied records
// themselves. A split network is a topology report, not an identity fault.
const IDENTITY_ISSUE_KINDS: ReadonlySet<PlumbingNetworkIssue["kind"]> = new Set([
  "duplicate-node-id",
  "duplicate-pipe-id",
  "unknown-node",
  "self-loop",
]);

/**
 * Checks the connectivity of a plumbing network described by nodes and pipes.
 * The first occurrence of a node id defines the node and the first occurrence of
 * a pipe id defines the pipe; later repeats are reported, never merged.
 * A pipe that names a node that is not declared reports that unknown node and
 * creates nothing. A pipe whose two ends are the same node is a self loop and
 * joins nothing. Neither of those merges two components.
 * Components are reported for every declared node, including a node no pipe
 * touches, and the result is deterministic: node ids sorted inside each
 * component and components ordered by their first node id.
 * This reads the supplied graph only. It says nothing about flow, pressure,
 * sizing, gradient or compliance.
 */
export function checkPlumbingNetworkDraft(input: unknown) {
  const parsed = plumbingNetworkInputSchema.parse(input);
  const issues: PlumbingNetworkIssue[] = [];

  // A repeat of a node id is a fault in the record, not a second node.
  const nodeIds = new Set<string>();
  for (const node of parsed.nodes) {
    if (nodeIds.has(node.nodeId)) {
      issues.push({ kind: "duplicate-node-id", nodeId: node.nodeId });
      continue;
    }
    nodeIds.add(node.nodeId);
  }

  // A repeat of a pipe id is a fault in the record too. The first pipe of that id
  // stands and the repeat is dropped rather than counted twice.
  const pipeIds = new Set<string>();
  const neighbours = new Map<string, Set<string>>();
  for (const nodeId of nodeIds) neighbours.set(nodeId, new Set<string>());

  for (const pipe of parsed.pipes) {
    if (pipeIds.has(pipe.pipeId)) {
      issues.push({ kind: "duplicate-pipe-id", pipeId: pipe.pipeId });
      continue;
    }
    pipeIds.add(pipe.pipeId);

    // An end that names no declared node is reported once for that id.
    const unknownEnds = new Set<string>();
    if (!nodeIds.has(pipe.fromNodeId)) unknownEnds.add(pipe.fromNodeId);
    if (!nodeIds.has(pipe.toNodeId)) unknownEnds.add(pipe.toNodeId);
    for (const nodeId of unknownEnds) {
      issues.push({ kind: "unknown-node", pipeId: pipe.pipeId, nodeId });
    }

    if (pipe.fromNodeId === pipe.toNodeId) {
      // Both ends name one node, so the pipe joins nothing and joins nothing to
      // itself. It is reported even when that node was never declared.
      issues.push({ kind: "self-loop", pipeId: pipe.pipeId, nodeId: pipe.fromNodeId });
      continue;
    }

    // An unknown end is not a node, so the pipe joins nothing and creates nothing.
    if (unknownEnds.size > 0) continue;

    neighbours.get(pipe.fromNodeId)!.add(pipe.toNodeId);
    neighbours.get(pipe.toNodeId)!.add(pipe.fromNodeId);
  }

  // Walk the joined nodes. Every declared node belongs to a component, even one
  // no pipe touches, so an isolated node is a component of its own.
  const visited = new Set<string>();
  const components: PlumbingNetworkComponent[] = [];
  for (const nodeId of nodeIds) {
    if (visited.has(nodeId)) continue;
    const memberIds: string[] = [];
    const stack = [nodeId];
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (visited.has(current)) continue;
      visited.add(current);
      memberIds.push(current);
      for (const neighbour of neighbours.get(current)!) {
        if (!visited.has(neighbour)) stack.push(neighbour);
      }
    }
    memberIds.sort();
    components.push({ nodeIds: memberIds });
  }
  // Order the components by their first node id so the same graph always reports
  // the same way.
  components.sort((a, b) => (a.nodeIds[0] < b.nodeIds[0] ? -1 : a.nodeIds[0] > b.nodeIds[0] ? 1 : 0));

  if (components.length > 1) {
    issues.push({
      kind: "disconnected-components",
      componentCount: components.length,
      components,
    });
  }

  const hasIdentityIssue = issues.some((issue) => IDENTITY_ISSUE_KINDS.has(issue.kind));

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-network-connectivity-v1" as const,
    nodeCount: nodeIds.size,
    pipeCount: pipeIds.size,
    components,
    // Connected means one component and no fault in the supplied records.
    connected: components.length === 1 && !hasIdentityIssue,
    issues,
    exclusions: [
      "hydraulics: flow, pressure, head and velocity",
      "pipe sizing, gradient and loss checking",
      "levels, inverts and drainage falls",
      "material, joint, support and containment specification",
      "topology not stated by the supplied node and pipe records",
      "code, standard and compliance verification",
    ] as const,
  };
}
