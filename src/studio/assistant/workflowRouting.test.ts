import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkflow, nextToolStep, recordWorkflowResult, completionStep, routingBrief, type RoutingContext, type WorkflowState } from './workflowRouting.ts';
import { parseCompletionPreflight } from './completionPreflight.ts';
import { WORKBENCH_STRUCTURE } from './workbenchStructure.ts';
import { architectDrawSchema, architectEditSchema } from './architectBridge.ts';
const c: RoutingContext = { projectId: 'p', projectRevision: 1, designRevision: 1, sourceKey: 'doc/rev1', sheet: 0, architectReady: false, pane: 'sheets', renderedSceneSha256: null };
const ok = (data: unknown) => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });
const selected = (workflow: 'architecture' | 'inspect' | 'discussion' | 'takeoff' | 'render' | 'export' = 'architecture') => ({ ...emptyWorkflow(), selected: workflow });
const contextRead = (s: WorkflowState, ctx = c) => recordWorkflowResult(s, 'read_project_context', {}, ok({ projectId: ctx.projectId, projectRevision: ctx.projectRevision }), ctx, ctx);
const readDesign = (s: WorkflowState, ctx = c) => recordWorkflowResult(s, 'read_architect_design', {}, ok({ project: { id: ctx.projectId, revision: ctx.designRevision }, pendingDraft: false }), ctx, ctx);
const image = (target = 'source-building') => ({ content: [{ type: 'text', text: JSON.stringify({ target, frame: 4 }) }, { type: 'image', data: 'real-tool-image', mimeType: 'image/png' }] });

test('completed draft arithmetic can finish without workflow bookkeeping while edit and readback gates remain',()=>{
  const tools=['calculate_draft_roof_area','calculate_draft_duct_material','classify_draft_quantities','calculate_draft_roof_sheet_coverage','calculate_draft_duct_wrap'];
  for(const tool of tools){
    const result=ok({projectId:c.projectId,projectRevision:c.projectRevision,verifiedQuoteEligible:false});
    const state=recordWorkflowResult(emptyWorkflow(),tool,{},result,c,c);
    assert.equal(state.selected,'discussion');
    assert.equal(completionStep(state,c),null);
    assert.equal(nextToolStep(state,'draw_architect_elements',{},c)?.tool,'read_project_context');
    assert.equal(nextToolStep(state,'trace_takeoff_run',{},c)?.tool,'read_project_context');
    const changed={...state,designChanged:true};
    assert.notEqual(completionStep(changed,c),null);
    const takeoff=recordWorkflowResult(selected('takeoff'),tool,{},result,c,c);
    assert.equal(takeoff.selected,'takeoff');
    assert.notEqual(completionStep(takeoff,c),null);
    for(const bad of [{...result,isError:true},ok({projectId:'foreign',projectRevision:1,verifiedQuoteEligible:false}),ok({projectId:c.projectId,projectRevision:0,verifiedQuoteEligible:false}),ok({projectId:c.projectId,projectRevision:1,verifiedQuoteEligible:true})]){
      assert.equal(recordWorkflowResult(emptyWorkflow(),tool,{},bad,c,c).selected,null);
    }
    const failed=recordWorkflowResult(emptyWorkflow(),tool,{}, {...ok({error:'Missing required dimension'}),isError:true},c,c);
    assert.equal(completionStep(failed,c),null);
    assert.equal(nextToolStep(failed,'draw_architect_elements',{},c)?.tool,'read_workflow_route');
  }
});

test('architecture is routed through selection, context, mount and current design before execution', () => {
  assert.equal(nextToolStep(emptyWorkflow(), 'draw_architect_elements', {}, c)?.tool, 'read_workflow_route');
  assert.equal(nextToolStep(selected(), 'draw_architect_elements', {}, c)?.tool, 'read_project_context');
  const s = contextRead(selected());
  assert.equal(nextToolStep(s, 'draw_architect_elements', {}, c)?.tool, 'navigate_workspace');
  const mounted = { ...c, architectReady: true, pane: 'sketch' };
  assert.equal(nextToolStep(s, 'draw_architect_elements', {}, mounted)?.tool, 'read_architect_design');
  assert.equal(nextToolStep(readDesign(s, mounted), 'draw_architect_elements', {}, mounted), null);
});

