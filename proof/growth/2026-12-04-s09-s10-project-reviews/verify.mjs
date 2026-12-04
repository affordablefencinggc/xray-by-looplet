import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const fromRepo = (path) => pathToFileURL(resolve(root, path)).href;
const structural = "src/studio/industries/structural/";
const fixtureRoot = "proof/growth/2026-12-04-s10-foundation-interaction/";
const originalProduct = "2309e810a4c864991751f39ed9aaf08de7260e0d";
const finalProduct = "c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74";
const modules = new Set();
const tracking = registerHooks({ load(url, context, nextLoad) {
  if (url.startsWith("file:")) {
    const path = relative(root, fileURLToPath(url)).split(sep).join("/");
    if (path.startsWith("src/")) modules.add(path);
  }
  return nextLoad(url, context);
} });
const json = path => JSON.parse(readFileSync(resolve(root, path), "utf8"));
const { updateIndustryDraft, parseIndustryDraftLibrary } = await import(fromRepo("src/studio/industries/draftStorage.ts"));
const { structuralFormSchema, calculateStructuralForm } = await import(fromRepo(structural + "structuralForm.ts"));
const { recordStructuralReview, structuralFingerprint, buildStructuralCalculationRecord } = await import(fromRepo(structural + "structuralReport.ts"));
const { createEmptyConnectionDemandForm } = await import(fromRepo(structural + "connectionDemandForm.ts"));
const { bindConnectionDemand, evaluateConnectionDemand } = await import(fromRepo(structural + "connectionDemand.ts"));
const { bindFoundationInteraction, checkProjectFoundationInteraction } = await import(fromRepo(structural + "foundationProjectBinding.ts"));
const { createEmptyConcreteMemberDraft } = await import(fromRepo(structural + "concreteMemberCheck.ts"));
tracking.deregister();
for (const source of ["src/studio/industries/draftStorage.ts", structural + "connectionDemand.ts", structural + "foundationProjectBinding.ts"]) assert.ok(modules.has(source), source);
const inputs = [...modules, "package-lock.json", fixtureRoot + "fixtures.json", fixtureRoot + "project-schedule.json"].sort();
execFileSync("git", ["ls-files", "--error-unmatch", "--", ...inputs], { cwd: root });
for (const commit of [originalProduct, finalProduct]) execFileSync("git", ["diff", "--quiet", commit, "--", ...inputs], { cwd: root });
const projectId = "SYN-CROSS-A", otherProject = "SYN-CROSS-B";
const fixture = json(fixtureRoot + "fixtures.json").spread;
const connection = { ...createEmptyConnectionDemandForm(), detailKind: "base-plate", detailId: "SYN-BP1",
  memberId: fixture.memberId, caseId: fixture.loadCase, directionBasis: "Synthetic positive compression, axial axis",
  forces: [{ component: "Axial compression", value: "400", unit: "kN", sourceReference: "SYN reaction register / C1", sourceRevision: "B" }] };
