import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject, newWall, validateProject } from "./model.ts";
import { copySelection } from "./transforms.ts";

/**
 * PH-01: a copy of a classified element is Unassigned: its existing, demolished, new or repaired status is not copied, so it shows grey in the 3D legend and in the
 * schedule until someone classifies it. The preview note said "Copies start as new work", which reads as the status New and is not what happens.
 */
const layer = { id: "brick", name: "Brick", thickness: 110, kind: "solid" as const, hatch: "brick" as const, densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 };

function classified(status: "existing" | "demolished" | "new" | "repaired") {
  const p = emptyProject("copy-lifecycle-note");
  p.walls.push({ ...newWall(p, p.levels[0].id, [0, 0], [4000, 0], [layer]), id: "wall-1", name: "Wall 1", lifecycle: { status, reference: "Survey 1" } });
  return validateProject(p);
}

test("PH-01: the preview of a copy of a classified element says the copy starts Unassigned", () => {
  for (const status of ["existing", "demolished", "new", "repaired"] as const) {
    const result = copySelection(classified(status), ["wall-1"], { kind: "line", dx: 0, dy: 3000, copies: 1 });
    assert.equal(result.refusal, null, status);
    assert.match(result.notes.join(" "), /Copies start unassigned: an existing, demolished, new or repaired status is not copied\./, status);
    assert.doesNotMatch(result.notes.join(" "), /new work/, status);
  }
});

test("PH-01: the copy itself carries no status, whatever the source had", () => {
  for (const status of ["existing", "demolished", "new", "repaired"] as const) {
    const result = copySelection(classified(status), ["wall-1"], { kind: "line", dx: 0, dy: 3000, copies: 1 });
    const copy = validateProject(result.draft).walls.find((wall) => wall.id === result.created[0]);
    assert.equal(copy?.lifecycle, undefined, status);
  }
});
