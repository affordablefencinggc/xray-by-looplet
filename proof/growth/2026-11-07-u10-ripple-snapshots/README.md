# Ripple check (U-10): the issue-snapshots journey on a copy with the one Apply click

Run date: 2026-11-07 (local). Code under test: `feature/editor-u10-preview` (clone C:/repos/xray-engine-w-editor) at `545925f1b811370154e75594ef0f896a51d501b9`; `git status -- src` was empty while the harness ran. Headless Chromium on this clone's own dev server (port 8127), desktop 1280x800 and tablet 834x1112, TEMP in the session's scratch folder. Nothing here ticks a row or claims approval; Jev review is pending.

Why: the journey presses Layers > Move selection (one place), which now opens the shared preview and applies from its Move button (U-10; `proof/growth/2026-11-07-u10-preview/README.md`).
Rows: the package is `proof/growth/2026-10-30-issue-snapshots/`, which the register names in **Q-07** (not ticked), **D-13** (ticked) and **D-15** (ticked). **Two ticked rows cite this journey as part of their proof.** `proof-expiry` does not flag D-13 or D-15 (they list neither LayerPanel.tsx nor BlocksSection.tsx), but the journey they cite passes on this code only with the one click: unchanged, it would stop at the missing click.
Copy: `browser/snapshots.mjs` (SHA-256 `e0f68a99505331638124b5822ee0d8b4d0de3b97d6bddfd76f1f350e6db9328e`) from `proof/growth/2026-10-30-issue-snapshots/browser/snapshots.mjs`; one line added (`diff -u`, also in `browser/diffs/snapshots.mjs.diff`):

```diff
--- a/proof/growth/2026-10-30-issue-snapshots/browser/snapshots.mjs
+++ b/proof/growth/2026-11-07-u10-ripple-snapshots/browser/snapshots.mjs
@@ -95,6 +95,7 @@
   await chooseTool(page, "Select");
   await clickPlan(page, WALL_2);
   await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true }));
+  await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true }));
   await t.drawOn("General");
   await chooseTool(page, "Polyline");
   for (const pt of POLYLINE_CLICKS) await clickPlan(page, pt);
```

Result: **PASS at both sizes, 44 checks** (recreate 11, delta 11 at each size), 0 browser errors (`browser/snapshots.out.txt`, `browser/snapshots.json`). Evidence compared with the 2026-10-30 package's `snapshots.json` (times, host, random ids and floating point noise taken out, `node_modules/.cache/normalised-compare.mjs`): **no difference**. Captures in `runs/` (6, none byte for byte equal to the 2026-10-30 run's: the workspace has changed in the eight days between; not opened one by one).
