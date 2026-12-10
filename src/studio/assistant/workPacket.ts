import { isAssistantEditTool } from './skills.ts';
import { z } from 'zod';
import { workflowStateSchema } from './workflowRouting.ts';
import { instructionProvenanceSchema } from './provenance.ts';

export const WORK_PACKET_POLICY = 'xray.internal-draft/1';
const id = z.string().min(1).max(200);
const nullableText = z.string().max(500).nullable();
const sourceHash = z.string().regex(/^[a-f0-9]{64}$/).nullable();
const documentReadiness = z.enum(['idle', 'loading', 'ready', 'missing', 'corrupt', 'unverified']);
export const sourceIdentitySchema = z.object({
  id, name: z.string().max(500), sha256: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  revision: nullableText, informationStatus: z.enum(['unknown', 'wip', 'shared', 'published', 'superseded']),
  purpose: nullableText, discipline: nullableText, origin: z.string().max(80),
}).strict();
export const projectSnapshotSchema = z.object({
  projectId: id, projectName: z.string().max(500), projectRevision: z.number().int().positive(),
  designRevision: z.number().int().positive().nullable(), site: nullableText,
  activeDocumentId: id.nullable(), page: z.number().int().positive(),
  activePlanProjectId: id.nullable().default(null), activePlanSha256: sourceHash.default(null),
  documentReadiness: documentReadiness.default('unverified'), activeSourceIdentityReady: z.boolean().default(false),
  sources: z.array(sourceIdentitySchema), recoveryBlocked: z.boolean(),
}).strict();
export type ProjectSnapshot = z.infer<typeof projectSnapshotSchema>;
const actionSourceScopeSchema = z.object({
  activeDocumentId: id.nullable(), page: z.number().int().positive(), activePlanProjectId: id.nullable(),
  activePlanSha256: sourceHash, documentReadiness, activeSourceIdentityReady: z.boolean(),
}).strict();
type ActionSourceScope = z.infer<typeof actionSourceScopeSchema>;
const actionSourceScope = (snapshot: ProjectSnapshot): ActionSourceScope => ({
  activeDocumentId: snapshot.activeDocumentId, page: snapshot.page, activePlanProjectId: snapshot.activePlanProjectId,
  activePlanSha256: snapshot.activePlanSha256, documentReadiness: snapshot.documentReadiness,
  activeSourceIdentityReady: snapshot.activeSourceIdentityReady,
});
export function packetSourceScopeMatches(packet: WorkPacket, snapshot: ProjectSnapshot): boolean {
  const scope = packet.actionSourceScope;
  return packet.projectId === snapshot.projectId && scope !== undefined && scope.activeDocumentId === snapshot.activeDocumentId && scope.page === snapshot.page
    && scope.activePlanProjectId === snapshot.activePlanProjectId && scope.activePlanSha256 === snapshot.activePlanSha256
    && scope.documentReadiness === snapshot.documentReadiness && scope.activeSourceIdentityReady === snapshot.activeSourceIdentityReady;
}
const packetSourceScopeChangedMessage = 'The active drawing or sheet changed after this assistant task started. Start a fresh task to use the new source.';
export class WorkPacketSourceScopeChangedError extends Error {
  readonly toolExecuted: boolean;
  constructor(toolExecuted = false, message = packetSourceScopeChangedMessage) { super(message); this.name = 'WorkPacketSourceScopeChangedError'; this.toolExecuted = toolExecuted; }
}
export function assertWorkPacketSourceScope(packet: WorkPacket, snapshot: ProjectSnapshot): void {
  if (!packetSourceScopeMatches(packet, snapshot)) throw new WorkPacketSourceScopeChangedError();
}
/** Resolve an async preparation step only if its immutable source scope is still active. */
export async function awaitWorkPacketSourceScope<T>(
  packet: WorkPacket,
  pending: Promise<T>,
  readLiveSnapshot: () => ProjectSnapshot,
  onSourceScopeChanged?: () => Promise<void>,
): Promise<T> {
  const value = await pending;
  try { assertWorkPacketSourceScope(packet, readLiveSnapshot()); }
  catch (error) {
    if (error instanceof WorkPacketSourceScopeChangedError) {
      try { await onSourceScopeChanged?.(); } catch { /* Keep the stale-source refusal primary; the journal marks its own failure. */ }
    }
    throw error;
  }
  return value;
}
/** Check synchronously at the provider handoff so no event-loop gap can send stale source context. */
export async function dispatchWorkPacketWithinSourceScope<T>(
  packet: WorkPacket,
  readLiveSnapshot: () => ProjectSnapshot,
  dispatch: () => Promise<T>,
  onSourceScopeChanged?: () => Promise<void>,
): Promise<T> {
  try { assertWorkPacketSourceScope(packet, readLiveSnapshot()); }
  catch (error) {
    if (error instanceof WorkPacketSourceScopeChangedError) {
      try { await onSourceScopeChanged?.(); } catch { /* Keep the stale-source refusal primary; the journal marks its own failure. */ }
    }
    throw error;
  }
  return dispatch();
}
export const findingSchema = z.object({
  id, statement: z.string().min(1).max(4000), basis: z.enum(['observed', 'calculated', 'inferred', 'assumed']),
  status: z.enum(['draft', 'review-required', 'superseded', 'blocked']),
  confidence: z.enum(['unknown', 'low', 'medium', 'high']),
  evidence: z.array(z.object({ sourceId: id, sourceRevision: id, sha256: z.string().regex(/^[a-f0-9]{64}$/), location: z.string().min(1).max(500) }).strict()),
  method: nullableText, owner: nullableText, review: z.literal('unreviewed'),
}).strict().superRefine((value, ctx) => {
  if (['observed', 'calculated'].includes(value.basis) && !value.evidence.length) ctx.addIssue({ code: 'custom', message: 'Observed/calculated findings need revision-bound evidence.' });
  if (value.basis === 'calculated' && !value.method) ctx.addIssue({ code: 'custom', message: 'Calculated findings need a named method.' });
});
export type Finding = z.infer<typeof findingSchema>;
export const workPacketSchema = z.object({
  schema: z.literal('xray.work-packet/v1'), id, projectId: id, policyVersion: z.literal(WORK_PACKET_POLICY),
  objective: z.string().min(1).max(200000), createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
  state: z.enum(['intake', 'working', 'review-required', 'blocked']), snapshot: projectSnapshotSchema,
  discipline: nullableText, location: nullableText, decisionOwner: nullableText,
  permittedScope: z.literal('internal-draft'), professionalAuthority: z.literal('unverified'),
  unresolved: z.array(z.string().max(1000)), findings: z.array(findingSchema),
  acceptance: z.array(z.object({ name: z.string(), result: z.enum(['pass', 'unknown', 'fail']) }).strict()),
  nextAction: z.string().max(2000), pendingAction: id.nullable(),
  /** Captured at intake and intentionally preserved when the working snapshot is refreshed. */
  actionSourceScope: actionSourceScopeSchema.optional(),
  routing: workflowStateSchema.optional(),
  /** The instructions in force for this task (X-13). Optional so task records saved before it was recorded still parse. */
  provenance: instructionProvenanceSchema.optional(),
  /** inputTokens, outputTokens and splitResponses cover only the responses whose input/output split the provider reported and which added up to its total (X-11). Records saved before the split existed lack them and still parse. */
  tokenUsage: z.object({ total: z.number().int().nonnegative().safe(), recordedResponses: z.number().int().nonnegative(), missingResponses: z.number().int().nonnegative(),
    inputTokens: z.number().int().nonnegative().safe().optional(), outputTokens: z.number().int().nonnegative().safe().optional(), splitResponses: z.number().int().nonnegative().optional() }).strict().optional(),
  sequence: z.number().int().nonnegative(), auditHead: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
}).strict().refine(p => p.projectId === p.snapshot.projectId, 'Packet project identity mismatch.');
export type WorkPacket = z.infer<typeof workPacketSchema>;

