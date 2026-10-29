import test from "node:test";
import assert from "node:assert/strict";
import { takeoffItemSchema, type TakeoffItem } from "./domain.ts";
import { takeoffEvidenceCsv, takeoffItemsCsv, updateTakeoffItem, type ItemTotal, type TakeoffMeasurement, type TakeoffTotals } from "./takeoffItems.ts";
import {
  classificationCells, classificationFor, classificationReport, classificationTree, classificationUse, itemClassificationState, orderedTree, readClassificationHierarchy,
  type ClassificationNode,
} from "./takeoffClassification.ts";

/** Synthetic hierarchy and items only: invented codes, names and quantities. */
const NODES: ClassificationNode[] = [
  { key: "k-a", code: "A", label: "Substructure", parentKey: "" },
  { key: "k-b", code: "B", label: "Superstructure", parentKey: "" },
  { key: "k-b2", code: "B.2", label: "External walls", parentKey: "k-b" },
  { key: "k-b1", code: "B.1", label: "Frame", parentKey: "k-b" },
  { key: "k-b21", code: "B.2.1", label: "Fence panels", parentKey: "k-b2" },
];
const HIERARCHY = { hierarchyId: "Synthetic elements", hierarchyRevision: "R1", nodes: NODES };
const NOW = "2026-10-29T09:00:00.000Z";
const library = (form: unknown, projectId = "job-t15") => JSON.stringify({ format: "xray.industry-drafts/1", projectId, revision: 1, drafts: { "quantity-surveying": { revision: 1, form } } });
const FORM = { hierarchyId: "Synthetic elements", hierarchyRevision: "R1", nodes: NODES, items: [], binding: null, pricing: null, calculated: false };

const item = (id: string, name: string, kind: TakeoffItem["kind"], classification?: TakeoffItem["classification"]): TakeoffItem =>
  ({ id, name, kind, wastePercent: 0, note: "", ...(classification ? { classification } : {}) });
const total = (it: TakeoffItem, quantity: number, measurements = 1): ItemTotal => ({
  item: it, unit: it.kind === "length" ? "m" : it.kind === "area" ? "m²" : "ea", quantity, orderQuantity: quantity, bySheet: measurements ? [{ sheet: 0, quantity, measurements }] : [],
  measurements, uncounted: 0, overlapHeld: 0, overlapHeldQuantity: 0, overlapExcluded: 0, overlapExcludedQuantity: 0, countedMeasurements: measurements, purchase: null,
});
const unassigned = (quantity: number): TakeoffMeasurement => ({ entityType: "run", entityId: "run-x", label: "Run 9", kind: "length", unit: "m", quantity, sheet: 0, itemId: null, reason: null } as unknown as TakeoffMeasurement);
const totalsOf = (list: ItemTotal[], loose: TakeoffMeasurement[] = []): TakeoffTotals => ({ items: list, unassigned: loose, uncounted: [], overlapPairs: [], overlapIssues: [] });
const tree = classificationTree(NODES);
const bind = (nodeKey: string) => classificationFor(tree, HIERARCHY, nodeKey, NOW);

test("T-15: the hierarchy is read from the project's Quantity classification worksheet and nothing else", () => {
  assert.equal(readClassificationHierarchy(null, "job-t15").state, "none");
  assert.equal(readClassificationHierarchy(library(FORM, "other-job"), "job-t15").state, "error");
  assert.equal(readClassificationHierarchy(JSON.stringify({ format: "xray.industry-drafts/1", projectId: "job-t15", revision: 1, drafts: {} }), "job-t15").state, "none");
  assert.equal(readClassificationHierarchy(library({ ...FORM, nodes: [] }), "job-t15").state, "none");
  assert.equal(readClassificationHierarchy(library({ ...FORM, nodes: [{ key: "x" }] }), "job-t15").state, "error", "a worksheet that does not parse is not used");
  assert.equal(readClassificationHierarchy("{not json", "job-t15").state, "error");
  const read = readClassificationHierarchy(library(FORM), "job-t15");
  assert.equal(read.state, "ready");
  assert.deepEqual(read.state === "ready" && read.hierarchy.nodes.map(node => node.code), ["A", "B", "B.2", "B.1", "B.2.1"]);
});

