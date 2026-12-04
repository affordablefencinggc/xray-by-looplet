import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIndustryDraftLibrary, updateIndustryDraft } from "../draftStorage.ts";
import { loadContributionFixture } from "../../../../proof/growth/2026-12-04-s03-load-contributions/fixture.ts";
import { structuralFormSchema } from "./structuralForm.ts";
import { bindLoadContributions, createEmptyLoadContributionForm, evaluateLoadContributions, loadContributionFormSchema } from "./loadContributions.ts";

const project = "synthetic-load-project";
type Fixture = ReturnType<typeof loadContributionFixture>;
const evaluate = (f: Fixture) => evaluateLoadContributions(f.value, f.structuralForm, project);
const rebind = (f: Fixture) => { f.value = bindLoadContributions(f.value, f.structuralForm, project); return evaluate(f); };

test("two case inventories match their scheduled amounts, signed factor subtotals and reported combination", () => {
  const result = evaluate(loadContributionFixture());
  assert.equal(result.status, "reconciled");
  if (result.status !== "reconciled") return;
  assert.deepEqual(result.cases.map(row => [row.caseId, row.sumKN, row.scheduledKN, row.factoredKN]), [["DL","3","3","3.6"],["W","-1","-1","-0.8"]]);
  assert.deepEqual([result.appliedTotalKN, result.scheduledTotalKN, result.scheduleReportValue, result.scheduleReportUnit], ["2.8","2.8",2.8,"kN"]);
  const [first] = result.cases;
  assert.deepEqual([first.caseSource, first.caseRevision, first.factorSource, first.factorRevision], ["Synthetic DL schedule","D2","Synthetic DL factors","F3"]);
  assert.deepEqual(first.entries[1].model, { memberId: "M-25", sectionId: "S40", massKg: "100", lengthSource: "Synthetic member schedule",
    lengthRevision: "L5", sectionSource: "Synthetic section table", sectionRevision: "S4", gravitySource: "Synthetic project gravity", gravityRevision: "G2" });
  assert.deepEqual(first.entries.map(row => [row.forceKN, row.source, row.revision]), [["2","Synthetic load inventory","L1"],["1","Synthetic model assignment","M3"]]);
});

test("scheduled kilogram case and a negative member direction are traced independently", () => {
  const f = loadContributionFixture();
  const load = f.structuralForm.loadCases[0];
  Object.assign(load, { magnitude: "", massKg: "100", gravityMPerS2: "10" });
  const mass = f.value.entries[1];
  assert.equal(mass.kind, "Member mass");
  if (mass.kind !== "Member mass") return;
  mass.direction = "Negative";
  const result = rebind(f);
  assert.equal(result.status, "reconciled");
  if (result.status === "reconciled") {
    assert.equal(result.cases[0].entries[1].forceKN, "-1");
    assert.equal(result.cases[0].declared, "100 kg × 10 m/s²");
    assert.equal(result.appliedTotalKN,"0.4");
  }
});

test("exact pound-force conversion reconciles a kip record, including harmless trailing zeros", () => {
  const f = loadContributionFixture();
  f.structuralForm.loadCases = [{ ...f.structuralForm.loadCases[0], unit: "lbf", magnitude: "1.00000" }];
  f.structuralForm.combinationFactors = [f.structuralForm.combinationFactors[0]];
  f.structuralForm.combinationFactors[0].factor.value = "1";
  f.value.entries = [{ kind: "Applied force", itemId: "A", caseId: "DL", value: ".001000", unit: "kip", source: "US force record", revision: "I1" }];
  const result = rebind(f);
  assert.equal(result.status, "reconciled");
  if (result.status === "reconciled") {
    assert.equal(result.appliedTotalKN, "0.0044482216152605");
    assert.deepEqual([result.scheduleReportValue,result.scheduleReportUnit], [1,"lbf"]);
  }
});

test("opposing discrepancies cannot cancel into reconciliation when weighted totals happen to agree", () => {
  const f = loadContributionFixture();
  for (const row of f.structuralForm.combinationFactors) row.factor.value = "1";
  const [first,,last] = f.value.entries;
  if (first.kind !== "Applied force" || last.kind !== "Applied force") throw Error("Fixture must use two applied forces.");
  first.value = "1900"; last.value = "-900";
  const result = rebind(f);
  assert.equal(result.status, "mismatch");
  if (result.status === "mismatch") {
    assert.deepEqual(result.cases.map(c => c.differenceKN), ["-0.1","0.1"]);
    assert.equal(result.appliedTotalKN,result.scheduledTotalKN);
  }
});