test('a failed, stale, foreign or pending-draft read cannot satisfy design prerequisites', () => {
  const ctx = { ...c, architectReady: true };
  for (const result of [
    { ...ok({ project: { id: 'p', revision: 1 } }), isError: true },
    ok({ project: { id: 'other', revision: 1 } }), ok({ project: { id: 'p', revision: 2 } }),
    ok({ project: { id: 'p', revision: 1 }, pendingDraft: true }), ok({ project: { id: 'p', revision: 1 }, blocked: true }),
  ]) {
    const s = recordWorkflowResult(contextRead(selected()), 'read_architect_design', {}, result, ctx, ctx);
    assert.equal(nextToolStep(s, 'draw_architect_elements', {}, ctx)?.tool, 'read_architect_design');
  }
});

test('each mutation invalidates old readback, model and capture receipts; only current real pixels complete it', () => {
  const start = { ...c, architectReady: true, pane: 'sketch' }, changed = { ...start, designRevision: 2 };
  let s = recordWorkflowResult(readDesign(contextRead(selected()), start), 'draw_architect_elements', {}, ok({ saved: true }), start, changed);
  assert.equal(nextToolStep(s, 'edit_architect_elements', {}, changed)?.tool, 'read_architect_design');
  assert.equal(completionStep(s, changed)?.tool, 'read_architect_design');
  s = readDesign(s, changed);
  assert.equal(completionStep(s, changed)?.tool, 'show_design_in_model');
  const model = { ...changed, pane: 'model', renderedSceneSha256: 'scene-2' };
  s = recordWorkflowResult(s, 'show_design_in_model', {}, ok({ mounted: true, designRevision: 2, sceneSha256: 'scene-2' }), changed, model);
  assert.equal(completionStep(s, model)?.tool, 'capture_workspace_image');
  const noPixels = recordWorkflowResult(s, 'capture_workspace_image', { target: 'source-building' }, ok({ target: 'source-building', frame: 4 }), model, model);
  assert.equal(completionStep(noPixels, model)?.tool, 'capture_workspace_image');
  s = recordWorkflowResult(s, 'capture_workspace_image', { target: 'source-building' }, image(), model, model);
  assert.equal(completionStep(s, model), null);
  assert.equal(completionStep(s, { ...model, renderedSceneSha256: 'catalog' })?.tool, 'show_design_in_model');
  assert.equal(completionStep(s, { ...model, designRevision: 3 })?.tool, 'read_architect_design');
});

test('route switches cannot discard outstanding authored verification', () => {
  const s = { ...contextRead(selected()), designChanged: true, mutationCount: 1 };
  const switched = recordWorkflowResult(s, 'read_workflow_route', { expectedJobId: 'p', workflow: 'discussion' }, ok({}), c, c);
  assert.equal(completionStep(switched, c)?.tool, 'navigate_workspace');
});

