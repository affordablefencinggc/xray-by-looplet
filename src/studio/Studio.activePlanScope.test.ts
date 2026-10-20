import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const studio = readFileSync(new URL("./Studio.tsx", import.meta.url), "utf8");

function functionBody(name: string): string {
  const start = studio.indexOf(`function ${name}`);
  assert.notEqual(start, -1, `Studio.tsx must contain ${name}`);
  const next = studio.indexOf("\nfunction ", start + 1);
  return studio.slice(start, next === -1 ? undefined : next);
}

test("Studio source surfaces fail closed when the active plan belongs to another project", () => {
  for (const name of ["Overview", "SheetsPane", "MeasurePane", "SourceSketchPane", "MeasuredGeometryEvidence"]) {
    const body = functionBody(name);
    assert.match(
      body,
      /const source = activePlanForCurrentProject\(s\);/,
      `${name} must derive a source only through the project/doc/SHA ownership boundary`,
    );
    assert.match(
      body,
      /<DocumentPreview binary=\{source\}/,
      `${name} must never render a raw active plan belonging to a prior project`,
    );
  }
  assert.doesNotMatch(
    studio,
    /<DocumentPreview binary=\{s\.activePlanBinary\}/,
    "No Studio document preview may bypass the project-bound source gate",
  );
});

test("Studio never treats matching source bytes from another project as ready evidence", () => {
  const model = functionBody("ModelPane");
  const rightRail = functionBody("RightRail");
  const cost = functionBody("CostPane");
  assert.match(model, /const binary = activePlanForCurrentProject\(s\);/);
  assert.match(rightRail, /const plan = activePlanForCurrentProject\(s\);/);
  assert.match(cost, /sourceReady=\{hasVerifiedActivePlanIdentity\(s\)\}/);
  assert.match(
    functionBody("MeasurePane"),
    /disabled=\{!sourceReady \|\| !sourceIdentityReady \|\| legacyReadOnly/,
    "Measurement controls must close when the current project does not own the source",
  );
});
