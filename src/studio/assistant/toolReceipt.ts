/**
 * Tool receipts in plain words. The chat never shows JSON or raw tool output; each tool row gets a
 * human title, a status and a one-line summary built from the fields a receipt is known to carry.
 * Unknown shapes fall back to the tool's title alone — never to the raw text.
 */
import { isRawFailureText } from "../plainFailureText.ts";
const TITLES: Record<string, string> = {
  calculate_draft_roof_area: "Calculated draft roof areas",
  calculate_draft_roof_sheet_coverage: "Calculated draft roof sheet coverage",
  calculate_draft_duct_wrap: "Calculated draft duct wrap",
  calculate_draft_duct_material: "Calculated draft duct material",
  classify_draft_quantities: "Classified draft quantities",
  calculate_draft_plumbing: "Calculated draft plumbing",
  read_project_context: "Read the project context",
  read_source_geometry: "Read PDF coordinates with the local engine",
  prepare_source_room: "Prepared a source-aligned room overlay",
  search_standards_library: "Searched Australian NCC (per-PDF edition) and housing references",
  navigate_workspace: "Opened a workspace pane",
  read_architect_design: "Read the architectural design",
  draw_architect_elements: "Drew design elements",
  build_design_from_plan_trace: "Built design from plan trace",
  edit_architect_elements: "Edited design elements",
  undo_architect_change: "Undid the last design change",
  capture_workspace_image: "Captured the 3D view",
  save_project: "Saved the project",
  control_draftsman: "Controlled the Magic Pencil",
  read_draftsman_status: "Read the Magic Pencil status",
  read_workbench_structure: "Read how X-Ray is organised",
  read_source_building: "Read the source building",
  read_source_sheets: "Read the sheet register",
  manage_source_sheet: "Organised a sheet",
  read_takeoff_evidence: "Read the takeoff evidence",
  read_price_books: "Read the price books",
  capture_project_backup: "Saved a workspace backup",
  calibrate_source_sheet: "Calibrated a sheet",
  trace_takeoff_run: "Traced a run",
  review_takeoff_item: "Reviewed a takeoff item",
  remove_takeoff_trace: "Removed a trace",
  import_price_book: "Imported a price book",
  export_design_file: "Exported a design file",
  update_site_survey: "Updated site survey & covenant rules",
  create_bcf_issue: "Created a BCF coordination issue",
  add_priced_line: "Added a priced estimate line",
  update_scope_checklist: "Updated the scope checklist",
  add_project_memory_note: "Saved a project memory note",
  generate_render_visualisation: "Generated a real-life view",
  show_design_in_model: "Put the design into the 3D model viewer",
  hide_designed_model: "Returned the model viewer to its source building",
  web_search: "Searched the web",
  read_workflow_route: "Read the workflow route",
  read_work_packet: "Read the task record",
  read_work_packet_event: "Read the task history",
  read_assistant_file: "Read an attached file",
};

/**
 * What a row that has not completed (running, refused or failed) says: the action attempted, never the done title, so a refused
 * row cannot read as done. A tool the permission prompt names uses the prompt's own words (permissions.ts TOOL_TITLES; the test
 * holds the two equal).
 */
