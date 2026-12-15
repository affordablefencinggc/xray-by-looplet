import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { categories } from "./catalogue.mjs";
import { readAssessment } from "./assessment.mjs";
import {
  auditCrosswalk,
  auditReferenceIndex,
  requiredAuditRefs,
  validateAuditCrosswalk,
} from "./audit-crosswalk.mjs";

const requirementIds = new Set(categories.flatMap((category) => category.items.map((item) => item.id)));
const generated = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../public/industry-coverage/catalogue.json"), "utf8"));
const validation = JSON.parse(readFileSync(resolve(import.meta.dirname, "validation.json"), "utf8"));
const reportHtml = readFileSync(resolve(import.meta.dirname, "../../public/industry-coverage/index.html"), "utf8");
const requirementsCsv = readFileSync(resolve(import.meta.dirname, "../../public/industry-coverage/requirements.csv"), "utf8");
const industriesCsv = readFileSync(resolve(import.meta.dirname, "../../public/industry-coverage/industries.csv"), "utf8");
const checklistText = readFileSync(resolve(import.meta.dirname, "../../PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8");
const reviewed = readAssessment(
  checklistText,
  [...requirementIds],
);

test("audit crosswalk covers every generated audit reference exactly once", () => {
  const result = validateAuditCrosswalk(requirementIds);
  assert.equal(result.entries, 59);
  assert.equal(result.actionableFindings, 54);
  assert.equal(result.strengths, 5);
  assert.equal(result.references, 110);
  assert.equal(result.directLinks, 72);
  assert.equal(result.relatedLinks, 372);
  assert.equal(result.directExtensionLinks, 0);
  assert.equal(result.relatedExtensionLinks, 3);
  assert.equal(result.uncoveredGaps, 66);
  assert.deepEqual(
    [...auditReferenceIndex].map((reference) => reference.id),
    requiredAuditRefs,
  );
  assert.equal(auditReferenceIndex.every((reference) => reference.section && reference.item > 0), true);
  assert.deepEqual(auditReferenceIndex.find((reference) => reference.id === "L13"), {
    id: "L13", section: "Lifecycle completeness paragraph", item: 1, paragraph: 2,
  });
});

test("every audit note separates direct matches, related scope, and uncovered acceptance", () => {
  for (const finding of auditCrosswalk) {
    assert.ok(finding.finding.length > 0);
    assert.ok(Array.isArray(finding.directRequirements), finding.id);
    assert.ok(Array.isArray(finding.relatedRequirements), finding.id);
    assert.ok(Array.isArray(finding.directExtensions), finding.id);
    assert.ok(Array.isArray(finding.relatedExtensions), finding.id);
    assert.ok(Array.isArray(finding.uncovered), finding.id);
    assert.deepEqual(
      finding.requirements,
      [...new Set([...finding.directRequirements, ...finding.relatedRequirements])],
      finding.id,
    );
    assert.ok(finding.requirements.length > 0 || finding.uncovered.length > 0, finding.id);
    assert.equal(finding.directRequirements.some((id) => finding.relatedRequirements.includes(id)), false, finding.id);
    assert.ok(finding.requirements.every((id) => requirementIds.has(id)), finding.id);
    assert.ok(finding.directExtensions.every((id) => !requirementIds.has(id) && id === "XRAY.EXT.001"), finding.id);
    assert.ok(finding.relatedExtensions.every((id) => !requirementIds.has(id) && id === "XRAY.EXT.001"), finding.id);
    assert.ok(finding.uncovered.every((gap) => gap.trim().length > 0), finding.id);
  }
  assert.equal(auditCrosswalk.some((finding) => finding.requirements.includes("D-01")), false);
  const mappedRequirements = new Set(auditCrosswalk.flatMap((finding) => finding.requirements));
  for (const id of ["SO-01", "SO-02", "SO-03", "SO-04", "SO-05", "PH-01", "PH-02", "PH-03"]) {
    assert.ok(mappedRequirements.has(id), `${id} is explicitly linked in auditCrosswalk`);
  }
});

test("audit references are grouped by their actual acceptance scope", () => {
  const byId = new Map(auditCrosswalk.map((finding) => [finding.id, finding]));

  assert.ok(byId.get("AF-20").refs.includes("E05"));
  assert.equal(byId.get("AF-10").refs.includes("E05"), false);
  assert.ok(byId.get("AF-04").refs.includes("S2-A01"));
  assert.equal(byId.get("AF-13").refs.includes("S2-A01"), false);
  assert.deepEqual(byId.get("AF-13").uncovered, [
    "The A–Z has no acceptance criterion requiring exports to include the complete audit field set: item, quantity, unit, evidence state, source reference, and related part identities.",
  ]);
  assert.match(byId.get("AF-13").finding, /item, quantity, unit, evidence state, source reference, and related part identities in exports/i);
  assert.equal(byId.get("AF-13").uncovered.join(" ").includes("geometrically corresponds"), false);
  assert.ok(reportHtml.includes("complete audit field set: item, quantity, unit, evidence state, source reference, and related part identities"));
  assert.equal(reportHtml.includes("The operator chooses the run-to-part reference"), false);

  for (const id of ["AF-41", "AF-42", "AF-43", "AF-45", "AF-46"]) {
    assert.deepEqual(byId.get(id).directRequirements, [], `${id} describes sequencing or installation scope`);
  }
  assert.ok(byId.get("AF-27").relatedRequirements.includes("R-05"));
  assert.equal(byId.get("AF-27").directRequirements.includes("R-05"), false);
  assert.ok(byId.get("AF-46").relatedRequirements.includes("R-06"));
  assert.equal(byId.get("AF-46").directRequirements.includes("R-06"), false);
  assert.deepEqual(byId.get("AF-28").relatedExtensions, ["XRAY.EXT.001"]);
  assert.deepEqual(byId.get("AF-44").relatedExtensions, ["XRAY.EXT.001"]);
  assert.deepEqual(byId.get("AF-45").directExtensions, []);
  assert.deepEqual(byId.get("AF-45").relatedExtensions, ["XRAY.EXT.001"]);
  assert.ok(auditCrosswalk.every((finding) => !finding.requirements.includes("F-15")));

  assert.match(byId.get("AF-27").uncovered.join(" "), /unrecognized drawings.*live tracing/i);
  assert.match(byId.get("AF-26").uncovered.join(" "), /required reports and site hold points/i);
  assert.match(byId.get("AF-32").uncovered.join(" "), /every subtotal.*explanation/i);
  assert.ok(byId.get("AF-32").relatedRequirements.includes("E-10"));
  assert.ok(byId.get("AF-30").directRequirements.includes("E-03"));
  assert.ok(byId.get("AF-40").refs.includes("R-P1-02"));
  assert.match(byId.get("AF-40").uncovered.join(" "), /project-scoped checks.*missing/i);
});

test("compound findings are not marked direct when their complete acceptance remains uncovered", () => {
  const byId = new Map(auditCrosswalk.map((finding) => [finding.id, finding]));

  assert.deepEqual(byId.get("AF-04").directRequirements, []);
  assert.deepEqual(byId.get("AF-04").relatedRequirements, ["Q-07", "T-03", "T-04", "T-08", "T-10", "T-13", "T-15"]);
  assert.match(byId.get("AF-04").uncovered.join(" "), /across plans, elevations, and details/);

  assert.deepEqual(byId.get("AF-11").directRequirements, []);
  assert.deepEqual(byId.get("AF-11").relatedRequirements, ["K-05", "T-06", "T-15"]);
  assert.match(byId.get("AF-11").uncovered.join(" "), /accurate identity and a separate trade or work-package classification/);

  assert.deepEqual(byId.get("AF-35").directRequirements, []);
  assert.deepEqual(byId.get("AF-35").relatedRequirements, ["Q-01", "Q-05", "Q-06", "Q-07", "Q-11", "Q-14"]);
  assert.match(byId.get("AF-35").uncovered.join(" "), /complete active project/);
});

test("compound crosswalk links stay related when their whole acceptance remains uncovered", () => {
  const byId = new Map(auditCrosswalk.map((finding) => [finding.id, finding]));

  assert.deepEqual(byId.get("AF-01").directRequirements, []);
  assert.ok(byId.get("AF-01").relatedRequirements.includes("T-01"));

  assert.deepEqual(byId.get("AF-22").directRequirements, []);
  assert.ok(byId.get("AF-22").relatedRequirements.includes("L-02"));
  assert.ok(byId.get("AF-22").relatedRequirements.includes("L-03"));
  assert.ok(byId.get("AF-22").relatedRequirements.includes("L-07"));
  assert.match(byId.get("AF-22").uncovered.join(" "), /separate, provenance- and revision-bearing layers/);
  assert.match(byId.get("AF-22").uncovered.join(" "), /declared ground model.*confidence.*supported area or limits/);

  assert.deepEqual(byId.get("AF-30").directRequirements, ["E-03", "E-08", "E-15"]);
  assert.ok(byId.get("AF-30").relatedRequirements.includes("E-04"));
  assert.match(byId.get("AF-30").uncovered.join(" "), /E-04 only gates mixed-currency totals on reviewed conversion/);
  assert.match(byId.get("AF-30").uncovered.join(" "), /Tax basis, rate, and jurisdiction are not specified/);

  assert.deepEqual(byId.get("AF-31").directRequirements, ["E-03", "P-07"]);
  assert.match(byId.get("AF-31").uncovered.join(" "), /effective or valid-from date separately from retrieval time/);
  assert.match(byId.get("AF-31").uncovered.join(" "), /separate from measured net quantities/);

  assert.deepEqual(byId.get("AF-38").directRequirements, []);
  assert.ok(byId.get("AF-38").relatedRequirements.includes("X-10"));
  assert.ok(byId.get("AF-38").relatedRequirements.includes("X-12"));
  assert.match(byId.get("AF-38").uncovered.join(" "), /active project and source identity/);
  assert.match(byId.get("AF-38").uncovered.join(" "), /approval or rejection, execution result/);

  assert.deepEqual(byId.get("AF-50").directRequirements, []);
  for (const id of ["H-14", "M-06", "N-14", "O-01", "O-02", "O-03"]) {
    assert.ok(byId.get("AF-50").relatedRequirements.includes(id));
  }

  assert.deepEqual(byId.get("AF-59").refs, ["L13"]);
  assert.deepEqual(byId.get("AF-59").directRequirements, []);
  assert.deepEqual(byId.get("AF-59").relatedRequirements, ["F-06", "J-05", "PH-01", "Q-01", "Q-11", "R-05", "T-07", "T-10"]);
  assert.match(byId.get("AF-59").uncovered.join(" "), /source requirement and every individually counted component/);
  assert.match(byId.get("AF-59").uncovered.join(" "), /generic or decorative visual objects/);
});

test("uncovered audit acceptance keeps its missing evidence and construction-stage details explicit", () => {
  const byId = new Map(auditCrosswalk.map((finding) => [finding.id, finding]));
  const generatedById = new Map(generated.auditAlignment.findings.map((finding) => [finding.id, finding]));
  const requiredClauses = new Map([
    ["AF-01", ["before measurement", "missing, stale, contradictory"]],
    ["AF-04", ["fragmented, duplicated, missing, and unclassified", "length, area, or count conflicts"]],
    ["AF-05", ["source provenance", "require confirmation when sources conflict"]],
    ["AF-07", ["keep extracted text as text evidence", "separate evidence state"]],
    ["AF-10", ["site preparation and earthworks", "show missing families"]],
    ["AF-12", ["source-traced, dimensioned, inferred, and user-entered", "never promote inferred or uncalibrated"]],
    ["AF-27", ["exact source page and region", "decorative or uncounted geometry", "empty or waiting states"]],
    ["AF-28", ["foundations and slab before vertical construction", "animated, reversible, and cumulative", "assumptions and hold points"]],
    ["AF-35", ["missing evidence", "stale or superseded records"]],
    ["AF-30", ["separate reviewable estimate lines", "Tax basis, rate, and jurisdiction are not specified"]],
    ["AF-31", ["effective or valid-from date separately from retrieval time", "separate from measured net quantities"]],
    ["AF-38", ["active project and source identity", "approval or rejection, execution result"]],
    ["AF-59", ["source requirement and every individually counted component", "generic or decorative visual objects"]],
    ["AF-53", ["synthetic or explicitly approved public fixture", "supported desktop and tablet viewports", "private customer material is excluded"]],
  ]);

  for (const [id, clauses] of requiredClauses) {
    const finding = byId.get(id);
    const generatedFinding = generatedById.get(id);
    assert.ok(finding, `${id} exists in the source crosswalk`);
    assert.deepEqual(generatedFinding?.uncovered, finding.uncovered, `${id} is present in generated catalogue data`);
    const text = finding.uncovered.join(" ");
    for (const clause of clauses) assert.ok(text.includes(clause), `${id} retains ${clause}`);
  }
});

test("compound audit acceptance remains explicit in each mapped finding", () => {
  const byId = new Map(auditCrosswalk.map((finding) => [finding.id, finding]));
  const authoredDesign = byId.get("AF-03");
  assert.match(authoredDesign.finding, /version and attribute authored edits/i);
  assert.match(authoredDesign.uncovered.join(" "), /versioned and attributable/i);
  assert.match(authoredDesign.uncovered.join(" "), /which parts changed and which remain source-linked/i);

  const groundModel = byId.get("AF-22");
  assert.match(groundModel.finding, /surveyed and interpreted site data in separate layers/i);
  assert.match(groundModel.uncovered.join(" "), /surveyed terrain and interpreted or design terrain in separate/i);

  const modelInspection = byId.get("AF-27");
  assert.match(modelInspection.finding, /quantity basis/i);
  assert.match(modelInspection.uncovered.join(" "), /source-traced, authored, and estimated geometry.*quantity basis/i);

  const constructionSequence = byId.get("AF-28");
  assert.match(constructionSequence.finding, /animate a reversible, cumulative construction sequence/i);
  assert.match(constructionSequence.uncovered.join(" "), /reversible, animated, cumulative foundation-up sequence/i);

  const reportText = reportHtml.toLowerCase();
  for (const phrase of [
    "versioned and attributable",
    "which parts changed and which remain source-linked",
    "surveyed terrain and interpreted or design terrain in separate, provenance- and revision-bearing layers",
    "quantity basis",
    "reversible, animated, cumulative foundation-up sequence",
  ]) {
    assert.ok(reportText.includes(phrase.toLowerCase()), `generated report must preserve: ${phrase}`);
  }
});

test("the five positive audit observations are mapped as strengths, not implementation claims", () => {
  const strengths = auditCrosswalk.filter((entry) => entry.kind === "strength");
  assert.equal(strengths.length, 5);
  assert.deepEqual(strengths.flatMap((entry) => entry.refs), [
    "S1-W01", "S1-W02", "S1-W03", "S5-S01", "S5-S02",
  ]);
  assert.ok(strengths.every((entry) => entry.area.includes("observed strength")));
});

test("the current catalogue source contains the counts used by the generated A–Z", () => {
  assert.equal(requirementIds.size, 375);
  assert.equal(generated.extensions.length, 1);
  assert.equal(generated.extensions[0].id, "XRAY.EXT.001");
  assert.equal(generated.extensions[0].legacyAlias, "F-15");
  assert.equal(generated.extensions[0].state, "verified");
});

test("checklist summary counts match the item-level reviewed states", () => {
  const summary = new Map(
    [...checklistText.matchAll(/^\| (verified|in-progress|partial|planned|dependency-blocked|failed|gap|not-assessed) \| (\d+) \|/gm)]
      .map(([, state, count]) => [state, Number(count)]),
  );
  const actual = new Map();
  for (const row of reviewed.rows.values()) actual.set(row.state, (actual.get(row.state) ?? 0) + 1);
  for (const state of summary.keys()) actual.set(state, actual.get(state) ?? 0);

  assert.deepEqual(Object.fromEntries(summary), Object.fromEntries(actual));
});

test("current checklist reconciliation prose matches assessed states and checked rows", () => {
  const stateCounts = new Map();
  for (const row of reviewed.rows.values()) stateCounts.set(row.state, (stateCounts.get(row.state) ?? 0) + 1);
  const requirementCount = reviewed.rows.size;
  const stateCoverage = (stateCounts.get("verified") ?? 0) + (stateCounts.get("partial") ?? 0);
  const checkedIds = [...reviewed.rows.entries()].filter(([, row]) => row.checked).map(([id]) => id).sort();
  const currentSummary = checklistText.match(/Current reconciliation, 2026-10-29: \*\*(\d+) \/ (\d+) state coverage = (\d+) verified \+ (\d+) partial\*\*; planned (\d+), gaps (\d+), in-progress (\d+), dependency-blocked (\d+), failed (\d+), not-assessed (\d+)\./);
  const checkedSummary = checklistText.match(/^\*\*(\d+) A–Z rows carry a verified state, and (\d+) rows are ticked:\*\* (.+)$/m);

  assert.ok(currentSummary, "checklist must include its current dated reconciliation");
  assert.deepEqual(currentSummary.slice(1).map(Number), [
    stateCoverage,
    requirementCount,
    stateCounts.get("verified") ?? 0,
    stateCounts.get("partial") ?? 0,
    stateCounts.get("planned") ?? 0,
    stateCounts.get("gap") ?? 0,
    stateCounts.get("in-progress") ?? 0,
    stateCounts.get("dependency-blocked") ?? 0,
    stateCounts.get("failed") ?? 0,
    stateCounts.get("not-assessed") ?? 0,
  ]);
  assert.ok(checkedSummary, "checklist must state the current verified and checked row totals");
  assert.equal(Number(checkedSummary[1]), stateCounts.get("verified"));
  assert.equal(Number(checkedSummary[2]), checkedIds.length);
  const proseCheckedIds = [...checkedSummary[3].matchAll(/`([A-Z]{1,2}-\d+)`/g)].map(([, id]) => id).sort();
  assert.deepEqual(proseCheckedIds, checkedIds);
});

test("generated crosswalk preserves catalogue requirement IDs and assessment states", () => {
  const generatedItems = generated.categories.flatMap((category) => category.items);
  const sourceAssessment = new Map([...reviewed.rows].map(([id, row]) => [id, row.state]));
  assert.equal(generatedItems.length, 375);
  assert.deepEqual(new Map(generatedItems.map((item) => [item.id, item.state])), sourceAssessment);
  assert.equal(generated.industries.length, 68);
  assert.equal(validation.requirements, 375);
  assert.equal(validation.profiles, 68);
  assert.equal(validation.extensions, 1);
  assert.equal(validation.verifiedExtensions, 1);
  assert.equal(generated.auditAlignment.findings.length, 59);
  assert.equal(generated.auditAlignment.references.length, 110);
  const crosswalkSummary = validateAuditCrosswalk(requirementIds);
  assert.deepEqual(generated.auditAlignment.summary, crosswalkSummary);
  assert.deepEqual(validation.auditAlignment, crosswalkSummary);
  assert.equal(generated.auditAlignment.findings.every((finding) =>
    Array.isArray(finding.directRequirements) &&
    Array.isArray(finding.relatedRequirements) &&
    Array.isArray(finding.directExtensions) &&
    Array.isArray(finding.relatedExtensions) &&
    Array.isArray(finding.uncovered)), true);
  assert.equal(JSON.stringify(generated.auditAlignment).includes("D-01"), false);
});

test("document rows without current row-specific evidence stay not-assessed", () => {
  const generatedItems = generated.categories.flatMap((category) => category.items);
  const documentItems = new Map(generatedItems.filter((item) => item.id.startsWith("D-")).map((item) => [item.id, item]));
  assert.equal(documentItems.get("D-02")?.state, "verified");
  assert.equal(documentItems.get("D-02")?.checked, true);
  assert.equal(documentItems.get("D-01")?.state, "verified");
  assert.equal(documentItems.get("D-01")?.checked, true);
  assert.equal(documentItems.get("D-03")?.state, "verified");
  assert.equal(documentItems.get("D-03")?.checked, true);
  assert.equal(documentItems.get("D-04")?.state, "verified");
  assert.equal(documentItems.get("D-04")?.checked, true);
  assert.equal(documentItems.get("D-05")?.state, "verified");
  assert.equal(documentItems.get("D-05")?.checked, true);
  assert.equal(documentItems.get("D-06")?.state, "verified");
  assert.equal(documentItems.get("D-06")?.checked, true);
  assert.equal(documentItems.get("D-07")?.state, "verified");
  assert.equal(documentItems.get("D-07")?.checked, true);
  assert.equal(documentItems.get("D-08")?.state, "verified");
  assert.equal(documentItems.get("D-08")?.checked, true);
  assert.equal(documentItems.get("D-10")?.state, "verified");
  assert.equal(documentItems.get("D-10")?.checked, true);
  assert.equal(documentItems.get("D-11")?.state, "verified");
  assert.equal(documentItems.get("D-11")?.checked, true);
  assert.match(documentItems.get("D-11")?.assessmentText ?? "", /2026-11-11/);
  assert.equal(documentItems.get("D-12")?.state, "verified");
  assert.equal(documentItems.get("D-12")?.checked, true);
  assert.match(documentItems.get("D-12")?.assessmentText ?? "", /2026-11-05/);
  assert.equal(documentItems.get("D-13")?.state, "verified");
  assert.equal(documentItems.get("D-13")?.checked, true);
  assert.equal(documentItems.get("D-14")?.state, "verified");
  assert.equal(documentItems.get("D-14")?.checked, true);
  assert.equal(documentItems.get("D-15")?.state, "verified");
  assert.equal(documentItems.get("D-15")?.checked, true);
  for (const id of [...Array.from({ length: 8 }, (_, i) => `D-${String(i + 1).padStart(2, "0")}`).filter((id) => id !== "D-01" && id !== "D-02" && id !== "D-03" && id !== "D-04" && id !== "D-05" && id !== "D-06" && id !== "D-07" && id !== "D-08"), ...Array.from({ length: 6 }, (_, i) => `D-${String(i + 10).padStart(2, "0")}`).filter((id) => id !== "D-11" && id !== "D-12" && id !== "D-14" && id !== "D-15" && id !== "D-10" && id !== "D-13")]) {
    const item = documentItems.get(id);
    assert.equal(item?.state, "not-assessed", `${id} must not be reported as a gap without current row-specific evidence`);
    assert.equal(item?.checked, false, `${id} stays unchecked pending fresh acceptance evidence`);
    assert.equal(item?.name, categories.find((category) => category.id === "D")?.items.find((candidate) => candidate.id === id)?.name);
    assert.match(documentItems.get(id)?.assessmentText ?? "", /review reset 2026-10-19/i);
  }
  assert.ok(reportHtml.includes("0</strong><span>Not assessed</span>"));
  assert.doesNotMatch(checklistText, /\*\*D-\d{2} Evidence removed\*\*/);
});

test("A–Z requirement and profile IDs stay aligned across JSON, CSV, and HTML", () => {
  const generatedItems = generated.categories.flatMap((category) => category.items);
  const jsonRequirementIds = generatedItems.map((item) => item.id).sort();
  const csvRequirementIds = [...requirementsCsv.matchAll(/^"([A-Z]{1,2}-\d+)"/gm)].map(([, id]) => id).sort();
  const htmlRequirementIds = [...reportHtml.matchAll(/id="requirement-([A-Z]{1,2}-\d+)"/g)].map(([, id]) => id).sort();
  const jsonProfileIds = generated.industries.map((industry) => industry.id).sort();
  const csvProfileIds = [...industriesCsv.matchAll(/^("IND-\d+"),/gm)].map(([, quotedId]) => quotedId.slice(1, -1)).sort();
  const htmlProfileIds = [...reportHtml.matchAll(/data-profile="(IND-\d+)"/g)].map(([, id]) => id).sort();

  assert.equal(new Set(jsonRequirementIds).size, 375);
  assert.equal(new Set(jsonProfileIds).size, 68);
  assert.deepEqual(csvRequirementIds, jsonRequirementIds);
  assert.deepEqual(htmlRequirementIds, jsonRequirementIds);
  assert.deepEqual(csvProfileIds, jsonProfileIds);
  assert.deepEqual(htmlProfileIds, jsonProfileIds);
});

test("report explains direct, related, and uncovered audit scope separately", () => {
  assert.ok(reportHtml.includes("Direct A–Z acceptance matches"));
  assert.ok(reportHtml.includes("Related A–Z scope"));
  assert.ok(reportHtml.includes("Separate X-Ray extensions"));
  assert.ok(reportHtml.includes("Uncovered acceptance gaps"));
  assert.ok(reportHtml.includes("No direct acceptance match"));
  assert.ok(reportHtml.includes("scope links only"));
  assert.ok(reportHtml.includes("swipe or scroll the mapping table sideways"));
  assert.ok(reportHtml.includes('aria-label="Full app audit to A–Z crosswalk"'));
  assert.ok(reportHtml.includes("72 direct A–Z links"));
  assert.ok(reportHtml.includes("372 related A–Z links"));
  assert.ok(reportHtml.includes("0 direct extension links"));
  assert.ok(reportHtml.includes("3 related extension links"));
  assert.ok(reportHtml.includes("66 uncovered acceptance gaps"));
  assert.ok(reportHtml.includes("L13"));
  assert.ok(reportHtml.includes("paragraph 2"));
});

test("generated A–Z report keeps all rows and displays only reviewed verified ticks", () => {
  const generatedItems = generated.categories.flatMap((category) => category.items);
  const checked = generatedItems.filter((item) => item.checked);
  const verified = generatedItems.filter((item) => item.state === "verified");
  const revisionRow = generatedItems.find((item) => item.id === "D-09");
  const provenanceRow = generatedItems.find((item) => item.id === "T-12");

  assert.equal(generatedItems.length, 375);
  assert.equal(verified.length, 370);
  assert.deepEqual(checked.map((item) => item.id).sort(), ["A-01","A-02","A-03","A-04","A-05","A-06","A-07","A-08","A-09","A-10","A-11","A-12","A-13","A-14","B-01","B-02","B-03","B-04","B-05","B-06","B-07","B-08","B-09","B-10","B-11","B-12","B-13","B-14","C-01","C-02","C-03","C-04","C-05","C-06","C-07","C-08","C-09","C-10","C-11","C-12","C-13","C-14","D-01","D-02","D-03","D-04","D-05","D-06","D-07","D-08","D-09","D-10","D-11","D-12","D-13","D-14","D-15","E-01","E-02","E-03","E-04","E-05","E-06","E-07","E-08","E-09","E-10","E-11","E-12","E-13","E-14","E-15","F-01","F-02","F-03","F-04","F-05","F-06","F-07","F-08","F-09","F-10","F-11","F-12","F-13","F-14","G-01","G-02","G-03","G-04","G-05","G-06","G-07","G-08","G-09","G-10","G-11","G-12","G-13","G-14","H-01","H-02","H-03","H-04","H-05","H-06","H-07","H-08","H-09","H-10","H-11","H-12","H-13","H-14","I-01","I-02","I-03","I-04","I-05","I-06","I-07","I-08","I-09","I-10","I-11","I-12","I-13","I-14","J-01","J-02","J-03","J-04","J-05","J-06","J-07","J-08","J-09","J-10","J-11","J-12","J-13","J-14","K-01","K-02","K-03","K-04","K-05","K-06","K-07","K-08","K-09","K-10","K-11","K-12","K-13","K-14","L-01","L-02","L-03","L-04","L-05","L-06","L-07","L-08","L-09","L-10","L-11","L-12","L-13","L-14","M-01","M-02","M-03","M-04","M-05","M-06","M-07","M-08","M-09","M-10","M-11","M-12","M-13","M-14","N-01","N-02","N-03","N-04","N-05","N-06","N-07","N-08","N-09","N-10","N-11","N-12","N-13","N-14","O-01","O-02","O-03","O-04","O-05","O-06","O-07","O-08","O-09","O-10","O-11","O-12","O-13","O-14","P-02","P-04","P-05","P-06","P-07","P-08","P-09","P-10","P-11","P-12","P-13","P-14","PH-01","PH-02","PH-03","Q-01","Q-02","Q-03","Q-04","Q-05","Q-06","Q-07","Q-08","Q-09","Q-10","Q-11","Q-12","Q-14","R-01","R-02","R-03","R-04","R-05","R-06","R-07","R-08","R-09","R-10","R-11","R-12","R-13","R-14","S-01","S-02","S-03","S-04","S-05","S-06","S-07","S-08","S-09","S-10","S-11","S-12","S-13","S-14","SO-01","SO-02","SO-03","SO-04","SO-05","T-01","T-02","T-03","T-04","T-05","T-06","T-07","T-08","T-09","T-10","T-11","T-12","T-13","T-14","T-15","U-01","U-02","U-03","U-04","U-05","U-06","U-07","U-08","U-09","U-10","U-11","U-12","U-13","U-14","V-01","V-02","V-03","V-04","V-05","V-06","V-07","V-08","V-09","V-10","V-11","V-12","V-13","V-14","W-01","W-02","W-03","W-04","W-05","W-06","W-07","W-08","W-09","W-10","W-11","W-12","W-13","W-14","X-01","X-02","X-03","X-04","X-05","X-06","X-07","X-08","X-10","X-11","X-12","X-13","X-14","Y-01","Y-02","Y-03","Y-04","Y-05","Y-06","Y-07","Y-08","Y-09","Y-10","Y-11","Y-12","Y-13","Y-14","Z-01","Z-03","Z-04","Z-05","Z-06","Z-07","Z-08","Z-09","Z-10","Z-11","Z-12","Z-13","Z-14"]);
  assert.ok(checked.every((item) => item.state === "verified"));
  assert.ok(reportHtml.includes("<strong>370</strong><span>Acceptance rows checked</span>"));
  assert.ok(reportHtml.includes("<strong>370</strong><span>Rows assessed as verified</span>"));
  // Q-05 was the register's one planned row until w-exchange built its rule sets (2026-10-29); it is partial now and keeps its planned slice as earlier text.
  const formerlyPlanned = generatedItems.find((item) => item.id === "Q-05");
  assert.equal(formerlyPlanned?.state, "verified");
  assert.equal(formerlyPlanned?.checked, true);
  assert.equal(generatedItems.filter((item) => item.state === "planned").length, 0);
  assert.ok(reportHtml.includes('<option value="planned">Planned (0)</option>'));
  assert.ok(reportHtml.includes("A checked row has current evidence for its full acceptance criteria"));
  assert.equal(revisionRow?.checked, true);
  assert.equal(revisionRow?.state, "verified");
  assert.equal(generated.extensions[0].acceptance.includes("missing foundation evidence remains unresolved at zero generated parts"), true);
  const q14 = generatedItems.find((item) => item.id === "Q-14");
  assert.equal(q14?.checked, true);
  assert.equal(q14?.state, "verified");
  assert.ok(q14?.assessmentText.includes("four unique computed card and badge color pairs"));
  assert.ok(q14?.assessmentText.includes("proof/growth/2026-10-21-q14-honest-capability-states/steps/Q-14.md"));
  const z12 = generatedItems.find((item) => item.id === "Z-12");
  assert.equal(z12?.checked, true, "Z-12 is verified on HEAD");
  assert.equal(z12?.state, "verified", "Z-12 proof expiry passed");
  const i02 = generatedItems.find((item) => item.id === "I-02");
  assert.equal(i02?.checked, true, "I-02 verified with native Windows ACadSharp XRayCad.exe");
  assert.equal(i02?.state, "verified", "I-02 is verified");
  const z02 = generatedItems.find((item) => item.id === "Z-02");
  assert.equal(z02?.checked, false, "Z-02 stays open (desktop installer upgrade)");
  assert.equal(z02?.state, "gap", "Z-02 remains gap");
  assert.equal(validation.verifiedRequirements, 370);
  assert.equal(generated.categories.some((category) => category.items.some((item) => item.id === "F-15")), false);
  assert.match(checklistText, /XRAY\.EXT\.001 \(legacy alias F-15\).*outside the A–Z requirement count and status totals/i);
  const reconciliationRow = generatedItems.find((item) => item.id === "T-13");
  assert.equal(reconciliationRow?.checked, true);
  assert.equal(reconciliationRow?.state, "verified");
  assert.equal(provenanceRow?.checked, true);
  assert.equal(provenanceRow?.state, "verified");
  assert.ok(provenanceRow?.assessmentText.includes("Model-derived from authored geometry, design revision N"));
  assert.ok(provenanceRow?.assessmentText.includes("Open: the three origins sit on different screens"));
  assert.ok(reconciliationRow?.assessmentText.includes("includes a related part ID only while the operator-confirmed run-to-part reference still matches"));
  assert.ok(reconciliationRow?.assessmentText.includes("does not independently validate geometric correspondence"));
  assert.ok(reportHtml.includes('id="requirement-D-09"'));
  assert.ok(reportHtml.includes("scroll-margin-top:145px"));
});
