import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorkPacket, refreshWorkPacket, packetSourceScopeMatches, checkPacketAction, checkPacketIntegrity, resolveGoverningSource, findingSchema, renderWorkPacket, workPacketSchema, type ProjectSnapshot } from './workPacket.ts';
import { hashEvent } from './workPacketStore.ts';
const snapshot: ProjectSnapshot = { projectId: 'p1', projectName: 'Tower A', projectRevision: 1, designRevision: 1, site: null,
  activeDocumentId: 's1', page: 6, activePlanProjectId: 'p1', activePlanSha256: 'a'.repeat(64), documentReadiness: 'ready', activeSourceIdentityReady: true,
  recoveryBlocked: false, sources: [{ id: 's1', name: 'Structural P3.pdf', sha256: 'a'.repeat(64),
    revision: null, informationStatus: 'unknown', purpose: null, discipline: null, origin: 'desktop' }] };
test('ingested filename/hash do not confer revision, governing status or professional authority', () => {
  const packet = createWorkPacket('Check Level 6', snapshot);
  assert.equal(packet.professionalAuthority, 'unverified');
  assert.equal(packet.snapshot.sources[0].revision, null);
  assert.throws(() => resolveGoverningSource(snapshot.sources, { sourceId: 's1', revision: 'P3', purpose: 'construction', allowedStatuses: ['published'] }), /not been established/);
  assert.match(renderWorkPacket(packet), /Source candidates are not governing sources/);
});
test('governing source selection binds purpose, status, revision and hash; superseded never governs', () => {
  const source = { ...snapshot.sources[0], revision: 'P3', purpose: 'coordination', informationStatus: 'shared' as const };
  const selection = { sourceId: 's1', revision: 'P3', purpose: 'coordination', allowedStatuses: ['shared', 'superseded'] };
  assert.equal(resolveGoverningSource([source], selection).revision, 'P3');
  assert.throws(() => resolveGoverningSource([{ ...source, informationStatus: 'superseded' }], selection));
  assert.throws(() => resolveGoverningSource([source, source], selection));
  assert.throws(() => resolveGoverningSource([source], { ...selection, purpose: 'construction' }));
});
test('project switch, stale design, source replacement and pending action prevent execution', () => {
  const p = createWorkPacket('Draw a concept', snapshot);
  assert.doesNotThrow(() => checkPacketAction(p, 'draw_architect_elements', { expectedJobId: 'p1' }, snapshot));
  assert.throws(() => checkPacketAction(p, 'draw_architect_elements', {}, { ...snapshot, projectId: 'p2' }), /identity/);
  assert.throws(() => checkPacketAction(p, 'draw_architect_elements', {}, { ...snapshot, designRevision: 2 }), /stale/);
  assert.throws(() => checkPacketAction(p, 'draw_architect_elements', {}, { ...snapshot, sources: [] }), /stale/);
  assert.throws(() => checkPacketAction({ ...p, pendingAction: 'unfinished' }, 'draw_architect_elements', {}, snapshot), /durable outcome/);
  assert.doesNotThrow(() => checkPacketAction({ ...p, pendingAction: 'unfinished' }, 'read_architect_design', {}, snapshot));
});
test('assistant edits keep their intake drawing and sheet scope after packet refresh', () => {
  const packet = createWorkPacket('Draw the walls shown on the active sheet', snapshot);
  const changed = { ...snapshot, activeDocumentId: 's2', activePlanSha256: 'b'.repeat(64), page: 2,
    sources: [{ ...snapshot.sources[0], id: 's2', name: 'Structural P4.pdf', sha256: 'b'.repeat(64) }] };
  const refreshed = refreshWorkPacket(packet, changed);
  assert.deepEqual(refreshed.actionSourceScope, packet.actionSourceScope, 'refresh may update review context but cannot rebase the proposed edit');
  assert.throws(() => checkPacketIntegrity(refreshed, 'draw_architect_elements', { expectedJobId: 'p1' }, changed), /drawing, source identity or sheet changed/);
  assert.equal(refreshed.findings.every(finding => finding.status === 'review-required'), true);
});
test('source scope comparison detects sheet, replacement and loading transitions', () => {
  const packet = createWorkPacket('Trace the active sheet', snapshot);
  assert.equal(packetSourceScopeMatches(packet, snapshot), true);
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, page: 7 }), false);
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, activePlanSha256: 'b'.repeat(64) }), false);
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, documentReadiness: 'loading', activePlanProjectId: null,
    activePlanSha256: null, activeSourceIdentityReady: false }), false);
  const sourceFree = { ...snapshot, activeDocumentId: null, page: 1, activePlanProjectId: null,
    activePlanSha256: null, documentReadiness: 'idle' as const, activeSourceIdentityReady: true, sources: [] };
  assert.equal(packetSourceScopeMatches(createWorkPacket('Illustrative concept', sourceFree), sourceFree), true);
});
test('same-document replacement and the pending-selection loading window block assistant edits', () => {
  const packet = createWorkPacket('Draft source-backed walls', snapshot);
  const sameIdReplacement = { ...snapshot, activePlanSha256: 'b'.repeat(64) };
  const refreshedReplacement = refreshWorkPacket(packet, sameIdReplacement);
  assert.throws(() => checkPacketIntegrity(refreshedReplacement, 'draw_architect_elements', {}, sameIdReplacement), /drawing, source identity or sheet changed/);
  const loading = { ...snapshot, documentReadiness: 'loading' as const, activePlanProjectId: null, activePlanSha256: null, activeSourceIdentityReady: false };
  const refreshedLoading = refreshWorkPacket(packet, loading);
  assert.throws(() => checkPacketIntegrity(refreshedLoading, 'draw_architect_elements', {}, loading), /still loading/);
});
test('explicit source-free illustrative drafting remains available when no drawing is selected', () => {
  const sourceFree: ProjectSnapshot = { ...snapshot, activeDocumentId: null, page: 1, activePlanProjectId: null,
    activePlanSha256: null, documentReadiness: 'idle', activeSourceIdentityReady: true, sources: [] };
  const packet = createWorkPacket('Create an illustrative concept without a plan', sourceFree);
  assert.doesNotThrow(() => checkPacketIntegrity(packet, 'draw_architect_elements', { expectedJobId: 'p1' }, sourceFree));
});
test('legacy saved work packets remain readable but cannot perform unscoped assistant edits', () => {
  const legacy = JSON.parse(JSON.stringify(createWorkPacket('Old saved task', snapshot))) as Record<string, unknown>;
  const oldSnapshot = legacy.snapshot as Record<string, unknown>;
  delete legacy.actionSourceScope;
  delete oldSnapshot.activePlanProjectId; delete oldSnapshot.activePlanSha256; delete oldSnapshot.documentReadiness; delete oldSnapshot.activeSourceIdentityReady;
  const parsed = workPacketSchema.parse(legacy);
  assert.equal(parsed.actionSourceScope, undefined);
  assert.equal(parsed.snapshot.activeSourceIdentityReady, false);
  assert.equal(parsed.snapshot.documentReadiness, 'unverified');
  assert.throws(() => checkPacketIntegrity(parsed, 'draw_architect_elements', {}, parsed.snapshot), /predates source-bound action checks/);
});
test('app editing permission never supplies professional approval or external issue authority', () => {
  const p = createWorkPacket('Prepare an RFI', snapshot);
  for (const tool of ['send_rfi', 'issue_instruction', 'certify_design', 'approve_design', 'review_takeoff_item'])
    assert.throws(() => checkPacketAction(p, tool, { approved: true, approver: 'Engineer' }, snapshot), /verified human authority/);
});

