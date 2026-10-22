import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// X-07: a layout proposal is shown beside the authored design for the same level, on the same extents, before it can be applied.
const source = readFileSync(new URL("./ArchitectAi.tsx", import.meta.url), "utf8");
test("the review pane draws the current design and the proposal side by side on shared extents", () => {
  assert.match(source, /currentItems = activeProposal \? primitives\(p, levelId\) : \[\]/);
  assert.match(source, /b = drawingBounds\(\[\.\.\.items, \.\.\.currentItems\]\)/, "one bounds object for both drawings so their scales match");
  assert.match(source, /aria-label="Current design for this level, unchanged" viewBox=\{viewBox\}/);
  assert.match(source, /aria-label="AI layout proposal preview" viewBox=\{viewBox\}/);
});
test("Apply and Discard stay in the review pane and apply is checked against the live design", () => {
  assert.match(source, /Apply reviewed proposal to this level/);
  assert.match(source, /validateLayoutProposal\(latest\.current, activeProposal\.request, activeProposal\.raw\)/);
});

test("U-08: pressing Cancel on an AI layout request says so in words instead of showing the raw abort message", () => {
  const source = readFileSync(new URL("./ArchitectAi.tsx", import.meta.url), "utf8");
  assert.match(source, /export const AI_LAYOUT_CANCELLED = "AI layout cancelled\. Your design is unchanged\.";/);
  assert.match(source, /value: controller\.signal\.aborted \? AI_LAYOUT_CANCELLED : e instanceof Error \? e\.message : String\(e\)/);
});
