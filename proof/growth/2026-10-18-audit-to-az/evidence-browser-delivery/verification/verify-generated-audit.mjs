import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../../../");
const catalogue = JSON.parse(readFileSync(resolve(root, "public/industry-coverage/catalogue.json"), "utf8"));
const html = readFileSync(resolve(root, "public/industry-coverage/index.html"), "utf8");
const items = catalogue.categories.flatMap((category) => category.items);
const ids = new Set(items.map((item) => item.id));
const findings = catalogue.auditAlignment.findings;
const refs = catalogue.auditAlignment.references;
const refIds = refs.map((reference) => reference.id);
const mappedRefs = findings.flatMap((finding) => finding.refs);
const section = html.match(/<section class="audit-alignment">[\s\S]*?<\/section>/)?.[0];
assert.ok(section, "Generated A–Z HTML has the audit crosswalk");
const tbody = section.match(/<tbody>[\s\S]*?<\/tbody>/)?.[0] ?? "";
const rowCount = (tbody.match(/<tr>/g) ?? []).length;
const requirementLinks = [...section.matchAll(/href="#requirement-([A-Z]{1,2}-\d{2})"/g)].map((match) => match[1]);
const missingTargets = requirementLinks.filter((id) => !ids.has(id));

assert.equal(catalogue.categories.length, 28);
assert.equal(items.length, 375);
assert.equal(ids.size, 375);
assert.equal(catalogue.industries.length, 68);
assert.equal(catalogue.sources.length, 33);
assert.equal(catalogue.auditAlignment.summary.entries, 58);
assert.equal(catalogue.auditAlignment.summary.actionableFindings, 53);
assert.equal(catalogue.auditAlignment.summary.strengths, 5);
assert.equal(catalogue.auditAlignment.summary.references, 109);
assert.equal(rowCount, 58);
assert.equal(new Set(refIds).size, 109);
assert.equal(new Set(mappedRefs).size, 109);
assert.deepEqual([...refIds].sort(), [...mappedRefs].sort());
assert.equal(missingTargets.length, 0);
assert.ok(catalogue.auditAlignment.referenceIdMeaning.includes("generated from audit section and item positions"));
assert.ok(section.includes("positional audit references"));

console.log(JSON.stringify({
  categories: catalogue.categories.length,
  requirements: items.length,
  uniqueRequirementIds: ids.size,
  industryProfiles: catalogue.industries.length,
  benchmarkSources: catalogue.sources.length,
  auditNotes: findings.length,
  actionableFindings: catalogue.auditAlignment.summary.actionableFindings,
  positiveObservations: catalogue.auditAlignment.summary.strengths,
  positionalReferences: refs.length,
  crosswalkRows: rowCount,
  clickableRequirementMappings: requirementLinks.length,
  missingRequirementTargets: missingTargets.length,
  duplicateOrMissingAuditReferences: 0,
  result: "PASS",
}, null, 2));
