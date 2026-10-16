import test from "node:test";
import assert from "node:assert/strict";
import { isDesignedBuildingCurrent } from "./designedBuildingScope.ts";

test("retained authored models are accessible only to the job/document/source they were mounted for", () => {
  const scope = Object.freeze({ jobId: "a", documentId: "drawing-a", sha256: "a".repeat(64) });
  assert.equal(isDesignedBuildingCurrent(scope, "a", "drawing-a", scope.sha256), true);
  assert.equal(isDesignedBuildingCurrent(scope, "b", "drawing-a", scope.sha256), false);
  assert.equal(isDesignedBuildingCurrent(scope, "a", "drawing-b", scope.sha256), false);
  assert.equal(isDesignedBuildingCurrent(scope, "a", "drawing-a", "b".repeat(64)), false);
  assert.equal(isDesignedBuildingCurrent(scope, "a", "drawing-a", scope.sha256), true);
  assert.equal(isDesignedBuildingCurrent(null, "a", "drawing-a", scope.sha256), false);
  assert.equal(isDesignedBuildingCurrent(undefined, "a", "drawing-a", scope.sha256), false);
  assert.equal(isDesignedBuildingCurrent({ jobId: "a", documentId: null, sha256: null }, "a", null, null), true);
});