const reviewed = recordStructuralReview(structuralFormSchema.parse(json(fixtureRoot + "project-schedule.json")), "Synthetic cross-checker", "2026-12-04");
const ctx = (sheet, project = projectId) => ({ projectId: project, structuralForm: sheet });
const pin = reviewed.review.fingerprint;
function linked(result) {
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.value;
}
function reviewStatus(form) {
  return buildStructuralCalculationRecord(form, calculateStructuralForm(form)).review.status;
}
function pair(form, project = projectId) {
  const context = ctx(form, project);
  return [evaluateConnectionDemand(form.connectionDemand, context), checkProjectFoundationInteraction(form.foundationInteraction, context)];
}
function checkResults(form) {
  const [demand, foundation] = pair(form);
  assert.ok(demand.ok, demand.error);
  assert.ok(foundation.ok, foundation.error);
  assert.deepEqual([demand.review.fingerprint, foundation.link.fingerprint], [pin, pin]);
  assert.deepEqual([demand.member.memberId, demand.loadCase.caseId, demand.forces[0].value, demand.forces[0].unit], ["SYN-C1", "SYN-SERVICE", "400", "kN"]);
  assert.deepEqual([foundation.record.memberId, foundation.record.loadCase, foundation.record.support.actual, foundation.record.support.unit, foundation.record.settlement.actual],
    ["SYN-C1", "SYN-SERVICE", "100", "kPa", "10"]);
}
function refused(result, message) {
  assert.ok(!result.ok);
  assert.match(result.error, message);
  for (const field of ["record", "forces", "member", "loadCase"]) assert.ok(!(field in result), field);
}
function save(form, previous = null) {
  const before = previous && parseIndustryDraftLibrary(previous, projectId);
  const next = updateIndustryDraft(previous, projectId, "structural", before?.drafts.structural?.revision ?? 0, structuralFormSchema.parse(form), before?.generation ?? null);
  return JSON.stringify(next);
}
function open(raw) {
  return structuralFormSchema.parse(parseIndustryDraftLibrary(raw, projectId).drafts.structural.form);
}
const con = linked(bindConnectionDemand(connection, ctx(reviewed)));
const first = { ...reviewed, connectionDemand: con };
assert.equal(structuralFingerprint(first), pin);
const fnd = linked(bindFoundationInteraction(fixture, ctx(first)));
const complete = { ...first, foundationInteraction: fnd };
const original = save(complete);
const opened = open(original);
assert.deepEqual(opened.connectionDemand, con);
assert.deepEqual(opened.foundationInteraction, fnd);
assert.equal(reviewStatus(opened), "reviewed");
checkResults(opened);
console.log("01 Both records survived production structural schema, industry-slot serialization and reparse with the same schedule review.");
const third = { ...opened, concreteMember: { ...createEmptyConcreteMemberDraft(), memberId: "SYN unrelated concrete draft" } };
const thirdRaw = save(third, original), thirdOpened = open(thirdRaw);
assert.equal(parseIndustryDraftLibrary(thirdRaw, projectId).drafts.structural.revision, 2);
assert.equal(structuralFingerprint(thirdOpened), pin);
assert.equal(reviewStatus(thirdOpened), "reviewed");
checkResults(thirdOpened);
console.log("02 Editing the concrete draft kept both linked results and the schedule review current.");
const ownDemand = open(save({ ...opened, connectionDemand: { ...opened.connectionDemand, directionBasis: "Edited structural direction" } }, original));
assert.equal(structuralFingerprint(ownDemand), pin);
assert.equal(reviewStatus(ownDemand), "reviewed");
const [changedDemand, unaffectedFoundation] = pair(ownDemand);
refused(changedDemand, /changed since binding|bind again/i);
assert.ok(unaffectedFoundation.ok);
const ownFoundation = open(save({ ...opened, foundationInteraction: { ...opened.foundationInteraction, groundCondition: "Other supplied condition" } }, original));
assert.equal(structuralFingerprint(ownFoundation), pin);
assert.equal(reviewStatus(ownFoundation), "reviewed");
const [unaffectedDemand, changedFoundation] = pair(ownFoundation);
assert.ok(unaffectedDemand.ok);
refused(changedFoundation, /inputs have changed|check.*again/i);
console.log("03 An edited specialist record withheld only its own result while the other remained linked to the current review.");
for (const [key, replacement] of [["magnitude", "401"], ["sourceReference", "SYN replacement citation / revision D"]]) {
  const form = open(original);
  form.loadCases[0][key] = replacement;
  const read = open(save(form, original));
  assert.notEqual(structuralFingerprint(read), pin);
  assert.equal(reviewStatus(read), "review-out-of-date");
  const [demand, foundation] = pair(read);
  refused(demand, /out of date/i);
  refused(foundation, /out of date/i);
  const rechecked = recordStructuralReview(read, "Second synthetic review", "2026-12-05");
  const [demandAfterReview, foundationAfterReview] = pair(rechecked);
  refused(demandAfterReview, /different worksheet review|bind again/i);
  refused(foundationAfterReview, key === "magnitude" ? /must equal/ : /source must match/);
  console.log("04-" + key + " A real schedule edit invalidated both stored results; a new schedule review still required new matching links.");
}
assert.throws(() => parseIndustryDraftLibrary(original, otherProject), /another project/i);
for (const result of pair(open(original), otherProject)) refused(result, /different project|another project/i);
console.log("05 Wrong-project envelope and runtime contexts both refused the stored results.");
const restored = open(original);
assert.equal(structuralFingerprint(restored), pin);
assert.equal(reviewStatus(restored), "reviewed");
checkResults(restored);
assert.deepEqual(structuralFormSchema.parse(complete), restored);
console.log("06 Reopening the exact original bytes restored both original figures without rebinding or rewriting the original.");
console.log("Validated schedule fingerprint " + pin + " at checkout " + execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim() + ".");
console.log(modules.size + " imported product modules, both synthetic JSON files and the dependency lock match " + originalProduct + " and " + finalProduct + ".");