test("T-15: the tree gives each node its depth and full path, orders it for reading, and keeps broken nodes out of reach", () => {
  assert.equal(tree.get("k-b21")!.path, "B Superstructure > B.2 External walls > B.2.1 Fence panels");
  assert.deepEqual([tree.get("k-b21")!.depth, tree.get("k-b21")!.ancestors], [2, ["k-b2", "k-b"]]);
  assert.deepEqual(orderedTree(tree).map(node => node.code), ["A", "B", "B.1", "B.2", "B.2.1"]);
  const broken = classificationTree([...NODES, { key: "k-x", code: "X", label: "Orphan", parentKey: "k-gone" },
    { key: "k-l1", code: "L1", label: "Loop one", parentKey: "k-l2" }, { key: "k-l2", code: "L2", label: "Loop two", parentKey: "k-l1" },
    { key: "k-blank", code: "", label: "No code", parentKey: "" }]);
  assert.match(broken.get("k-x")!.problem!, /parent no longer exists/);
  assert.match(broken.get("k-l1")!.problem!, /loop/);
  assert.match(broken.get("k-blank")!.problem!, /no code or label/);
  assert.throws(() => classificationFor(broken, HIERARCHY, "k-x", NOW), /cannot be used: This classification's parent no longer exists/);
  assert.throws(() => classificationFor(tree, HIERARCHY, "k-gone", NOW), /no longer exists in the worksheet/);
  assert.deepEqual(bind("k-b21"), { nodeKey: "k-b21", hierarchyId: "Synthetic elements", pathAtBinding: "B Superstructure > B.2 External walls > B.2.1 Fence panels", boundAt: NOW });
});

test("T-15: an item stores its classification on the job, and clearing it removes it", () => {
  const items = [item("i1", "Boundary fence", "length")];
  const classified = updateTakeoffItem(items, [], "i1", { classification: bind("k-b21") });
  assert.equal(takeoffItemSchema.parse(classified[0]).classification?.nodeKey, "k-b21");
  const cleared = updateTakeoffItem(classified, [], "i1", { classification: null });
  assert.equal("classification" in cleared[0], false);
  const renamed = updateTakeoffItem(classified, [], "i1", { name: "Front fence" });
  assert.equal(renamed[0].classification?.nodeKey, "k-b21", "an unrelated edit keeps the classification");
  assert.equal(takeoffItemSchema.safeParse({ ...classified[0], classification: { nodeKey: "", hierarchyId: "", pathAtBinding: "", boundAt: NOW } }).success, false);
  assert.equal(takeoffItemSchema.safeParse({ ...classified[0], classification: { ...classified[0].classification, extra: 1 } }).success, false);
});

test("T-15: quantities roll up through the hierarchy, and the residue lists what is not classified", () => {
  const fence = item("i1", "Boundary fence", "length", bind("k-b21"));
  const frame = item("i2", "Posts", "count", bind("k-b1"));
  const slab = item("i3", "Slab", "area");
  const spare = item("i4", "Not measured yet", "length");
  let report = classificationReport(totalsOf([total(fence, 12.5), total(frame, 7), total(slab, 30), total(spare, 0, 0)], [unassigned(4)]), tree);
  const node = (code: string) => report.nodes.find(entry => entry.code === code)!;
  assert.deepEqual(node("B.2.1").direct, [{ unit: "m", quantity: 12.5 }]);
  assert.deepEqual(node("B.2").rollup, [{ unit: "m", quantity: 12.5 }]);
  assert.deepEqual(node("B").rollup, [{ unit: "m", quantity: 12.5 }, { unit: "ea", quantity: 7 }]);
  assert.deepEqual(node("A").rollup, []);
  assert.deepEqual(report.residue.items.map(entry => [entry.name, entry.quantity]), [["Slab", 30]], "an item with no measurements is not residue");
  assert.deepEqual([report.residue.unassignedMeasurements, report.residue.unassignedQuantities], [1, [{ unit: "m", quantity: 4 }]]);
  assert.deepEqual([report.measuredItems, report.classifiedMeasuredItems, report.complete], [3, 2, false]);
  // Classify the slab and assign the loose run: nothing is left over.
  report = classificationReport(totalsOf([total(fence, 16.5, 2), total(frame, 7), total({ ...slab, classification: bind("k-a") }, 30)]), tree);
  assert.deepEqual([report.residue.items.length, report.residue.unassignedMeasurements, report.complete], [0, 0, true]);
  assert.deepEqual(report.nodes.find(entry => entry.code === "A")!.rollup, [{ unit: "m²", quantity: 30 }]);
  // Every item classified but one run belongs to no item: still residue.
  report = classificationReport(totalsOf([total(fence, 16.5, 2), total(frame, 7), total({ ...slab, classification: bind("k-a") }, 30)], [unassigned(4)]), tree);
  assert.deepEqual([report.residue.items.length, report.residue.unassignedMeasurements, report.complete], [0, 1, false]);
  // Nothing measured is never "complete".
  assert.equal(classificationReport(totalsOf([]), tree).complete, false);
});

test("T-15: a node removed from the worksheet leaves its items unclassified, and the report says what they were", () => {
  const fence = item("i1", "Boundary fence", "length", bind("k-b21"));
  const without = classificationTree(NODES.filter(node => node.key !== "k-b21"));
  const state = itemClassificationState(fence, without);
  assert.deepEqual([state.state, state.message], ["missing", "Classified as B Superstructure > B.2 External walls > B.2.1 Fence panels, which is no longer in the worksheet"]);
  const report = classificationReport(totalsOf([total(fence, 12.5)]), without);
  assert.deepEqual([report.residue.items.map(entry => entry.name), report.complete], [["Boundary fence"], false]);
  assert.deepEqual(classificationCells(state), ["", "(unclassified)"]);
  assert.equal(itemClassificationState(fence, null).state, "missing", "no worksheet at all: still not counted as classified");
});

test("T-15: both CSV exports carry the code and full path, mark the residue, and are unchanged without a hierarchy", () => {
  const fence = item("i1", "Boundary fence", "length", bind("k-b21"));
  const slab = item("i3", "Slab", "area");
  const totals = totalsOf([total(fence, 12.5), total(slab, 30)], [unassigned(4)]);
  const cells = (itemId: string | null) => classificationCells(itemId === "i1" ? itemClassificationState(fence, tree) : itemId === "i3" ? itemClassificationState(slab, tree) : null);
  // Every cell is quoted and these fixtures hold no quote or comma, so a row splits on the quoted separators.
  const rows = (csv: string) => csv.replace(/^﻿/, "").trim().split("\r\n").map(line => line.slice(1, -1).split('","'));
  const tail = (row: string[]) => row.slice(-2);
  const summary = rows(takeoffItemsCsv(totals, "Synthetic drawing", cells));
  assert.deepEqual(tail(summary[0]), ["ClassificationCode", "ClassificationPath"]);
  assert.deepEqual(tail(summary.find(row => row[1] === "Boundary fence" && row[4] === "all")!), ["B.2.1", "B Superstructure > B.2 External walls > B.2.1 Fence panels"]);
  assert.deepEqual(tail(summary.find(row => row[1] === "Boundary fence" && row[4] === "1")!), ["B.2.1", "B Superstructure > B.2 External walls > B.2.1 Fence panels"], "sheet rows too");
  assert.deepEqual(tail(summary.find(row => row[1] === "Slab" && row[4] === "all")!), ["", "(unclassified)"]);
  assert.deepEqual(tail(summary.find(row => row[1] === "(unassigned)")!), ["", "(unclassified)"]);
  assert.ok(summary.every(row => row.length === summary[0].length), "every row has the two cells");
  assert.equal(rows(takeoffItemsCsv(totals, "Synthetic drawing"))[0].includes("ClassificationPath"), false, "no hierarchy: the columns stay as they were");
  const assigned = { ...unassigned(12.5), entityId: "run-1", label: "Run 1", itemId: "i1" } as TakeoffMeasurement;
  const evidence = rows(takeoffEvidenceCsv(totals, { measurements: [assigned, unassigned(4)], sourceLinks: new Map(), classification: cells }));
  assert.deepEqual(tail(evidence.find(row => row[0] === "measurement" && row[3] === "Run 1")!), ["B.2.1", "B Superstructure > B.2 External walls > B.2.1 Fence panels"], "a measurement row carries its item's classification");
  assert.deepEqual(tail(evidence.find(row => row[0] === "measurement" && row[3] === "Run 9")!), ["", "(unclassified)"]);
  assert.deepEqual(tail(evidence[0]), ["ClassificationCode", "ClassificationPath"]);
  assert.deepEqual(tail(evidence.find(row => row[0] === "item-total" && row[2] === "Boundary fence")!), ["B.2.1", "B Superstructure > B.2 External walls > B.2.1 Fence panels"]);
  assert.deepEqual(tail(evidence.find(row => row[0] === "unassigned-total")!), ["", "(unclassified)"]);
  assert.ok(evidence.every(row => row.length === evidence[0].length));
  assert.equal(rows(takeoffEvidenceCsv(totals, { measurements: [], sourceLinks: new Map() }))[0].includes("ClassificationPath"), false);
});

// T-15 (2026-10-30): the worksheet must not remove a classification that takeoff items use. The takeoff side says, for each node,
// which items are classified under it; the worksheet's host passes that in.
test("T-15: the takeoff items classified under each node, by name, in the takeoff's order", () => {
  const bound = (key: string) => classificationFor(classificationTree(NODES), HIERARCHY, key, NOW);
  const use = classificationUse([
    item("i1", "Boundary fence", "length", bound("k-b21")),
    item("i2", "Slab", "area"),
    item("i3", "Gate posts", "count", bound("k-b21")),
    item("i4", "Footings", "count", bound("k-a")),
    item("i5", "Old item", "length", { nodeKey: "k-gone", hierarchyId: "Synthetic elements", pathAtBinding: "Z Gone", boundAt: NOW }),
  ]);
  assert.deepEqual([...use.entries()], [["k-b21", ["Boundary fence", "Gate posts"]], ["k-a", ["Footings"]], ["k-gone", ["Old item"]]]);
  assert.equal(use.has("k-b"), false, "a parent is not in use because its child is: the worksheet already refuses to remove a node with children");
  assert.deepEqual([...classificationUse([]).entries()], []);
});
