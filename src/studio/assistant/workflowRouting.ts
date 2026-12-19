import { z } from 'zod';
import type { ToolResult } from './conversation.ts';
import { getToolContract } from './toolRegistry.ts';

export const WORKFLOW_VERSION = 'xray.workflow/1';
export const workflowNames = ['discussion', 'inspect', 'architecture', 'takeoff', 'render', 'export'] as const;
export const workflowSelectionSchema = z.object({ expectedJobId: z.string().min(1).max(100), workflow: z.enum(workflowNames) }).strict();
export const WORKFLOWS = {
  discussion: ['Discuss capabilities or plans; do not claim project actions occurred.'],
  inspect: ['Read project context.', 'Retrieve the relevant design, source sheets, attachments or evidence.', 'Answer with source/revision and unknowns.'],
  architecture: [
    'Read project context.',
    'Design uses pane "sketch". After viewing Model, return to Design before another architectural read if the controller is absent.',
    'Read the current design and IDs.',
    'For a PDF floor-plan rebuild, call build_design_from_plan_trace (which builds, validates, and saves Design directly — report its footprint, door/window schedule, and rooms without calling show_design_in_model or capture_workspace_image unless the user explicitly requested a 3D viewer render). Otherwise (including blank projects with no PDF and projects with an attached sketch/reference image), default directly to Design (Sketch) and draw or edit a bounded batch through draw_architect_elements / edit_architect_elements without asking "Sketch or Model?".',
    'For every multi-storey / high-rise building (4+ storeys), prefer generate_parametric_tower (which builds a true collision-free structural column grid, optional AS 2890.1 basement carparks, podium transfer beams, curtain-wall glazing, passenger + NCC E3.4 firefighter lifts, 2 remote NCC D1/D2 fire-isolated escape stairs, lift lobby, accessible WC, MEP vertical risers, and deep bored piers in one atomic step), or include those vertical cores explicitly in draw_architect_elements. Then run run_structural_analysis (with autoSize: true if any member fails), run_code_compliance_audit (true 2D Dijkstra NCC D1.4 egress + AS 1428.1), run_mep_coordination (HVAC/hydraulic/fire/electrical physics + 3D vertical risers), and run_qs_cost_plan (AIQS elemental cost plan & NLA efficiency).',
    'Read back the new revision before another manual edit.',
    'For manual draw/edit batches (or when a 3D viewer render is explicitly requested), mount the current design in Model and capture actual pixels.',
    'Inspect any returned image; correct with tools or report limitations.',
  ],
  takeoff: ['Read project context and source sheets.', 'Read evidence on the target sheet.', 'Use calibration/trace tools only with their required real inputs and permissions.', 'Read the resulting evidence again; report exclusions and unknowns.'],
  render: ['Read project context.', 'For newly authored geometry, read and mount its current revision.', 'Capture the requested view.', 'Generate a visualisation of that view; it is not new geometry or verified evidence.'],
  export: ['Read project context.', 'Read current authored design, or source sheets for a sheet register.', 'Finish any outstanding authored-design readback and capture.', 'Export the requested format and inspect the actual delivery receipt.'],
} as const;

