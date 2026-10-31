import type { ArchitectProject } from './model.ts';
import type { IssueRecord } from './issueHistory.ts';
import { NOTE_DEFAULT_HEIGHT_MM } from './noteSchema.ts';
import { DEFAULT_LAYER_ID, DEFAULT_LAYER_NAME, layersOf } from './drawingLayers.ts';

const categories = {
  lines: 'Line', circles: 'Circle', arcs: 'Arc', grids: 'Grid',
  roomTags: 'Room tag', dimensions: 'Dimension',
  polylines: 'Polyline', splines: 'Spline', freeDimensions: 'Free dimension', blockInstances: 'Block', blockDefinitions: 'Block definition', placedNotes: 'Note',
} as const;
/**
 * Polylines and splines came after the first issues, so a revision that holds no list of them saved none: for these two an absent list is an empty one. For every other kind it is never assumed.
 * Free dimensions are the third case (the rule of 2026-10-30): every issue made since stores the list, an empty one when there are none, so a missing list in an issue means it was made before the rule
 * and is not read as empty; the live design has no such history, and its absent list is a design with none.
 */
/** The kinds an issue stores as a list, an empty one when there are none, since the rule that introduced them (free dimensions, then notes): in an issue a missing list is not read as empty. In the live design it is. */
const RECORDED_FROM_RULE: ReadonlySet<string> = new Set(['freeDimensions', 'placedNotes']);
const ABSENT_IS_EMPTY: ReadonlySet<string> = new Set(['polylines', 'splines', 'blockInstances', 'blockDefinitions']);

export type AnnotationChange = {
  id: string;
  category: string;
  status: 'added' | 'removed' | 'changed';
  changes: string[];
};
export type AnnotationDelta = {
  items: AnnotationChange[];
  unavailable: string[];
  counts: { added: number; removed: number; changed: number };
};

