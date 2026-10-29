import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { viewerSectionBounds } from "./viewerSectionBounds.ts";
import { createModelSection } from "./modelSection.ts";

// 2026-10-30: a flat or empty source-linked model no longer takes the page down with "Invalid model section bounds".
const model = (min: number[], max: number[], parts = 1) => ({ bounds: { min, max }, objects: Array.from({ length: parts }, () => ({})) });

describe("the section bounds of a source-linked model", () => {
  it("are the model's bounds in the viewer's axes, and a section box can be made from them", () => {
    const bounds = viewerSectionBounds(model([0, 0, 0], [10, 8, 3]));
    assert.deepEqual(bounds, { min: [0, 0, -8], max: [10, 3, -0] });
    assert.doesNotThrow(() => createModelSection(bounds!));
  });
  it("are none for a model with no parts, a flat model or non-finite bounds, which createModelSection would refuse", () => {
    assert.equal(viewerSectionBounds(null), null);
    assert.equal(viewerSectionBounds(model([0, 0, 0], [10, 8, 3], 0)), null, "no parts");
    assert.equal(viewerSectionBounds(model([0, 0, 0], [10, 8, 0])), null, "no height (lines only)");
    assert.throws(() => createModelSection({ min: [0, 0, -8], max: [10, 0, 0] }), /Invalid model section bounds/, "what used to be reached");
    assert.equal(viewerSectionBounds(model([0, 0, 0], [0, 8, 3])), null, "no width");
    assert.equal(viewerSectionBounds(model([0, 0, 0], [Number.NaN, 8, 3])), null);
  });
  it("the viewer uses it", () => {
    const viewer = readFileSync(new URL("./SourceModelViewer.tsx", import.meta.url), "utf8");
    assert.match(viewer, /const sectionBounds = useMemo\(\(\) => viewerSectionBounds\(model\), \[model\]\);/);
  });
});