// Project source registries already have their own storage/context budgets; do not add a hidden document-count limit here.
const stamp = z.string();
export const workflowStateSchema = z.object({
  version: z.literal(WORKFLOW_VERSION), selected: z.enum(workflowNames).nullable(),
  context: stamp.nullable(), designRead: stamp.nullable(), sheetsRead: stamp.nullable(), evidenceRead: stamp.nullable(),
  priceBooksRead: stamp.nullable().optional(),
  mounted: stamp.nullable(), sceneSha256: z.string().nullable(), captured: stamp.nullable(), captureView: z.string().nullable(),
  designChanged: z.boolean(), evidenceChanged: z.boolean(), mutationCount: z.number().int().nonnegative(),
  rendered: z.boolean(), exported: z.boolean(),
  failure: z.string().nullable(),
  showDesignFailures: z.number().int().nonnegative().optional(),
}).strict();
export type WorkflowState = z.infer<typeof workflowStateSchema>;
export type RoutingContext = {
  projectId: string; projectRevision: number; designRevision: number | null;
  sourceKey: string; sheet: number; architectReady: boolean; pane: string; renderedSceneSha256: string | null;
};
export type RouteStep = { tool: string; args: Record<string, unknown>; reason: string };
export function emptyWorkflow(): WorkflowState {
  return { version: WORKFLOW_VERSION, selected: null, context: null, designRead: null, sheetsRead: null, evidenceRead: null,
    mounted: null, sceneSha256: null, captured: null, captureView: null, designChanged: false, evidenceChanged: false, mutationCount: 0, rendered: false, exported: false, failure: null };
}
const contextKey = (c: RoutingContext) => JSON.stringify([c.projectId, c.projectRevision, c.sourceKey, c.sheet]);
const designKey = (c: RoutingContext) => JSON.stringify([c.projectId, c.designRevision]);
const evidenceKey = (c: RoutingContext, sheet?: unknown) => JSON.stringify([contextKey(c), sheet ?? 'all']);
const captureKey = (c: RoutingContext) => JSON.stringify([contextKey(c), designKey(c), c.pane, c.renderedSceneSha256]);
const ARCHITECT_EDITS = new Set(['draw_architect_elements', 'edit_architect_elements', 'undo_architect_change', 'generate_parametric_tower']);
const TAKEOFF_EDITS = new Set(['calibrate_source_sheet', 'trace_takeoff_run', 'remove_takeoff_trace']);
const DRAFT_CALCULATIONS = new Set(['calculate_draft_roof_area', 'calculate_draft_duct_material', 'classify_draft_quantities', 'calculate_draft_roof_sheet_coverage', 'calculate_draft_duct_wrap']);
/**
 * Reads that never need a workflow selected first.
 *
 * The router exists to stop a mutation running against stale or unverified state. A read that
 * changes nothing cannot do that, so gating one only costs the user a round trip and shows them a
 * refusal they cannot act on.
 *
 * `read_assistant_file` is the clearest case, observed live 2026-09-10: the user attached an
 * elevation drawing and asked about it, and the assistant was refused with "Workflow prerequisite
 * missing" for trying to read the file the user had just handed it. It still verifies the project
 * through `expectedJobId` inside the tool, so the binding is not weakened here; only the ordering
 * requirement is lifted. The same applies to reading price books, draftsman telemetry and a source
 * building: all are inspection, and any edit they precede is still gated on its own terms.
 */
const UNBOUND_READS = new Set(['xray_bootstrap', 'get_engineering_playbook', 'get_run_state', 'start_run', 'claim_step', 'complete_step', 'close_run',
  'read_project_context', 'read_gate_status', 'switch_stage', 'read_workbench_structure', 'read_work_packet', 'read_work_packet_event', 'web_search',
  'calculate_draft_roof_area', 'calculate_draft_duct_material', 'classify_draft_quantities',
  'calculate_draft_roof_sheet_coverage', 'calculate_draft_duct_wrap', 'calculate_draft_plumbing',
  'read_assistant_file', 'read_price_books', 'read_draftsman_status', 'read_source_building',
  'run_code_compliance_audit', 'run_qs_cost_plan']);
const bound = (c: RoutingContext) => ({ expectedJobId: c.projectId });
const contextStep = (): RouteStep => ({ tool: 'read_project_context', args: {}, reason: 'Read the current project identity, revision and workspace state.' });
const designStep = (c: RoutingContext): RouteStep => !c.architectReady
  ? { tool: 'navigate_workspace', args: { ...bound(c), pane: 'sketch' },
    reason: 'Open Design with navigate_workspace using pane "sketch". Wait for its successful receipt, then call read_architect_design for the same project. If navigation is unavailable or permission is refused, report the limitation and stop. Do not repeat edits.' }
  : { tool: 'read_architect_design', args: bound(c), reason: 'Retrieve current design IDs and revision before authoring, mounting or exporting.' };