test('the authority refusal is separable from the packet integrity checks', () => {
  // D6: the runtime runs the integrity checks before the permission prompt, so the prompt can be
  // reached at all, and the composed check (authority included) once the user has decided. Splitting
  // them must not weaken either: integrity still refuses identity, staleness and pending actions, and
  // the composed form still refuses every professional verb.
  const p = createWorkPacket('Prepare an RFI', snapshot);
  assert.doesNotThrow(() => checkPacketIntegrity(p, 'review_takeoff_item', { expectedJobId: 'p1' }, snapshot));
  assert.throws(() => checkPacketIntegrity(p, 'review_takeoff_item', { expectedJobId: 'p2' }, snapshot), /identity/);
  assert.throws(() => checkPacketIntegrity(p, 'draw_architect_elements', {}, { ...snapshot, designRevision: 2 }), /stale/);
  assert.throws(() => checkPacketIntegrity({ ...p, pendingAction: 'unfinished' }, 'draw_architect_elements', {}, snapshot), /durable outcome/);
  assert.doesNotThrow(() => checkPacketIntegrity({ ...p, pendingAction: 'unfinished' }, 'read_architect_design', {}, snapshot));
  // The authority refusal is not in the integrity check: a professional verb passes it untouched and
  // is stopped only by the composed form above.
  for (const tool of ['send_rfi', 'issue_instruction', 'certify_design', 'approve_design', 'review_takeoff_item'])
    assert.doesNotThrow(() => checkPacketIntegrity(p, tool, {}, snapshot), tool);
  // And the source order the whole fix rests on: the prompt is awaited before the authority refusal.
  const runtime = fs.readFileSync(new URL('./workPacketRuntime.ts', import.meta.url), 'utf8');
  assert.ok(runtime.indexOf('const intakeSnapshot = readLiveProjectSnapshot(projectId);') < runtime.indexOf('const existing = await listWorkPackets(projectId);'),
    'capture immutable source scope before awaiting saved task recovery');
  const prepareStart = runtime.indexOf('async prepare(request: AssistantRequest)');
  const scopeGate = runtime.indexOf('!packetSourceScopeMatches(packet, liveSnapshot)', prepareStart);
  const refreshAtPrepare = runtime.indexOf('packet = refreshWorkPacket(packet, liveSnapshot);', prepareStart);
  assert.ok(scopeGate > prepareStart && scopeGate < refreshAtPrepare,
    'refuse a changed source before refreshing model context');
  assert.match(runtime, /checkPacketIntegrity\(packet, tool, args, snapshot\)/);
  assert.ok(runtime.indexOf('const refusal = await authorize?.();') > runtime.indexOf('checkPacketIntegrity(packet, tool, args, snapshot)'),
    'the packet checks must run before the permission prompt');
  assert.ok(runtime.indexOf('checkPacketAction(packet, tool, args, readLiveProjectSnapshot(projectId));') > runtime.indexOf('const refusal = await authorize?.();'),
    'the authority refusal must run after the user has decided');
});
test('unknown source governance and decision owner allow internal setup and illustrative drafting', () => {
  const p = createWorkPacket('Create an illustrative wireframe in Model', { ...snapshot, sources: [], activeDocumentId: null });
  assert.equal(p.decisionOwner, null);
  assert.ok(p.acceptance.some(check => check.result === 'unknown'));
  for (const tool of ['read_project_context', 'navigate_workspace', 'read_architect_design', 'draw_architect_elements', 'show_design_in_model'])
    assert.doesNotThrow(() => checkPacketAction(p, tool, { expectedJobId: 'p1' }, p.snapshot));
  assert.match(renderWorkPacket(p), /not universal execution blockers/);
  assert.throws(() => checkPacketAction(p, 'issue_instruction', { expectedJobId: 'p1' }, p.snapshot), /verified human authority/);
});
test('findings distinguish inference from observations and require a reproducible calculation method', () => {
  const finding = { id: 'f1', statement: 'Potential conflict', basis: 'inferred', status: 'draft', confidence: 'low', evidence: [], method: null, owner: null, review: 'unreviewed' };
  assert.ok(findingSchema.safeParse(finding).success);
  assert.equal(findingSchema.safeParse({ ...finding, basis: 'observed' }).success, false);
  assert.equal(findingSchema.safeParse({ ...finding, review: 'approved' }).success, false);
  assert.equal(findingSchema.safeParse({ ...finding, basis: 'calculated', evidence: [{ sourceId: 's1', sourceRevision: 'P3', sha256: 'a'.repeat(64), location: 'Grid C/7' }] }).success, false);
});
test('revision change invalidates conclusions without rewriting evidence or silently closing work', () => {
  const p = createWorkPacket('Check', snapshot);
  p.findings.push(findingSchema.parse({ id: 'f1', statement: 'Potential conflict', basis: 'inferred', status: 'draft', confidence: 'low', evidence: [], method: null, owner: null, review: 'unreviewed' }));
  const next = refreshWorkPacket(p, { ...snapshot, designRevision: 2 });
  assert.equal(next.findings[0].status, 'review-required');
  assert.equal(p.findings[0].status, 'draft');
  assert.match(next.unresolved.join(' '), /revision changed/);
});
test('audit event hash binds payload, project, predecessor and sequence', async () => {
  const event = { id: 'e1', projectId: 'p1', packetId: 'w1', sequence: 1, at: '2026-09-09T10:00:00.000Z', kind: 'tool-result', payload: { saved: true }, previousHash: null };
  const hash = await hashEvent(event);
  assert.equal(hash.length, 64); assert.equal(hash, await hashEvent(event));
  for (const changed of [{ ...event, payload: { saved: false } }, { ...event, projectId: 'p2' }, { ...event, sequence: 2 }]) assert.notEqual(hash, await hashEvent(changed));
});
