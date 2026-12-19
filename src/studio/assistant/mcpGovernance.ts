/**
 * X-Ray MCP Governance Control Plane (Looplet CRM Parity: Tool Groups + Grant Levels + Plan Mode + Playbook).
 *
 * Mirrors C:\repos\Looplet-main\cloudflare-workers\looplet-mcp\src\{ai-app-grant-level,assistant-tool-groups,plan-mode}.ts:
 * - Tool Groups (`off` | `ask` | `allowed`) enforced ON THE SERVER inside `tools/list` AND `tools/call`.
 * - Grant Levels (`read` | `drafts`) for connected AI apps (fail-closed; reads & session plumbing always pass;
 *   levels only TAKE AWAY, never grant beyond existing gates/permissions).
 * - Plan Mode brake: when enabled, write tools return a non-destructive preview instead of mutating project state.
 * - Guided Engineering Playbook & Bootstrap summary so ANY connected AI host (ChatGPT, Claude, Codex, Cursor, Gemini)
 *   knows the exact deterministic engineering workflow from turn 1.
 */
import { create } from "zustand";
import { GOVERNED_TOOL_CONTRACTS, getToolContract, type ToolStage } from "./toolRegistry.ts";

export const XRAY_MCP_CATALOG_VERSION = "x2" as const;
export const XRAY_MCP_HTTP_DEFAULT_URL = "http://127.0.0.1:47821/mcp" as const;

export type McpGrantLevel = "read" | "drafts";
export type McpToolGroupLevel = "off" | "ask" | "allowed";

export type McpToolGroupKey =
  | "inspect_project"
  | "site_coordination"
  | "author_design"
  | "engineering_solvers"
  | "takeoff_measure"
  | "qs_costing"
  | "exports_backups"
  | "web_search";

export interface McpToolGroupDefinition {
  readonly key: McpToolGroupKey;
  readonly label: string;
  readonly description: string;
  readonly kind: "read" | "write" | "web";
  readonly defaultLevel: McpToolGroupLevel;
  readonly allowedLevels: readonly McpToolGroupLevel[];
}

export const MCP_TOOL_GROUPS: readonly McpToolGroupDefinition[] = Object.freeze([
  {
    key: "inspect_project",
    label: "Inspect project, files & standards",
    description: "Read project context, design geometry, attachments, price books, and NCC standards.",
    kind: "read",
    defaultLevel: "allowed",
    allowedLevels: ["off", "allowed"],
  },
  {
    key: "site_coordination",
    label: "Site survey & BCF coordination",
    description: "Update site survey rules, setbacks, covenants, and BCF 2.1 engineering holds.",
    kind: "write",
    defaultLevel: "allowed",
    allowedLevels: ["off", "ask", "allowed"],
  },
  {
    key: "author_design",
    label: "Author 2D/3D architectural design",
    description: "Draw/edit walls, slabs, roofs, lifts, fire stairs, parametric towers, and plan-trace rebuilds.",
    kind: "write",
    defaultLevel: "allowed",
    allowedLevels: ["off", "ask", "allowed"],
  },
  {
    key: "engineering_solvers",
    label: "Structural, egress & MEP physics solvers",
    description: "AS/NZS 1170/3600/2159 structural analysis & auto-sizing, 2D Dijkstra NCC egress, and MEP vertical risers.",
    kind: "write",
    defaultLevel: "allowed",
    allowedLevels: ["off", "ask", "allowed"],
  },
  {
    key: "takeoff_measure",
    label: "Calibrate sheets & trace takeoffs",
    description: "Manage drawing sheets, two-point scale calibration, measured runs, and trade arithmetic.",
    kind: "write",
    defaultLevel: "allowed",
    allowedLevels: ["off", "ask", "allowed"],
  },
  {
    key: "qs_costing",
    label: "AIQS cost plans & commercial pricing",
    description: "Compute composite AIQS elemental cost plans, import supplier price books, and manage priced scope lines.",
    kind: "write",
    defaultLevel: "allowed",
    allowedLevels: ["off", "ask", "allowed"],
  },
  {
    key: "exports_backups",
    label: "Exports (DXF/IFC/PDF) & workspace backups",
    description: "Export authored CAD/BIM files and capture lossless v4 workspace backups.",
    kind: "write",
    defaultLevel: "allowed",
    allowedLevels: ["off", "ask", "allowed"],
  },
  {
    key: "web_search",
    label: "Live web research",
    description: "Grounded web search for council rules, covenants, and product specs (untrusted source data).",
    kind: "web",
    defaultLevel: "allowed",
    allowedLevels: ["off", "ask", "allowed"],
  },
]);

