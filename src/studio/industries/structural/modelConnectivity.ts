import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL, STRUCTURAL_SCOPE_RULE } from "./structuralPolicy.ts";

const text = z.string().trim().min(1);
const coordinate = z.number().finite().min(-1_000_000).max(1_000_000);

const nodeSchema = z.object({ nodeId: text, x: coordinate, y: coordinate, z: coordinate }).strict();
const memberSchema = z.object({ memberId: text, startNodeId: text, endNodeId: text }).strict();

export const modelInputSchema = z.object({
  nodes: z.array(nodeSchema).min(1),
  members: z.array(memberSchema),
}).strict();

export type ModelIssue =
  | { kind: "duplicate-node-id"; nodeId: string }
  | { kind: "duplicate-member-id"; memberId: string }
  | { kind: "member-has-unknown-node"; memberId: string; nodeId: string }
  | { kind: "zero-length-member"; memberId: string }
  | { kind: "coincident-nodes"; nodeIds: string[] }
  | { kind: "node-with-no-member"; nodeId: string }
  | { kind: "disconnected-model"; components: string[][] };

/**
 * Checks an analytical model's connectivity as supplied: duplicate ids, members that name a node that
 * does not exist, members of zero length (same node at both ends, or end nodes at identical coordinates),
 * different nodes at identical coordinates, nodes no member uses, and parts that are not connected to each
 * other. Coordinates are compared for exact equality as supplied; nothing is snapped or merged. Member
 * length is the straight-line distance between its end nodes in the supplied units. This is a graph and
 * geometry check, not an analysis: it assigns no section, material, support or load.
 */
export function checkStructuralModelDraft(input: unknown) {
  const parsed = modelInputSchema.parse(input);
  const issues: ModelIssue[] = [];

  const nodes = new Map<string, (typeof parsed.nodes)[number]>();
  for (const node of parsed.nodes) {
    if (nodes.has(node.nodeId)) issues.push({ kind: "duplicate-node-id", nodeId: node.nodeId });
    else nodes.set(node.nodeId, node);
  }

  const byPosition = new Map<string, string[]>();
  for (const node of nodes.values()) {
    const key = `${node.x}|${node.y}|${node.z}`;
    byPosition.set(key, [...(byPosition.get(key) ?? []), node.nodeId]);
  }
  for (const ids of byPosition.values()) if (ids.length > 1) issues.push({ kind: "coincident-nodes", nodeIds: ids });

  const memberIds = new Set<string>();
  const used = new Set<string>();
  const adjacency = new Map<string, Set<string>>();
  for (const id of nodes.keys()) adjacency.set(id, new Set());
  let totalLength = 0;
  const members: Array<{ memberId: string; lengthM: number }> = [];
  for (const member of parsed.members) {
    if (memberIds.has(member.memberId)) {
      issues.push({ kind: "duplicate-member-id", memberId: member.memberId });
      continue;
    }
    memberIds.add(member.memberId);
    const start = nodes.get(member.startNodeId);
    const end = nodes.get(member.endNodeId);
    let unknown = false;
    for (const [id, found] of [[member.startNodeId, start], [member.endNodeId, end]] as const) {
      if (!found) {
        issues.push({ kind: "member-has-unknown-node", memberId: member.memberId, nodeId: id });
        unknown = true;
      }
    }
    if (unknown || !start || !end) continue;
    used.add(start.nodeId);
    used.add(end.nodeId);
    adjacency.get(start.nodeId)!.add(end.nodeId);
    adjacency.get(end.nodeId)!.add(start.nodeId);
    const identical = start.x === end.x && start.y === end.y && start.z === end.z;
    if (start.nodeId === end.nodeId || identical) {
      issues.push({ kind: "zero-length-member", memberId: member.memberId });
      continue;
    }
    const length = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
    totalLength += length;
    members.push({ memberId: member.memberId, lengthM: length });
  }

  for (const id of nodes.keys()) if (!used.has(id)) issues.push({ kind: "node-with-no-member", nodeId: id });

  // Connected components over nodes that at least one member uses.
  const seen = new Set<string>();
  const components: string[][] = [];
  for (const id of nodes.keys()) {
    if (!used.has(id) || seen.has(id)) continue;
    const stack = [id];
    const component: string[] = [];
    seen.add(id);
    while (stack.length) {
      const current = stack.pop()!;
      component.push(current);
      for (const next of adjacency.get(current)!) if (!seen.has(next)) { seen.add(next); stack.push(next); }
    }
    components.push(component.sort());
  }
  if (components.length > 1) issues.push({ kind: "disconnected-model", components });

  return {
    status: "draft-unverified" as const,
    estimateLabel: STRUCTURAL_ESTIMATE_LABEL,
    scopeRule: STRUCTURAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "structural-model-connectivity-v1" as const,
    nodeCount: nodes.size,
    memberCount: members.length,
    totalMemberLength: members.length === 0 ? null : totalLength,
    members,
    componentCount: components.length,
    consistent: issues.length === 0,
    issues,
    exclusions: ["sections and materials", "supports and restraints", "loads", "stability", "analysis"] as const,
  };
}