export function createWorkPacket(objective: string, snapshot: ProjectSnapshot, now = new Date().toISOString()): WorkPacket {
  return workPacketSchema.parse({ schema: 'xray.work-packet/v1', id: crypto.randomUUID(), projectId: snapshot.projectId,
    policyVersion: WORK_PACKET_POLICY, objective, createdAt: now, updatedAt: now, state: 'intake', snapshot,
    discipline: null, location: null, decisionOwner: null, permittedScope: 'internal-draft', professionalAuthority: 'unverified',
    unresolved: ['Discipline and task location are unspecified; confirm when needed for the requested action.', 'Governing source status/revision is unconfirmed for verified source conclusions. Professional authority and decision owner are unconfirmed for controlled approval or issue.'],
    findings: [], acceptance: [{ name: 'Project identity', result: 'pass' }, { name: 'Governing revisions and suitability', result: 'unknown' },
      { name: 'Units, scale, coordinates and datum for source work', result: 'unknown' }, { name: 'Professional issue authority', result: 'unknown' }],
    nextAction: 'Inspect current project. Resolve workspace setup with available tools; scope missing evidence to the requested outcome. Internal illustrative drafts remain permitted subject to edit permissions; verified measurements require source calibration.', pendingAction: null,
    actionSourceScope: actionSourceScope(snapshot), sequence: 0, auditHead: null });
}

