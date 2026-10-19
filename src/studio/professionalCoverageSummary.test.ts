import assert from "node:assert/strict";
import test from "node:test";
import { summarizeProfessionalCoverage } from "./professionalCoverageSummary.ts";

test("coverage summary counts requirements and profiles from the generated catalogue", () => {
  assert.deepEqual(
    summarizeProfessionalCoverage({
      revision: "7a15b6e3c90d42af",
      categories: [{ items: [{ id: "A-01" }, { id: "A-02" }] }, { items: [{ id: "B-01" }] }],
      industries: [{ id: "home" }, { id: "civil" }],
    }),
    { requirements: 3, profiles: 2, revision: "7a15b6e3c90d42af" },
  );
});

test("coverage summary refuses malformed or empty catalogue data", () => {
  assert.equal(summarizeProfessionalCoverage(null), null);
  assert.equal(summarizeProfessionalCoverage({ categories: [], industries: [] }), null);
  assert.equal(summarizeProfessionalCoverage({ categories: [{ items: null }], industries: [{ id: "home" }] }), null);
  assert.deepEqual(
    summarizeProfessionalCoverage({ revision: "not-a-revision", categories: [{ items: [{ id: "A-01" }] }], industries: [{ id: "home" }] }),
    { requirements: 1, profiles: 1 },
  );
});
