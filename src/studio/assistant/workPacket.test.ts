import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorkPacket, refreshWorkPacket, packetSourceScopeMatches, assertWorkPacketSourceScope, awaitWorkPacketSourceScope, awaitWorkPacketActionScope, dispatchWorkPacketWithinSourceScope, executeWorkPacketSourceTool, persistWorkPacketToolResult, isAssistantActiveSourceTool, checkPacketAction, checkPacketIntegrity, resolveGoverningSource, findingSchema, renderWorkPacket, workPacketSchema, type ProjectSnapshot } from './workPacket.ts';
import { hashEvent } from './workPacketStore.ts';
const snapshot: ProjectSnapshot = { projectId: 'p1', projectName: 'Tower A', projectRevision: 1, designRevision: 1, site: null,
  activeDocumentId: 's1', page: 6, activePlanProjectId: 'p1', activePlanSha256: 'a'.repeat(64), documentReadiness: 'ready', activeSourceIdentityReady: true,
  recoveryBlocked: false, sources: [{ id: 's1', name: 'Structural P3.pdf', sha256: 'a'.repeat(64),
    revision: null, informationStatus: 'unknown', purpose: null, discipline: null, origin: 'desktop' }] };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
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
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, projectId: 'p2' }), false);
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, page: 7 }), false);
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, activePlanProjectId: 'p2' }), false);
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, activePlanSha256: 'b'.repeat(64) }), false);
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, documentReadiness: 'loading', activePlanProjectId: null,
    activePlanSha256: null, activeSourceIdentityReady: false }), false);
  assert.equal(packetSourceScopeMatches(packet, { ...snapshot, activeSourceIdentityReady: false }), false);
  const sourceFree = { ...snapshot, activeDocumentId: null, page: 1, activePlanProjectId: null,
    activePlanSha256: null, documentReadiness: 'idle' as const, activeSourceIdentityReady: true, sources: [] };
  assert.equal(packetSourceScopeMatches(createWorkPacket('Illustrative concept', sourceFree), sourceFree), true);
});
test('active-source tool classification gates live drawing/model reads without blocking independent references', () => {
  const packet = createWorkPacket('Inspect the selected drawing', snapshot);
  const sourceTools: [string, Record<string, unknown>][] = [
    ['read_source_geometry', { page: 6 }], ['prepare_source_room', { page: 6 }],
    ['read_source_sheets', {}], ['read_takeoff_evidence', {}],
    ['read_assistant_file', { fileId: 's1' }],
    ['read_source_building', { building: 'designed' }],
    ['capture_workspace_image', { target: 'source-building' }],
    ['generate_render_visualisation', { view: 'source-building' }],
    ['control_draftsman', { action: 'status' }], ['read_draftsman_status', {}],
    ['show_design_in_model', {}], ['hide_designed_model', {}],
  ];
  for (const [tool, args] of sourceTools) assert.equal(isAssistantActiveSourceTool(packet, tool, args), true, tool);
  for (const [tool, args] of [
    ['read_project_context', {}], ['read_architect_design', {}],
    ['read_source_building', { building: 'catalog-house' }],
    ['capture_workspace_image', { target: 'architect' }],
    ['generate_render_visualisation', { view: 'architect' }],
    ['read_assistant_file', {}], ['read_assistant_file', { fileId: 'separate-project-attachment' }],
    ['search_standards_library', {}],
  ] as [string, Record<string, unknown>][]) assert.equal(isAssistantActiveSourceTool(packet, tool, args), false, tool);

  const changed = refreshWorkPacket(packet, { ...snapshot, activeDocumentId: 's2', activePlanSha256: 'b'.repeat(64),
    sources: [{ ...snapshot.sources[0], id: 's2', name: 'Structural P4.pdf', sha256: 'b'.repeat(64) }] });
  assert.equal(isAssistantActiveSourceTool(changed, 'read_assistant_file', { fileId: 's2' }), true,
    'a task refreshed after a source switch still gates the newly active source against its immutable intake scope');
  assert.equal(isAssistantActiveSourceTool(packet, 'read_assistant_file', { fileId: 'separate-project-attachment' }), false,
    'explicit reads of a different project attachment remain available');
});
test('active-source tools reject source identity changes, unready sources and legacy packets', () => {
  const packet = createWorkPacket('Inspect the selected drawing', snapshot);
  const changed = { ...snapshot, activeDocumentId: 's2', activePlanSha256: 'b'.repeat(64),
    sources: [{ ...snapshot.sources[0], id: 's2', name: 'Structural P4.pdf', sha256: 'b'.repeat(64) }] };
  const refreshed = refreshWorkPacket(packet, changed);
  const guardedCalls: [string, Record<string, unknown>][] = [
    ['read_source_geometry', { page: 6 }], ['prepare_source_room', { page: 6 }],
    ['read_source_sheets', {}], ['read_takeoff_evidence', {}],
    ['read_assistant_file', { fileId: 's1' }], ['read_assistant_file', { fileId: 's2' }],
    ['read_source_building', { building: 'designed' }],
    ['capture_workspace_image', { target: 'source-building' }],
    ['generate_render_visualisation', { view: 'source-building' }],
    ['control_draftsman', { action: 'status' }], ['read_draftsman_status', {}],
    ['show_design_in_model', {}], ['hide_designed_model', {}],
  ];
  for (const [tool, args] of guardedCalls)
    assert.throws(() => checkPacketIntegrity(refreshed, tool, { expectedJobId: 'p1', ...args }, changed), /drawing, source identity or sheet changed/, tool);
  assert.doesNotThrow(() => checkPacketIntegrity(refreshed, 'read_source_building', { expectedJobId: 'p1', building: 'catalog-house' }, changed),
    'static catalogue scenes do not inherit the uploaded drawing scope');
  assert.doesNotThrow(() => checkPacketIntegrity(refreshed, 'read_assistant_file', { expectedJobId: 'p1', fileId: 'separate-project-attachment' }, changed),
    'project attachments unrelated to the active drawing remain readable');

  for (const readiness of ['missing', 'corrupt', 'unverified'] as const) {
    const unready = { ...snapshot, documentReadiness: readiness, activeSourceIdentityReady: false };
    assert.throws(() => checkPacketIntegrity(createWorkPacket('Read source', unready), 'read_source_geometry', { page: 6 }, unready), /not ready and bound/);
  }
  const loading = { ...snapshot, documentReadiness: 'loading' as const, activePlanProjectId: null, activePlanSha256: null, activeSourceIdentityReady: false };
  assert.throws(() => checkPacketIntegrity(createWorkPacket('Read source', loading), 'read_source_geometry', { page: 6 }, loading), /still loading/);
  const orphanedPlan = { ...snapshot, activeDocumentId: null, activePlanProjectId: 'p1', activeSourceIdentityReady: false };
  assert.throws(() => checkPacketIntegrity(createWorkPacket('Read source', orphanedPlan), 'read_takeoff_evidence', {}, orphanedPlan), /not ready and bound/);

  const legacy = JSON.parse(JSON.stringify(packet)) as Record<string, unknown>;
  delete legacy.actionSourceScope;
  const parsed = workPacketSchema.parse(legacy);
  assert.throws(() => checkPacketIntegrity(parsed, 'read_source_sheets', {}, snapshot), /predates source-bound action checks/);

  const sourceFree = { ...snapshot, activeDocumentId: null, page: 1, activePlanProjectId: null,
    activePlanSha256: null, documentReadiness: 'idle' as const, activeSourceIdentityReady: true, sources: [] };
  const sourceFreePacket = createWorkPacket('Illustrative task with no drawing', sourceFree);
  assert.throws(() => checkPacketIntegrity(sourceFreePacket, 'read_source_geometry', { page: 1 }, snapshot), /drawing, source identity or sheet changed/,
    'a source-free task cannot silently adopt a plan uploaded later');
});
test('source-bound calls may request another page of the same active PDF but cannot follow a changed selection', () => {
  const packet = createWorkPacket('Inspect the current drawing', snapshot);
  assert.doesNotThrow(() => checkPacketAction(packet, 'read_source_geometry', { expectedJobId: 'p1', page: 8 }, snapshot),
    'an explicit page argument within the same active PDF does not silently change the UI-selected scope');
  assert.throws(() => checkPacketAction(packet, 'read_source_geometry', { expectedJobId: 'p1', page: 8 }, { ...snapshot, page: 8 }), /drawing, source identity or sheet changed/,
    'a user-selected sheet change during an existing task does change the immutable source scope');
});
test('durable tool intent rechecks source scope before a handler can run', async () => {
  const packet = createWorkPacket('Read geometry from this drawing', snapshot);
  const intent = deferred<void>();
  let live = snapshot;
  let handlers = 0;
  const call = awaitWorkPacketActionScope(packet, 'read_source_geometry', { expectedJobId: 'p1', page: 6 }, intent.promise, () => live)
    .then(() => { handlers += 1; });
  live = { ...snapshot, activeDocumentId: 's2', activePlanSha256: 'b'.repeat(64),
    sources: [{ ...snapshot.sources[0], id: 's2', sha256: 'b'.repeat(64) }] };
  intent.resolve(undefined);
  await assert.rejects(call, /drawing, source identity or sheet changed/);
  assert.equal(handlers, 0);
});
test('a source-bound result is withheld if the active drawing changes while its handler is running', async () => {
  const packet = createWorkPacket('Read geometry from this drawing', snapshot);
  const operation = deferred<string>();
  let live = snapshot;
  let handlers = 0;
  const call = executeWorkPacketSourceTool(packet, 'read_source_geometry', { expectedJobId: 'p1', page: 6 }, () => {
    handlers += 1;
    return operation.promise;
  }, () => live);
  live = { ...snapshot, activeDocumentId: 's2', activePlanSha256: 'b'.repeat(64),
    sources: [{ ...snapshot.sources[0], id: 's2', sha256: 'b'.repeat(64) }] };
  operation.resolve('synthetic geometry');
  await assert.rejects(call, /active drawing or sheet changed/);
  assert.equal(handlers, 1, 'the call was already in progress, but its result is withheld from the assistant');
});
test('source scope is checked at the actual dispatch boundary after the caller resumes', async () => {
  const packet = createWorkPacket('Read geometry from this drawing', snapshot);
  const live = { ...snapshot, activeDocumentId: 's2', activePlanSha256: 'b'.repeat(64),
    sources: [{ ...snapshot.sources[0], id: 's2', sha256: 'b'.repeat(64) }] };
  let handlers = 0;
  await assert.rejects(executeWorkPacketSourceTool(packet, 'read_source_geometry', { expectedJobId: 'p1', page: 6 }, async () => {
    handlers += 1;
    return 'synthetic geometry';
  }, () => live), /active drawing or sheet changed/);
  assert.equal(handlers, 0, 'a source change in the continuation between intent validation and dispatch cannot start the handler');
});
test('design edits are also stopped when source scope changes while their handler is running', async () => {
  const packet = createWorkPacket('Make a draft change for this drawing', snapshot);
  const operation = deferred<string>();
  let live = snapshot;
  let handlers = 0;
  const call = executeWorkPacketSourceTool(packet, 'draw_architect_elements', { expectedJobId: 'p1' }, () => {
    handlers += 1;
    return operation.promise;
  }, () => live);
  live = { ...snapshot, page: snapshot.page + 1 };
  operation.resolve('synthetic draft result');
  await assert.rejects(call, /active drawing or sheet changed/);
  assert.equal(handlers, 1, 'the edit had started, but its result is not accepted after source scope changes');
});
test('a successful edit may advance design revision without appearing to switch source scope', async () => {
  const packet = createWorkPacket('Make a draft change for this drawing', snapshot);
  let live = snapshot;
  const result = await executeWorkPacketSourceTool(packet, 'draw_architect_elements', { expectedJobId: 'p1' }, async () => {
    live = { ...snapshot, designRevision: (snapshot.designRevision ?? 0) + 1 };
    return 'saved draft';
  }, () => live);
  assert.equal(result, 'saved draft');
});
test('a persisted source-bound result is withheld when scope changes during receipt persistence', async () => {
  const packet = createWorkPacket('Read geometry from this drawing', snapshot);
  const receiptWrite = deferred<void>();
  let live = snapshot;
  const journal: string[] = [];
  const call = persistWorkPacketToolResult(packet, 'read_source_geometry', { expectedJobId: 'p1', page: 6 }, async () => {
    await receiptWrite.promise;
    journal.push('tool-result');
    return 'persisted receipt';
  }, () => live, async (error, current) => {
    journal.push('tool-result-scope-changed');
    assert.match(error.message, /active drawing or sheet changed/);
    assert.equal(current?.activeDocumentId, 's2');
  });
  live = { ...snapshot, activeDocumentId: 's2', activePlanSha256: 'b'.repeat(64),
    sources: [{ ...snapshot.sources[0], id: 's2', sha256: 'b'.repeat(64) }] };
  receiptWrite.resolve(undefined);
  await assert.rejects(call, /active drawing or sheet changed/);
  assert.deepEqual(journal, ['tool-result', 'tool-result-scope-changed'], 'the actual receipt is retained before recording that it is stale for the current selection');
});
test('result persistence does not bind independent reference tools to the drawing selection', async () => {
  const packet = createWorkPacket('Look up an independent reference', snapshot);
  let snapshotReads = 0;
  const persisted = await persistWorkPacketToolResult(packet, 'search_reference_catalogue', {}, async () => 'reference receipt', () => {
    snapshotReads += 1;
    throw Error('unrelated drawing changed');
  }, async () => { throw Error('independent reference must not be withheld for drawing scope'); });
  assert.equal(persisted, 'reference receipt');
  assert.equal(snapshotReads, 0);
});
const scopeChanges: { name: string; apply: (current: ProjectSnapshot) => ProjectSnapshot }[] = [
  { name: 'active project switch', apply: current => ({ ...current, projectId: 'p2' }) },
  { name: 'active document switch', apply: current => ({ ...current, activeDocumentId: 's2' }) },
  { name: 'same-ID source byte replacement', apply: current => ({ ...current, activePlanSha256: 'b'.repeat(64) }) },
  { name: 'sheet switch', apply: current => ({ ...current, page: current.page + 1 }) },
  { name: 'active plan project binding change', apply: current => ({ ...current, activePlanProjectId: 'p2' }) },
  { name: 'source readiness loss', apply: current => ({ ...current, activePlanProjectId: null, activePlanSha256: null,
    documentReadiness: 'loading', activeSourceIdentityReady: false }) },
];
for (const change of scopeChanges) test(`${change.name} during tool-result persistence retains and withholds the source-bound receipt`, async () => {
  const packet = createWorkPacket('Read geometry from this drawing', snapshot);
  const receiptWrite = deferred<void>();
  let live = snapshot;
  const journal: string[] = [];
  const call = persistWorkPacketToolResult(packet, 'read_source_geometry', { expectedJobId: 'p1', page: 6 }, async () => {
    await receiptWrite.promise;
    journal.push('tool-result');
    return 'persisted receipt';
  }, () => live, async () => { journal.push('tool-result-scope-changed'); });
  live = change.apply(snapshot);
  receiptWrite.resolve(undefined);
  await assert.rejects(call, /active drawing or sheet changed/);
  assert.deepEqual(journal, ['tool-result', 'tool-result-scope-changed']);
});
for (const change of scopeChanges) for (const boundary of ['attachment listing', 'checkpoint writing'] as const) {
  test(`${change.name} during ${boundary} blocks model dispatch and records the blocked task`, async () => {
    const packet = createWorkPacket('Inspect this active source', snapshot);
    const originalScope = packet.actionSourceScope;
    const attachments = deferred<string[]>();
    const checkpoint = deferred<void>();
    const checkpointStarted = deferred<void>();
    let live = snapshot;
    let modelDispatches = 0;
    const blockedBoundaries: string[] = [];
    const markBlocked = (name: string) => async () => { blockedBoundaries.push(name); };
    const prepare = async () => {
      const files = await awaitWorkPacketSourceScope(packet, attachments.promise, () => live, markBlocked('attachment-listing'));
      checkpointStarted.resolve(undefined);
      await awaitWorkPacketSourceScope(packet, checkpoint.promise, () => live, markBlocked('model-checkpoint'));
      modelDispatches += 1;
      return files;
    };
    const prepared = prepare();
    if (boundary === 'attachment listing') {
      live = change.apply(snapshot);
      attachments.resolve([]);
    } else {
      attachments.resolve([]);
      await checkpointStarted.promise;
      live = change.apply(snapshot);
      checkpoint.resolve(undefined);
    }
    await assert.rejects(prepared, /active drawing or sheet changed/);
    assert.equal(modelDispatches, 0);
    assert.deepEqual(packet.actionSourceScope, originalScope, 'source scope is never rebased to the changed project or drawing');
    assert.deepEqual(blockedBoundaries, [boundary === 'attachment listing' ? 'attachment-listing' : 'model-checkpoint']);
  });
}
for (const { name, initial } of [
  { name: 'unchanged active source', initial: snapshot },
  { name: 'source-free illustrative task', initial: { ...snapshot, activeDocumentId: null, page: 1,
    activePlanProjectId: null, activePlanSha256: null, documentReadiness: 'idle' as const, activeSourceIdentityReady: true, sources: [] } },
]) test(`${name} still prepares across both waits`, async () => {
  const packet = createWorkPacket('Prepare an illustrative draft', initial);
  const attachments = deferred<string[]>();
  const checkpoint = deferred<void>();
  const checkpointStarted = deferred<void>();
  let modelDispatches = 0;
  const prepare = async () => {
    const files = await awaitWorkPacketSourceScope(packet, attachments.promise, () => initial);
    checkpointStarted.resolve(undefined);
    await awaitWorkPacketSourceScope(packet, checkpoint.promise, () => initial);
    modelDispatches += 1;
    return files;
  };
  const prepared = prepare();
  attachments.resolve([]);
  await checkpointStarted.promise;
  checkpoint.resolve(undefined);
  assert.deepEqual(await prepared, []);
  assert.equal(modelDispatches, 1);
  assert.doesNotThrow(() => assertWorkPacketSourceScope(packet, initial));
});
for (const change of scopeChanges) test(`${change.name} at provider handoff blocks dispatch and records the blocked task`, async () => {
  const packet = createWorkPacket('Inspect this active source', snapshot);
  let modelDispatches = 0;
  const blockedBoundaries: string[] = [];
  const pending = dispatchWorkPacketWithinSourceScope(packet, () => change.apply(snapshot), async () => {
    modelDispatches += 1;
    return 'sent';
  }, async () => { blockedBoundaries.push('model-dispatch'); });
  await assert.rejects(pending, /active drawing or sheet changed/);
  assert.equal(modelDispatches, 0);
  assert.deepEqual(blockedBoundaries, ['model-dispatch']);
});
test('provider handoff checks source and calls the provider without an intervening async wait', async () => {
  const packet = createWorkPacket('Inspect this active source', snapshot);
  let modelDispatches = 0;
  const pending = dispatchWorkPacketWithinSourceScope(packet, () => snapshot, async () => {
    modelDispatches += 1;
    return 'sent';
  });
  assert.equal(modelDispatches, 1, 'provider dispatch starts in the same call stack as the final source check');
  assert.equal(await pending, 'sent');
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
  const prepareStart = runtime.indexOf('async prepare(request: AssistantRequest, cap?: number | null)');
  const scopeGate = runtime.indexOf('assertWorkPacketSourceScope(packet, liveSnapshot);', prepareStart);
  const refreshAtPrepare = runtime.indexOf('packet = refreshWorkPacket(packet, liveSnapshot);', prepareStart);
  assert.ok(scopeGate > prepareStart && scopeGate < refreshAtPrepare,
    'refuse a changed source before refreshing model context');
  const attachmentAwait = runtime.indexOf('awaitWorkPacketSourceScope(packet, listAssistantFiles(projectId)', prepareStart);
  const checkpointAwait = runtime.indexOf("awaitWorkPacketSourceScope(packet, write('model-checkpoint'", prepareStart);
  const dispatchGuard = runtime.indexOf('dispatchWorkPacketWithinSourceScope(packet, readPreparationSnapshot', runtime.indexOf('dispatchModelRequest'));
  const requestReturn = runtime.indexOf('return { ...request, contents };', prepareStart);
  assert.ok(attachmentAwait > prepareStart && checkpointAwait > attachmentAwait && requestReturn > checkpointAwait,
    'recheck immutable source scope after attachment listing and durable checkpoint, before returning the model request');
  assert.ok(dispatchGuard >= 0, 'the governed runtime exposes a final source check at model dispatch');
  const chat = fs.readFileSync(new URL('./useAssistantChat.ts', import.meta.url), 'utf8');
  const prepareAtCaller = chat.indexOf('const prepared = await governed!.prepare(request, readReportedTokenCap(localStorage), { providerCounts: providerCountsInput(provider) });');
  const modelDispatchAtCaller = chat.indexOf('governed!.dispatchModelRequest(() => assistantTurn(prepared, signal, provider, jobId))', prepareAtCaller);
  assert.ok(prepareAtCaller >= 0 && modelDispatchAtCaller > prepareAtCaller,
    'the chat checks source scope synchronously at the provider handoff after asynchronous preparation');
  assert.match(runtime, /model-preparation-blocked-source-change/);
  assert.match(runtime, /checkPacketIntegrity\(packet, tool, args, snapshot\)/);
  assert.ok(runtime.indexOf('const refusal = await authorize?.();') > runtime.indexOf('checkPacketIntegrity(packet, tool, args, snapshot)'),
    'the packet checks must run before the permission prompt');
  assert.ok(runtime.indexOf('checkPacketAction(packet, tool, args, readLiveProjectSnapshot(projectId));') > runtime.indexOf('const refusal = await authorize?.();'),
    'the authority refusal must run after the user has decided');
  const intentScopeGuard = runtime.indexOf('awaitWorkPacketActionScope(');
  const intentWrite = runtime.indexOf("write('tool-intent'", intentScopeGuard);
  const sourceToolDispatch = runtime.indexOf('executeWorkPacketSourceTool(');
  const toolResultReceipt = runtime.indexOf('persistWorkPacketToolResult(packet, tool, args,');
  const toolResultPersist = runtime.indexOf("write('tool-result'", toolResultReceipt);
  const staleResultReceipt = runtime.indexOf("write('tool-result-scope-changed'", toolResultReceipt);
  assert.ok(intentScopeGuard >= 0 && intentWrite > intentScopeGuard && sourceToolDispatch > intentWrite
    && toolResultReceipt > sourceToolDispatch && toolResultPersist > toolResultReceipt && staleResultReceipt > toolResultPersist,
    'recheck after the durable tool intent, execute under source scope, and only then record a result receipt');
  assert.match(runtime, /if \(error instanceof WorkPacketSourceScopeChangedError && !error\.toolExecuted\)[\s\S]*?write\('tool-not-executed'/,
    'a final dispatch-boundary refusal is recorded as not executed, separately from a handler that ran');
  const packetSource = fs.readFileSync(new URL('./workPacket.ts', import.meta.url), 'utf8');
  assert.match(packetSource, /const intent = await pendingIntent;\s*checkPacketAction\(packet, tool, args, readLiveSnapshot\(\)\);/,
    'the helper checks current identity only after the journal intent resolves');
  assert.match(packetSource, /const result = await execute\(\);[\s\S]*?assertWorkPacketSourceScope\(packet, readLiveSnapshot\(\)\);/,
    'source-bound reads and edits are checked at dispatch and after the handler without rejecting legitimate design revision changes');
  assert.match(packetSource, /const persisted = await persist\(\);[\s\S]*?assertWorkPacketSourceScope\(packet, currentSnapshot\);[\s\S]*?await onScopeChanged\(scopeError, currentSnapshot\);/,
    'source-bound results are rechecked after persistence, with stale receipts retained and withheld');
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

// X-11 (second pass): a saved task record keeps the provider's input and output counts, and a record saved before they existed still reads.
test('a task record with the input and output split parses, an older one without it still parses, and a negative count does not', async () => {
  const { workPacketSchema } = await import('./workPacket.ts');
  const base = createWorkPacket('Check the wall', snapshot);
  const usage = { total: 4500, recordedResponses: 2, missingResponses: 0, inputTokens: 3000, outputTokens: 1000, splitResponses: 1 };
  assert.deepEqual(workPacketSchema.parse({ ...base, tokenUsage: usage }).tokenUsage, usage);
  assert.deepEqual(workPacketSchema.parse({ ...base, tokenUsage: { total: 10, recordedResponses: 1, missingResponses: 0 } }).tokenUsage, { total: 10, recordedResponses: 1, missingResponses: 0 });
  assert.throws(() => workPacketSchema.parse({ ...base, tokenUsage: { ...usage, inputTokens: -1 } }));
  assert.throws(() => workPacketSchema.parse({ ...base, tokenUsage: { ...usage, surprise: 1 } }));
});
