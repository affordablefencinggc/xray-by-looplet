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
const reviewed = readAssessment(
  readFileSync(resolve(import.meta.dirname, "../../PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8"),
  [...requirementIds],
);

test("audit crosswalk covers every generated positional audit reference exactly once", () => {
  const result = validateAuditCrosswalk(requirementIds);
  assert.equal(result.entries, 58);
  assert.equal(result.actionableFindings, 53);
  assert.equal(result.strengths, 5);
  assert.equal(result.references, 109);
  assert.deepEqual(
    [...auditReferenceIndex].map((reference) => reference.id),
    requiredAuditRefs,
  );
  assert.equal(auditReferenceIndex.every((reference) => reference.section && reference.item > 0), true);
});

test("every grouped finding maps to existing A–Z requirements without changing their assessment", () => {
  for (const finding of auditCrosswalk) {
    assert.ok(finding.finding.length > 0);
    assert.ok(finding.requirements.length > 0);
    assert.ok(finding.requirements.every((id) => requirementIds.has(id)), finding.id);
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
});

test("generated crosswalk preserves catalogue requirement IDs and assessment states", () => {
  const generatedItems = generated.categories.flatMap((category) => category.items);
  const sourceAssessment = new Map([...reviewed.rows].map(([id, row]) => [id, row.state]));
  assert.equal(generatedItems.length, 375);
  assert.deepEqual(new Map(generatedItems.map((item) => [item.id, item.state])), sourceAssessment);
  assert.equal(generated.industries.length, 68);
  assert.equal(generated.auditAlignment.findings.length, 58);
  assert.equal(generated.auditAlignment.references.length, 109);
});