/** Session & workflow plumbing tools: always open at every grant level and group setting (change no project geometry/money). */
export const ALWAYS_OPEN_PLUMBING_TOOLS: ReadonlySet<string> = new Set([
  "xray_bootstrap",
  "get_engineering_playbook",
  "get_run_state",
  "start_run",
  "claim_step",
  "complete_step",
  "close_run",
  "read_workflow_route",
  "read_gate_status",
  "switch_stage",
  "read_project_context",
  "read_workbench_structure",
  "read_work_packet",
  "read_work_packet_event",
]);

const EXPLICIT_TOOL_GROUP: Readonly<Record<string, McpToolGroupKey>> = {
  web_search: "web_search",
  run_structural_analysis: "engineering_solvers",
  run_code_compliance_audit: "engineering_solvers",
  run_mep_coordination: "engineering_solvers",
  run_qs_cost_plan: "qs_costing",
  update_site_survey: "site_coordination",
  create_bcf_issue: "site_coordination",
  add_project_memory_note: "site_coordination",
  generate_parametric_tower: "author_design",
};

/** Maps every governed X-Ray tool deterministically to a tool group (null = always-open plumbing). */
export function groupForTool(toolName: string): McpToolGroupKey | null {
  if (ALWAYS_OPEN_PLUMBING_TOOLS.has(toolName)) return null;
  if (EXPLICIT_TOOL_GROUP[toolName]) return EXPLICIT_TOOL_GROUP[toolName]!;
  const contract = getToolContract(toolName);
  if (!contract) return "author_design"; // Fail closed: unknown tools are treated as guarded writes
  if (contract.kind === "read") return "inspect_project";
  const byStage: Record<ToolStage, McpToolGroupKey> = {
    core: "site_coordination",
    site: "site_coordination",
    coord: "site_coordination",
    design: "author_design",
    takeoff: "takeoff_measure",
    cost: "qs_costing",
    handover: "exports_backups",
  };
  return byStage[contract.stage];
}

export function isToolWriteForGovernance(toolName: string): boolean {
  if (ALWAYS_OPEN_PLUMBING_TOOLS.has(toolName)) return false;
  const contract = getToolContract(toolName);
  if (!contract) return true; // Fail closed
  return contract.kind !== "read";
}

export interface McpGovernancePolicy {
  /** Applies to external / connected AI apps (`read` = read-only, `drafts` = draft/edit allowed). */
  grantLevel: McpGrantLevel;
  /** When true, write tools return a non-destructive plan preview instead of mutating project data. */
  planMode: boolean;
  /** Per-group enforcement (`off` hides & refuses; `ask` returns plan preview; `allowed` proceeds). */
  groupLevels: Record<McpToolGroupKey, McpToolGroupLevel>;
}

export function defaultGovernancePolicy(): McpGovernancePolicy {
  const groupLevels = {} as Record<McpToolGroupKey, McpToolGroupLevel>;
  for (const g of MCP_TOOL_GROUPS) groupLevels[g.key] = g.defaultLevel;
  return {
    // C-02: External connected AI apps start fail-closed (read-only) until the user explicitly opts into drafts.
    grantLevel: "read",
    planMode: false,
    groupLevels,
  };
}

export type GovernanceDecision =
  | { action: "proceed" }
  | { action: "refuse"; code: "GRANT_LEVEL_READ_ONLY" | "TOOL_GROUP_OFF"; message: string; group?: McpToolGroupKey }
  | { action: "preview"; code: "PLAN_MODE_ACTIVE" | "TOOL_GROUP_ASK"; message: string; group?: McpToolGroupKey };

