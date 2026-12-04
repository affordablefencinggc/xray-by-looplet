import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bindConnectionDemand, evaluateConnectionDemand } from "../../../src/studio/industries/structural/connectionDemand.ts";
import { createEmptyConnectionDemandForm } from "../../../src/studio/industries/structural/connectionDemandForm.ts";
import { createEmptyStructuralForm } from "../../../src/studio/industries/structural/structuralForm.ts";
import { recordStructuralReview } from "../../../src/studio/industries/structural/structuralReport.ts";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const sourceCommit = "f9d2a01ce481f34639cff62be89865230d9982c8";
execFileSync("git", ["merge-base", "--is-ancestor", sourceCommit, "HEAD"], { cwd: root });
execFileSync("git", ["diff", "--exit-code", sourceCommit, "--", ...["connectionDemand.ts", "connectionDemandForm.ts", "StructuralConnectionDemandPanel.tsx"]
  .map(name => "src/studio/industries/structural/" + name)], { cwd: root });
let linkedCount = 0, wrongProjectRefusals = 0, changedSelectorRefusals = 0;
for (const unit of ["N", "kN", "MN", "lbf", "kip"]) {
  const members = ["M-A", "M-B"].map((memberId, i) => ({
    memberId, sectionId: "SEC", length: { value: String(i + 2), sourceReference: "Synthetic member list " + memberId },
  }));
  const loadCases = ["L-A", "L-B"].map((caseId, i) => ({
    caseId, description: "Synthetic case " + caseId, unit, magnitude: i ? "-42" : "18", massKg: "", gravityMPerS2: "", sourceReference: "Synthetic case list " + caseId,
  }));
  const sheet = { ...createEmptyStructuralForm(), sections: [{ sectionId: "SEC", description: "Synthetic section" }], members, loadCases,
    combinations: [{ combinationId: "COM", description: "Both cases" }],
    combinationFactors: loadCases.map(load => ({ combinationId: "COM", caseId: load.caseId, factor: { value: "1", sourceReference: "Fixture factor" } })),
  };
  const structuralForm = recordStructuralReview(sheet, "Synthetic checker", "2026-12-04");
  for (const projectId of ["SYN-A", "SYN-B"]) for (const detailKind of ["connection", "base-plate", "anchor"]) {
    for (const member of members) for (const load of loadCases) {
      const context = { projectId, structuralForm };
      const forces = [{ component: "Local X", value: "-0.125", unit, sourceReference: "Synthetic end forces", sourceRevision: "V3" },
        { component: "Local Y", value: "0", unit, sourceReference: "Synthetic end forces", sourceRevision: "V3" }];
      const input = { ...createEmptyConnectionDemandForm(), detailId: "D-01", detailKind, directionBasis: "Member-local axes", memberId: member.memberId, caseId: load.caseId, forces };
      const pinned = bindConnectionDemand(input, context);
      assert.equal(pinned.ok, true);
      const persisted = JSON.parse(JSON.stringify(pinned.value));
      const result = evaluateConnectionDemand(persisted, context);
      assert.equal(result.ok, true);
      assert.deepEqual(result.forces, forces);
      assert.deepEqual([result.projectId, result.member, result.loadCase, result.review], [projectId, member, load, structuralForm.review]);
      linkedCount++;
      const other = evaluateConnectionDemand(persisted, { ...context, projectId: projectId === "SYN-A" ? "SYN-B" : "SYN-A" });
      assert.equal(other.ok, false);
      assert.equal("forces" in other, false);
      wrongProjectRefusals++;
      for (const selector of [{ memberId: members.find(candidate => candidate.memberId !== member.memberId).memberId },
        { caseId: loadCases.find(candidate => candidate.caseId !== load.caseId).caseId }]) {
        const changed = evaluateConnectionDemand({ ...persisted, ...selector }, context);
        assert.equal(changed.ok, false);
        assert.match(changed.error, /demand has changed/);
        changedSelectorRefusals++;
      }
    }
  }
}
assert.deepEqual([linkedCount, wrongProjectRefusals, changedSelectorRefusals], [120, 120, 240]);
console.log(JSON.stringify({ sourceCommit, linkedCount, wrongProjectRefusals, changedSelectorRefusals }));
