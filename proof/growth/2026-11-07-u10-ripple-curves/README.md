# Ripple check (U-10): the C-01/C-02 curves journey on a copy with the one Apply click

Run date: 2026-11-07 (local). Code under test: `feature/editor-u10-preview` (clone C:/repos/xray-engine-w-editor) at `545925f1b811370154e75594ef0f896a51d501b9`; `git status -- src` was empty while the harness ran. Headless Chromium on this clone's own dev server (port 8127), desktop 1280x800 and tablet 834x1112, TEMP in the session's scratch folder. Nothing here ticks a row or claims approval; Jev review is pending.

Why: the journey presses Layers > Move selection (one place), which now opens the shared preview and applies from its Move button (U-10; `proof/growth/2026-11-07-u10-preview/README.md`). This is the ripple check the chief asked for: the harness copied with the same one click, run on the new code.
Rows: the package is `proof/growth/2026-10-30-c01-c02-polyline-spline/`, named by **C-01** and **C-02** in the register; **both rows are partial (not ticked)**.
Copy: `browser/curves.mjs` (SHA-256 `3c3d3398127ebb9c01f06a24a3a1ff8e7f2fd5eb69e7f274f4230332865c1c51`) from `proof/growth/2026-10-30-c01-c02-polyline-spline/browser/curves.mjs`; one line added (`diff -u`, also in `browser/diffs/curves.mjs.diff`):

```diff
--- a/proof/growth/2026-10-30-c01-c02-polyline-spline/browser/curves.mjs
+++ b/proof/growth/2026-11-07-u10-ripple-curves/browser/curves.mjs
@@ -172,6 +172,7 @@
     await typeInto(page, layers.getByLabel("New layer name"), "Drafting"); await press(page, layers.getByRole("button", { name: "Add layer", exact: true }));
     await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]);
     await press(page, layers.getByRole("button", { name: "Move selection", exact: true }));
+    await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true }));
     p = await storedProject(page);
     const drafting = p.drawingLayers.find((l) => l.name === "Drafting");
     check("the polyline is on the layer Drafting, like any object", p.polylines[0].layerId === drafting.id);
```

Result: **FAIL, 12 of 100 checks failed**: polyline 24 of 25, spline 13 of 14, exchange 7 of 11 at each size (`browser/curves.out.txt`, `browser/curves.json`). The failing checks: "the inspector names it and its length", "the inspector says cubic, within 1 mm", and in the exchange scenario "a changed drawing is read as geometry: no polyline and no spline object, only lines", "the polyline came back as its four separate lines, exact", "the spline came back as straight pieces, every end and every middle within 1 mm of the true curve" and "and the import says so". The layer step passes: the four checks that name a layer (the polyline and the spline are on the layer Drafting after Move selection and its Apply) all held.
**The failures are not caused by the click or by the U-10 change.** The unchanged original run on the code with LayerPanel.tsx and BlocksSection.tsx put back as they were before the change fails exactly the same 12 checks: `proof/growth/2026-11-07-u10-ripple-curves-baseline/` (the sets of failing checks are identical, compared by script). The journey is eight days old and does not pass on the integration tip regardless of this work; I did not investigate why (the failing checks are about the inspector's wording and about how a changed DXF is read back as polylines and splines, not about layers).
Captures in `runs/`. No row is ticked here; C-01 and C-02 re-proofs (Codex topic) will need this harness brought up to date as well as the one click.