const ATTEMPTS: Record<string, string> = {
  calculate_draft_roof_area: "Calculate draft roof areas",
  calculate_draft_roof_sheet_coverage: "Calculate draft roof sheet coverage",
  calculate_draft_duct_wrap: "Calculate draft duct wrap",
  calculate_draft_duct_material: "Calculate draft duct material",
  classify_draft_quantities: "Classify draft quantities",
  calculate_draft_plumbing: "Calculate draft plumbing",
  read_project_context: "Read the project context",
  read_source_geometry: "Read PDF coordinates with the local engine",
  prepare_source_room: "Prepare a source-aligned room overlay",
  search_standards_library: "Search Australian NCC (per-PDF edition) and housing references",
  navigate_workspace: "Move the workspace",
  read_architect_design: "Read the architectural design",
  draw_architect_elements: "Draw design elements",
  build_design_from_plan_trace: "Build design from plan trace",
  edit_architect_elements: "Edit design elements",
  undo_architect_change: "Undo the last design change",
  capture_workspace_image: "Capture the 3D view",
  save_project: "Save the project",
  control_draftsman: "Drive the drafting animation",
  read_draftsman_status: "Read the Magic Pencil status",
  read_workbench_structure: "Read how X-Ray is organised",
  read_source_building: "Read the source building",
  read_source_sheets: "Read the sheet register",
  manage_source_sheet: "Change a sheet",
  read_takeoff_evidence: "Read the takeoff evidence",
  read_price_books: "Read the price books",
  capture_project_backup: "Save a workspace backup",
  calibrate_source_sheet: "Calibrate a sheet",
  trace_takeoff_run: "Trace a run",
  review_takeoff_item: "Record a takeoff review",
  remove_takeoff_trace: "Remove a trace",
  import_price_book: "Import a price book",
  export_design_file: "Export a design file",
  update_site_survey: "Update site survey & covenant rules",
  create_bcf_issue: "Create a BCF coordination issue",
  add_priced_line: "Add a priced estimate line",
  update_scope_checklist: "Update the scope checklist",
  add_project_memory_note: "Save a project memory note",
  generate_render_visualisation: "Generate a render illustration",
  show_design_in_model: "Show the design in the 3D model",
  hide_designed_model: "Return the Model viewer to source reconstructions",
  web_search: "Search the web",
  read_workflow_route: "Read the workflow route",
  read_work_packet: "Read the task record",
  read_work_packet_event: "Read the task history",
  read_assistant_file: "Read an attached file",
};

export type ToolReceiptView = { title: string; status: "running" | "done" | "failed"; summary: string; detail: string | null };

const humanise = (name: string) => name.replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase());

/**
 * #261: a sentence shown to the person never carries an internal tool identifier such as
 * `draw_architect_elements`; it says the step in words. The model-facing transcript keeps the identifier.
 * `toolNames` is the turn's declared vocabulary; the built-in list covers the app's own tools for text
 * written outside a turn (a handover note, a saved thread).
 */
const PROSE_NAMES: Readonly<Record<string, string>> = {
  draw_architect_elements: "drawing design elements",
  edit_architect_elements: "editing design elements",
  undo_architect_change: "undoing the last design change",
  build_design_from_plan_trace: "building the design from the traced plan",
  read_architect_design: "reading the architectural design",
  navigate_workspace: "opening a workspace pane",
  save_project: "saving the project",
  read_work_packet: "reading the task record",
  read_work_packet_event: "reading the task history",
  read_assistant_file: "reading an attached file",
  read_source_geometry: "reading PDF coordinates",
  read_project_context: "reading the project context",
  capture_workspace_image: "capturing the 3D view",
  show_design_in_model: "showing the design in the 3D model viewer",
  calibrate_source_sheet: "calibrating a sheet",
  trace_takeoff_run: "tracing a run",
  update_site_survey: "updating the site survey and covenant rules",
  create_bcf_issue: "creating a BCF coordination issue",
  add_priced_line: "adding a priced estimate line",
  update_scope_checklist: "updating the scope checklist",
  add_project_memory_note: "saving a project memory note",
};
const BUILT_IN_TOOL_NAMES: readonly string[] = Object.keys(TITLES);
const TOOL_NAME_GRAMMAR = /^[A-Za-z_][A-Za-z0-9_.:-]{0,63}$/;
export function plainToolNames(text: string, toolNames: Iterable<string> = BUILT_IN_TOOL_NAMES): string {
  if (!text) return text;
  const names = [...new Set([...toolNames, ...BUILT_IN_TOOL_NAMES])]
    .filter(name => TOOL_NAME_GRAMMAR.test(name))
    .sort((a, b) => b.length - a.length);
  if (!names.length) return text;
  const pattern = names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  // A trailing full stop or colon ends a sentence or label. Punctuation between name
  // components still belongs to the identifier, so leave an unknown qualified name intact.
  const identifier = new RegExp(`(?<![A-Za-z0-9_][.:-]?)(${pattern})(?![.:-]?[A-Za-z0-9_])`, "g");
  return text.replace(identifier, match => Object.hasOwn(PROSE_NAMES, match)
    ? PROSE_NAMES[match]! : match.replace(/[_.:-]+/g, " ").toLowerCase());
}
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const bytes = (value: number) => value >= 1024 * 1024 ? `${(value / 1048576).toFixed(1)} MB` : value >= 1024 ? `${Math.round(value / 1024)} KB` : `${value} B`;

