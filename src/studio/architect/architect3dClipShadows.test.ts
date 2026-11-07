import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Batch fix (a), 2026-11-07: a section that removed a wall in the Design 3D view left the wall's shadow on the ground and the floor, because the clipped materials never set
// clipShadows (SourceBuildingViewer.tsx already does). The browser proof is proof/growth/2026-11-07-fix-3d-batch (ground luminance read against an independent ray caster);
// this test only keeps the one line in place: every material the section clips must also clip its shadow.
const source = readFileSync(new URL("./Architect3D.tsx", import.meta.url), "utf8");

test("the Design 3D view clips the shadow of every material it clips", () => {
  const line = source.split(/\r?\n/).find((text) => text.includes("material.clippingPlanes = clipping;") && text.includes("for (const material of materials)"));
  assert.ok(line, "the loop that gives the section planes to the solids' materials is there");
  assert.match(line!, /material\.clipShadows = true/, "the same statement makes the clipped material clip its shadow");
});

test("a cap is not asked to cast a shadow of its own", () => {
  assert.doesNotMatch(source, /cap\.castShadow\s*=\s*true/);
});