test('context/source revision changes invalidate source and target-sheet takeoff prerequisites', () => {
  let s = contextRead(selected('takeoff'));
  assert.equal(nextToolStep(s, 'trace_takeoff_run', { sheet: 2 }, c)?.tool, 'read_source_sheets');
  s = recordWorkflowResult(s, 'read_source_sheets', {}, ok({}), c, c);
  assert.deepEqual(nextToolStep(s, 'trace_takeoff_run', { sheet: 2 }, c)?.args, { expectedJobId: 'p', sheet: 2 });
  s = recordWorkflowResult(s, 'read_takeoff_evidence', { sheet: 1 }, ok({}), c, c);
  assert.equal(nextToolStep(s, 'trace_takeoff_run', { sheet: 2 }, c)?.tool, 'read_takeoff_evidence');
  s = recordWorkflowResult(s, 'read_takeoff_evidence', { sheet: 2 }, ok({}), c, c);
  assert.equal(nextToolStep(s, 'trace_takeoff_run', { sheet: 2 }, c), null);
  assert.equal(nextToolStep(s, 'trace_takeoff_run', { sheet: 2 }, { ...c, sourceKey: 'doc/rev2' })?.tool, 'read_project_context');
  assert.equal(nextToolStep(s, 'trace_takeoff_run', { sheet: 2 }, { ...c, sheet: 2 })?.tool, 'read_project_context');
  s = recordWorkflowResult(s, 'trace_takeoff_run', { sheet: 2 }, ok({}), c, c);
  assert.equal(completionStep(s, c)?.tool, 'read_takeoff_evidence');
});

test('rendering requires pixels of the requested view and does not certify geometry', () => {
  let s = contextRead(selected('render'));
  assert.equal(nextToolStep(s, 'generate_render_visualisation', { view: 'architect' }, c)?.tool, 'capture_workspace_image');
  s = recordWorkflowResult(s, 'capture_workspace_image', { target: 'architect' }, image('architect'), c, c);
  assert.equal(nextToolStep(s, 'generate_render_visualisation', { view: 'architect' }, c), null);
  assert.equal(nextToolStep(s, 'generate_render_visualisation', { view: 'source-building' }, c)?.tool, 'capture_workspace_image');
  s = recordWorkflowResult(s, 'control_draftsman', {}, ok({}), c, c);
  assert.equal(nextToolStep(s, 'generate_render_visualisation', { view: 'architect' }, c)?.tool, 'capture_workspace_image');
});

test('export requires current design or source register, and a real delivery receipt', () => {
  const ctx = { ...c, architectReady: true };
  let s = contextRead(selected('export'));
  assert.equal(nextToolStep(s, 'export_design_file', { format: 'ifc' }, ctx)?.tool, 'read_architect_design');
  assert.equal(nextToolStep(s, 'export_design_file', { format: 'sheet-register' }, ctx)?.tool, 'read_source_sheets');
  assert.equal(completionStep(s, ctx)?.tool, 'export_design_file');
  s = recordWorkflowResult(s, 'export_design_file', {}, ok({ downloaded: false }), ctx, ctx);
  assert.equal(s.exported, false); assert.match(s.failure!, /did not confirm/);
});

test('actual errors stop completion nudges; a successful retry of that tool clears its failure', () => {
  let s = recordWorkflowResult(selected(), 'read_architect_design', {}, { ...ok({}), isError: true }, c, c);
  assert.equal(completionStep(s, c), null);
  s = contextRead(s);
  assert.ok(s.failure, 'unrelated inspection cannot clear the failed action');
  s = readDesign(s);
  assert.equal(s.failure, null);
});

test('discussion does not force geometry actions, while an architectural task cannot claim an edit without one', () => {
  assert.equal(completionStep(selected('discussion'), c), null);
  assert.equal(completionStep(contextRead(selected()), { ...c, pane: 'sketch', architectReady: true })?.tool, 'read_architect_design');
});

