# Ripple check (U-10): the review-findings 15-17 journey on a copy with the one Apply click

Run date: 2026-11-07 (local). Code under test: `feature/editor-u10-preview` (clone C:/repos/xray-engine-w-editor) at `545925f1b811370154e75594ef0f896a51d501b9`; `git status -- src` was empty while the harness ran. Headless Chromium on this clone's own dev server (port 8127), desktop 1280x800 and tablet 834x1112, TEMP in the session's scratch folder. Nothing here ticks a row or claims approval; Jev review is pending.

Why: the journey presses Layers > Move selection (one place), which now opens the shared preview and applies from its Move button (U-10; `proof/growth/2026-11-07-u10-preview/README.md`).
Rows: the package is `proof/growth/2026-10-30-review-findings-15-17/`, which the register names in **C-02** (not ticked), **C-06** (ticked: C-06 expires with LayerPanel.tsx and is re-proved in `proof/growth/2026-11-07-reprove-C-06/`) and **Q-07** (not ticked).
Copy: `browser/review.mjs` (SHA-256 `60dbac5254a41c66ff3460d30eaf7f9d0ac8a739de7cf3e16bed36e6d92a254f`) from `proof/growth/2026-10-30-review-findings-15-17/browser/review.mjs`; one line added (`diff -u`, also in `browser/diffs/review.mjs.diff`):

```diff
--- a/proof/growth/2026-10-30-review-findings-15-17/browser/review.mjs
+++ b/proof/growth/2026-11-07-u10-ripple-review/browser/review.mjs
@@ -186,6 +186,7 @@
     await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true }));
     await t.pick(wall2.id);
     await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true }));
+    await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true }));
     await press(page, t.layers.getByRole("button", { name: "Hide layer Existing", exact: true }));
     let p = await t.stored();
     const existing = p.drawingLayers?.find((l) => l.name === "Existing");
```

Result: **FAIL, 4 of 36 checks failed**: layers 7 of 7 and consistency 9 of 9 held at both sizes; the spline scenario failed at both ("the spline is read as straight lines, more than two", then "the scenario ran to its end (Cannot read properties of undefined (reading '0'))") (`browser/review.out.txt`, `browser/review.json`).
**The failures are not caused by the click or by the U-10 change.** The unchanged original run on the code with LayerPanel.tsx and BlocksSection.tsx put back as they were before the change fails exactly the same 4 checks: `proof/growth/2026-11-07-u10-ripple-review-baseline/` (identical sets of failing checks, compared by script). The layers scenario, the one that presses Move selection, passes with the click. I did not investigate why the spline scenario fails (it is about how a DXF spline is read back).