/** Evaluates server-side MCP governance before a tool call runs. Only takes away; never grants. */
export function evaluateMcpGovernanceCall(
  toolName: string,
  policy: McpGovernancePolicy,
  options: { isExternalClient?: boolean } = {},
): GovernanceDecision {
  if (ALWAYS_OPEN_PLUMBING_TOOLS.has(toolName)) return { action: "proceed" };
  const isWrite = isToolWriteForGovernance(toolName);
  const group = groupForTool(toolName);

  // 1. Grant level check (fail-closed on read-only for external connected AI apps)
  if (isWrite && options.isExternalClient && policy.grantLevel === "read") {
    return {
      action: "refuse",
      code: "GRANT_LEVEL_READ_ONLY",
      message:
        "This AI connection is set to Read-only in X-Ray (MCP → Governance), so nothing was changed. Tell the user they can switch Grant Level to Drafts & Edits in X-Ray.",
      ...(group ? { group } : {}),
    };
  }

  // 2. Tool group check
  if (group) {
    const level = policy.groupLevels[group] ?? "off";
    if (level === "off") {
      const def = MCP_TOOL_GROUPS.find((g) => g.key === group);
      return {
        action: "refuse",
        code: "TOOL_GROUP_OFF",
        group,
        message: `Tool group "${def?.label ?? group}" is switched Off in X-Ray MCP settings, so "${toolName}" was refused with nothing changed.`,
      };
    }
    if (level === "ask" && (isWrite || group === "web_search" || group === "engineering_solvers" || group === "qs_costing")) {
      const def = MCP_TOOL_GROUPS.find((g) => g.key === group);
      return {
        action: "preview",
        code: "TOOL_GROUP_ASK",
        group,
        message: `Tool group "${def?.label ?? group}" is set to Ask me first in X-Ray MCP settings. Show the user this preview of "${toolName}" and wait for them to switch the group to Allowed before applying.`,
      };
    }
  }

  // 3. Plan mode brake (Looplet CRM plan-mode.ts parity)
  if (isWrite && policy.planMode) {
    return {
      action: "preview",
      code: "PLAN_MODE_ACTIVE",
      ...(group ? { group } : {}),
      message: `Plan mode is ON in X-Ray MCP settings, so "${toolName}" was NOT saved. Show the user this exact proposed action preview; they can switch Plan mode off in MCP settings when ready to apply.`,
    };
  }

  return { action: "proceed" };
}

/** Filters `tools/list` cleanly so hidden (`off`) groups and external read-only writes are not advertised. */
export function filterToolsByGovernance<T extends { name: string }>(
  tools: readonly T[],
  policy: McpGovernancePolicy,
  options: { isExternalClient?: boolean } = {},
): T[] {
  return tools.filter((tool) => {
    if (ALWAYS_OPEN_PLUMBING_TOOLS.has(tool.name)) return true;
    if (options.isExternalClient !== false && policy.grantLevel === "read" && isToolWriteForGovernance(tool.name)) return false;
    const group = groupForTool(tool.name);
    if (group && (policy.groupLevels[group] ?? "off") === "off") return false;
    return true;
  });
}

export const MCP_GOVERNANCE_STORAGE_KEY = "xray:mcp-governance:v1";

function loadGovernancePolicy(): McpGovernancePolicy {
  const base = defaultGovernancePolicy();
  if (typeof localStorage === "undefined") return base;
  try {
    const raw = localStorage.getItem(MCP_GOVERNANCE_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<McpGovernancePolicy>;
    const grantLevel: McpGrantLevel = parsed.grantLevel === "drafts" ? "drafts" : "read";
    const planMode = parsed.planMode === true;
    const groupLevels = { ...base.groupLevels };
    if (parsed.groupLevels && typeof parsed.groupLevels === "object") {
      for (const g of MCP_TOOL_GROUPS) {
        const val = (parsed.groupLevels as Record<string, unknown>)[g.key];
        if (typeof val === "string" && (g.allowedLevels as readonly string[]).includes(val)) {
          groupLevels[g.key] = val as McpToolGroupLevel;
        }
      }
    }
    return { grantLevel, planMode, groupLevels };
  } catch {
    return base;
  }
}

function saveGovernancePolicy(policy: McpGovernancePolicy): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(MCP_GOVERNANCE_STORAGE_KEY, JSON.stringify(policy));
  } catch {
    /* ignore storage quota errors */
  }
}

