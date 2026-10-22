import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, revise } from "./model.ts";
import { designAssemblyBreakdown } from "./assemblyBreakdown.ts";
import { modelLineProvenance, modelProvenanceSummary } from "./quantityProvenance.ts";
import { syncDesignMaterials } from "./materialBridge.ts";
import { createProjectMaterials, putProjectMaterial } from "../construction/projectMaterials.ts";

const source = { sha256: "c".repeat(64), name: "Design.pdf", pageCount: 2, discipline: "Architectural" as const };
const lineIds = (p: ReturnType<typeof demonstration>) => designAssemblyBreakdown(p).elements.flatMap((element) => element.lines.map((line) => line.id));

test("T-12: a design line is model-derived and says whether it is in the register before any sync", () => {
  const p = demonstration("job");
  const [id] = lineIds(p);
  const none = modelLineProvenance(p, createProjectMaterials(p.id), id);
  assert.equal(none.origin, "model");
  assert.match(none.originLabel, /Model-derived from authored geometry, design revision 1/);
  assert.equal(none.status, "not-synced");
  assert.equal(modelLineProvenance(p, null, id).status, "register-unavailable", "no register read, no claim");
  assert.equal(modelLineProvenance(p, createProjectMaterials("other"), id).status, "register-unavailable", "another project's register is not used");
});

test("T-12: after a sync every line is review-pending, and reviewing one row changes only that line", () => {
  const p = demonstration("job");
  const ids = lineIds(p);
  const synced = syncDesignMaterials(p, createProjectMaterials(p.id), source);
  assert.deepEqual(modelProvenanceSummary(p, synced, ids), { "not-synced": 0, "out-of-date": 0, "review-pending": ids.length, reviewed: 0, "register-unavailable": 0 });
  const row = structuredClone(synced.materials.find((m) => m.physicalKey.endsWith(ids[0]))!);
  row.review = "reviewed";
  row.reviewNote = "Checked against the plan.";
  const reviewed = putProjectMaterial(synced, row);
  assert.equal(modelLineProvenance(p, reviewed, ids[0]).status, "reviewed");
  assert.equal(modelLineProvenance(p, reviewed, ids[1]).status, "review-pending");
  assert.equal(modelProvenanceSummary(p, reviewed, ids).reviewed, 1);
});

test("T-12: a changed design makes the registered rows out of date rather than silently current", () => {
  const p = demonstration("job");
  const ids = lineIds(p);
  const synced = syncDesignMaterials(p, createProjectMaterials(p.id), source);
  const q = structuredClone(p);
  q.walls[0].height = 3000;
  const next = revise(p, q);
  assert.equal(next.revision, p.revision + 1);
  assert.equal(modelLineProvenance(next, synced, ids[0]).status, "out-of-date");
  assert.equal(modelProvenanceSummary(next, synced, ids)["out-of-date"], ids.length);
});
