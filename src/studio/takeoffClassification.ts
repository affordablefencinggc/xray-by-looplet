import { quantityFormSchema } from "./industries/quantity-surveying/quantityForm.ts";
import type { TakeoffItem } from "./domain.ts";
import type { MeasurementUnit, TakeoffTotals } from "./takeoffItems.ts";

/**
 * T-15: takeoff items are classified against the project's own Quantity classification worksheet
 * (Estimate > Industry worksheets > Quantity classification). That worksheet holds the one
 * user-definable hierarchy: code, label and parent, any depth. A takeoff item stores the key
 * of the node it belongs to. The node's code, label and place in the hierarchy are always read
 * live from the worksheet, so there is no second hierarchy to keep in step. A node that has been
 * removed or broken in the worksheet leaves the item unclassified, and the report says why.
 */
export type ClassificationNode = { key: string; code: string; label: string; parentKey: string };
export type ClassificationHierarchy = { hierarchyId: string; hierarchyRevision: string; nodes: ClassificationNode[] };
export type ClassificationRead =
  | { state: "none"; message: string }
  | { state: "error"; message: string }
  | { state: "ready"; hierarchy: ClassificationHierarchy };
export type TreeNode = ClassificationNode & { depth: number; ancestors: string[]; path: string; problem: string | null };
export type TakeoffItemClassification = NonNullable<TakeoffItem["classification"]>;

export const WORKSHEET_PLACE = "Estimate > Industry worksheets > Quantity classification";

/** Reads the hierarchy from the saved worksheet record without changing it. */
export function readClassificationHierarchy(raw: string | null, projectId: string): ClassificationRead {
  if (raw === null) return { state: "none", message: `No classification hierarchy yet. Define one in ${WORKSHEET_PLACE}.` };
  try {
    const library = JSON.parse(raw) as { projectId?: unknown; drafts?: Record<string, { form?: unknown } | undefined> };
    if (library.projectId !== projectId) return { state: "error", message: "The saved worksheets belong to another project, so they are not used here." };
    const form = library.drafts?.["quantity-surveying"]?.form;
    if (form === undefined) return { state: "none", message: `No classification hierarchy yet. Define one in ${WORKSHEET_PLACE}.` };
    const parsed = quantityFormSchema.safeParse(form);
    if (!parsed.success) return { state: "error", message: "The saved classification worksheet could not be read, so items cannot be classified. It is left unchanged." };
    if (!parsed.data.nodes.length) return { state: "none", message: `The classification worksheet has no classifications yet. Add them in ${WORKSHEET_PLACE}.` };
    return { state: "ready", hierarchy: { hierarchyId: parsed.data.hierarchyId, hierarchyRevision: parsed.data.hierarchyRevision, nodes: parsed.data.nodes } };
  } catch {
    return { state: "error", message: "The saved classification worksheet could not be read, so items cannot be classified. It is left unchanged." };
  }
}

/** Each node with its depth, its ancestors (nearest first) and a readable path. A node whose chain is broken (a missing parent, or a
 * cycle) is kept with a problem and cannot be chosen. A node with no code or label cannot be chosen either. */
export function classificationTree(nodes: readonly ClassificationNode[]): Map<string, TreeNode> {
  const byKey = new Map(nodes.map(node => [node.key, node]));
  const name = (node: ClassificationNode) => `${node.code.trim()} ${node.label.trim()}`.trim();
  const tree = new Map<string, TreeNode>();
  for (const node of nodes) {
    const ancestors: string[] = [], seen = new Set([node.key]);
    let problem: string | null = !node.code.trim() || !node.label.trim() ? "This classification has no code or label yet." : null;
    let parentKey = node.parentKey;
    while (parentKey && !problem) {
      if (seen.has(parentKey)) { problem = "This classification is inside a loop of parents."; break; }
      const parent = byKey.get(parentKey);
      if (!parent) { problem = "This classification's parent no longer exists."; break; }
      seen.add(parentKey); ancestors.push(parentKey); parentKey = parent.parentKey;
    }
    const chain = [...ancestors].reverse().map(key => name(byKey.get(key)!));
    tree.set(node.key, { ...node, depth: ancestors.length, ancestors, path: [...chain, name(node)].join(" > "), problem });
  }
  return tree;
}

/** Nodes in reading order: each root by code, then its children by code beneath it. Broken nodes come last. */
export function orderedTree(tree: ReadonlyMap<string, TreeNode>): TreeNode[] {
  const all = [...tree.values()], byCode = (a: TreeNode, b: TreeNode) => a.code.localeCompare(b.code, undefined, { numeric: true }) || a.label.localeCompare(b.label);
  const out: TreeNode[] = [];
  const visit = (parentKey: string) => {
    for (const node of all.filter(candidate => !candidate.problem && candidate.parentKey === parentKey).sort(byCode)) { out.push(node); visit(node.key); }
  };
  visit("");
  return [...out, ...all.filter(node => !out.includes(node)).sort(byCode)];
}

