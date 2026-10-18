# SC-01h — Preserve compound audit acceptance in the A–Z crosswalk

**Status:** verified as a scoped crosswalk correction; no requirement state or checkbox changed.

## Scope

- Keep each cited generalized audit criterion explicit in both the grouped finding and the uncovered-acceptance text.
- Correct four compound notes: authored design edits must be versioned and attributable; surveyed and interpreted site data remain separate layers; visualized model parts expose quantity basis; construction sequences are animated as well as reversible and cumulative.
- Regenerate the in-app report and JSON from the reviewed source. Preserve the 375 requirements, 68 profiles, reviewed assessment states, and current checkmarks.

## Verification

- `node --test planning/professional-coverage/audit-crosswalk.test.mjs` — 10/10 passed, including explicit regression assertions for all four criteria.
- `node planning/professional-coverage/generate.mjs` — 28 categories, 375 requirements, 68 profiles, 58 audit notes, 109 positional references.
- The generated summary remains 96 direct links and 328 related links; uncovered gaps increase from 59 to 61 because AF-03 and AF-22 each preserve a separate uncovered requirement.
- `evidence-sc-01h/browser-results.json` — public report returned HTTP 200; rendered AF-28 includes the animation criterion; 375 requirements / 5 checked / 68 profiles / 5 verified; mobile document width 390px with the crosswalk table scrolling inside its labelled region; no browser errors.
- Inspected `crosswalk-af28-desktop.png` and `crosswalk-mobile.png`; these show only the generated generalized report. No project drawing or customer screenshot was opened.
- Rechecked the current source-register view separately in `evidence-sc-01h/register-current/browser-results.json` using only `Synthetic-A101-P1.svg`; desktop/mobile theme is cream, radio inputs are 18px, there is no overflow, and there are no browser errors. This confirms the screenshot's dark treatment is no longer the current 8080 preview output.
- `git diff --check` passes.

## Boundary

This crosswalk precision fix does not implement the mapped product gaps and does not satisfy a feature acceptance row. No A–Z item was newly checked. The mapping still uses positional audit labels because the source audit supplied no stable IDs.
