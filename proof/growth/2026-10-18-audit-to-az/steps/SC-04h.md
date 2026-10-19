# SC-04h — source-line overlap review

## Requirement and scope

This slice adds a bounded first pass for T-08 / AF-04. It detects positive-length collinear overlap only between countable, assigned `run` or `sketch` length measurements in the same active project, exact non-sample drawing revision, sheet, and length takeoff item. The detector uses the source-page geometry already attached to each measurement; it does not interpret overlap as proof of duplication.

## Change

- Unresolved pairs keep both implicated quantities out of the relied-upon totals. The operator can confirm that both are distinct or exclude one as a duplicate. If any related pair is unresolved, the measurement remains held.
- Decisions are saved on that project and bound to the project, document ID and SHA-256, sheet, takeoff item, both entity IDs, and geometry fingerprints. A source, scope, assignment, or geometry change therefore creates a new unresolved pair instead of carrying a stale decision forward.
- Oversized or over-budget line sets fail closed: the affected set is held until a complete scan is possible.
- The summary CSV reports aggregate held/excluded measurement counts and quantities. The evidence CSV records each measurement's overlap status, partners, inclusion status, and held/excluded quantity.
- The Takeoff view provides the overlap decision controls and source-region links for each line.

## Verification

- `node --experimental-strip-types --test src/studio/takeoffItems.test.ts src/studio/TakeoffItemsView.test.ts`: 60 passed, 0 failed.
- `npm test`: 2,700 passed, 0 failed, 2 skipped across the repository checks and seven source-test batches. The A–Z count assertions pass with T-08 assessed as partial.
- `npm run typecheck`: exit 0.
- `npm run build:dev`: exit 0. Vite reports the existing large-chunk and Three.js dynamic-import warnings; no build error.
- ESLint on the changed TypeScript files: 0 errors. The stylesheet is ignored by the configured ESLint rules.
- A–Z generator: 375 requirements, 68 profiles, exit 0. T-08 is partial and unchecked; the headline reconciles to 106 / 375 state coverage (8 verified + 98 partial), with 249 gaps.
- `node --test planning/professional-coverage/audit-crosswalk.test.mjs`: 12 passed, 0 failed after the generated catalogue and checklist reconciliation were refreshed.
- `git diff --check`: exit 0.
- All overlap fixtures use synthetic geometry; no customer drawing or customer-derived output was used.
- No current browser screenshot or live visual assertion was available for this slice. See [browser check](../evidence-sc-04h-overlap-review/browser-check.md). T-08 stays unchecked under the visual-evidence tick rule.

The command output and exit records are in [SC-04h evidence](../evidence-sc-04h-overlap-review/).

## Remaining boundary

This does not cover area/count duplicate detection or cross-view takeoff reconciliation, and the geometric rule is limited to positive-length collinear line overlap. It is a partial T-08 contribution, not a claim that duplicate detection is complete.

## Checkpoint

`source-line-overlap-review`.
