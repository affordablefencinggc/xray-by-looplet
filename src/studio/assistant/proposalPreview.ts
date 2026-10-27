import { describeArchitectChange } from '../architect/editingFeedback.ts';
import { primitives, type Primitive } from '../architect/drawing.ts';
import type { ArchitectProject } from '../architect/model.ts';
import { prepareArchitectEdits, prepareArchitectElements } from './architectBridge.ts';
import { safeErrorText } from '../../lib/credentialShapes.ts';

/**
 * X-12: what a design proposal would do, shown in the permission prompt before the person decides.
 *
 * The same pure preparation the app runs when a proposal is allowed (prepareArchitectElements / prepareArchitectEdits) is run
 * on a copy of the design, so the preview is exactly the result that would be saved, including the app's own refusals. The
 * real design is never touched. Added or changed elements are drawn green, removed ones red and dashed, the rest as they are.
 */
/** Stroke width, in design millimetres, of an added, changed or removed element in the preview. */
const MARK_WIDTH_MM = 70;
export const PREVIEW_COLORS = { added: '#0f7a3d', addedFill: '#d6efdd', removed: '#b42318' } as const;

export type ProposalPreview =
  | { status: 'ready'; headline: string; levelId: string; levelName: string; levelCount: number; items: Primitive[]; added: number; changed: number; removed: number }
  | { status: 'refused'; reason: string };

const BUCKETS = ['levels', 'walls', 'openings', 'slabs', 'roofs', 'lines', 'circles', 'arcs', 'grids', 'roomTags', 'dimensions'] as const;
type Records = Map<string, string>;
const recordsOf = (project: ArchitectProject): Records => {
  const out: Records = new Map();
  for (const bucket of BUCKETS) for (const record of ((project as unknown as Record<string, Array<{ id: string }> | undefined>)[bucket] ?? [])) out.set(record.id, JSON.stringify(record));
  return out;
};

/** A sentence for whatever the preparation threw: the validator's JSON list becomes its first issue. */
function plainReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  try {
    const issues = JSON.parse(message);
    if (Array.isArray(issues) && issues[0] && typeof issues[0].message === 'string') {
      const where = Array.isArray(issues[0].path) && issues[0].path.length ? `${issues[0].path.join('.')}: ` : '';
      return safeErrorText(`${where}${issues[0].message}`.slice(0, 220), 'The change is not valid as sent.');
    }
  } catch { /* not JSON: the message is already a sentence */ }
  return safeErrorText(message.slice(0, 220), 'The change is not valid as sent.');
}

export function previewProposal(toolName: string, args: Record<string, unknown>, project: ArchitectProject): ProposalPreview | null {
  if (toolName !== 'draw_architect_elements' && toolName !== 'edit_architect_elements') return null;
  let draft: ArchitectProject;
  try { draft = toolName === 'draw_architect_elements' ? prepareArchitectElements(project, args).draft : prepareArchitectEdits(project, args).draft; }
  catch (error) { return { status: 'refused', reason: plainReason(error) }; }
  const before = recordsOf(project), after = recordsOf(draft);
  const added = new Set<string>(), changed = new Set<string>(), removed = new Set<string>();
  for (const [id, json] of after) { if (!before.has(id)) added.add(id); else if (before.get(id) !== json) changed.add(id); }
  for (const id of before.keys()) if (!after.has(id)) removed.add(id);
  const levelOf = (id: string): string | undefined => {
    const opening = draft.openings.find(o => o.id === id);
    if (opening) return draft.walls.find(w => w.id === opening.wallId)?.levelId;
    return (draft.walls.find(w => w.id === id) ?? draft.slabs.find(s => s.id === id) ?? draft.roofs.find(r => r.id === id) ?? draft.lines.find(l => l.id === id) ?? draft.roomTags.find(r => r.id === id))?.levelId;
  };
  const marked = [...added, ...changed];
  const levelId = marked.map(levelOf).find((value): value is string => !!value && draft.levels.some(level => level.id === value))
    ?? [...removed].map(id => project.walls.find(w => w.id === id)?.levelId).find((value): value is string => !!value && draft.levels.some(level => level.id === value))
    ?? draft.levels[0].id;
  const highlight = new Set(marked);
  const items: Primitive[] = primitives(draft, levelId).map(item => {
    if (!item.id || !highlight.has(item.id)) return item;
    // Drawn heavier than the rest so a small change in a large plan can still be seen at the size of the prompt.
    return { ...item, ...(item.kind === 'text' ? { fill: PREVIEW_COLORS.added } : { stroke: PREVIEW_COLORS.added, width: Math.max(item.width ?? 10, MARK_WIDTH_MM), ...(item.fill && item.fill !== 'none' ? { fill: PREVIEW_COLORS.addedFill } : {}) }) };
  });
  if (project.levels.some(level => level.id === levelId))
    for (const item of primitives(project, levelId)) if (item.id && removed.has(item.id)) items.push({ ...item, stroke: PREVIEW_COLORS.removed, fill: 'none', dash: true, width: Math.max(item.width ?? 10, MARK_WIDTH_MM) });
  const level = draft.levels.find(entry => entry.id === levelId)!;
  return { status: 'ready', headline: describeArchitectChange(project, draft), levelId, levelName: level.name, levelCount: draft.levels.length, items, added: added.size, changed: changed.size, removed: removed.size };
}
