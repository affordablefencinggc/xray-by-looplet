import assert from "node:assert/strict";
import test from "node:test";
import { checkModalAssetScope, MODAL_SOLVER_ID, structuralAssetOptions } from "./structuralSolverScope.ts";

test("the modal solver admits the one- or two-storey shear-building model", () => {
  assert.deepEqual(checkModalAssetScope("shear-building"), {
    supported: true, solverId: MODAL_SOLVER_ID, assetType: "shear-building",
  });
});

test("each listed specialty asset is explicitly refused by this solver", () => {
  assert.deepEqual(structuralAssetOptions.map(option => option.value), ["shear-building", "bridge", "tank", "tower", "other"]);
  for (const asset of structuralAssetOptions.slice(1)) {
    const result = checkModalAssetScope(asset.value);
    assert.equal(result.supported, false);
    assert.equal(result.solverId, MODAL_SOLVER_ID);
    if (!result.supported) assert.match(result.reason, new RegExp(asset.label, "i"));
  }
});

test("missing and unrecognised selections cannot default to a building model", () => {
  for (const asset of ["", null, undefined, "building", "SHEAR-BUILDING", { value: "shear-building" }, 1]) {
    const result = checkModalAssetScope(asset);
    assert.equal(result.supported, false);
    if (!result.supported) assert.match(result.reason, /select|recognised/i);
  }
});