/** Selects a known process, never infers permissions or invents coordinates from user text. */
export function nextToolStep(s: WorkflowState, tool: string, args: Record<string, unknown>, c: RoutingContext): RouteStep | null {
  if (tool === 'read_workflow_route' || UNBOUND_READS.has(tool)) return null;
  if (!s.selected) {
    const workflow = ARCHITECT_EDITS.has(tool) || tool === 'build_design_from_plan_trace' || tool === 'show_design_in_model' || tool === 'run_structural_analysis' ? 'architecture'
      : TAKEOFF_EDITS.has(tool) ? 'takeoff' : tool === 'generate_render_visualisation' ? 'render' : tool === 'export_design_file' ? 'export' : 'inspect';
    return { tool: 'read_workflow_route', args: { ...bound(c), workflow }, reason: 'Select the workflow for this requested tool. Use discussion for a discussion-only task. Selection is not edit permission.' };
  }
  if (s.context !== contextKey(c)) return contextStep();
  const isStructuralAutoSize = tool === 'run_structural_analysis' && args.autoSize === true;
  const architectural = ARCHITECT_EDITS.has(tool) || isStructuralAutoSize || tool === 'show_design_in_model' || (tool === 'export_design_file' && args.format !== 'sheet-register');
  if (tool === 'read_architect_design' && !c.architectReady) return designStep(c);
  if (architectural && (s.designRead !== designKey(c) || ((ARCHITECT_EDITS.has(tool) || isStructuralAutoSize) && !c.architectReady))) return designStep(c);
  if (TAKEOFF_EDITS.has(tool) || tool === 'manage_source_sheet' || (tool === 'export_design_file' && args.format === 'sheet-register')) {
    if (s.sheetsRead !== contextKey(c)) return { tool: 'read_source_sheets', args: bound(c), reason: 'Read the current source identity and sheet register before changing or exporting it.' };
  }
  if (TAKEOFF_EDITS.has(tool) && s.evidenceRead !== evidenceKey(c) && s.evidenceRead !== evidenceKey(c, args.sheet)) {
    return { tool: 'read_takeoff_evidence', args: { ...bound(c), ...(typeof args.sheet === 'number' ? { sheet: args.sheet } : {}) }, reason: 'Inspect current target-sheet calibration and traces. This does not replace calibration/authority checks in the actual tool.' };
  }
  const contract = getToolContract(tool);
  if (contract?.requiredReads?.includes('read_price_books') && s.priceBooksRead !== contextKey(c)) {
    return { tool: 'read_price_books', args: bound(c), reason: 'Read current price books and worksheet lines before adding or importing priced rates.' };
  }
  if (tool === 'generate_render_visualisation' && (s.captured !== captureKey(c) || s.captureView !== args.view)) {
    return { tool: 'capture_workspace_image', args: { ...bound(c), target: args.view }, reason: 'Inspect actual current-view pixels before requesting an AI illustration.' };
  }
  if (s.designChanged && ((tool === 'capture_workspace_image' && args.target === 'source-building') || tool === 'export_design_file')) {
    if (s.designRead !== designKey(c)) return designStep(c);
    if ((s.showDesignFailures ?? 0) < 2 && (s.mounted !== designKey(c) || s.sceneSha256 !== c.renderedSceneSha256 || c.pane !== 'model')) {
      return { tool: 'show_design_in_model', args: { ...bound(c), expectedRevision: c.designRevision, displayMode: 'solid' }, reason: 'Mount the current authored revision, not a catalog model or an older scene.' };
    }
    if (tool === 'export_design_file' && (s.captured !== captureKey(c) || s.captureView !== 'source-building')) {
      return { tool: 'capture_workspace_image', args: { ...bound(c), target: 'source-building' }, reason: 'Inspect the current authored model before exporting this task’s changes.' };
    }
  }
  return null;
}

