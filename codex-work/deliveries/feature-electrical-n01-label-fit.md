# Delivery: N-01 label fit follow-up

## Branch and row

Branch: feature/electrical-n01-label-fit.
Pinned H2 code and proof tip before this delivery note: 3cef119f (full commit 3cef119f2a45c1b6568f28d8857698c8af78b1cd).
Starting baseline: 33a8f43c5a2a2509746b9cead1abc6ac14b872ef.
Integration tip 18572b27e770660e2fb61031e30dddfd90b86224 was merged by 0fc221daa84c95a2a22c44afeea4fe6c8ae0780b; it added checker walk 37 evidence only.
N-01 remains partial and unchecked (partial -> partial). The verified count remains 57 of 375.

## Checkpoints

- Fresh review: 54e84dabc51843b12611735e362e31f3410deadc.
- H0 code: 460041f49fb17a0cb43e2b2c0c3c2fe30950efbc.
- H0 focused test log: 0a3cdb7d044fb038be41cb11532e36cec19ad77c.
- H1 browser proof: f3cbb9dc805120f1922cf305b6aaa5ac161dc44f.
- H2 verifier and gate record: 3cef119f2a45c1b6568f28d8857698c8af78b1cd.
- Red browser baseline: 33a8f43c5a2a2509746b9cead1abc6ac14b872ef.

## Changes

The single-line diagram estimates Arial SVG text width from font size using a 0.53 em average glyph width and a 4 px margin. It keeps a label whole when that estimate fits, and only shortens its descriptive part when needed, preserving the final circuit id when it fits and the full label in the SVG title. The source node grows from 190 px to 198 px and the way node from 170 px to 200 px; circuit and load nodes move to x=652 and x=872 to retain spacing inside the 1100 px canvas.

## Proof and gates

- Review: proof/growth/2026-10-26-n01-label-fit/review/REVIEW-label-fit.md.
- H1 step: proof/growth/2026-10-26-n01-label-fit/steps/N-01.md.
- Browser harness and machine results: proof/growth/2026-10-26-n01-label-fit/n01-label-fit.mjs, N-01-red.json, and N-01-green.json.
- The expected-red baseline had 8 passing and 4 failing focused tests; the corrected code passed 12/12.
- At desktop 1280x800 and tablet 834x1112, red showed each of the five fitting labels shortened. Green showed all five whole, kept LONG-1 on a genuinely overlong synthetic label, and kept the full text in its title. Each run passed 9/9 checks and measured 27 SVG labels; browser errors and failed HTTP requests were zero.
- Four red/green PNG captures were inspected and are hash- and dimension-checked by proof/growth/2026-10-26-n01-label-fit/verify.mjs. H2 record: proof/growth/2026-10-26-n01-label-fit/h2/verification.log.
- npx tsc --noEmit: pass.
- node scripts/run-src-tests.mjs: pass, 229 tests in 12 batches.
- Required planning suites: 34 passed, 0 failed.
- Production web build through scripts/with-app-env.mjs: pass. DANS1 SSH authentication was unavailable, so the local fallback used a Windows Job Object hard cap at 20 percent aggregate CPU. The child ran below normal priority, stayed in the capped job, and its descendants were drained. The build reports the existing ineffective dynamic-import and large-chunk warnings.
- node scripts/proof-expiry.mjs: pass after the integration merge and H2 commit; 15 verified rows current, 0 expired, 0 unpinned; 43 partial proof records fresh.
- node scripts/build-countdown.mjs: 57 verified rows; N-01 is still partial and unchecked.

## Self-walk

- "Way 1 on SB-2 - PMP-3" remained whole at 130.25 px in 182 px available.
- "Way not assigned - SPR-4" remained whole at 147.59 px in 182 px available.
- "Way 5 on SB-2 - X-9" remained whole at 112.25 px in 182 px available.
- "Ways MB-1 2, MB-1 3 - LGT-2" remained whole at 164.25 px in 182 px available.
- "Source - KITCHEN-RANGE-OV" remained whole at 173.34 px in 180 px available.
- "Way 4 on BOARD-WITH-AN-OVERLONG-SYNTHETIC-NAME - LONG-1" displayed as "Way 4 on BOARD-... - LONG-1"; the full title and id remain available.
- All 27 SVG labels fit their measured node clips at both sizes. The sideways-scroll note remained visible and the page width did not overflow.
- I inspected the four red and green desktop/tablet captures. The red captures show the baseline over-shortening; the green captures show complete fitting labels and the clipped long description.

## Shared files and decisions

LOOPLET_BRANCH_RELEASE_LEDGER.md records this branch. The checklist row, walkthrough, validation, crosswalk, and generated coverage files were not edited for this follow-up. No register row was ticked or regenerated.

The conservative decision is to keep N-01 partial. This follow-up only repairs measured label fit in the existing SVG diagram. It does not prove source drawing or CAD extraction, reconciliation to an installation, aliases, independent electrical calculations, qualified electrical review, standards-based design, or fitness for construction. Jev review remains pending. No standard values are encoded and no compliance, production, native, or hardware claim is made. Browser proof uses synthetic records only.

## Delivery state

The branch is intended for publication as a feature ref only. It has not been merged into the shared working tree.