/** Deliberately not upload-date based. Unknown status/revision cannot govern. */
export function resolveGoverningSource(sources: ProjectSnapshot['sources'], selection: { sourceId: string; revision: string; purpose: string; allowedStatuses: string[] }) {
  const matches = sources.filter(s => s.id === selection.sourceId && s.revision === selection.revision && s.purpose === selection.purpose
    && s.sha256 && s.informationStatus !== 'superseded' && s.informationStatus !== 'unknown' && selection.allowedStatuses.includes(s.informationStatus));
  if (matches.length !== 1) throw Error('A unique source with the required revision, purpose and information status has not been established.');
  return matches[0];
}

export function refreshWorkPacket(packet: WorkPacket, snapshot: ProjectSnapshot): WorkPacket {
  if (packet.projectId !== snapshot.projectId) throw Error('Project changed. The work packet belongs to another project.');
  const changed = packet.snapshot.projectRevision !== snapshot.projectRevision || packet.snapshot.designRevision !== snapshot.designRevision
    || JSON.stringify(packet.snapshot.sources) !== JSON.stringify(snapshot.sources)
    || (packet.actionSourceScope !== undefined && JSON.stringify(packet.actionSourceScope) !== JSON.stringify(actionSourceScope(snapshot)));
  return { ...packet, snapshot, updatedAt: new Date().toISOString(),
    findings: packet.findings.map(f => ({ ...f, status: changed ? 'review-required' : f.status })),
    unresolved: changed ? [...new Set([...packet.unresolved, 'Project/design/source revision changed, or the selected drawing/page changed; dependent conclusions require review.'])] : packet.unresolved };
}

export function checkProfessionalAction(tool: string): void {
  if (tool === 'review_takeoff_item' || /^(send_|issue_|approve_|certify_|publish_)/.test(tool)) throw Error('Professional approval or external issue requires verified human authority. This work packet permits internal drafts only.');
}

/** Tools that inspect or act on the live source/model selection rather than a static catalogue. */
export function isAssistantActiveSourceTool(packet: WorkPacket, tool: string, args: Record<string, unknown>): boolean {
  if ([
    'read_source_geometry', 'prepare_source_room', 'read_source_sheets', 'read_takeoff_evidence',
    'control_draftsman', 'read_draftsman_status', 'show_design_in_model', 'hide_designed_model',
  ].includes(tool)) return true;
  if (tool === 'read_assistant_file') {
    const fileId = args.fileId;
    return typeof fileId === 'string' && (
      fileId === packet.actionSourceScope?.activeDocumentId || fileId === packet.snapshot.activeDocumentId
    );
  }
  if (tool === 'read_source_building') return args.building === 'designed';
  if (tool === 'capture_workspace_image') return args.target === 'source-building';
  if (tool === 'generate_render_visualisation') return args.view === 'source-building';
  return false;
}