function receipt(result: ToolResult): Record<string, unknown> {
  try { return JSON.parse(result.content.filter(c => c.type === 'text').map(c => c.text ?? '').join('\n')); } catch { return {}; }
}
/** Only actual successful receipts advance prerequisites. Failed/rejected calls never do. */
export function recordWorkflowResult(s: WorkflowState, tool: string, args: Record<string, unknown>, result: ToolResult, before: RoutingContext, after: RoutingContext): WorkflowState {
  const next = { ...s };
  if (result.isError) {
    const showDesignFailures = tool === 'show_design_in_model'
      ? (s.showDesignFailures ?? 0) + 1
      : s.showDesignFailures;
    const failureNote = tool === 'show_design_in_model' && (showDesignFailures ?? 0) >= 2
      ? 'show_design_in_model failed twice; stop retrying the 3D viewer, report what is saved in Design, and finish.'
      : `${tool} failed; inspect its actual receipt. Do not claim this action completed.`;
    return { ...next, failure: failureNote, ...(showDesignFailures !== undefined ? { showDesignFailures } : {}) };
  }
  if (next.failure?.startsWith(`${tool} `) || next.failure?.startsWith(`${tool}:`)) next.failure = null;
  const data = receipt(result);
  if (tool === 'read_workflow_route') {
    const selection = workflowSelectionSchema.safeParse(args);
    if (selection.success && selection.data.expectedJobId === after.projectId) next.selected = selection.data.workflow;
    return next; // Selecting another route cannot erase outstanding verification or failed outcomes.
  }
  if (before.projectId !== after.projectId) return next;
  // A completed, project-bound arithmetic tool needs no separate navigation or
  // workflow-selection call. Preserve any already selected process and its checks.
  if (!next.selected && DRAFT_CALCULATIONS.has(tool) && data.projectId === after.projectId
    && data.projectRevision === after.projectRevision && data.verifiedQuoteEligible === false) next.selected = 'discussion';
  if (tool === 'read_project_context' && data.projectId === after.projectId && data.projectRevision === after.projectRevision) next.context = contextKey(after);
  if (tool === 'read_architect_design') {
    const project = data.project as { id?: string; revision?: number } | undefined;
    if (project?.id === after.projectId && project.revision === after.designRevision && !data.blocked && !data.pendingDraft) next.designRead = designKey(after);
    if (data.blocked || data.pendingDraft) next.failure = 'read_architect_design reports a blocked workspace or unfinished drawing gesture. Resolve that actual state before editing.';
  }
  if (tool === 'read_source_sheets' && contextKey(before) === contextKey(after)) next.sheetsRead = contextKey(after);
  if (tool === 'read_takeoff_evidence' && contextKey(before) === contextKey(after)) {
    next.evidenceRead = evidenceKey(after, args.sheet);
    if (args.sheet === undefined) next.evidenceChanged = false;
  }
  if (tool === 'read_price_books' && contextKey(before) === contextKey(after)) {
    next.priceBooksRead = contextKey(after);
  }
  if (tool === 'add_priced_line' || tool === 'import_price_book') {
    next.mutationCount++;
    next.priceBooksRead = contextKey(after);
    next.failure = null;
  }
  if (tool === 'update_site_survey' || tool === 'create_bcf_issue' || tool === 'update_scope_checklist' || tool === 'add_project_memory_note') {
    next.mutationCount++;
    next.failure = null;
  }
  if (ARCHITECT_EDITS.has(tool) || (tool === 'run_structural_analysis' && data.autoSized === true && data.saved === true)) {
    // #240: The assistant's own verified save receipt confirms the resulting designRevision and IDs,
    // so it counts as a fresh read of that revision and avoids wasting a follow-up read_architect_design turn.
    const receiptRev = typeof data.designRevision === 'number'
      ? data.designRevision
      : (typeof data.revision === 'number' ? data.revision : null);
    const verifiedReceipt = data.saved === true && receiptRev !== null && receiptRev === after.designRevision;
    next.designChanged = true;
    next.mutationCount++;
    next.designRead = verifiedReceipt ? designKey(after) : null;
    next.mounted = null;
    next.captured = null;
    next.failure = null;
  }
  if (tool === 'build_design_from_plan_trace' && data.built === true) {
    if (!next.selected) next.selected = 'architecture';
    if (typeof data.designRevision === 'number' && data.designRevision === after.designRevision) next.designRead = designKey(after);
    next.mutationCount++;
    next.failure = null;
  }
  if (TAKEOFF_EDITS.has(tool)) { next.evidenceChanged = true; next.evidenceRead = null; next.mutationCount++; next.failure = null; }
  if (tool === 'generate_render_visualisation') next.rendered = true;
  if (tool === 'export_design_file') {
    next.exported = data.downloaded === true;
    if (!next.exported) next.failure = 'Export receipt did not confirm browser delivery. Do not claim the file was delivered.';
  }
  if (tool === 'show_design_in_model' && data.mounted === true && typeof data.sceneSha256 === 'string' && (after.designRevision === null || data.designRevision === after.designRevision)) {
    next.mounted = designKey(after); next.sceneSha256 = data.sceneSha256; next.failure = null;
  }
  if (tool === 'capture_workspace_image' && captureKey(before) === captureKey(after) && data.target === args.target && Number(data.frame) > 0
    && result.content.some(c => c.type === 'image' && !!c.data)) {
    next.captured = captureKey(after); next.captureView = String(args.target);
  }
  if (['navigate_workspace', 'control_draftsman', 'hide_designed_model'].includes(tool)) next.captured = null;
  return next;
}

