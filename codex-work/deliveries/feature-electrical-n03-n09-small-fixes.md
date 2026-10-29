# Delivery: feature/electrical-n03-n09-small-fixes

Branch: `feature/electrical-n03-n09-small-fixes`.

The branch carries the previously delivered N-04 branch tip `417a5dc215fa0bc31bbb32a88f27c89a9cadd5c0` as an ancestor, then merges the latest integration tip `07a71cc8db27767c271dc31b47a77cfc414f8853` at `96104fb3fff60265a4c282c17e04522c325eeb8a`. N-04 is not re-listed as work in this delivery. The final branch tip is the SHA in the two DELIVERED lines in `C:\repos\xray-coordination\codex-outbox.md`.

## Rows and boundaries

| Row | State before | State after | Delivery |
|---|---|---|---|
| N-03 cable sizing and voltage drop | partial | partial | No electrical application source changed. The current merged worksheet passes the desktop circuit-table fit and desktop horizontal voltage-result scroll checks; the tablet circuit table scrolls within its region. Synthetic arithmetic was hand-checked. The row remains partial because no user-supplied cable table, independent electrical case or qualified review was provided. |
| N-09 controls, PLC and I/O schedules | partial | partial | Repeated exact device/terminal pairs now produce an actionable, sourced finding listing the tags and channels. The same terminal label on another device remains allowed. Existing duplicate-tag and duplicate-device/channel checks remain. This is still an unverified supplied-record check, not a PLC or wiring validation. |

The register, coverage output and test manifest were not edited by this branch. The integration merge brought the chief's latest register changes. N-03 and N-09 remain partial, and both register entries still say Jev review pending. A fresh headless browser run now measures the N-03 desktop circuit table fitting its region; the existing N-03 register text also retains an earlier supplemental raw-CDP fit failure. The chief should decide whether that old note still describes an open boundary. It was not changed here.

## Checkpoints

- N-03 H0 `71356ea908f8f73b247e0154fd352f96cc5ba91d`, H1 `ea7c7f59b10103641f30d397f94ac9a42b39d365`, H2 `6dac665c4cc2e0a390c43d896ffe44eb0d10d3bd`.
- N-09 H0 tests `2b607330115acd1e3a55de8b42490a3191bc5ad0`, H0 browser `c4112d8e52373cd4746c07b4ffaf2d4f62829486`, H1 code `8c390d94c7c9bcdbd2c9068689f4e78b3663223d`, H1 proof `bc182392872c1c4d64fc70458f5747727a9076b6`, H2 `4a7277402e9a5c61ec5a410207b405c94a2dec0d`.
- Post-merge green browser runs at code source commit `96104fb3fff60265a4c282c17e04522c325eeb8a` are in `proof/growth/2026-10-29-electrical-small-fixes/delivery/post-merge/`.

## Gates on the merged tip

- Full source tests: 14 batches, 5,336 passed, 1 skipped, 0 failed. Log: `proof/growth/2026-10-29-electrical-small-fixes/delivery/post-merge/full-source-tests.log`.
- Real `npx tsc --noEmit`: exit 0. Log: `proof/growth/2026-10-29-electrical-small-fixes/delivery/post-merge/typecheck.log`.
- `node scripts/proof-expiry.mjs --register`: exit 0; 15 verified rows current, 0 expired; all 45 ticked rows current, 0 expired. No ticked row expired. The report separately lists 40 stale partial proofs; their register status remains partial. Log: `proof/growth/2026-10-29-electrical-small-fixes/delivery/post-merge/proof-expiry-register.log`.
- N-03 post-merge browser: 11/11 checks pass at 1280x800 and 834x1112; 7 captures; 0 browser or page errors. H0 expected-red intentionally forces the desktop table to 1120 px and records the expected fit assertion failure by 624 px.
- N-09 post-merge browser: 12/12 checks pass at 1280x800 and 834x1112; 5 captures; 0 browser or page errors. H0 unit tests failed in the two expected missing-behaviour checks (24 passed, 2 failed), and the H0 browser showed four missing-finding/note checks across the two viewports. Focused H1 tests: 26 passed, 0 failed.
- All 12 post-merge green captures were opened and read. The desktop multi-view audit frame displayed Read-Only Mode; no frame controls were used. Each worksheet was separately checked at the requested desktop and tablet sizes.
- N-03 manual arithmetic: `10 mV/A/m × 10 A × 10 m ÷ 1000 = 1 V`; `1 V ÷ 230 V × 100 = 0.4347826…%`, displayed as `0.4348%`; the entered limit was `2%`. These were synthetic values, not a supplied cable table.
- N-09 manual identity check: both rows use `PLC-SYN-1` / `TB-SYN-1`; tags `AI-101` and `AI-102`, channels `AI-SYN-01` and `AI-SYN-02`, and sources rows 2 and 3 are distinct. No derived electrical quantity is used.

## Decisions and limits

- The chief retains ownership of the register. The review receipt is not represented as owner approval; the register stays Jev review pending until Daniel says otherwise.
- The proof records synthetic typed values only. No real cable suitability, PLC project, installed wiring, hardware, standard, safety, compliance or qualified-review claim is made.
- Browser result JSON records `sourceTreeClean=false` because exploratory harness-calibration outputs were preserved in this clone. The committed result entries identify their exact tested source commits and SHA-256 hashes; all captures listed as delivery evidence were inspected.
- The local Vite server on `127.0.0.1:8112` was stopped after the post-merge captures. It emitted the `THREE.WebGLShadowMap: PCFSoftShadowMap has been deprecated` warning during rendering; the browser proof error arrays were empty.

## Evidence index

- N-03 H0/H1/H2: `proof/growth/2026-10-29-electrical-small-fixes/n03/`.
- N-09 H0/H1/H2: `proof/growth/2026-10-29-electrical-small-fixes/n09/`.
- Merged-tip browser runs and gate logs: `proof/growth/2026-10-29-electrical-small-fixes/delivery/post-merge/`.
- The local Jev content-review receipt is recorded at `proof/growth/2026-10-29-electrical-small-fixes/review/jev-small-fixes-r4-receipt.json`; it does not change the register's Jev review pending status.
