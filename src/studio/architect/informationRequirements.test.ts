// Q-05: a selected information-requirement rule set fails a design that lacks one of its required properties, naming the element, the property
// and the rule; a complete design passes; the selection is kept per project and fails closed.
import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { evaluate, findRuleSet, IR_CONTRACT, IR_STORAGE_PREFIX, readSelection, RULE_SETS, ruleSetLabel, writeSelection } from "./informationRequirements.ts";

const demo = () => demonstration("q05-demo");
const handover = () => findRuleSet("design-handover", 1)!;
const memory = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
};

test("every built-in rule set is a versioned contract with a source, an edition and requirements that name a real property of their category", () => {
  assert.ok(RULE_SETS.length >= 4);
  assert.equal(new Set(RULE_SETS.map((r) => r.id + "@" + r.version)).size, RULE_SETS.length, "rule set identities are unique");
  const ids = RULE_SETS.flatMap((r) => r.requirements.map((q) => q.id));
  assert.equal(new Set(ids).size, ids.length, "requirement ids are unique across rule sets");
  for (const r of RULE_SETS) {
    assert.equal(r.contract, IR_CONTRACT);
    assert.ok(Number.isInteger(r.version) && r.version > 0);
    assert.match(r.source, /X-Ray built-in rule set \(not a published standard\)/);
    assert.match(r.edition, /^\d{4}-\d{2}$/);
    assert.ok(r.requirements.length > 0 && r.purpose.length > 0);
  }
  // A requirement naming a property its category does not have would always "fail": every requirement is satisfiable by a complete design.
  const complete = structuredClone(demo()) as ArchitectProject;
  complete.address = "1 Synthetic Street";
  for (const w of complete.walls) { w.lifecycle = { status: "new", reference: "Design A" }; for (const l of w.layers) Object.assign(l, { rateM2: 100, supplierReference: "Synthetic sheet", rateRevision: "R1", densityKgM3: 1900 }); }
  for (const o of complete.openings) o.lifecycle = { status: "new", reference: "Design A" };
  for (const s of complete.slabs) s.lifecycle = { status: "new", reference: "Design A" };
  for (const r of complete.roofs) r.lifecycle = { status: "new", reference: "Design A" };
  for (const r of RULE_SETS) assert.deepEqual(evaluate(validateProject(complete), r).findings, [], ruleSetLabel(r) + " passes a complete design");
});

test("a design missing one required property fails the selected rule set with that exact finding", () => {
  const result = evaluate(demo(), handover());
  assert.equal(result.passed, false);
  assert.deepEqual(result.findings, [{
    ruleSet: "design-handover@1", requirement: "IR-DH-01", category: "project", elementId: "q05-demo", element: "Project", property: "project address",
    message: "Project: project address is missing (IR-DH-01, Design handover v1).",
  }]);
});

test("the same design with the property filled passes, and says how much it checked", () => {
  const p = structuredClone(demo()) as ArchitectProject;
  p.address = "1 Synthetic Street";
  const result = evaluate(validateProject(p), handover());
  assert.equal(result.passed, true);
  assert.deepEqual(result.findings, []);
  assert.equal(result.checkedElements, 2, "the project and its one slab");
  assert.equal(result.checkedProperties, 3);
  const blank = structuredClone(p); blank.address = "   ";
  assert.equal(evaluate(validateProject(blank), handover()).findings.length, 1, "a blank address is a missing address");
});

test("each finding names its element: the cost estimate lists every solid wall layer without a rate, and not the cavity", () => {
  const result = evaluate(demo(), findRuleSet("cost-estimate", 1)!);
  const rate = result.findings.filter((f) => f.requirement === "IR-CE-01").map((f) => f.element);
  assert.deepEqual(rate, ["Wall 1, layer Brickwork", "Wall 2, layer Brickwork", "Wall 3, layer Brickwork", "Wall 4, layer Brickwork", "Wall 5, layer Internal lining"]);
  assert.ok(!result.findings.some((f) => f.element.includes("Cavity")), "a void layer carries no rate");
  assert.equal(result.findings.length, 15, "five solid layers, three properties each; the slab has its material");
  const alteration = evaluate(demo(), findRuleSet("alteration-record", 1)!);
  assert.equal(alteration.findings.length, 5 + 3 + 1 + 1, "every wall, opening, slab and roof lacks its status");
  assert.ok(alteration.findings.some((f) => f.message === "Door D01: existing/new status is missing (IR-AR-02, Alteration record v1)."));
});

test("the selected rule set is kept per project and anything unreadable reads as no selection", () => {
  const storage = memory();
  assert.equal(readSelection(storage, "p1"), null);
  assert.equal(writeSelection(storage, "p1", handover()), true);
  assert.equal(readSelection(storage, "p1")?.id, "design-handover");
  assert.equal(readSelection(storage, "p2"), null, "another project has its own selection");
  for (const hostile of ["{", "null", "[]", '"design-handover"', JSON.stringify({ contract: IR_CONTRACT, projectId: "other", ruleSet: "design-handover", version: 1 }),
    JSON.stringify({ contract: IR_CONTRACT, projectId: "p1", ruleSet: "design-handover", version: 99 }), JSON.stringify({ contract: "x", projectId: "p1", ruleSet: "design-handover", version: 1 })]) {
    storage.data.set(IR_STORAGE_PREFIX + "p1", hostile);
    assert.equal(readSelection(storage, "p1"), null, "fails closed: " + hostile);
  }
  assert.equal(writeSelection(storage, "p1", null), true);
  assert.equal(storage.data.has(IR_STORAGE_PREFIX + "p1"), false);
  storage.data.set(IR_STORAGE_PREFIX + "p1", "kept");
  const full = { ...memory(), setItem: () => { throw new DOMException("full", "QuotaExceededError"); }, removeItem: () => { throw new DOMException("full", "QuotaExceededError"); } };
  assert.equal(writeSelection(full, "p1", handover()), false, "a refused write is reported, not thrown");
  assert.equal(readSelection({ getItem: () => { throw Error("blocked"); } }, "p1"), null, "a store that cannot be read is no selection");
});

test("Checks > Review issues shows the rule set choice and its findings beside the design model check", async () => {
  const { readFileSync } = await import("node:fs");
  const panel = readFileSync(new URL("../ModelCheckPanel.tsx", import.meta.url), "utf8");
  const view = readFileSync(new URL("../InformationRequirementsPanel.tsx", import.meta.url), "utf8");
  // #257: the panel also reports its findings to the unified checks overview.
  assert.match(panel, /<InformationRequirementsPanel projectId=\{projectId\} design=\{state\.design\} onFindingsCount=\{setInformationFindings\} \/>/);
  assert.match(view, /aria-label="Information requirement rule set"/);
  assert.match(view, /writeSelection\(localStorage, projectId, next\)/);
  assert.match(view, /readSelection\(localStorage, projectId\)/);
});
