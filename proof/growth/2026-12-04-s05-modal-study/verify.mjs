import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createEmptyModalStudyForm, evaluateModalStudy } from "../../../src/studio/industries/structural/modalStudy.ts";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const sourceCommit = "311161631ed606b7faba98b9299ccf06a9bcdb45";
execFileSync("git", ["merge-base", "--is-ancestor", sourceCommit, "HEAD"], { cwd: root });
execFileSync("git", ["diff", "--exit-code", sourceCommit, "--",
  "src/studio/industries/structural/modalStudy.ts", "src/studio/industries/structural/structuralSolverScope.ts",
  "src/studio/industries/structural/StructuralModalStudyPanel.tsx"], { cwd: root });
const study = {
  ...createEmptyModalStudyForm(), assetType: "shear-building", dampingPercent: "0", dampingSource: "Synthetic dry vibration exercise",
  hazardAssumptions: "Free vibration along one horizontal direction", hazardSource: "Synthetic study A",
};
const floor = (mass, spring) => ({ massKg: String(mass), stiffnessKnPerM: String(spring), massSource: "Fixture M", stiffnessSource: "Fixture K" });
let modes = 0, maxRelativeResidual = 0;
for (const m1 of [100, 475, 1500]) for (const m2 of [100, 475, 1500]) {
  for (const k1 of [1, 4, 12, 97]) for (const k2 of [1, 4, 12, 97]) {
    const result = evaluateModalStudy({ ...study, floors: [floor(m1, k1), floor(m2, k2)] });
    assert.equal(result.ok, true);
    const [low, high] = result.modes;
    assert.ok(high.omegaRadPerS > low.omegaRadPerS);
    for (const mode of result.modes) {
      const [x, y] = mode.shape;
      const springAtBase = 1000 * k1 * x, springAtRoof = 1000 * k2 * (y - x);
      const omegaSquared = mode.omegaRadPerS ** 2;
      const residual = Math.max(Math.abs(springAtBase - springAtRoof - omegaSquared * m1 * x), Math.abs(springAtRoof - omegaSquared * m2 * y));
      const scale = 1000 * (k1 + 2 * k2) * Math.max(Math.abs(x), Math.abs(y));
      maxRelativeResidual = Math.max(maxRelativeResidual, residual / scale);
      modes++;
    }
    const dot = m1 * low.shape[0] * high.shape[0] + m2 * low.shape[1] * high.shape[1];
    assert.ok(Math.abs(dot) <= 1e-12 * Math.max(m1, m2), "mass-weighted orthogonality");
  }
}
assert.equal(modes, 288);
assert.ok(maxRelativeResidual < 1e-12);
console.log(JSON.stringify({ sourceCommit, twoStoreyCases: modes / 2, modes, maxRelativeResidual }));
