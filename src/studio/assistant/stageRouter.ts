/**
 * Progressive Stage-Scoped Tool Disclosure (Phase 3 of X-Ray's MCP Control Plane).
 *
 * Keeps the active model toolset focused on the current workflow stage (`core` + active stage)
 * instead of dumping 49 tools on every turn, emits live MCP `notifications/tools/list_changed`
 * on stage switches, and returns structured `stage-mismatch` steering if a model attempts an
 * off-stage tool call.
 */
import type { Pane } from "../store.ts";
import { getToolContract, GOVERNED_TOOL_CONTRACTS, type ToolStage } from "./toolRegistry.ts";
import type { ProjectGateVector } from "./gateEngine.ts";

export type ActiveToolStage = "all" | ToolStage;

export const ACTIVE_TOOL_STAGES: readonly ActiveToolStage[] = [
  "all",
  "core",
  "site",
  "design",
  "takeoff",
  "coord",
  "cost",
  "handover",
] as const;

export const STAGE_BRIEFS: Readonly<Record<ActiveToolStage, string>> = {
  all: "Full workspace toolset active. Prefer switching to a focused stage (site, design, takeoff, coord, cost, handover) for multi-step work.",
  core: "Core inspection, readiness gates, memory, attachments, and stage switching. Call switch_stage before domain edits.",
  site: "Site & survey intake: lot/plan, council, datum, overlays, setbacks, height/site-cover caps. Keep surveySigned false unless verified surveyor sign-off was supplied.",
  design: "2D/3D architectural authoring in millimetres, hosted openings, plan-trace rebuilds, Model viewer mounting, and visual captures.",
  takeoff: "Sheet register management, ground-truth two-point calibration, measured run tracing, and draft trade arithmetic.",
  coord: "BCF 2.1 coordination issues, engineering holds, IFC part references, and comment threads.",
  cost: "Price book inspection/import, typed priced estimate lines (explicit GST basis), and Checks scope completeness checklist.",
  handover: "Final exports (DXF, IFC, drawing/material PDF, sheet register) and lossless v4 workspace backups.",
};

export type StageMismatchPacket = {
  status: "stage-mismatch";
  requestedTool: string;
  activeStage: ActiveToolStage;
  requiredStage: ToolStage;
  reason: string;
  next: {
    tool: "switch_stage";
    args: { stage: ToolStage };
  };
};

export type StageTransitionReceipt = {
  ok: true;
  previousStage: ActiveToolStage;
  activeStage: ActiveToolStage;
  stageBrief: string;
  exposedToolCount: number;
  exposedTools: string[];
  gateWarnings: Array<{ gate: string; status: string; reason: string }>;
  nextAllowedTools: string[];
};

export function defaultStageForPane(pane: Pane): ActiveToolStage {
  switch (pane) {
    case "sketch":
    case "model":
    case "render":
    case "components":
      return "design";
    case "sheets":
    case "measure":
      return "takeoff";
    case "cost":
    case "review":
      return "cost";
    case "proof":
      return "handover";
    case "overview":
    default:
      return "all";
  }
}

/** Returns whether a tool is exposed under the active stage. Core tools are always exposed. */
export function isToolExposedInStage(toolName: string, activeStage: ActiveToolStage): boolean {
  if (activeStage === "all") return true;
  const contract = getToolContract(toolName);
  if (!contract) return true;
  return contract.stage === "core" || contract.stage === activeStage;
}

/** Filters any tool list to core + active stage (or all tools when stage === "all"). */
export function filterToolsForStage<T extends { name: string }>(
  tools: readonly T[],
  activeStage: ActiveToolStage,
): T[] {
  if (activeStage === "all") return [...tools];
  return tools.filter(tool => isToolExposedInStage(tool.name, activeStage));
}

/** Returns a structured steering packet if a tool is called while outside its active stage. */
export function checkStageToolScope(
  toolName: string,
  activeStage: ActiveToolStage,
): StageMismatchPacket | null {
  if (activeStage === "all") return null;
  const contract = getToolContract(toolName);
  if (!contract || contract.stage === "core" || contract.stage === activeStage) return null;
  return {
    status: "stage-mismatch",
    requestedTool: toolName,
    activeStage,
    requiredStage: contract.stage,
    reason: `Tool "${toolName}" belongs to stage "${contract.stage}", but the active MCP stage is "${activeStage}". Call switch_stage first.`,
    next: {
      tool: "switch_stage",
      args: { stage: contract.stage },
    },
  };
}

/** Evaluates a stage transition and attaches any relevant live G0..G5 gate warnings. */
export function evaluateStageTransition(
  previousStage: ActiveToolStage,
  targetStage: ActiveToolStage,
  gateVector?: ProjectGateVector | null,
): StageTransitionReceipt {
  const exposedTools = filterToolsForStage(GOVERNED_TOOL_CONTRACTS, targetStage).map(c => c.name);
  const gateWarnings: Array<{ gate: string; status: string; reason: string }> = [];
  if (gateVector) {
    for (const g of Object.values(gateVector.gates)) {
      if (g.status === "BLOCK" || (targetStage === "handover" && g.status === "HOLD")) {
        gateWarnings.push({ gate: g.id, status: g.status, reason: g.reason });
      } else if (targetStage === "design" && g.id === "G1_SITE_SURVEY" && g.status !== "PASS") {
        gateWarnings.push({ gate: g.id, status: g.status, reason: g.reason });
      } else if (targetStage === "cost" && g.id === "G4_COMMERCIAL_SCOPE" && g.status !== "PASS") {
        gateWarnings.push({ gate: g.id, status: g.status, reason: g.reason });
      }
    }
  }
  return {
    ok: true,
    previousStage,
    activeStage: targetStage,
    stageBrief: STAGE_BRIEFS[targetStage],
    exposedToolCount: exposedTools.length,
    exposedTools,
    gateWarnings,
    nextAllowedTools: gateVector?.recommendedNextTools ?? [],
  };
}

/** Compact stage micro-brief injected into model context on every round. */
export function formatStageBrief(activeStage: ActiveToolStage): string {
  const exposedCount = filterToolsForStage(GOVERNED_TOOL_CONTRACTS, activeStage).length;
  return "[xray:stage-brief]\n" + JSON.stringify({
    activeStage,
    exposedToolCount: exposedCount,
    totalRegisteredTools: GOVERNED_TOOL_CONTRACTS.length,
    brief: STAGE_BRIEFS[activeStage],
    availableStages: ACTIVE_TOOL_STAGES,
  });
}
