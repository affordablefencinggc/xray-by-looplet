# R-07 PNG section-state follow-up

This follow-up covers a mismatch in the saved-view PNG path. The live reconstruction published its active section state, but the PNG action published camera, display, visibility and selection state without the section. The export check then treated the matching saved note as stale and made a reconstruction PNG without the note.

## Change

H0 code commit: `54ce98eb656d0264da34445a8f3f606eca097b9e` (`fix(R-07): preserve active section in PNG snapshot`). The PNG action now publishes `options.section ?? createModelSection(model.bounds)` before checking whether the saved view still matches. A focused source test fails when this field is absent. The test was also re-run with the fix removed and failed for the same assertion.

H0 test and typecheck logs are tracked at `proof/growth/2026-10-28-review-3d-review/h0/`:

- `r07-export-section-red.log`: initial red-first regression run.
- `r07-export-section-mutant-red.log`: deliberate removal of the fix; regression test fails.
- `r07-export-section-green.log`: focused viewer and model view suites, 33/33 pass.
- `r07-typecheck.log`: `npm run typecheck`, exit 0.

## Browser evidence

The headless Chromium journey uses only the bundled public Ruffles sample. It records a note, restores the model camera, downloads the model PNG at device scale factor 2, and checks the exported image and note font. The green journey has 10 passing checks and 8 screenshots across 1280x800 and 834x1112. The expected-red journey has one expected failure per viewport after deliberately removing section publication: both downloads remain valid PNGs, but have no recorded-view note and use the reconstruction filename.

See `steps/R-07.md`, the JSON result files under `browser/`, the screenshots under `runs/` and `runs-red-high-dpi-section-omitted/`, and the downloaded images under `exports/`. Every screenshot and all four exported PNGs were opened and inspected.

## Limits and proposed register wording

Assessment remains partial. This evidence covers saved-view note matching for the catalogued Ruffles reconstruction at the two required viewports with DPR 2. It does not prove lighting or weather settings, AI render parity, native rendering, production use, or a broad set of imported models.

PROPOSED REGISTER WORDING: `Partial: the catalogued reconstruction PNG publishes the active section along with the source, camera, display, visibility and selection state before deciding whether a saved-view note still matches. On the bundled public Ruffles sample at 1280x800 and 834x1112 with DPR 2, restoring the saved view then exporting includes the exact note. Removing section publication produces a valid reconstruction PNG without the note at both sizes. Lighting, weather and AI-render parity remain unproven.`

The register and coverage files remain chief-owned. Jev review remains pending; this proof does not change that status.
