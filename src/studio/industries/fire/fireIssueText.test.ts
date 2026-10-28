import assert from "node:assert/strict";
import test from "node:test";
import { fireIssueSentence } from "./fireIssueText.ts";

test("each fire services issue reads as one plain sentence", () => {
  assert.equal(fireIssueSentence({ kind: "duplicate-zone-id", zoneId: "Z1" }), "Zone Z1 is listed more than once. Only the first entry is used.");
  assert.equal(fireIssueSentence({ kind: "duplicate-head-id", headId: "H1" }), "Head H1 is listed more than once. Only the first entry is counted.");
  assert.equal(fireIssueSentence({ kind: "duplicate-hydrant-id", hydrantId: "HY1" }), "Hydrant HY1 is listed more than once. Only the first entry is counted.");
  assert.equal(fireIssueSentence({ kind: "head-in-unknown-zone", headId: "HX", zoneId: "ZZ" }), "Head HX is in zone ZZ, which is not in the list of zones. It is not counted.");
  assert.equal(fireIssueSentence({ kind: "hydrant-in-unknown-zone", hydrantId: "HY2", zoneId: "ZZ" }), "Hydrant HY2 is in zone ZZ, which is not in the list of zones. It is not counted.");
  assert.equal(fireIssueSentence({ kind: "zone-has-no-heads", zoneId: "Z1" }), "Zone Z1 has no heads, so it is not covered.");
  assert.equal(fireIssueSentence({ kind: "zone-coverage-below-area", zoneId: "Z1", coveredM2: 90, areaM2: 100 }), "Zone Z1: the heads cover 90 m2 but the zone is 100 m2.");
});

test("the demand, basis and review issues read as plain sentences (H-09)", () => {
  assert.equal(fireIssueSentence({ kind: "basis-not-stated" }), "No standard, edition and jurisdiction is stated, so these figures are not tied to a design basis.");
  assert.equal(fireIssueSentence({ kind: "supply-below-demand", demandLs: 8, supplyLs: 7.99 }), "The available flow of 7.99 L/s is less than the demand of 8 L/s.");
  assert.equal(fireIssueSentence({ kind: "review-out-of-date", reviewer: "QA Reviewer", reviewedAt: "2026-10-28" }), "The review by QA Reviewer on 2026-10-28 was of different figures or a different basis. Review again.");
});

test("an issue this does not know is still shown by its kind and fields, never hidden or blank", () => {
  assert.equal(fireIssueSentence({ kind: "something-new", zoneId: "Z9", value: 3 }), "something-new (zoneId: Z9, value: 3)");
  assert.equal(fireIssueSentence({ kind: "something-bare" }), "something-bare");
});

test("no known sentence contains raw JSON or the issue kind", () => {
  for (const kind of ["duplicate-zone-id", "duplicate-head-id", "duplicate-hydrant-id", "head-in-unknown-zone", "hydrant-in-unknown-zone", "zone-has-no-heads", "zone-coverage-below-area"]) {
    const text = fireIssueSentence({ kind, zoneId: "Z1", headId: "H1", hydrantId: "HY1", coveredM2: 1, areaM2: 2 });
    assert.ok(!text.includes(kind) && !text.includes("{"), `${kind}: ${text}`);
  }
});