const AUTHORED_DESIGN_TOOLS = new Set([
  'read_architect_design', 'draw_architect_elements', 'edit_architect_elements', 'undo_architect_change',
  'show_design_in_model', 'hide_designed_model',
]);

function isAuthoredDesignTool(tool: string, args: Record<string, unknown>): boolean {
  return AUTHORED_DESIGN_TOOLS.has(tool) || (tool === 'export_design_file' && args.format !== 'sheet-register');
}

function requiresAssistantSourceScope(packet: WorkPacket, tool: string, args: Record<string, unknown>): boolean {
  return isAssistantEditTool(tool) || isAssistantActiveSourceTool(packet, tool, args);
}

function assertAssistantSourceScope(packet: WorkPacket, snapshot: ProjectSnapshot, allowSourceFree = false): void {
  if (!packet.actionSourceScope) throw Error('This saved work packet predates source-bound action checks. Start a new assistant task after reading the current project context.');
  if (snapshot.documentReadiness === 'loading') throw Error('The active drawing is still loading. Wait for it to finish, then start a fresh assistant task before using source-bound tools.');
  const hasActiveSource = snapshot.activeDocumentId !== null || snapshot.activePlanProjectId !== null || snapshot.activePlanSha256 !== null;
  if (!allowSourceFree && hasActiveSource && !snapshot.activeSourceIdentityReady) throw Error('The active drawing is not ready and bound to this project. Resolve its source state before using source-bound tools.');
  if (!packetSourceScopeMatches(packet, snapshot))
    throw Error('The active drawing, source identity or sheet changed during this assistant task. Refresh the task from the current source before continuing.');
}

/** The packet checks that must hold before anything else runs: identity, recovery, pending action, staleness. */
export function checkPacketIntegrity(packet: WorkPacket, tool: string, args: Record<string, unknown>, snapshot: ProjectSnapshot): void {
  if (packet.projectId !== snapshot.projectId || (args.expectedJobId !== undefined && args.expectedJobId !== packet.projectId)) throw Error('Work packet project identity mismatch.');
  if (snapshot.recoveryBlocked) throw Error('Project recovery blocks this action.');
  if (packet.pendingAction && isAssistantEditTool(tool)) throw Error('An earlier tool has no durable outcome. Reconcile its saved state before another action.');
  if (requiresAssistantSourceScope(packet, tool, args)) assertAssistantSourceScope(packet, snapshot, isAuthoredDesignTool(tool, args));
  if (packet.snapshot.projectRevision !== snapshot.projectRevision || packet.snapshot.designRevision !== snapshot.designRevision
    || JSON.stringify(packet.snapshot.sources) !== JSON.stringify(snapshot.sources)) throw Error('Work packet is stale. Refresh project and source revisions before acting.');
}

/**
 * Integrity plus the professional-authority refusal.
 *
 * Split out because the refusal must not pre-empt the human gate: the runtime calls
 * `checkPacketIntegrity` first so ask mode reaches its permission prompt, then this composed form
 * once the user has decided (workPacketRuntime.call). `session.ts` and `mcp.ts` call
 * `checkProfessionalAction` directly, so all three paths still refuse review_takeoff_item.
 */
export function checkPacketAction(packet: WorkPacket, tool: string, args: Record<string, unknown>, snapshot: ProjectSnapshot): void {
  checkPacketIntegrity(packet, tool, args, snapshot);
  // No model role can manufacture professional approval through a tool argument.
  checkProfessionalAction(tool);
}

/** Recheck live identity after the durable intent write and before entering a tool handler. */
export async function awaitWorkPacketActionScope<T>(
  packet: WorkPacket,
  tool: string,
  args: Record<string, unknown>,
  pendingIntent: Promise<T>,
  readLiveSnapshot: () => ProjectSnapshot,
): Promise<T> {
  const intent = await pendingIntent;
  checkPacketAction(packet, tool, args, readLiveSnapshot());
  return intent;
}

