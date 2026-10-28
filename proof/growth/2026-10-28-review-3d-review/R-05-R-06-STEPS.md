# R-05 and R-06 proof notes

## Scope

- R-05: selected catalog reconstruction parts show their drawing page, source region and evidence note. Selected authored-design parts show authored element parameters and explicitly state that no source drawing or surveyed evidence exists.
- R-06: bounded mesh review lists small detached face groups and same-facing duplicate triangle faces whose corners match within tolerance. A person can isolate and highlight the affected model part, then restore the full model.
- Magic Pencil transparency changes use `setMaterialTransparency`; direct `.transparent =` writes are absent.

## Browser walk

Run from the repository root while the local Vite preview is available on `127.0.0.1:8214`:

```powershell
node proof/growth/2026-10-28-review-3d-review/browser/r05-r06-integrity-proof.mjs
```

The walk uses the bundled public Ruffles sample PDF and the app's synthetic authored demonstration. It runs at 1280×800 and 834×1112, records green and expected-red runs, checks the captured UI state, and writes `browser/r05-r06-integrity-proof.json` plus eight viewport captures. Each capture was opened and inspected.

R-05 green checks:

- The matched Ruffles sample allows a part to be selected and shows its source reference, sheet label and page preview. The observed page was page 13, `Ground plan: full dwelling`.
- The authored scene allows a part to be selected by its keyboard-accessible part picker. Its panel shows element ID, category, level, display material and authored note, with an explicit statement that it has no source drawing or surveyed evidence. No source-page preview is shown for this authored part.

R-06 green checks:

- The 15-part synthetic authored demonstration scans 690 faces with zero baseline findings. The regression test pins this guard against warnings from shared internal caps and connected frame geometry.
- The browser walk adds one exact same-facing duplicate triangle and one detached triangle to a demo wall. The app reports both (face indices 47/48 for the duplicate and face 49 for the floating triangle), identifies the owning part, isolates/highlights it, and restores the full model.
- The expected-red run hides the integrity panel with a CSS mutation. The control-presence assertion fails as expected at both viewport sizes.

## Focused checks

```powershell
node --experimental-strip-types --test src/studio/modelIntegrity.test.ts src/studio/SourceBuildingViewer.scope.test.ts src/studio/MagicPencilDraftsman.test.ts
npm run typecheck
```

The focused run passed 15/15; `npm run typecheck` passed. Red-first records are in `h0/r05-part-selector-red.log`, `h0/r06-opposite-facing-red.log`, and `h0/r06-demo-duplicates-red.log`. The initial R-05/R-06 red run is in `h0/r05-r06-tests-red.log`.

## Boundaries

- The Ruffles PDF and authored demonstration are bundled synthetic/public examples, not customer plans.
- The integrity scan is capped at 50,000 faces and 2,000,000 candidate face pairs. The UI reports skipped or capped work. The default tolerance is 0.001 model units; the viewer supplies metres for these two models.
- Duplicate detection is intentionally limited to same-facing coplanar triangles whose three corners match within tolerance. It does not claim to find every partial surface overlap, alternate tessellation, or reversed-winding duplicate.
- Floating-face detection targets detached components of one or two triangles separated from that mesh's largest connected component. This is a review aid, not structural, fabrication, code-compliance or production validation.
- No production, native, hardware, or customer-plan claim is made.