const PREFLIGHT_RESULT = "App preflight (not a model call)\n";
const PREFLIGHT_PROGRESS = "App preflight: ";
const receiptBody = (text: string): string => text.startsWith(PREFLIGHT_RESULT)
  ? text.slice(PREFLIGHT_RESULT.length)
  : text.startsWith(PREFLIGHT_PROGRESS + "Running ") ? text.slice(PREFLIGHT_PROGRESS.length) : text;

function parse(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return null;
  try { const value = JSON.parse(trimmed); return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; } catch { return null; }
}

/**
 * A body this module cannot read as an object but which is still structured data, not prose.
 * parse() above returns null for a JSON array, and the plain-text branch would then copy the raw
 * blob out verbatim — into the chat for the panel, and into the pinned digest the model reads every
 * turn via contextCapture.ts. An MCP server is free to answer with an array, so this is reachable
 * from outside the repo, and the blob can carry secret-shaped fields.
 */
const looksStructured = (text: string) => {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return true;
  if (/^\s*"?[a-zA-Z0-9_]+"?\s*:\s*[{[\"]/.test(trimmed)) return true;
  return false;
};

/** #230: Never allow raw JSON braces or key/value fragments into a visible tool-row summary. */
function sanitisePlainSummary(summary: string, fallback = ""): string {
  const clean = summary.replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  if (clean.includes("{") || clean.includes("}") || /^\[.*\]$/.test(clean) || /"[a-zA-Z0-9_]+":/.test(clean)) {
    return fallback;
  }
  return clean.length > 200 ? clean.slice(0, 199) + "…" : clean;
}

/** #255: a failed row never shows a library or exception name; it says the step failed instead. */
function plainFailureSummary(summary: string, fallback: string): string {
  const line = sanitisePlainSummary(summary, fallback);
  return isRawFailureText(line) ? fallback : line;
}

/** Extract safe scalar details from a truncated JSON tool receipt without emitting any braces or raw JSON. */
function summariseTruncatedJson(text: string): string {
  const parts: string[] = [];
  const rev = text.match(/"designRevision"\s*:\s*(\d+)/)?.[1] ?? text.match(/"revision"\s*:\s*(\d+)/)?.[1];
  const projName = text.match(/"projectName"\s*:\s*"([^"\\]{1,60})"/)?.[1] ?? text.match(/"name"\s*:\s*"([^"\\]{1,60})"/)?.[1];
  if (projName) parts.push(`"${projName}"`);
  if (rev) parts.push(`revision ${rev}`);
  return parts.join(" · ");
}

const DRAFT_RECEIPTS: Record<string, string> = {
  calculate_draft_roof_area: "draft-calculation",
  calculate_draft_roof_sheet_coverage: "draft-sheet-coverage",
  calculate_draft_duct_wrap: "draft-unverified",
  calculate_draft_duct_material: "draft-unverified",
  classify_draft_quantities: "draft-classification",
  calculate_draft_plumbing: "draft-unverified",
};
const finiteQuantity = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/**
 * A top-level number named `lengthM` is not evidence by itself. Only takeoff tools with a
 * source-bound verification receipt may put a quantity into the compact chat/context digest.
 * Review readback verifies the review mutation separately, so it also needs a run-specific
 * quantity reason of null. Removal receipts do not carry enough before/after source identity to
 * safely summarize their optional removed quantity, so that value is intentionally omitted.
 */
function verifiedTakeoffLength(toolName: string, r: Record<string, unknown>): number | null {
  const sourceBound = typeof r.projectId === "string" && r.projectId.trim().length > 0
    && Number.isSafeInteger(r.sheet) && (r.sheet as number) >= 0
    && typeof r.sourceKind === "string" && r.sourceKind.length > 0 && r.sourceKind !== "sample"
    && typeof r.documentId === "string" && r.documentId.trim().length > 0
    && typeof r.sourceSha256 === "string" && /^[0-9a-f]{64}$/i.test(r.sourceSha256);
  const traceVerified = toolName === "trace_takeoff_run"
    && r.readbackVerified === true
    && r.quantityReason === null
    && r.sourceBindingChanged === false
    && sourceBound;
  const reviewVerified = toolName === "review_takeoff_item"
    && r.kind === "run"
    && r.readbackVerified === true
    && r.quantityReason === null
    && sourceBound;
  if (!traceVerified && !reviewVerified) return null;
  return finiteQuantity(r.lengthM) ? r.lengthM : null;
}

/** Summaries use only actual result fields; input references remain in the stored receipt. */
function draftSummary(name: string, r: Record<string, unknown>): string | null {
  if (!Object.hasOwn(DRAFT_RECEIPTS, name)) return null;
  const incomplete = "Calculation receipt incomplete; draft result not verified.";
  if (r.status !== DRAFT_RECEIPTS[name] || r.verifiedQuoteEligible !== false) return incomplete;
  const prefix = "Draft · not for verified quotes · ";
  if (name === "calculate_draft_roof_area") {
    const totals = r.totals;
    if (r.units !== "m2" || !object(totals) || ![totals.grossTrueAreaM2, totals.openingTrueAreaM2, totals.netTrueAreaM2].every(finiteQuantity)) return incomplete;
    return `${prefix}gross ${totals.grossTrueAreaM2} m² · openings ${totals.openingTrueAreaM2} m² · net ${totals.netTrueAreaM2} m²`;
  }
  if (name === "calculate_draft_duct_material") {
    if (!finiteQuantity(r.developedAreaM2) || (r.sheetMassKg !== null && !finiteQuantity(r.sheetMassKg))) return incomplete;
    return `${prefix}${r.developedAreaM2} m² lateral area · ${r.sheetMassKg === null ? "mass not supplied for all sections" : `${r.sheetMassKg} kg sheet mass`}`;
  }
  if (name === "calculate_draft_roof_sheet_coverage") {
    if (![r.columns, r.courses, r.sheets].every(value => finiteQuantity(value) && Number.isSafeInteger(value) && value > 0)
      || !finiteQuantity(r.orderedLinearM) || (r.columns as number) * (r.courses as number) !== r.sheets) return incomplete;
    return `${prefix}${r.sheets} sheets · ${r.columns} columns × ${r.courses} courses · ${r.orderedLinearM} m ordered length`;
  }
  if (name === "calculate_draft_duct_wrap") {
    if (!finiteQuantity(r.wrapAreaM2) || !Array.isArray(r.sections) || !r.sections.length) return incomplete;
    return `${prefix}${Number(r.wrapAreaM2.toPrecision(12))} m² external wrap · ${r.sections.length} selected sections`;
  }
  if (name === "calculate_draft_plumbing") {
const calculation = typeof r.calculation === "string" ? r.calculation : null;
if (!calculation || !Array.isArray(r.issues)) return incomplete;
const issues = r.issues.length;
const headline = (() => {
const totals = object(r.totals) ? r.totals : null;
if (calculation === "pipe-schedule") return totals && finiteQuantity(totals.totalLengthM) && finiteQuantity(totals.orderLengthM) ? `${totals.totalLengthM} m of pipe, ${totals.orderLengthM} m ordered` : null;
if (calculation === "roof-catchment") return finiteQuantity(r.totalFlowM3PerS) ? `${r.totalFlowM3PerS} m3/s design flow` : null;
if (calculation === "fixture-demand") return totals && finiteQuantity(totals.totalLoadingUnits) ? `${totals.totalLoadingUnits} loading units, demand ${totals.totalDemandUnits === null ? "unknown" : totals.totalDemandUnits}` : null;
if (calculation === "gas-supply") return totals && finiteQuantity(totals.totalRatedInputKw) ? `${totals.totalRatedInputKw} kW rated input` : null;
if (calculation === "process-service") return totals && finiteQuantity(totals.totalDemandM3PerHour) ? `${totals.totalDemandM3PerHour} m3/h demand` : null;
if (calculation === "reference-case") return typeof r.matches === "boolean" ? `reference case ${r.matches ? "matched" : "did not match"}` : null;
if (calculation === "outlet-capacity" && Array.isArray(r.outlets)) return `${r.outlets.length} outlet${r.outlets.length === 1 ? "" : "s"} checked`;
if (calculation === "support-spacing" && Array.isArray(r.runs)) return `${r.runs.length} run${r.runs.length === 1 ? "" : "s"} checked`;
if (calculation === "network-connectivity" && Array.isArray(r.components)) return `${r.components.length} network component${r.components.length === 1 ? "" : "s"}`;
if (calculation === "pipe-flow-check" || calculation === "drainage-falls") return typeof r.withinLimits === "boolean" ? (r.withinLimits ? "within the supplied limits" : "outside the supplied limits") : null;
return null;
})();
return `${prefix}${calculation}${headline ? " - " + headline : ""} - ${issues} issue${issues === 1 ? "" : "s"} reported`;
}
if (!Array.isArray(r.totals) || !Array.isArray(r.unclassifiedItemIds)) return incomplete;
  const groups: string[] = [];
  for (const total of r.totals) {
    if (!object(total) || typeof total.quantity !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(total.quantity)
      || typeof total.unit !== "string" || !total.unit.trim() || typeof total.evidence !== "string"
      || !["measured", "inferred", "sample", "unverified"].includes(total.evidence)) return incomplete;
    // Keep exact decimal strings and unit/evidence groups; never sum ancestor rollups.
    groups.push(`${total.quantity} ${total.unit} (${total.evidence})`);
  }
  const tail = ` · ${r.unclassifiedItemIds.length} unclassified`;
  const shown: string[] = [];
  for (const group of groups) {
    // Do not truncate a quantity or a unit mid-value to fit the compact receipt.
    if ((prefix + [...shown, group].join("; ") + `; ${groups.length} more groups` + tail).length > 200) break;
    shown.push(group);
  }
  const omitted = groups.length - shown.length;
  return prefix + (shown.join("; ") || (groups.length ? "Detailed totals retained" : "No quantities"))
    + (omitted ? `; ${omitted} more ${omitted === 1 ? "group" : "groups"}` : "") + tail;
}

/** Sentences a person can read; ids are shortened, numbers kept. */
export function summariseReceipt(toolName: string, text: string): string {
  text = receiptBody(text);
  const r = parse(text);
  if (!r) {
    // Structured or truncated JSON: never emit raw JSON into a visible tool row (#230).
    if (looksStructured(text)) return sanitisePlainSummary(summariseTruncatedJson(text), "");
    // Plain-text results (errors, refusals, search answers): first sentence only, never a blob.
    const first = text.trim().split(/(?<=[.!?])\s|\n/)[0] ?? "";
    return sanitisePlainSummary(first.length > 160 ? first.slice(0, 159) + "…" : first, "");
  }
  const calculation = draftSummary(toolName, r);
  if (calculation !== null) return calculation;
  const parts: string[] = [];
  const num = (key: string) => (typeof r[key] === "number" ? (r[key] as number) : null);
  const arr = (key: string) => (Array.isArray(r[key]) ? (r[key] as unknown[]) : null);
  const str = (key: string) => (typeof r[key] === "string" ? (r[key] as string) : null);
  // #230: Summarise nested read_architect_design payloads cleanly (levels, walls, openings, slabs, roofs, columns).
  if (object(r.project)) {
    const p = r.project;
    if (typeof p.name === "string" && p.name.trim()) parts.push(`"${p.name.trim().slice(0, 60)}"`);
    if (typeof p.revision === "number") parts.push(`design revision ${p.revision}`);
    if (Array.isArray(p.levels)) parts.push(plural(p.levels.length, "level"));
    if (Array.isArray(p.walls)) parts.push(plural(p.walls.length, "wall"));
    if (Array.isArray(p.openings) && p.openings.length > 0) parts.push(plural(p.openings.length, "opening"));
    if (Array.isArray(p.slabs) && p.slabs.length > 0) parts.push(plural(p.slabs.length, "slab"));
    if (Array.isArray(p.roofs) && p.roofs.length > 0) parts.push(plural(p.roofs.length, "roof"));
    if (Array.isArray(p.columns) && p.columns.length > 0) parts.push(plural(p.columns.length, "column"));
    if (Array.isArray(p.beams) && p.beams.length > 0) parts.push(plural(p.beams.length, "beam"));
    if (Array.isArray(p.stairs) && p.stairs.length > 0) parts.push(plural(p.stairs.length, "stair"));
  }
  if (toolName === "read_architect_design" && str("section")) {
    if (str("section") === "checks") {
      parts.push(`${num("hardCount")} hard, ${num("clearanceCount")} clearance at ${num("clearanceMm")} mm (walls and columns)`);
    } else {
      parts.push(`${str("section")} · ${arr("items")?.length ?? 0} of ${num("total")}`);
    }
  }
  if (arr("created")) parts.push(`created ${plural(arr("created")!.length, "element")}`);
  if (arr("changed")) parts.push(`changed ${plural(arr("changed")!.length, "element")}`);
  if (arr("removed")) parts.push(`removed ${plural(arr("removed")!.length, "element")}`);
  if (num("designRevision") !== null) parts.push(`design revision ${num("designRevision")}`);
  if (r.saved === true) parts.push("saved");
  if (r.rendered === true) parts.push(`rendered ${num("width") && num("height") ? `${num("width")} × ${num("height")}` : "an image"}${str("model") ? ` with ${str("model")}` : ""}`);
  if (str("fileName")) parts.push(`${str("fileName")}${num("byteLength") !== null ? ` (${bytes(num("byteLength")!)})` : ""}`);
  if (str("sha256")) parts.push(`sha256 ${str("sha256")!.slice(0, 12)}…`);
  const takeoffLength = verifiedTakeoffLength(toolName, r);
  if (takeoffLength !== null) parts.push(`${takeoffLength.toFixed(3)} m`);
  if (r.locked === true) parts.push("calibration locked");
  if (str("pane")) parts.push(`pane ${str("pane")}`);
  if (str("projectName")) parts.push(`project "${str("projectName")}"`);
  if (num("projectRevision") !== null) parts.push(`revision ${num("projectRevision")}`);
  if (arr("levels")) parts.push(plural(arr("levels")!.length, "level"));
  if (arr("walls")) parts.push(plural(arr("walls")!.length, "wall"));
  if (arr("sheets")) parts.push(plural(arr("sheets")!.length, "sheet"));
  if (arr("books")) parts.push(plural(arr("books")!.length, "price book"));
  if (arr("blockers")) parts.push(plural(arr("blockers")!.length, "blocker"));
  if (arr("parts")) parts.push(plural(arr("parts")!.length, "part"));
  if (arr("sources")) parts.push(plural(arr("sources")!.length, "source"));
  if (toolName === "read_source_geometry") {
    if (num("page") !== null) parts.push(`sheet ${num("page")}`);
    if (arr("segments")) parts.push(plural(arr("segments")!.length, "segment"));
    if (num("totalSegments") !== null && !arr("segments")) parts.push(plural(num("totalSegments")!, "segment"));
    if (arr("texts")) parts.push(plural(arr("texts")!.length, "text label"));
    if (arr("dimensions")) parts.push(plural(arr("dimensions")!.length, "dimension"));
  }
  if (num("matched") !== null && num("returned") !== null) parts.push(`${num("returned")} of ${num("matched")} matched`);
  if (str("name") && !str("fileName")) parts.push(`"${str("name")}"`);
  if (r.available === false && str("reason")) parts.push(str("reason")!.slice(0, 120));
  if (str("note") && !parts.length) parts.push(str("note")!.slice(0, 140));
  if (str("answer") && !parts.length) parts.push(str("answer")!.slice(0, 140));
  const summary = parts.join(" · ");
  return sanitisePlainSummary(summary.length > 200 ? summary.slice(0, 199) + "…" : summary, "");
}

/**
 * A refusal payload in plain words. The workflow router writes {status, reason, requestedTool, next}
 * for the model to act on; a person needs to know what was skipped and what happens next, never the
 * JSON. The next step is named by its human title so the sentence matches the rest of the chat.
 */
function describeRefusal(r: Record<string, unknown>): string {
  if (r.status === "not-executed" && r.requestedTool === "read_architect_design" &&
      object(r.next) && r.next.tool === "navigate_workspace" && object(r.next.args) && r.next.args.pane === "sketch") {
    return "Not run. Open Design, then read the architectural design again.";
  }
  const reason = typeof r.reason === "string" ? r.reason.replace(/\.$/, "") : "This step was not run";
  const next = r.next && typeof r.next === "object" ? (r.next as { tool?: unknown }).tool : undefined;
  const step = typeof next === "string" ? (TITLES[next] ?? humanise(next)) : null;
  const executed = r.status === "not-executed" ? "Not run" : "Stopped";
  return step ? `${executed}: ${reason}. Next step: ${step.toLowerCase()}.` : `${executed}: ${reason}.`;
}

export function describeToolReceipt(entry: { toolName?: string; text: string; failed?: boolean; executionOrigin?: string }): ToolReceiptView {
  const name = entry.toolName ?? "tool";
  const body = receiptBody(entry.text);
  const appPreflight = entry.executionOrigin === "app-preflight" || body !== entry.text;
  const prefix = appPreflight ? "App preflight (not a model call): " : "";
  const title = prefix + (TITLES[name] ?? humanise(name)), attempt = prefix + (ATTEMPTS[name] ?? humanise(name));
  if (/^Running .*…$/.test(body.trim())) return { title: attempt, status: "running", summary: "Working…", detail: null };
  if (entry.failed) {
    const r = parse(body);
    // A refusal payload is written for the model to read, not for a person. Rendering it verbatim
    // put raw JSON in the chat, which the no-code-in-the-chat rule exists to prevent. Its known
    // fields are turned into a sentence; unknown structured failures never expose the payload.
    const message = r && typeof r.text === "string" ? r.text
      : r && typeof r.reason === "string"
        ? describeRefusal(r)
        : r || looksStructured(body) ? "This step failed." : body;
    const line = plainToolNames(plainFailureSummary(message.trim().split("\n")[0] ?? "", "This step failed."), [name]);
    return { title: attempt, status: "failed", summary: line.length > 200 ? line.slice(0, 199) + "…" : line, detail: null };
  }
  return { title, status: "done", summary: plainToolNames(summariseReceipt(name, body), [name]) || "Completed", detail: null };
}