export const useMcpGovernance = create<{
  policy: McpGovernancePolicy;
  setGrantLevel: (level: McpGrantLevel) => void;
  setPlanMode: (enabled: boolean) => void;
  setGroupLevel: (group: McpToolGroupKey, level: McpToolGroupLevel) => void;
  resetDefaults: () => void;
}>((set, get) => ({
  policy: loadGovernancePolicy(),
  setGrantLevel: (grantLevel) => {
    const next: McpGovernancePolicy = { ...get().policy, grantLevel };
    saveGovernancePolicy(next);
    set({ policy: next });
  },
  setPlanMode: (planMode) => {
    const next: McpGovernancePolicy = { ...get().policy, planMode };
    saveGovernancePolicy(next);
    set({ policy: next });
  },
  setGroupLevel: (group, level) => {
    const def = MCP_TOOL_GROUPS.find((g) => g.key === group);
    if (!def || !def.allowedLevels.includes(level)) return;
    const next: McpGovernancePolicy = {
      ...get().policy,
      groupLevels: { ...get().policy.groupLevels, [group]: level },
    };
    saveGovernancePolicy(next);
    set({ policy: next });
  },
  resetDefaults: () => {
    const next = defaultGovernancePolicy();
    saveGovernancePolicy(next);
    set({ policy: next });
  },
}));

/** Guided Engineering Playbook returned by `get_engineering_playbook` & `xray_bootstrap` to steer EVERY connected AI host. */
export const XRAY_ENGINEERING_PLAYBOOK = Object.freeze({
  version: "xray.playbook/v2",
  catalog: XRAY_MCP_CATALOG_VERSION,
  hardBoundaries: [
    "Never invent site boundaries, survey sign-offs, or geotechnical parameters — keep surveySigned false until verified survey evidence is attached.",
    "Never issue, sign off, certify, or email quotes/engineering certificates; X-Ray produces traceable internal engineering drafts only.",
    "Never fabricate quantities, areas, or compliance passes — always run the deterministic X-Ray solvers and read back actual tool receipts.",
    "For multi-step work across sessions or models, call get_run_state first and track progress with start_run / claim_step / complete_step.",
  ],
  recipes: {
    high_rise_enterprise_tower: {
      title: "High-Rise & Multi-Storey Parametric Tower (Full Engineering Loop)",
      steps: [
        "1. Call xray_bootstrap or read_project_context + read_architect_design.",
        "2. Call generate_parametric_tower (gridBayX/Y, bays, basements, podium, tower storeys, curtain wall, lifts, 2 remote fire stairs, bored piers).",
        "3. Call run_structural_analysis (windRegion A/B/C/D, autoSize: true if any member fails — returns before/after DCR & live AUD cost delta).",
        "4. Call run_code_compliance_audit (true 2D Dijkstra NCC D1.4/D1.6 egress, AS 2419 36m hydrant reach, AS 1428.1 turning circles & doors).",
        "5. Call run_mep_coordination (per-storey Python A* routing + HVAC/hydraulic/fire/electrical physics + 4 continuous 3D vertical risers).",
        "6. Call run_qs_cost_plan (composite AIQS/NRM elemental cost plan in AUD, concrete/formwork/rebar kg/m3, GFA/NLA efficiency).",
        "7. Mount in Model with show_design_in_model and inspect actual pixels via capture_workspace_image.",
      ],
    },
    pdf_floor_plan_rebuild: {
      title: "PDF Plan Trace to 3D Design & Takeoff",
      steps: [
        "1. Call read_project_context and read_source_sheets.",
        "2. Call build_design_from_plan_trace once to trace walls, hosted doors/windows, rooms, slab & roof atomically.",
        "3. Call calibrate_source_sheet (two real points + stated distance) before trace_takeoff_run.",
        "4. Call run_qs_cost_plan or read_price_books + add_priced_line with explicit GST basis.",
      ],
    },
    site_covenant_gate: {
      title: "Site Survey, Covenant & BCF Engineering Hold Workflow",
      steps: [
        "1. Call read_gate_status to inspect G0..G5 readiness.",
        "2. Call update_site_survey with verified lot/plan, council, overlays, setbacks, and site-cover cap (keep surveySigned false if unsigned).",
        "3. Log any geotechnical/TPZ/easement blockers with create_bcf_issue (prefixed HOLD if blocking construction).",
      ],
    },
  },
  registeredToolCount: GOVERNED_TOOL_CONTRACTS.length,
});