/** The record an item keeps when it is classified. Refuses a node that is missing or cannot be chosen. */
export function classificationFor(tree: ReadonlyMap<string, TreeNode>, hierarchy: ClassificationHierarchy, nodeKey: string, boundAt: string): TakeoffItemClassification {
  const node = tree.get(nodeKey);
  if (!node) throw Error("That classification no longer exists in the worksheet.");
  if (node.problem) throw Error(`${node.path || "That classification"} cannot be used: ${node.problem}`);
  return { nodeKey, hierarchyId: hierarchy.hierarchyId.slice(0, 240), pathAtBinding: node.path.slice(0, 2000), boundAt };
}

/**
 * T-15: the takeoff items classified under each node of the worksheet, by name, in the takeoff's order. The worksheet uses it to refuse
 * to remove a node that items still use (removing it would leave them pointing at a classification that is gone). A parent is not in
 * use because a child is: the worksheet already refuses to remove a node that has children.
 */
export function classificationUse(items: readonly Pick<TakeoffItem, "name" | "classification">[]): Map<string, string[]> {
  const use = new Map<string, string[]>();
  for (const item of items) {
    const key = item.classification?.nodeKey;
    if (!key) continue;
    use.set(key, [...(use.get(key) ?? []), item.name]);
  }
  return use;
}

export type ItemClassificationState = { itemId: string; state: "classified" | "unclassified" | "missing"; code: string; path: string; message: string };
/** Where an item stands now. "missing" means it was classified, but the node is gone or broken in the worksheet. */
export function itemClassificationState(item: TakeoffItem, tree: ReadonlyMap<string, TreeNode> | null): ItemClassificationState {
  const c = item.classification;
  if (!c) return { itemId: item.id, state: "unclassified", code: "", path: "", message: "Not classified" };
  const node = tree?.get(c.nodeKey);
  if (!node || node.problem) return { itemId: item.id, state: "missing", code: "", path: c.pathAtBinding,
    message: `Classified as ${c.pathAtBinding}, which ${node ? `cannot be used: ${node.problem}` : "is no longer in the worksheet"}` };
  return { itemId: item.id, state: "classified", code: node.code, path: node.path, message: node.path };
}

export type UnitQuantity = { unit: MeasurementUnit; quantity: number };
export type ClassificationReport = {
  items: ItemClassificationState[];
  /** Every node with what its own items and everything beneath it add up to, per unit. */
  nodes: (TreeNode & { direct: UnitQuantity[]; rollup: UnitQuantity[]; itemCount: number })[];
  /** Measured items (at least one measurement) that are not classified, and measurements that belong to no item. */
  residue: { items: { itemId: string; name: string; quantity: number; unit: MeasurementUnit; measurements: number }[]; unassignedMeasurements: number; unassignedQuantities: UnitQuantity[] };
  measuredItems: number;
  classifiedMeasuredItems: number;
  /** True only when there is something measured and none of it is left unclassified. */
  complete: boolean;
};

function addTo(list: UnitQuantity[], unit: MeasurementUnit, quantity: number) {
  const row = list.find(entry => entry.unit === unit);
  if (row) row.quantity += quantity; else list.push({ unit, quantity });
}

export function classificationReport(totals: TakeoffTotals, tree: ReadonlyMap<string, TreeNode> | null): ClassificationReport {
  const items = totals.items.map(total => itemClassificationState(total.item, tree));
  const nodes = [...(tree?.values() ?? [])].map(node => ({ ...node, direct: [] as UnitQuantity[], rollup: [] as UnitQuantity[], itemCount: 0 }));
  const byKey = new Map(nodes.map(node => [node.key, node]));
  const residueItems: ClassificationReport["residue"]["items"] = [];
  let measuredItems = 0, classifiedMeasuredItems = 0;
  totals.items.forEach((total, index) => {
    const state = items[index];
    if (total.measurements > 0) measuredItems += 1;
    if (state.state !== "classified") {
      if (total.measurements > 0) residueItems.push({ itemId: total.item.id, name: total.item.name, quantity: total.quantity, unit: total.unit, measurements: total.measurements });
      return;
    }
    if (total.measurements > 0) classifiedMeasuredItems += 1;
    const node = byKey.get(total.item.classification!.nodeKey)!;
    node.itemCount += 1;
    addTo(node.direct, total.unit, total.quantity);
    for (const key of [node.key, ...node.ancestors]) addTo(byKey.get(key)!.rollup, total.unit, total.quantity);
  });
  const unassignedQuantities: UnitQuantity[] = [];
  for (const measurement of totals.unassigned) addTo(unassignedQuantities, measurement.unit, measurement.quantity ?? 0);
  const residue = { items: residueItems, unassignedMeasurements: totals.unassigned.length, unassignedQuantities };
  return { items, nodes, residue, measuredItems, classifiedMeasuredItems,
    complete: (measuredItems > 0 || totals.unassigned.length > 0) && residueItems.length === 0 && totals.unassigned.length === 0 };
}

/** The cells the CSV exports add for an item: code and full path, or "(unclassified)". */
export function classificationCells(state: ItemClassificationState | null): [string, string] {
  if (!state || state.state !== "classified") return ["", "(unclassified)"];
  return [state.code, state.path];
}