type Drafting = ArchitectProject | NonNullable<IssueRecord['snapshot']> | undefined;
type Loose = Record<string, any>;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => `${JSON.stringify(key)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'unavailable';
}

/** The name of a layer in one revision: an object with no layer id is on the default layer. */
function nameIn(data: Drafting, id: string): string {
  return layersOf({ drawingLayers: data?.drawingLayers }).find(layer => layer.id === id)?.name ?? (id === DEFAULT_LAYER_ID ? DEFAULT_LAYER_NAME : id);
}

/** What changed in one field of an object, said briefly: a long list of points is counted, not listed, and a layer is named, not shown as an id. */
function fieldChange(field: string, a: Loose | undefined, b: Loose | undefined, before: Drafting, after: Drafting): string | null {
  if (field === 'layerId') {
    const was = a ? a.layerId ?? DEFAULT_LAYER_ID : undefined, now = b ? b.layerId ?? DEFAULT_LAYER_ID : undefined;
    return was === now ? null : `layer: ${was ? nameIn(before, was) : 'absent'} → ${now ? nameIn(after, now) : 'absent'}`;
  }
  const x = a?.[field], y = b?.[field];
  if (field === 'members' && Array.isArray(x) && Array.isArray(y)) {
    if (canonical(x) === canonical(y)) return null;
    return x.length !== y.length ? `members: ${x.length} → ${y.length} shapes` : `members: ${x.filter((member, index) => canonical(member) !== canonical(y[index])).length} of ${x.length} shapes changed`;
  }
  if ((field === 'points' || field === 'controlPoints') && Array.isArray(x) && Array.isArray(y)) {
    if (canonical(x) === canonical(y)) return null;
    const noun = field === 'points' ? 'points' : 'control points';
    return x.length !== y.length
      ? `${field}: ${x.length} → ${y.length} ${noun}`
      : `${field}: ${x.filter((point, index) => canonical(point) !== canonical(y[index])).length} of ${x.length} ${noun} moved`;
  }
  // The text of a note: its lines are read as lines (a line break is told as " / "), not as an escape sequence.
  if (field === 'text' && typeof x === 'string' && typeof y === 'string') {
    const said = (value: string) => JSON.stringify(value.split('\n').join(' / '));
    return x === y ? null : `text: ${said(x)} → ${said(y)}`;
  }
  return canonical(x) === canonical(y) ? null : `${field}: ${a ? canonical(x) : 'absent'} → ${b ? canonical(y) : 'absent'}`;
}

/** A polyline or spline that was added or removed is told in one line (a polyline with hundreds of points is not listed point by point); every other kind lists its fields as before. */
function told(key: string, item: Loose, data: Drafting): string[] | null {
  const layer = item.layerId && item.layerId !== DEFAULT_LAYER_ID ? `, layer ${nameIn(data, item.layerId)}` : '';
  if (key === 'polylines') return [`${item.points.length} points, ${item.closed ? 'closed' : 'open'}${layer}`];
  if (key === 'splines') return [`${item.controlPoints.length} control points, tolerance ${item.tolerance} mm${layer}`];
  if (key === 'blockInstances') { const name = ((data?.blockDefinitions as Loose[] | undefined) ?? []).find((d) => d.id === item.definitionId)?.name ?? 'a block'; return [`${name}, at ${Math.round(item.at[0])}, ${Math.round(item.at[1])}, turned ${item.rotation} degrees, scale ${item.scale}${layer}`]; }
  if (key === 'blockDefinitions') return [`${item.members.length} shape${item.members.length === 1 ? '' : 's'}, ${item.attributes.length} attribute${item.attributes.length === 1 ? '' : 's'}`];
  if (key === 'placedNotes') { const said = String(item.text).split('\n').join(' / '); return [`"${said.length > 60 ? said.slice(0, 59) + '…' : said}", at ${Math.round(item.point[0])}, ${Math.round(item.point[1])}, ${item.heightMm ?? NOTE_DEFAULT_HEIGHT_MM} mm letters${item.leaderTo ? ', with a leader' : ''}${layer}`]; }
  if (key === 'freeDimensions') return [`${Math.round(Math.hypot(item.b[0] - item.a[0], item.b[1] - item.a[1]))} mm between its two points, offset ${item.offset} mm${layer}`];
  return null;
}

/** Compare saved drafting data; missing historical fields are never treated as empty. */
export function compareAnnotations(baseline: ArchitectProject | IssueRecord, target: ArchitectProject | IssueRecord): AnnotationDelta {
  const data = (source: ArchitectProject | IssueRecord) => 'schema' in source ? source : source.snapshot;
  const before = data(baseline), after = data(target);
  const listOf = (source: Drafting, key: keyof typeof categories): Loose[] | undefined => (source?.[key] as Loose[] | undefined) ?? (source && (ABSENT_IS_EMPTY.has(key) || (RECORDED_FROM_RULE.has(key) && 'schema' in source)) ? [] : undefined);
  const items: AnnotationChange[] = [], unavailable: string[] = [], notRecorded: Record<string, string[]> = {};
  for (const [key, label] of Object.entries(categories) as [keyof typeof categories, string][]) {
    const left = listOf(before, key), right = listOf(after, key);
    if (RECORDED_FROM_RULE.has(key) && (!Array.isArray(left) || !Array.isArray(right))) {
      // One line for the whole comparison, naming each issue that did not record the list: nothing is said about free dimensions or notes in a revision that never recorded them.
      for (const [source, list] of [[baseline, left], [target, right]] as const) if (!Array.isArray(list) && !('schema' in source)) (notRecorded[key] ??= []).push(`Rev ${source.designRevision}`);
      continue;
    }
    if (!Array.isArray(left) || !Array.isArray(right)) { unavailable.push(`${label} comparison unavailable: a revision has no saved ${key}.`); continue; }
    const leftMap = new Map(left.map(item => [item.id, item]));
    const rightMap = new Map(right.map(item => [item.id, item]));
    for (const id of [...new Set([...leftMap.keys(), ...rightMap.keys()])].sort()) {
      const a = leftMap.get(id), b = rightMap.get(id);
      const fields = [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].filter(k => k !== 'id' && k !== 'revision').sort();
      const changes = (!a || !b ? told(key, (a ?? b)!, a ? before : after) : null) ?? fields.map(k => fieldChange(k, a, b, before, after)).filter((change): change is string => change !== null);
      if (!a || !b || changes.length) items.push({ id: `${key}:${id}`, category: label, status: !a ? 'added' : !b ? 'removed' : 'changed', changes });
    }
  }
  for (const [key, revisions] of Object.entries(notRecorded)) unavailable.push(`${key === 'placedNotes' ? 'Notes' : 'Free dimensions'} were not recorded in ${[...new Set(revisions)].join(' and ')}`);
  // C-06: the drawing layers. What a sheet prints depends on which layers are shown, so a layer shown, hidden, locked, renamed, added or removed between two revisions is a change of the drawing.
  // No table means the one default layer, so a revision that has none is compared as that.
  if (before && after) {
    const left = new Map(layersOf(before).map(layer => [layer.id, layer])), right = new Map(layersOf(after).map(layer => [layer.id, layer]));
    for (const id of [...new Set([...left.keys(), ...right.keys()])].sort()) {
      const a = left.get(id), b = right.get(id), changes: string[] = [];
      if (a && b) {
        if (a.name !== b.name) changes.push(`${a.name}: renamed to ${b.name}`);
        if (a.visible !== b.visible) changes.push(`${b.name}: ${a.visible ? 'shown' : 'hidden'} → ${b.visible ? 'shown' : 'hidden'}`);
        if (a.locked !== b.locked) changes.push(`${b.name}: ${a.locked ? 'locked' : 'unlocked'} → ${b.locked ? 'locked' : 'unlocked'}`);
      } else if (b) changes.push(`${b.name}: added, ${b.visible ? 'shown' : 'hidden'}, ${b.locked ? 'locked' : 'unlocked'}`);
      else if (a) changes.push(`${a.name}: removed`);
      if (changes.length) items.push({ id: `drawingLayers:${id}`, category: 'Layer', status: !a ? 'added' : !b ? 'removed' : 'changed', changes });
    }
  }
  for (const [key, label] of [['notes', 'Project notes'], ['section', 'Section marker']] as const) {
    const a = before?.[key], b = after?.[key];
    if (a === undefined || b === undefined) unavailable.push(`${label} comparison unavailable: a revision has no saved ${key}.`);
    else if (canonical(a) !== canonical(b)) items.push({ id: key, category: label, status: 'changed', changes: [`${canonical(a)} → ${canonical(b)}`] });
  }
  return { items, unavailable, counts: {
    added: items.filter(i => i.status === 'added').length,
    removed: items.filter(i => i.status === 'removed').length,
    changed: items.filter(i => i.status === 'changed').length,
  } };
}
