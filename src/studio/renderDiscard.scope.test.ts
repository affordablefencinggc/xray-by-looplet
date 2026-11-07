import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Batch fix (c), 2026-11-07: Discard on Visualise > Renders removed the focused button with the render, so keyboard focus fell to the page body, and nothing said what had happened
// (the status line is drawn only while a camera is recorded or a render exists). The browser proof is proof/growth/2026-11-07-fix-3d-batch/browser/discard-journey.mjs;
// this test keeps the parts of the fix in place: one handler for both Discard buttons, a named focusable region that takes focus, and a status sentence in the empty panel.
const source = readFileSync(new URL("./RenderStudio.tsx", import.meta.url), "utf8");

test("both Discard buttons use one handler that clears the render, says so and moves focus to the Latest AI render region", () => {
  const handler = /const handleDiscard = \(\) => \{([^}]*)\};/.exec(source)?.[1] ?? "";
  assert.match(handler, /clearLatestRender\(\)/);
  assert.match(handler, /setStatusMsg\("AI render discarded from session memory\."\)/);
  assert.match(handler, /setDiscarded\(true\)/);
  assert.equal((source.match(/onClick=\{handleDiscard\}/g) ?? []).length, 2, "the render's own Discard and the stale render's Discard");
  assert.doesNotMatch(source, /onClick=\{\(\) => \{ clearLatestRender\(\); setStatusMsg/, "no Discard button clears the render inline any more");
});

test("the Latest AI render region can take focus and the empty panel carries the status sentence", () => {
  assert.match(source, /<section ref=\{renderRegionRef\} tabIndex=\{-1\}[^>]*aria-label="Latest AI render"/);
  assert.match(source, /useEffect\(\(\) => \{ if \(discarded\) renderRegionRef\.current\?\.focus\(\); \}, \[discarded\]\)/);
  assert.match(source, /\{discarded && !latestRender && <p role="status"[^>]*>AI render discarded from session memory\.<\/p>\}/);
  assert.match(source, /useEffect\(\(\) => \{ if \(latestRender\) setDiscarded\(false\); \}, \[latestRender\]\)/, "a new render clears the sentence");
});