export function completionStep(s: WorkflowState, c: RoutingContext): RouteStep | null {
  // A real failure may require a missing input or user decision. Never force a mutation retry.
  if (s.failure) return null;
  if (!s.selected) return { tool: 'read_workflow_route', args: bound(c), reason: 'Select the task workflow before giving the final answer. For a discussion, select discussion; no geometry actions are required.' };
  if (s.selected !== 'discussion' && s.context !== contextKey(c)) return contextStep();
  if (s.designChanged) {
    const prerequisite = nextToolStep(s, 'export_design_file', { format: 'ifc' }, c);
    if (prerequisite) return prerequisite;
  }
  if (s.evidenceChanged) return { tool: 'read_takeoff_evidence', args: bound(c), reason: 'Read back the changed takeoff evidence before reporting completion.' };
  if (s.selected === 'takeoff' && !s.evidenceRead) return { tool: 'read_takeoff_evidence', args: bound(c), reason: 'Retrieve current takeoff evidence before reporting results.' };
  if (s.selected === 'render' && !s.rendered) return { tool: 'generate_render_visualisation', args: { ...bound(c), view: c.pane === 'model' ? 'source-building' : 'architect' }, reason: 'No render has completed in this task. Capture the intended view, then call the render tool.' };
  if (s.selected === 'export' && !s.exported) return { tool: 'export_design_file', args: bound(c), reason: 'No export delivery has completed in this task. Use the requested format and its current revision; inspect the actual export receipt.' };
  if (s.selected === 'architecture' && s.mutationCount === 0 && !s.mounted) {
    // A read-only completion preflight cannot navigate. Leave the pane switch
    // to the normal permission-checked tool path before requesting the read.
    if (!c.architectReady) return designStep(c);
    return { tool: 'read_architect_design', args: bound(c), reason: 'No architectural edit has completed in this task. Continue the requested creation with tools; if the request is discussion/inspection only, select that workflow instead.' };
  }
  return null;
}

export function routingBrief(s: WorkflowState, c: RoutingContext): string {
  // Conditional guidance, never a requirement to leave a completed Model view.
  const beforeDesignRead = c.pane === 'model' && !c.architectReady && !s.failure && s.selected && s.selected !== 'discussion'
    ? nextToolStep(s, 'read_architect_design', bound(c), c) : undefined;
  return '[xray:workflow-route]\n' + JSON.stringify({ version: WORKFLOW_VERSION, selected: s.selected, workflows: WORKFLOWS,
    nextRequired: completionStep(s, c), beforeDesignRead, lastFailure: s.failure,
    rules: 'Select read_workflow_route for the user’s task. Follow the declared process using actual tools throughout; a narrative is not an action. Route selection grants no permission. When Design (Sketch) is open, no source PDF is bound, or the user asks to build/draw without asking questions, default straight to Sketch mode and draw directly using draw_architect_elements / edit_architect_elements (attached PNG/JPEG sketches are valid visual references for illustrative drafting — never ask "Sketch or Model?" or refuse for lack of a PDF). If drawing dimensions disagree (e.g. sub-dimensions do not add up to the overall dimension), report the exact conflict clearly rather than silently choosing one. If show_design_in_model fails, retry at most once, then report what is saved in Design and stop. Read receipts and returned images, correct or report defects. Capture/readback establish inspection, not engineering approval. Do not invent a procedural, array or mesh tool; these are not implemented. If a tool is rejected, use the returned next step, then retry only when appropriate. Re-read revisions after changes. If required input or permission is missing, report it instead of retrying indefinitely.' });
}