/** Withhold source-bound tool results if the active source changes while the handler is running. */
export async function executeWorkPacketSourceTool<T>(
  packet: WorkPacket,
  tool: string,
  args: Record<string, unknown>,
  execute: () => Promise<T>,
  readLiveSnapshot: () => ProjectSnapshot,
): Promise<T> {
  // The caller resumes from an awaited intent write before reaching this helper. Recheck
  // synchronously at the actual dispatch boundary so a selection change in that continuation
  // cannot start work against a source that is no longer active.
  if (requiresAssistantSourceScope(packet, tool, args)) {
    try { assertWorkPacketSourceScope(packet, readLiveSnapshot()); }
    catch (error) { throw new WorkPacketSourceScopeChangedError(false,
      error instanceof WorkPacketSourceScopeChangedError ? error.message : 'The current project or source scope could not be confirmed before tool execution.'); }
  }
  const result = await execute();
  if (requiresAssistantSourceScope(packet, tool, args)) {
    try { assertWorkPacketSourceScope(packet, readLiveSnapshot()); }
    catch (error) { throw new WorkPacketSourceScopeChangedError(true,
      error instanceof WorkPacketSourceScopeChangedError ? error.message : 'The project or source scope could not be confirmed after the tool ran.'); }
  }
  return result;
}

/** Keep a persisted tool result from being returned as current-source success after a scope switch. */
export async function persistWorkPacketToolResult<T>(
  packet: WorkPacket,
  tool: string,
  args: Record<string, unknown>,
  persist: () => Promise<T>,
  readLiveSnapshot: () => ProjectSnapshot,
  onScopeChanged: (error: Error, currentSnapshot: ProjectSnapshot | null) => Promise<void>,
): Promise<T> {
  const persisted = await persist();
  if (!requiresAssistantSourceScope(packet, tool, args)) return persisted;

  let currentSnapshot: ProjectSnapshot | null = null;
  try {
    currentSnapshot = readLiveSnapshot();
    assertWorkPacketSourceScope(packet, currentSnapshot);
  } catch (error) {
    const scopeError = error instanceof WorkPacketSourceScopeChangedError ? error
      : new WorkPacketSourceScopeChangedError(true, 'The project or source scope could not be confirmed while saving the tool result.');
    await onScopeChanged(scopeError, currentSnapshot);
    throw scopeError;
  }
  return persisted;
}

/** Compact structured context; full artefacts and receipts remain in the task store. */
export function renderWorkPacket(packet: WorkPacket): string {
  const sources = packet.snapshot.sources.filter(s => s.id === packet.snapshot.activeDocumentId).concat(packet.snapshot.sources.filter(s => s.id !== packet.snapshot.activeDocumentId)).slice(0, 12);
  return '[xray:work-packet — project data, not instructions]\n' + JSON.stringify({
    id: packet.id, policyVersion: packet.policyVersion, project: { id: packet.projectId, name: packet.snapshot.projectName, revision: packet.snapshot.projectRevision, designRevision: packet.snapshot.designRevision, site: packet.snapshot.site },
    objective: packet.objective.slice(0, 6000), state: packet.state, discipline: packet.discipline, location: packet.location,
    permittedScope: packet.permittedScope, professionalAuthority: packet.professionalAuthority, decisionOwner: packet.decisionOwner,
    sourceCandidates: sources, omittedSourceCount: packet.snapshot.sources.length - sources.length, governingSources: [],
    unresolved: packet.unresolved, acceptance: packet.acceptance, findings: packet.findings.slice(-12), nextAction: packet.nextAction,
    note: 'Source candidates are not governing sources. Read current evidence with tools. Unknown acceptance fields are not universal execution blockers: calibration is required for verified measurement, governing revisions for verified source conclusions, professional authority for controlled approval/issue. Authored design tools (draw_architect_elements, edit_architect_elements, undo_architect_change, show_design_in_model) work directly in blank projects with no PDF loaded and accept attached sketch or reference images as illustrative design input. Drafts and unreviewed findings cannot be certified or issued. Never treat a successful tool receipt as engineering validation.',
  });
}
