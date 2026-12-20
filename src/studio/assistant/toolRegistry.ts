/**
 * Declarative Tool Registry — Single Source of Truth for X-Ray's MCP Control Plane.
 *
 * Every governed X-Ray tool is declared ONCE here. Permission tiers (skills.ts),
 * permission prompt titles (permissions.ts), human-readable receipt labels (toolReceipt.ts),
 * workflow prerequisites (workflowRouting.ts), domain gate bindings (gateEngine.ts),
 * and auto-pane UI choreography (appTools.ts / assistantPointer.ts) all derive from
 * this registry so no new tool can ever ship ungated or drift out of sync.
 */
import type { Pane } from "../store.ts";

export type ToolStage =
  | "core"
  | "site"
  | "design"
  | "takeoff"
  | "coord"
  | "cost"
  | "handover";

export type ToolKind = "read" | "edit" | "effectful";

export type DomainGateId =
  | "G0_IDENTITY"
  | "G1_SITE_SURVEY"
  | "G2_CONSTRAINTS_HOLDS"
  | "G3_GEOMETRY_SCALE"
  | "G4_COMMERCIAL_SCOPE"
  | "G5_BACKUP_PARITY";

export type GovernedToolContract = {
  readonly name: string;
  readonly stage: ToolStage;
  readonly kind: ToolKind;
  /** Target workspace pane where the live UI / AI mouse pointer operates (null = pane-agnostic). */
  readonly pane: Pane | null;
  /** Automatically navigate to `pane` before running a form write so the AI mouse glides over live fields. */
  readonly autoOpenPaneOnWrite?: boolean;
  /** Read prerequisites enforced by workflowRouting before executing this tool. */
  readonly requiredReads?: readonly string[];
  /** Domain gates checked by the MCP server middleware before execution. */
  readonly requiredGates?: readonly DomainGateId[];
  /** Completed-row title for plain-English chat receipts (toolReceipt.ts TITLES). */
  readonly doneTitle: string;
  /** Running / refused / permission-prompt title (toolReceipt.ts ATTEMPTS + permissions.ts TOOL_TITLES). */
  readonly attemptTitle: string;
  /** Optional lower-case prose replacement for user-facing messages (toolReceipt.ts PROSE_NAMES). */
  readonly proseName?: string;
  /** True when the tool is included in VIEW_TOOLS (allowed even when allowProjectEdits is false). */
  readonly allowedInViewMode?: boolean;
};

