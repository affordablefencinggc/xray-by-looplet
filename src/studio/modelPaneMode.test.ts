import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultModelPaneMode } from "./modelPaneMode.ts";

describe("Visualise opening view", () => {
  it("opens a PDF on the building traced from its plan, not on the CAD-only empty page", () => {
    assert.equal(defaultModelPaneMode("pdf", null), "building");
    assert.equal(defaultModelPaneMode(undefined, null), "building");
    assert.equal(defaultModelPaneMode(null, null), "building");
  });

  it("keeps a CAD drawing on its source-linked components", () => {
    assert.equal(defaultModelPaneMode("dxf", null), "source");
  });

  it("always honours what the user picked", () => {
    assert.equal(defaultModelPaneMode("pdf", "source"), "source");
    assert.equal(defaultModelPaneMode("dxf", "building"), "building");
  });
});
