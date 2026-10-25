# Delivery: Topic 2 N-01 label fit round 2

## Branch and tip

- Branch: `feature/electrical-n01-label-fit-2`.
- Integration `7ac84f09f4dc6519b1ef9dca7b0d626530f43575` was merged without conflict by `cd3841c41b68ff6a1adf6134d4ac830d086b7146`.
- Code and merged-tip gate base: `cd3841c41b68ff6a1adf6134d4ac830d086b7146`.
- Branch tip before this delivery record: `1fe97614be1b2fdad8a790c38f380ec7eb6189de`. The final tip including this record will be in the coordination outbox.
- Commits: review `604b4e92ebdd075db76a9542b5678d9f5f2b589c`; H0 `7a76800d13ca8618450fbcad2ef1acc45f698753`; Topic 2 wording correction `e04d58df5988a6dfd9f0231fb90c878d4a22bda1`; H1 `8e7f8b72bb87730a746716358a91ddc3105b30a0`; H2 `bf3665b8347fb71ea4370a1af197f215e088da37`; merged-tip gates `88a571a55536b7f90a9fc18802337a3ec0280a41`; merged-tip browser replay `dda40ebc5084ceab8069055a93969a56aca3664d`; step count correction `2ee13a7e5f196b182028a9729351f9e4fdfa458e`; and load-total self-walk assertions `1fe97614be1b2fdad8a790c38f380ec7eb6189de`.

## Row state

| Row | Before | After | Result |
| --- | --- | --- | --- |
| N-01 | partial, unchecked | partial, unchecked | Label fitting is corrected and measured. Source drawing/CAD extraction and reconciliation, an alias model, an independent calculation check, and qualified electrical review remain absent. |

This wave did not tick N-01; its current checklist entry remains unchecked and partial. The project countdown remains 57 of 375 rows verified (15.2 percent).

## Change

The SVG fitter now measures each character with Helvetica AFM advances in 1/1000 em for its Arial-compatible SVG face. Unknown code points use the conservative 1000-unit width. Label priority keeps the load quantity or way number first, circuit identity next, and board context last. Long identities shorten in the middle to retain their beginning and ending characters. SVG `textLength` and `lengthAdjust="spacingAndGlyphs"` clamp the remaining overrun, with clip paths retained. The SVG title continues to hold the full label.

The review also found that `codex-work/TOPIC-2-electrical.md` still said that no diagram was drawn. Commit `e04d58df` corrects it: the diagram is drafted from typed and CSV-imported records, with source drawing/CAD reconciliation, aliases, and qualified review still missing.

## Browser proof and evidence

- Red Walk 38 on unchanged source `819f79558d740ca03122a06b36583f60bdcfac9c`: 82 measured text lines per viewport and 22 text-area overruns across desktop 1280x800 and tablet 834x1112; 0 page, console, and HTTP errors.
- Green H1 Walk 38 on H0: 82 lines per viewport and 0 overruns across 164 measured text lines; 0 page, console, and HTTP errors. The load quantity, way number, four required strings, and full titles passed.
- Merged-tip Walk 38 replay on `cd3841c41b68ff6a1adf6134d4ac830d086b7146`: 82 lines at each viewport, 0 overruns, 0 page/console errors, 0 HTTP errors, and the required label checks passed. The diagram source and its tests were unchanged by the integration merge.
- The synthetic browser fixture displays each of its 8 supplied load labels exactly once. Their hand-summed total is 22.6 kW. The missing SPR-4 load is shown as unknown; unlisted circuit X-9 and board-only DB-9 are named on the diagram.
- All 8 original red/green captures and all 4 merged-tip captures were opened and visually inspected. The merged-tip captures are hash-pinned in `proof/growth/2026-10-26-n01-label-fit-2/post-merge/browser-green/verification.log`.
- Detailed step record: `proof/growth/2026-10-26-n01-label-fit-2/steps/N-01.md`. Commit-pinned H2 verifier and output: `proof/growth/2026-10-26-n01-label-fit-2/h2/verify.mjs` and `h2/verification.log`.

## Gates

On merged code tip `cd3841c41b68ff6a1adf6134d4ac830d086b7146`:

- Focused red baseline: 11 passed, 3 failed out of 14; failures included the clipped load quantity and missing textLength clamp.
- Focused H0 tests: 14 passed, 0 failed.
- `npx tsc --noEmit`: pass.
- `node scripts/run-src-tests.mjs`: 12 batches, 4,222 passed, 0 failed, 1 skipped out of 4,223.
- Required professional-coverage and coordination suites: 34 passed, 0 failed.
- `node scripts/with-app-env.mjs vite build`: exit 0. DANS1 was unreachable by WinRM and ICMP from this host, so the authorized local fallback ran on DANIELS with a Windows Job Object 20 percent aggregate CPU hard cap. The cap was read back before the build resumed; no job processes remained at exit. Evidence is in `proof/growth/2026-10-26-n01-label-fit-2/post-merge/web-build-cap.json` and the adjacent build logs.
- `node scripts/proof-expiry.mjs`: 15 verified rows current, 43 partial rows fresh, 0 stale, and 0 unpinned.
- `node scripts/build-countdown.mjs`: 57 verified of 375, 318 remaining.

Logs are under `proof/growth/2026-10-26-n01-label-fit-2/post-merge/`.

## Self-walk

- Replayed the synthetic Walk 38 records at both required viewport sizes. The browser fixture includes wide capital-heavy IDs, the 7.5 kW kitchen label, the Way 3 label, and the wide board label. The 14 focused unit regressions separately check IDs that share a prefix and differ only at their final character. All tested text stays within its node, and the full title remains available.
- Checked the SVG text data after the merged-tip browser run: each supplied load occurs once and the displayed values sum to 22.6 kW. X-9 is marked unlisted, DB-9 is marked as a board record without a listed circuit, and SPR-4 keeps its absent load explicitly unknown.
- The merged-tip source suite includes the N-01 module tests for empty, duplicate, and ambiguous rename refusal; load-once diagram accounting; long labels; and the textLength backstop. Those module regressions passed within the 4,222-test run. This typography follow-up did not change CSV parsing, persistence, or undo behavior, and does not claim a new interactive self-walk of those flows.
- The browser screenshots show both ends of the diagram scroller. The result component supplies the guidance text `Scroll sideways inside this diagram to see every node.` No phone captures were made.

## Shared files and decisions

- Directly touched shared topic file: `codex-work/TOPIC-2-electrical.md`. The checklist and generated coverage files were not changed by this wave.
- The required integration merge also brought in other branches' committed files; those changes were not authored by this wave.
- Keep N-01 partial and unchecked: the diagram still depends on typed or CSV-imported identities and is not reconciled against source drawings or CAD. There is no alias model, independent calculation check, or qualified electrical review.
- No standard or manufacturer values were introduced. Fixtures are synthetic. No compliance, safety, permission, construction, native, hardware, deployment, or production acceptance is claimed.
- The local build emitted non-fatal dynamic-import, chunk-size, deprecation, and child-process warnings; it exited 0.
- Qualified electrical review remains pending. Independent delivery-content review requests and receipts are retained under `proof/growth/2026-10-26-n01-label-fit-2/review/`; those records are not electrical engineering sign-off.
