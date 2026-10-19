import assert from "node:assert/strict";
import fs from "node:fs";
import { categories } from "../../../../planning/professional-coverage/catalogue.mjs";
import { readAssessment } from "../../../../planning/professional-coverage/assessment.mjs";

const ids = categories.flatMap((category) => category.items.map((item) => item.id));
const assessment = readAssessment(fs.readFileSync("PROFESSIONAL-A-Z-CHECKLIST.md", "utf8"), ids);
const checklist = [...assessment.rows.entries()].map(([id, row]) => ({ id, state: row.state, checked: row.checked, assessmentText: row.assessmentText }));
const generated = JSON.parse(fs.readFileSync("public/industry-coverage/catalogue.json", "utf8"));
const generatedItems = generated.categories.flatMap((category) => category.items);
const generatedById = new Map(generatedItems.map((item) => [item.id, item]));
const mismatches = checklist.flatMap((row) => {
  const item = generatedById.get(row.id);
  return !item || item.state !== row.state || Boolean(item.checked) !== row.checked ? [row.id] : [];
});
const rows = [...assessment.rows.values()];
const states = Object.fromEntries([...new Set(rows.map((row) => row.state))].map((state) => [state, rows.filter((row) => row.state === state).length]));
const checked = rows.filter((row) => row.checked).length;
const postV1Deferred = rows.filter((row) => /POST-V1-BACKLOG/.test(row.assessmentText)).length;
const html = fs.readFileSync("public/industry-coverage/index.html", "utf8");
const t09 = html.match(/<article id="requirement-T-09"[^>]*>/)?.[0] ?? "";
assert.equal(checklist.length, 375);
assert.equal(generatedItems.length, 375);
assert.equal(mismatches.length, 0);
assert.match(t09, /data-state="verified"/);
assert.match(t09, /data-checked="true"/);
assert.match(html, new RegExp(`Only ${checked} rows currently have their full acceptance check recorded\\.`));

console.log(JSON.stringify({
  result: "PASS",
  requirements: checklist.length,
  checked,
  postV1Deferred,
  states,
  generatedRows: generatedItems.length,
  checklistJsonMismatches: mismatches.length,
  htmlT09: t09,
}, null, 2));
