import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { demonstration, type ArchitectProject } from '../architect/model.ts';
import { previewProposal, PREVIEW_COLORS } from './proposalPreview.ts';
import { appliedDesignChange, latestRejectableChange, rejectionNote, type ReviewEntry } from './rejectChange.ts';

const project = () => demonstration('review');
const bound = (p: ArchitectProject) => ({ expectedJobId: p.id, expectedRevision: p.revision });
const wall = (levelId: string, a: [number, number], b: [number, number], ref: string) => ({ kind: 'wall', levelId, a, b, ref });
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

// X-12 (second pass), part one: the prompt shows what the proposal would do before anyone decides.
test('a drawing proposal is previewed on a copy: what it adds, where, and the real design is left alone', () => {
  const p = project(), before = JSON.stringify(p), level = p.levels[0].id;
  const preview = previewProposal('draw_architect_elements', { ...bound(p), operations: [wall(level, [0, 7000], [4000, 7000], 'w1'), wall(level, [4000, 7000], [4000, 9000], 'w2'),
    { kind: 'door', wallRef: 'w1', offsetMm: 2000, widthMm: 900, heightMm: 2100, tag: 'D9', hinge: 'left', swing: 'in' }] }, p);
  assert.equal(preview?.status, 'ready');
  if (preview?.status !== 'ready') return;
  assert.match(preview.headline, /add 2 walls and door/);
  assert.equal(preview.levelId, level);
  assert.deepEqual([preview.added, preview.changed, preview.removed], [3, 0, 0]);
  assert.equal(JSON.stringify(p), before, 'the preview works on a copy');
  const highlighted = new Set(preview.items.filter(item => item.stroke === PREVIEW_COLORS.added || item.fill === PREVIEW_COLORS.addedFill).map(item => item.id));
  assert.equal(highlighted.size, 3, 'the two new walls and the door are the highlighted drawing items');
  const unchanged = preview.items.filter(item => item.id && !highlighted.has(item.id));
  assert.ok(unchanged.length > 0 && unchanged.every(item => item.stroke !== PREVIEW_COLORS.added), 'everything already in the design keeps its own colours');
  assert.ok(preview.items.some(item => item.id === p.walls[0].id), 'the existing design is drawn too');
});

test('an edit proposal shows what it removes and what it changes', () => {
  const p = project(), wallToRemove = p.walls[4], wallToMove = p.walls[1];
  const preview = previewProposal('edit_architect_elements', { ...bound(p), operations: [{ kind: 'remove', id: wallToRemove.id }, { kind: 'move-wall', id: wallToMove.id, b: [9000, 5000] }] }, p);
  assert.equal(preview?.status, 'ready');
  if (preview?.status !== 'ready') return;
  assert.ok(preview.removed >= 1 && preview.changed >= 1);
  assert.match(preview.headline, /remove/);
  const removedItems = preview.items.filter(item => item.id === wallToRemove.id);
  assert.ok(removedItems.length > 0 && removedItems.every(item => item.stroke === PREVIEW_COLORS.removed && item.dash), 'a removed wall is still drawn, red and dashed, so its loss is visible');
  assert.ok(preview.items.some(item => item.id === wallToMove.id && (item.stroke === PREVIEW_COLORS.added || item.fill === PREVIEW_COLORS.addedFill)), 'the moved wall is highlighted at its new place');
});