export const GOVERNED_TOOL_CONTRACTS: readonly GovernedToolContract[] = [
  // ---- Core inspection, routing, gates & attachments ----
  {
    name: "xray_bootstrap",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Bootstrapped X-Ray MCP session & readiness",
    attemptTitle: "Bootstrap X-Ray MCP session",
    proseName: "bootstrapping the X-Ray MCP session",
  },
  {
    name: "get_engineering_playbook",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Read X-Ray engineering playbook",
    attemptTitle: "Read X-Ray engineering playbook",
    proseName: "reading the X-Ray engineering playbook",
  },
  {
    name: "get_run_state",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Checked engineering run checkpoints",
    attemptTitle: "Check engineering run checkpoints",
    proseName: "checking engineering run checkpoints",
  },
  {
    name: "start_run",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Started tracked engineering run",
    attemptTitle: "Start tracked engineering run",
    proseName: "starting a tracked engineering run",
  },
  {
    name: "claim_step",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Claimed engineering run step",
    attemptTitle: "Claim engineering run step",
    proseName: "claiming an engineering run step",
  },
  {
    name: "complete_step",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Recorded completed run step",
    attemptTitle: "Record completed run step",
    proseName: "recording a completed run step",
  },
  {
    name: "close_run",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Closed engineering run",
    attemptTitle: "Close engineering run",
    proseName: "closing the engineering run",
  },
  {
    name: "read_workflow_route",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Read the workflow route",
    attemptTitle: "Read the workflow route",
  },
  {
    name: "read_gate_status",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Checked project readiness gates",
    attemptTitle: "Check project readiness gates",
    proseName: "checking the project readiness gates",
  },
  {
    name: "switch_stage",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Switched active workflow stage",
    attemptTitle: "Switch active workflow stage",
    proseName: "switching the active workflow stage",
  },
  {
    name: "read_project_context",
    stage: "core",
    kind: "read",
    pane: "overview",
    doneTitle: "Read the project context",
    attemptTitle: "Read the project context",
    proseName: "reading the project context",
  },
  {
    name: "read_workbench_structure",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Read how X-Ray is organised",
    attemptTitle: "Read how X-Ray is organised",
  },
  {
    name: "read_work_packet",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Read the task record",
    attemptTitle: "Read the task record",
    proseName: "reading the task record",
  },
  {
    name: "read_work_packet_event",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Read the task history",
    attemptTitle: "Read the task history",
    proseName: "reading the task history",
  },
  {
    name: "read_assistant_file",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Read an attached file",
    attemptTitle: "Read an attached file",
    proseName: "reading an attached file",
  },
  {
    name: "search_standards_library",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Searched Australian NCC (per-PDF edition) and housing references",
    attemptTitle: "Search Australian NCC (per-PDF edition) and housing references",
  },
  {
    name: "web_search",
    stage: "core",
    kind: "read",
    pane: null,
    doneTitle: "Searched the web",
    attemptTitle: "Search the web",
  },
  {
    name: "navigate_workspace",
    stage: "core",
    kind: "effectful",
    pane: null,
    doneTitle: "Opened a workspace pane",
    attemptTitle: "Move the workspace",
    proseName: "opening a workspace pane",
  },
  {
    name: "add_project_memory_note",
    stage: "core",
    kind: "edit",
    pane: null,
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Saved a project memory note",
    attemptTitle: "Save a project memory note",
    proseName: "saving a project memory note",
  },
  {
    name: "save_project",
    stage: "core",
    kind: "edit",
    pane: null,
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Saved the project",
    attemptTitle: "Save the project",
    proseName: "saving the project",
  },

  // ---- Site, survey & statutory coordination ----
  {
    name: "update_site_survey",
    stage: "site",
    kind: "edit",
    pane: "sketch",
    autoOpenPaneOnWrite: true,
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Updated site survey & covenant rules",
    attemptTitle: "Update site survey & covenant rules",
    proseName: "updating the site survey and covenant rules",
  },
  {
    name: "create_bcf_issue",
    stage: "coord",
    kind: "edit",
    pane: "sketch",
    autoOpenPaneOnWrite: true,
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Created a BCF coordination issue",
    attemptTitle: "Create a BCF coordination issue",
    proseName: "creating a BCF coordination issue",
  },
  {
    name: "run_mep_coordination",
    stage: "coord",
    kind: "edit",
    pane: "sketch",
    autoOpenPaneOnWrite: true,
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Coordinated MEP services & physics sizing",
    attemptTitle: "Coordinate MEP services & physics sizing",
    proseName: "coordinating MEP services and physics sizing",
  },
  {
    name: "run_code_compliance_audit",
    stage: "coord",
    kind: "read",
    pane: "sketch",
    doneTitle: "Audited NCC egress, hydrant reach & AS 1428.1 accessibility",
    attemptTitle: "Audit NCC egress & AS 1428.1 accessibility",
    proseName: "checking NCC egress and accessibility parameters",
  },

  // ---- Architecture / Design / 3D Model / Present ----
  {
    name: "read_architect_design",
    stage: "design",
    kind: "read",
    pane: "sketch",
    doneTitle: "Read the architectural design",
    attemptTitle: "Read the architectural design",
    proseName: "reading the architectural design",
  },
  {
    name: "draw_architect_elements",
    stage: "design",
    kind: "edit",
    pane: "sketch",
    requiredReads: ["read_architect_design"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Drew design elements",
    attemptTitle: "Draw design elements",
    proseName: "drawing design elements",
  },
  {
    name: "generate_parametric_tower",
    stage: "design",
    kind: "edit",
    pane: "sketch",
    requiredReads: ["read_architect_design"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Generated parametric high-rise tower with grid, basements & cores",
    attemptTitle: "Generate parametric high-rise tower",
    proseName: "generating a parametric high-rise tower",
  },
  {
    name: "run_structural_analysis",
    stage: "design",
    kind: "edit",
    pane: "sketch",
    requiredReads: ["read_architect_design"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Ran AS/NZS 1170/3600/2159 structural analysis",
    attemptTitle: "Run structural physics analysis",
    proseName: "running structural physics analysis",
  },
  {
    name: "build_design_from_plan_trace",
    stage: "design",
    kind: "edit",
    pane: "sketch",
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Built design from plan trace",
    attemptTitle: "Build design from plan trace",
    proseName: "building the design from the traced plan",
  },
  {
    name: "edit_architect_elements",
    stage: "design",
    kind: "edit",
    pane: "sketch",
    requiredReads: ["read_architect_design"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Edited design elements",
    attemptTitle: "Edit design elements",
    proseName: "editing design elements",
  },
  {
    name: "undo_architect_change",
    stage: "design",
    kind: "edit",
    pane: "sketch",
    requiredReads: ["read_architect_design"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Undid the last design change",
    attemptTitle: "Undo the last design change",
    proseName: "undoing the last design change",
  },
  {
    name: "capture_workspace_image",
    stage: "design",
    kind: "read",
    pane: "model",
    doneTitle: "Captured the 3D view",
    attemptTitle: "Capture the 3D view",
    proseName: "capturing the 3D view",
  },
  {
    name: "show_design_in_model",
    stage: "design",
    kind: "effectful",
    pane: "model",
    requiredReads: ["read_architect_design"],
    doneTitle: "Put the design into the 3D model viewer",
    attemptTitle: "Show the design in the 3D model",
    proseName: "showing the design in the 3D model viewer",
  },
  {
    name: "hide_designed_model",
    stage: "design",
    kind: "effectful",
    pane: "model",
    doneTitle: "Returned the model viewer to its source building",
    attemptTitle: "Return the Model viewer to source reconstructions",
  },
  {
    name: "control_draftsman",
    stage: "design",
    kind: "effectful",
    pane: "model",
    doneTitle: "Controlled the Magic Pencil",
    attemptTitle: "Drive the drafting animation",
  },
  {
    name: "read_draftsman_status",
    stage: "design",
    kind: "read",
    pane: "model",
    doneTitle: "Read the Magic Pencil status",
    attemptTitle: "Read the Magic Pencil status",
  },
  {
    name: "read_source_building",
    stage: "design",
    kind: "read",
    pane: "model",
    doneTitle: "Read the source building",
    attemptTitle: "Read the source building",
  },
  {
    name: "set_present_mode",
    stage: "design",
    kind: "read",
    pane: "model",
    doneTitle: "Updated Present Mode",
    attemptTitle: "Update Present Mode",
  },
  {
    name: "set_street_effects",
    stage: "design",
    kind: "read",
    pane: "model",
    doneTitle: "Updated Street Effects",
    attemptTitle: "Update Street Effects",
  },
  {
    name: "generate_render_visualisation",
    stage: "design",
    kind: "effectful",
    pane: "render",
    doneTitle: "Generated a real-life view",
    attemptTitle: "Generate a render illustration",
  },

  // ---- Sheets, Takeoff & Measurement ----
  {
    name: "read_source_geometry",
    stage: "takeoff",
    kind: "read",
    pane: "measure",
    doneTitle: "Read PDF coordinates with the local engine",
    attemptTitle: "Read PDF coordinates with the local engine",
    proseName: "reading PDF coordinates",
  },
  {
    name: "prepare_source_room",
    stage: "takeoff",
    kind: "read",
    pane: "measure",
    doneTitle: "Prepared a source-aligned room overlay",
    attemptTitle: "Prepare a source-aligned room overlay",
  },
  {
    name: "read_source_sheets",
    stage: "takeoff",
    kind: "read",
    pane: "sheets",
    doneTitle: "Read the sheet register",
    attemptTitle: "Read the sheet register",
  },
  {
    name: "manage_source_sheet",
    stage: "takeoff",
    kind: "edit",
    pane: "sheets",
    requiredReads: ["read_source_sheets"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Organised a sheet",
    attemptTitle: "Change a sheet",
  },
  {
    name: "read_takeoff_evidence",
    stage: "takeoff",
    kind: "read",
    pane: "measure",
    doneTitle: "Read the takeoff evidence",
    attemptTitle: "Read the takeoff evidence",
  },
  {
    name: "calibrate_source_sheet",
    stage: "takeoff",
    kind: "edit",
    pane: "measure",
    requiredReads: ["read_source_sheets", "read_takeoff_evidence"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Calibrated a sheet",
    attemptTitle: "Calibrate a sheet",
    proseName: "calibrating a sheet",
  },
  {
    name: "trace_takeoff_run",
    stage: "takeoff",
    kind: "edit",
    pane: "measure",
    requiredReads: ["read_source_sheets", "read_takeoff_evidence"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Traced a run",
    attemptTitle: "Trace a run",
    proseName: "tracing a run",
  },
  {
    name: "review_takeoff_item",
    stage: "takeoff",
    kind: "edit",
    pane: "review",
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Reviewed a takeoff item",
    attemptTitle: "Record a takeoff review",
  },
  {
    name: "remove_takeoff_trace",
    stage: "takeoff",
    kind: "edit",
    pane: "measure",
    requiredReads: ["read_source_sheets", "read_takeoff_evidence"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Removed a trace",
    attemptTitle: "Remove a trace",
  },
  {
    name: "calculate_draft_roof_area",
    stage: "takeoff",
    kind: "read",
    pane: "measure",
    doneTitle: "Calculated draft roof areas",
    attemptTitle: "Calculate draft roof areas",
  },
  {
    name: "calculate_draft_roof_sheet_coverage",
    stage: "takeoff",
    kind: "read",
    pane: "measure",
    doneTitle: "Calculated draft roof sheet coverage",
    attemptTitle: "Calculate draft roof sheet coverage",
  },
  {
    name: "calculate_draft_duct_wrap",
    stage: "takeoff",
    kind: "read",
    pane: "measure",
    doneTitle: "Calculated draft duct wrap",
    attemptTitle: "Calculate draft duct wrap",
  },
  {
    name: "calculate_draft_duct_material",
    stage: "takeoff",
    kind: "read",
    pane: "measure",
    doneTitle: "Calculated draft duct material",
    attemptTitle: "Calculate draft duct material",
  },
  {
    name: "classify_draft_quantities",
    stage: "takeoff",
    kind: "read",
    pane: "cost",
    doneTitle: "Classified draft quantities",
    attemptTitle: "Classify draft quantities",
  },
  {
    name: "calculate_draft_plumbing",
    stage: "takeoff",
    kind: "read",
    pane: "measure",
    doneTitle: "Calculated draft plumbing",
    attemptTitle: "Calculate draft plumbing",
  },

  // ---- Commercial Pricing, Scope & Estimate ----
  {
    name: "read_price_books",
    stage: "cost",
    kind: "read",
    pane: "cost",
    doneTitle: "Read the price books",
    attemptTitle: "Read the price books",
  },
  {
    name: "run_qs_cost_plan",
    stage: "cost",
    kind: "read",
    pane: "cost",
    doneTitle: "Computed AIQS elemental cost plan & NLA efficiency",
    attemptTitle: "Compute AIQS elemental cost plan",
    proseName: "computing the AIQS elemental cost plan",
  },
  {
    name: "import_price_book",
    stage: "cost",
    kind: "edit",
    pane: "cost",
    requiredReads: ["read_price_books"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Imported a price book",
    attemptTitle: "Import a price book",
  },
  {
    name: "add_priced_line",
    stage: "cost",
    kind: "edit",
    pane: "cost",
    autoOpenPaneOnWrite: true,
    requiredReads: ["read_price_books"],
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Added a priced estimate line",
    attemptTitle: "Add a priced estimate line",
    proseName: "adding a priced estimate line",
  },
  {
    name: "update_scope_checklist",
    stage: "cost",
    kind: "edit",
    pane: "review",
    autoOpenPaneOnWrite: true,
    requiredGates: ["G0_IDENTITY"],
    doneTitle: "Updated the scope checklist",
    attemptTitle: "Update the scope checklist",
    proseName: "updating the scope checklist",
  },

  // ---- Handover, Export & Backup ----
  {
    name: "export_design_file",
    stage: "handover",
    kind: "edit",
    pane: "sketch",
    requiredGates: ["G0_IDENTITY", "G4_COMMERCIAL_SCOPE"],
    doneTitle: "Exported a design file",
    attemptTitle: "Export a design file",
  },
  {
    name: "capture_project_backup",
    stage: "handover",
    kind: "edit",
    pane: "proof",
    requiredGates: ["G0_IDENTITY", "G5_BACKUP_PARITY"],
    doneTitle: "Saved a workspace backup",
    attemptTitle: "Save a workspace backup",
  },
] as const;

export const TOOL_CONTRACT_BY_NAME: ReadonlyMap<string, GovernedToolContract> = new Map(
  GOVERNED_TOOL_CONTRACTS.map(contract => [contract.name, contract]),
);

export function getToolContract(name: string): GovernedToolContract | undefined {
  return TOOL_CONTRACT_BY_NAME.get(name);
}

export function getToolNamesByKind(kind: ToolKind): Set<string> {
  return new Set(GOVERNED_TOOL_CONTRACTS.filter(c => c.kind === kind).map(c => c.name));
}

/** Tools admitted when allowProjectEdits is false (reads + effectful non-edits). */
export function getViewAllowedToolNames(): Set<string> {
  return new Set(
    GOVERNED_TOOL_CONTRACTS.filter(c => c.kind === "read" || c.kind === "effectful" || c.allowedInViewMode)
      .map(c => c.name),
  );
}

export function getToolsByStage(stage: ToolStage): readonly GovernedToolContract[] {
  return GOVERNED_TOOL_CONTRACTS.filter(c => c.stage === stage);
}

/** Permission prompt titles derived directly from every gated (edit + effectful) contract. */
export function buildPermissionTitles(): Record<string, string> {
  const titles: Record<string, string> = {};
  for (const c of GOVERNED_TOOL_CONTRACTS) {
    if (c.kind === "edit" || c.kind === "effectful") {
      titles[c.name] = c.attemptTitle;
    }
  }
  return titles;
}

/** Plain-English receipt dictionaries derived from the single tool registry. */
export function buildReceiptDictionaries(): {
  titles: Record<string, string>;
  attempts: Record<string, string>;
  proseNames: Record<string, string>;
} {
  const titles: Record<string, string> = {};
  const attempts: Record<string, string> = {};
  const proseNames: Record<string, string> = {};
  for (const c of GOVERNED_TOOL_CONTRACTS) {
    titles[c.name] = c.doneTitle;
    attempts[c.name] = c.attemptTitle;
    if (c.proseName) proseNames[c.name] = c.proseName;
  }
  return { titles, attempts, proseNames };
}

/** Throws if any runtime tool in appTools is missing from GOVERNED_TOOL_CONTRACTS. */
export function assertRegistryCoversAppTools(appToolNames: readonly string[]): void {
  const missing = appToolNames.filter(name => !TOOL_CONTRACT_BY_NAME.has(name));
  if (missing.length > 0) {
    throw Error(`Unregistered MCP tools found (add to toolRegistry.ts): ${missing.join(", ")}`);
  }
}
