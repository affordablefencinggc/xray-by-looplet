import type { ArchitectProject } from "./model.ts";
import { diffDesigns, previewDraft, type Affected } from "./batchEdit.ts";
import { DEFAULT_LAYER_NAME, layerIndex, layersOf, moveSelectionToLayer } from "./drawingLayers.ts";
import { defineBlock, redefineBlock, type DefineInput, type RedefineInput } from "./blocks.ts";
import { SECTION_ID, entityLabel } from "./selection.ts";
import { describeDesignError } from "./designProblems.ts";

/**
 * U-10: what a bulk action on a selection would do, shown before it does it. Move selection (Layers), Make block and Redefine from the selection (Blocks) used to apply at once and say what they had done afterwards. Each function here builds
 * the same draft the action built before and describes it for the shared AffectedItemsPreview: the objects it would change by id and label with what happens to each, the sentences that say what else follows, and, when the design would
 * refuse the draft, its own refusal in words (and no draft to apply). Nothing is changed here; Apply commits `draft` as one undo step, exactly as the action did.
 */
export type BulkItem = { id: string; label: string; detail: string };
export type BulkPreview = {
  title: string;
  applyLabel: string;
  /** The sentence the panel says once the change is made. */
  done: string;
  items: BulkItem[];
  notes: string[];
  /** The design's own words for why it would not accept the change, or null. */
  refusal: string | null;
  /** The design with the change made, to be committed by Apply; null when refused. */
  draft: ArchitectProject | null;
  /** What to select once the change is made; null leaves the selection as it is. */
  selectAfter: string[] | null;
};

const ARROW = String.fromCharCode(0x2192);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const shapes = (n: number) => count(n, "shape", "shapes");
const shown = (n: number) => String(Math.round(n * 1000) / 1000);
const attributesText = (tags: readonly string[]) => (tags.length === 0 ? "no attributes" : tags.length === 1 ? `attribute ${tags[0]}` : `attributes ${tags.join(", ")}`);

/**
 * The words that name one object in these previews. A reference circle, a curve, a line, a polyline, a spline, a dimension and a free dimension all carry only their kind as a label ("Reference circle"), so a list of four of them could not
 * be told apart: these say where each is (the same facts the inspector shows when one is selected). Everything else keeps the label the selection module gives it.
 */
function labelOf(p: ArchitectProject, id: string): string {
  const at = (pt: readonly number[]) => `${shown(pt[0]!)}, ${shown(pt[1]!)}`;
  const circle = p.circles.find((e) => e.id === id); if (circle) return `${entityLabel(p, id)} at ${at(circle.center)}, radius ${shown(circle.radius)}`;
  const arc = p.arcs.find((e) => e.id === id); if (arc) return `${entityLabel(p, id)} at ${at(arc.center)}, radius ${shown(arc.radius)}`;
  const line = p.lines.find((e) => e.id === id); if (line) return `${entityLabel(p, id)} from ${at(line.a)} to ${at(line.b)}`;
  const polyline = (p.polylines ?? []).find((e) => e.id === id); if (polyline) return `${entityLabel(p, id)} of ${count(polyline.points.length, "point", "points")} from ${at(polyline.points[0]!)}`;
  const spline = (p.splines ?? []).find((e) => e.id === id); if (spline) return `${entityLabel(p, id)} of ${count(spline.controlPoints.length, "control point", "control points")} from ${at(spline.controlPoints[0]!)}`;
  const dimension = p.dimensions.find((e) => e.id === id); if (dimension) return `${entityLabel(p, id)} of ${p.walls.find((w) => w.id === dimension.wallId)?.name ?? "a wall"}, offset ${shown(dimension.offset)}`;
  const free = (p.freeDimensions ?? []).find((e) => e.id === id); if (free) return `${entityLabel(p, id)} from ${at(free.a)} to ${at(free.b)}`;
  return entityLabel(p, id);
}

function refused(title: string, applyLabel: string, error: unknown, design: ArchitectProject): BulkPreview {
  return { title, applyLabel, done: "", items: [], notes: [], refusal: describeDesignError(error, design), draft: null, selectAfter: null };
}
/** One object a draft changes, for the list: an object the change adds is named in the design that has it, every other in the design as it is now. */
const itemOf = (before: ArchitectProject, a: Affected): BulkItem => ({ id: a.id, label: a.effect === "added" ? a.label : labelOf(before, a.id), detail: a.effect === "changed" ? a.detail : a.effect });

/** Move the selection to a layer: every object that would change layer (a wall brings the openings and dimensions it hosts), with its layer before and after. */
export function previewMoveToLayer(p: ArchitectProject, selection: readonly string[], layerId: string): BulkPreview {
  const name = layersOf(p).find((l) => l.id === layerId)?.name;
  const generic = name ? `Move the selection to layer "${name}"` : "Move the selection to a layer";
  let drafted: ReturnType<typeof moveSelectionToLayer>;
  try { drafted = moveSelectionToLayer(p, selection, layerId); } catch (error) { return refused(generic, "Move", error, p); }
  const result = previewDraft(p, drafted.draft), listed = new Set(result.items.map((i) => i.id));
  // A door, a window or a dimension that hangs on a wall follows it to the layer without a layer of its own in its record: the design's diff does not list it, but it moves, so it is listed with the reason.
  const names = new Map(layersOf(p).map((l) => [l.id, l.name])), named = (layer: string) => `"${names.get(layer) ?? DEFAULT_LAYER_NAME}"`, was = layerIndex(p), now = layerIndex(drafted.draft);
  const followers: BulkItem[] = [...was].filter(([id, layer]) => id !== SECTION_ID && now.get(id) !== layer && !listed.has(id)).map(([id, layer]) => ({ id, label: labelOf(p, id), detail: `follows its wall: layer ${named(layer)} ${ARROW} ${named(now.get(id)!)}` }));
  const asked = [...new Set(selection)].filter((id) => id !== SECTION_ID), stays = asked.filter((id) => !listed.has(id));
  const notes = stays.length ? [`${stays.length} of the ${asked.length} selected objects ${stays.length === 1 ? "stays as it is: it is" : "stay as they are: they are"} on the layer already.`] : [];
  const objects = count(drafted.moved, "object", "objects");
  return {
    title: `Move ${objects} to layer "${name}"`, applyLabel: "Move", done: `${objects} moved to layer "${name}".`,
    items: [...result.items.map((a) => itemOf(p, a)), ...followers], notes, refusal: result.refusal, draft: result.refusal ? null : result.draft, selectAfter: null,
  };
}