test('after a Model capture a requested design read is guided back to Design without auto-navigation or editing', () => {
  const model = { ...c, pane: 'model', renderedSceneSha256: 'authored' };
  const sketch = { ...model, pane: 'sketch', architectReady: true };
  const state = recordWorkflowResult(contextRead(selected('inspect')), 'capture_workspace_image',
    { target: 'source-building' }, image(), model, model);
  assert.ok(state.captured);
  assert.equal(completionStep(state, model), null, 'looking at a model alone does not require leaving it');
  const step = nextToolStep(state, 'read_architect_design', { expectedJobId: 'p' }, model)!;
  assert.equal(step.tool, 'navigate_workspace');
  assert.deepEqual(step.args, { expectedJobId: 'p', pane: 'sketch' });
  assert.match(step.reason, /Design.*read_architect_design/);
  assert.match(step.reason, /permission/i);
  assert.throws(() => parseCompletionPreflight({ tool: step.tool, args: step.args }));
  const brief = (s: WorkflowState, view: RoutingContext) => JSON.parse(routingBrief(s, view).split('\n')[1]);
  assert.deepEqual(brief(state, model).beforeDesignRead, step);
  assert.equal(brief(state, sketch).beforeDesignRead, undefined);
  const denied = recordWorkflowResult(state, step.tool, step.args, { ...ok({}), isError: true }, model, model);
  assert.equal(brief(denied, model).beforeDesignRead, undefined);
  assert.equal(completionStep(denied, model), null);
  const navigated = recordWorkflowResult(state, step.tool, step.args, ok({ pane: 'sketch', controllerReady: true }), model, sketch);
  assert.equal(navigated.captured, null);
  assert.equal(navigated.mutationCount, 0);
  assert.equal(nextToolStep(navigated, 'read_architect_design', step.args, sketch), null);
  assert.equal(nextToolStep(navigated, 'edit_architect_elements', {}, sketch)?.tool, 'read_architect_design');
  assert.equal(nextToolStep(navigated, 'read_architect_design', {}, { ...sketch, projectRevision: 2 })?.tool, 'read_project_context');
});

test('a completion check never attempts an automatic design read while Design is unmounted', () => {
  const model = { ...c, pane: 'model' };
  const next = completionStep(contextRead(selected()), model)!;
  assert.equal(next.tool, 'navigate_workspace');
  assert.deepEqual(next.args, { expectedJobId: 'p', pane: 'sketch' });
  assert.throws(() => parseCompletionPreflight({ tool: next.tool, args: next.args }));
});

test('capability reference derives the batch limit from the live draw schema', () => {
  const params = { expectedJobId: 'p', expectedRevision: 1 };
  const draw = { kind: 'line', levelId: 'l', a: [0, 0], b: [1, 0] }, edit = { kind: 'remove', id: 'wall' };
  for (const [schema, operation] of [[architectDrawSchema, draw], [architectEditSchema, edit]] as const) {
    assert.equal(schema.safeParse({ ...params, operations: Array(200).fill(operation) }).success, true);
    assert.equal(schema.safeParse({ ...params, operations: Array(201).fill(operation) }).success, false);
  }
  assert.match(WORKBENCH_STRUCTURE.architecturalDesign.wireframeOperations.limits, /≤200 operations/);
  assert.ok(WORKBENCH_STRUCTURE.workflowRouting.workflows.architecture.length > 3);
});

/**
 * Observed live 2026-09-10: a user attached an elevation drawing, asked about it, and the assistant
 * was refused with "Workflow prerequisite missing" for trying to read the file they had just handed
 * it. Gating a read that changes nothing only costs a round trip and shows a refusal the user cannot
 * act on.
 */
test('reading the user\'s own attachment needs no workflow selected first', () => {
  assert.equal(nextToolStep(emptyWorkflow(), 'read_assistant_file', {}, c), null,
    'the file the user just attached must be readable immediately');
});

test('inspection reads pass through, while every edit stays gated', () => {
  for (const tool of ['read_assistant_file', 'read_price_books', 'read_draftsman_status', 'read_source_building']) {
    assert.equal(nextToolStep(emptyWorkflow(), tool, {}, c), null, `${tool} changes nothing and must not be gated`);
  }
  // The safety property this router exists for is unchanged: a mutation still routes first.
  for (const tool of ['draw_architect_elements', 'edit_architect_elements', 'undo_architect_change', 'calibrate_source_sheet', 'trace_takeoff_run', 'remove_takeoff_trace']) {
    assert.equal(nextToolStep(emptyWorkflow(), tool, {}, c)?.tool, 'read_workflow_route', `${tool} must still be routed before it runs`);
  }
});