test("incomplete or incompatible sources and operands withhold all totals", () => {
  const invalid: Array<(f: Fixture) => void> = [
    f => {f.value.entries.pop();}, f => {f.value.entries[0].source = " ";},
    f => {f.value.entries[0].revision = "";}, f => {f.value.revisions[0].factorRevision = "";},
    f => {f.value.revisions[0].caseRevision = "";}, f => {f.structuralForm.loadCases[0].sourceReference = "";},
    f => {f.structuralForm.combinationFactors[0].factor.sourceReference = "";},
    f => { delete f.structuralForm.sections[0].massKgPerM; },
    f => {f.structuralForm.members[0].length.sourceReference = "";},
    f => {f.structuralForm.loadCases[0].unit = "kPa";}, f => {f.structuralForm.loadCases[0].unit = "N";},
    f => {f.value.entries[0].caseId = "unknown";},
    f => {const e=f.value.entries[1]; if (e.kind === "Member mass") e.gravity = "";},
    f => {const e=f.value.entries[1]; if (e.kind === "Member mass") e.gravityRevision = "";},
    f => {const e=f.value.entries[1]; if (e.kind === "Member mass") e.sectionRevision = "";},
    f => {const e=f.value.entries[1]; if (e.kind === "Member mass") e.lengthRevision = "";},
    f => {const e=f.value.entries[1]; if (e.kind === "Member mass") e.direction = "";},
    f => {const e=f.value.entries[0]; if (e.kind === "Applied force") e.value = "0.0001";},
  ];
  for (const change of invalid) { const f=loadContributionFixture(); change(f); assert.equal(rebind(f).status, "needs-input", String(change)); }
  const f = loadContributionFixture();
  const raw = { ...f.value, entries: [{...f.value.entries[0], unit: "kN m"}] };
  assert.equal(evaluateLoadContributions(raw, f.structuralForm, project).status, "needs-input");
});

test("duplicate inventory IDs, repeated model member, duplicate case/factor or unknown member are withheld", () => {
  const variants: Array<(f: Fixture)=>void> = [
    f => f.value.entries.push({...f.value.entries[0]}),
    f => f.value.entries.push({...f.value.entries[1],itemId:"Another name"}),
    f => f.value.revisions.push({...f.value.revisions[0]}),
    f => f.structuralForm.combinationFactors.push({...f.structuralForm.combinationFactors[0]}),
    f => f.structuralForm.members.push({...f.structuralForm.members[0]}),
    f => f.structuralForm.sections.push({...f.structuralForm.sections[0]}),
    f => f.structuralForm.loadCases.push({...f.structuralForm.loadCases[0]}),
    f => {f.structuralForm.members=[];},
  ];
  for (const change of variants) { const f=loadContributionFixture(); change(f); assert.equal(rebind(f).status,"needs-input",String(change)); }
});

test("project identity and the actual schedule govern a saved binding", () => {
  const f = loadContributionFixture();
  assert.equal(evaluateLoadContributions(f.value,f.structuralForm,"other-project").status,"needs-input");
  f.structuralForm.members[0].length.value="5";
  const old=evaluate(f); assert.equal(old.status,"needs-input"); if (old.status==="needs-input") assert.match(old.error,/schedule has changed/);
  const updated=rebind(f); assert.equal(updated.status,"mismatch");
  if (updated.status==="mismatch") assert.equal(updated.cases[0].differenceKN,"1");
});

test("project draft storage restores traced operands, binding and explicit zero without imputing a blank", () => {
  const f = loadContributionFixture();
  const raw = JSON.stringify(updateIndustryDraft(null,project,"structural",0,{...f.structuralForm,loadContributions:f.value}));
  const {loadContributions, ...schedule} = parseIndustryDraftLibrary(raw,project).drafts.structural!.form;
  assert.deepEqual(loadContributionFormSchema.parse(loadContributions),f.value);
  assert.equal(evaluateLoadContributions(loadContributions,structuralFormSchema.parse(schedule),project).status,"reconciled");
  assert.throws(()=>parseIndustryDraftLibrary(raw,"other-project"),/another project/);
  const entry=f.value.entries[0]; if (entry.kind!=="Applied force") throw Error("Expected applied force fixture");
  entry.value=""; assert.equal(evaluate(f).status,"needs-input");
  entry.value="0"; const zero=evaluate(f); assert.equal(zero.status,"mismatch");
  if (zero.status==="mismatch") assert.equal(zero.cases[0].entries[0].forceKN,"0");
  assert.equal(createEmptyLoadContributionForm().binding,null);
  assert.equal(loadContributionFormSchema.safeParse({...f.value,unrecognized:1}).success,false);
});