/** Make a block of the selected shapes: the shapes that would be replaced, the block that would be added to the design and its instance. `makeInput` is called here so that a refusal while it is being read (an attribute written wrongly) is shown too. */
export function previewMakeBlock(p: ArchitectProject, makeInput: () => DefineInput, makeId?: () => string): BulkPreview & { definitionId: string | null; instanceId: string | null } {
  const generic = "Make a block of the selection";
  try {
    const input = makeInput(), made = defineBlock(p, input, makeId);
    const definition = made.project.blockDefinitions!.find((d) => d.id === made.definitionId)!, n = definition.members.length;
    const block = {
      id: made.definitionId, label: `Block ${definition.name}`,
      detail: `added to this design's blocks: ${shapes(n)}, base point ${shown(input.base[0])}, ${shown(input.base[1])}, ${attributesText(definition.attributes.map((a) => a.tag))}`,
    };
    const rest = diffDesigns(p, made.project).map((a) => (a.id === made.instanceId ? { id: a.id, label: a.label, detail: "added at the base point" } : itemOf(p, a)));
    const notes = input.keepOriginals
      ? ["The original shapes stay in the drawing; the block has no instance until you insert one."]
      : [`The ${n} selected ${n === 1 ? "shape is" : "shapes are"} replaced by one instance of the block at the base point (turned 0, scale 1), so the plan looks as it did.`];
    return {
      title: `Make a block "${definition.name}" of ${shapes(n)}`, applyLabel: "Make block", done: "",
      items: [block, ...rest], notes, refusal: null, draft: made.project, selectAfter: made.instanceId ? [made.instanceId] : null,
      definitionId: made.definitionId, instanceId: made.instanceId,
    };
  } catch (error) {
    return { ...refused(generic, "Make block", error, p), definitionId: null, instanceId: null };
  }
}

/** Redefine a block from the selected shapes: the block, every instance that will draw the new shapes (and the values an instance loses with a tag that goes), and the shapes taken out of the drawing. */
export function previewRedefineBlock(p: ArchitectProject, makeInput: () => RedefineInput): BulkPreview & { instanceIds: string[] } {
  const generic = "Redefine a block from the selection";
  try {
    const input = makeInput(), definition = (p.blockDefinitions ?? []).find((d) => d.id === input.definitionId), next = redefineBlock(p, input);
    const after = next.blockDefinitions!.find((d) => d.id === input.definitionId)!, before = definition!;
    const oldTags = before.attributes.map((a) => a.tag), newTags = after.attributes.map((a) => a.tag), n = after.members.length;
    const instances = (p.blockInstances ?? []).filter((i) => i.definitionId === before.id), nextInstances = new Map((next.blockInstances ?? []).map((i) => [i.id, i]));
    const block = {
      id: before.id, label: `Block ${before.name}`,
      detail: `redefined: ${shapes(before.members.length)} to ${shapes(n)}, ${attributesText(newTags)}${oldTags.join("|") === newTags.join("|") ? "" : ` (was ${oldTags.length ? oldTags.join(", ") : "none"})`}`,
    };
    const instanceItems = instances.map((i) => {
      const dropped = Object.keys(i.values).filter((tag) => !(tag in (nextInstances.get(i.id)?.values ?? {})));
      return { id: i.id, label: `Block ${before.name}`, detail: `draws the new shapes at its own place${dropped.length ? `; values dropped: ${dropped.join(", ")}` : ""}` };
    });
    const instanceIds = new Set(instances.map((i) => i.id));
    const taken = diffDesigns(p, next).filter((a) => a.effect === "removed" && !instanceIds.has(a.id)).map((a) => itemOf(p, a));
    const notes = [
      instances.length === 0
        ? "No instance of the block is in the design yet."
        : `The ${instances.length} ${instances.length === 1 ? "instance of the block draws" : "instances of the block draw"} the new shapes at ${instances.length === 1 ? "its own place and keeps" : "their own places and keep"} the values ${instances.length === 1 ? "it was" : "they were"} given for the tags that remain.`,
      input.keepOriginals ? "The original shapes stay in the drawing." : `The ${n} selected ${n === 1 ? "shape is" : "shapes are"} taken out of the drawing.`,
    ];
    return {
      title: `Redefine block "${before.name}" from ${shapes(n)}`, applyLabel: "Redefine", done: "",
      items: [block, ...instanceItems, ...taken], notes, refusal: null, draft: next, selectAfter: instances.map((i) => i.id), instanceIds: instances.map((i) => i.id),
    };
  } catch (error) {
    return { ...refused(generic, "Redefine", error, p), instanceIds: [] };
  }
}