test('an ungated read does not let a later edit skip its own prerequisites', () => {
  // Reading an attachment must not be mistaken for having read the design.
  const afterFile = recordWorkflowResult(selected(), 'read_assistant_file', {}, ok({ fileId: 'f1', page: 1 }), c, c);
  assert.equal(nextToolStep(afterFile, 'draw_architect_elements', {}, c)?.tool, 'read_project_context',
    'a drawing edit must still establish project and design state for itself');
});

test('build_design_from_plan_trace completes an architecture rebuild without forcing Model mount or capture', () => {
  assert.equal(nextToolStep(emptyWorkflow(), 'build_design_from_plan_trace', {}, c)?.tool, 'read_workflow_route');
  assert.equal(nextToolStep(emptyWorkflow(), 'build_design_from_plan_trace', {}, c)?.args.workflow, 'architecture');
  const start = contextRead(selected('architecture'), c);
  assert.equal(nextToolStep(start, 'build_design_from_plan_trace', { expectedJobId: 'p', page: 8 }, c), null);

  const builtCtx: RoutingContext = { ...c, pane: 'sketch', architectReady: true, designRevision: 2 };
  const afterBuild = recordWorkflowResult(
    start,
    'build_design_from_plan_trace',
    { expectedJobId: 'p', page: 8 },
    ok({ built: true, designRevision: 2, doorWindowSchedule: [], rooms: ['Living'] }),
    c,
    builtCtx,
  );
  assert.equal(afterBuild.mutationCount, 1);
  assert.equal(afterBuild.designChanged, false);
  assert.equal(afterBuild.failure, null);
  assert.equal(completionStep(afterBuild, builtCtx), null,
    'plan-trace rebuild is already read back and saved, so completion must not force show_design_in_model or capture_workspace_image');

  // A subsequent manual edit is immediately permitted against rev 2 and still enforces the manual readback/mount/capture gate.
  assert.equal(nextToolStep(afterBuild, 'edit_architect_elements', { expectedJobId: 'p' }, builtCtx), null);
  const editedCtx = { ...builtCtx, designRevision: 3 };
  const afterManualEdit = recordWorkflowResult(afterBuild, 'edit_architect_elements', {}, ok({ saved: true }), builtCtx, editedCtx);
  assert.equal(afterManualEdit.designChanged, true);
  assert.equal(completionStep(afterManualEdit, editedCtx)?.tool, 'read_architect_design');

  // A failed plan-trace build never credits mutationCount.
  const failed = recordWorkflowResult(start, 'build_design_from_plan_trace', { expectedJobId: 'p' }, { ...ok({ error: 'No walls' }), isError: true }, c, c);
  assert.equal(failed.mutationCount, 0);
  assert.ok(failed.failure);
});

test('Extended audit fix: opening 3D via show_design_in_model without edits completes cleanly instead of demanding a return to Sketch', () => {
  const sketch: RoutingContext = { ...c, pane: 'sketch', architectReady: true, designRevision: 2 };
  const model: RoutingContext = { ...c, pane: 'model', architectReady: false, designRevision: 2, renderedSceneSha256: 'scene-rev2' };
  let s = readDesign(contextRead(selected('architecture'), sketch), sketch);
  assert.equal(nextToolStep(s, 'show_design_in_model', { expectedJobId: 'p' }, sketch), null);
  s = recordWorkflowResult(
    s,
    'show_design_in_model',
    { expectedJobId: 'p' },
    ok({ mounted: true, pane: 'model', designRevision: 2, sceneSha256: 'scene-rev2' }),
    sketch,
    model,
  );
  assert.ok(s.mounted, 'show_design_in_model must mark design as mounted');
  assert.equal(s.failure, null);
  assert.equal(completionStep(s, model), null, 'opening 3D with no pending design changes must finish without forcing navigate_workspace(sketch)');
});