test('a proposal the app would refuse is previewed as a refusal in plain words, with nothing drawn', () => {
  const p = project(), level = p.levels[0].id;
  const stale = previewProposal('draw_architect_elements', { expectedJobId: p.id, expectedRevision: p.revision + 3, operations: [wall(level, [0, 0], [10, 10], 'x')] }, p);
  assert.deepEqual(stale, { status: 'refused', reason: 'The design revision changed. Read the design again before drawing.' });
  const junk = previewProposal('draw_architect_elements', { junk: true }, p);
  assert.equal(junk?.status, 'refused');
  assert.match(junk?.status === 'refused' ? junk.reason : '', /expectedJobId/);
  assert.doesNotMatch(junk?.status === 'refused' ? junk.reason : '', /^\[/, 'the reason is a sentence, not the validator\'s JSON');
  const missingLevel = previewProposal('draw_architect_elements', { ...bound(p), operations: [wall('no-such-level', [0, 0], [10, 10], 'x')] }, p);
  assert.equal(missingLevel?.status, 'refused');
});

test('tools that are not design edits have no preview', () => {
  const p = project();
  for (const tool of ['save_project', 'navigate_workspace', 'undo_architect_change', 'trace_takeoff_run', 'generate_render_visualisation']) assert.equal(previewProposal(tool, bound(p), p), null, tool);
});

test('the permission prompt asks for the preview of the pending call and shows it above the buttons', () => {
  const controls = read('./PermissionControls.tsx');
  assert.match(controls, /previewProposal\(pending\.toolName, pending\.args/);
  assert.match(controls, /ProposalPreviewFigure/);
  assert.ok(controls.indexOf('ProposalPreviewFigure') < controls.indexOf('assistant-permission-card-actions'), 'the figure sits before the decision buttons');
  assert.match(read('./permissions.ts'), /args: Record<string, unknown>; requestedAt/);
});

// Part two: a change that was already applied can be rejected from its own receipt, without a separate undo hunt.
const tool = (id: string, toolName: string, text: object | string, extra: Partial<ReviewEntry> = {}): ReviewEntry =>
  ({ id, kind: 'tool', toolName, text: typeof text === 'string' ? text : JSON.stringify(text), ...extra });
const drew = (id: string, designRevision: number, extra: Partial<ReviewEntry> = {}) => tool(id, 'draw_architect_elements', { projectId: 'p', designRevision, saved: true, counts: { walls: 7 } }, extra);

test('a receipt of a saved design edit names the design revision it left behind; a failed, unrelated or unreadable one does not', () => {
  assert.deepEqual(appliedDesignChange(drew('a', 3)), { tool: 'draw_architect_elements', designRevision: 3 });
  assert.deepEqual(appliedDesignChange(tool('b', 'edit_architect_elements', { designRevision: 8, saved: true })), { tool: 'edit_architect_elements', designRevision: 8 });
  assert.equal(appliedDesignChange(drew('c', 3, { failed: true })), null);
  assert.equal(appliedDesignChange(tool('d', 'save_project', { designRevision: 3 })), null);
  assert.equal(appliedDesignChange(tool('e', 'draw_architect_elements', 'Running draw_architect_elements…')), null);
  assert.equal(appliedDesignChange(tool('f', 'draw_architect_elements', { designRevision: 0 })), null);
  assert.equal(appliedDesignChange({ id: 'g', kind: 'assistant', text: '{"designRevision":3}' }), null);
});

test('only the newest applied change can be rejected, and only while the design is exactly as that change left it', () => {
  const entries = [drew('a', 3), tool('r1', 'read_architect_design', { project: {} }), drew('b', 4)];
  assert.equal(latestRejectableChange(entries, 4), 'b');
  assert.equal(latestRejectableChange(entries, 5), null, 'the design moved on since (another edit, or a manual one)');
  assert.equal(latestRejectableChange(entries, null), null, 'the design cannot be read');
  assert.equal(latestRejectableChange([drew('a', 3), drew('b', 4, { failed: true })], 3), 'a', 'a failed edit changed nothing, so the one before is still the newest');
  assert.equal(latestRejectableChange([], 3), null);
});

test('after the newest change is rejected, the one before it becomes the newest, at the revision the rejection left', () => {
  const rejected = { at: '2026-10-27T10:00:00.000Z', fromRevision: 4, toRevision: 5 };
  const entries = [drew('a', 3), drew('b', 4, { rejected })];
  assert.equal(latestRejectableChange(entries, 5), 'a', 'the rejection restored the design to what the first change left, as revision 5');
  assert.equal(latestRejectableChange(entries, 4), null);
  assert.equal(latestRejectableChange([drew('a', 3, { rejected: { at: rejected.at, fromRevision: 3, toRevision: 4 } })], 4), null, 'nothing left to reject');
});

test('an undo the assistant itself made counts as a change to the design and moves the revision the next rejection expects', () => {
  const entries = [drew('a', 3), tool('u', 'undo_architect_change', { designRevision: 4, undone: true, saved: true })];
  assert.equal(latestRejectableChange(entries, 4), null, 'the assistant already undid it');
  assert.equal(latestRejectableChange(entries, 3), null);
});

test('the note for the model names what the person rejected, once', () => {
  const rejected = { at: '2026-10-27T10:00:00.000Z', fromRevision: 4, toRevision: 5 };
  const entries = [drew('a', 3), drew('b', 4, { rejected })];
  const note = rejectionNote(entries);
  assert.ok(note);
  assert.match(note!.text, /rejected and undid 1 earlier change/);
  assert.match(note!.text, /draw_architect_elements/);
  assert.match(note!.text, /design revision 5/);
  assert.match(note!.text, /Read the design/);
  assert.deepEqual(note!.ids, ['b']);
  const told = [drew('a', 3), drew('b', 4, { rejected: { ...rejected, told: true } })];
  assert.equal(rejectionNote(told), null, 'a rejection already told to the model is not told again');
  assert.equal(rejectionNote([drew('a', 3)]), null);
});

test('the chat, the view and the saved history carry the rejection through', () => {
  const chat = read('./useAssistantChat.ts');
  assert.match(chat, /requestArchitectTool\('undo'/);
  assert.match(chat, /rejectionNote\(initial\.entries\)/);
  assert.match(read('./ConversationView.tsx'), /Reject this change/);
  assert.match(read('./chatHistory.ts'), /rejected: z\.object/);
  assert.match(read('../LiveAssistant.tsx'), /onRejectChange=\{/);
});

test('a pending prompt lifts the assistant panel above the rail toggle, so nothing is drawn over the card', () => {
  const css = read('./permissionControls.css');
  assert.match(css, /\.live-assistant:has\(\.assistant-permission-card\)[^{]*\{ z-index: 40; \}/);
  const rail = readFileSync(new URL('../assistantRail.css', import.meta.url), 'utf8');
  assert.match(rail, /\.rail-assistant-toggle \{[^}]*z-index: 36;/, 'the toggle stays at 36, below the lifted panel');
});
