# N-06 current integration follow-up: wave 37

**Result:** partial remains partial and unchecked. This follow-up re-merges the latest integration into the existing N-06 branch and refreshes its proof. It does not add another electrical capability.

## Pins and source scope

- Branch: `feature/electrical-n06-current-reproof`
- Evidence checkpoint: `c30e4edc29bee991854f297fd47a881b235c0372` contains the proof bundle and passing final verifier output; the branch will be pushed normally after the final content review, and the DELIVERED line will identify the verified pushed tip.
- Latest integration: `fc71102a1374439e231b718ada88f31e5c488af6` (wave 37); it contains the requested wave-29 commit `7683fbe5d2223dae570a744277ac999d5ba56e5d`.
- Merge commit: `a80f0cce41457f1822f4e7315bc7d1985fcb11c1`, with the N-06 reproof branch as first parent and wave 37 as second parent.
- N-06 implementation/code pin: `c74e349fc798c04ad8b9be0b3e303b9dbaa3b04f`.
- All eight N-06 source and test paths are byte-identical to the code pin. Wave 37 changed the three shared CSV importer error renderers; the N-06 code and tests did not change. The prior N-06 H2 verifier remains recorded at `h2/verification.log`; H3 adds a fresh integration and browser check.

The current integration branch still lacks the N-06 criteria-document links. The H3 expected-red run switched the five N-06 runtime files to the latest integration versions, then restored the branch source byte-for-byte. The green run exercised the N-06 implementation on the merged tip. Source-switch backup and restore records are in this folder; temporary source backups remained inside the clone.

## Browser proof

- Expected-red: 10 passing absence assertions and 8 captures at desktop 1280x800, phone 390x844 and tablet 834x1112.
- Green: 13 passing behavior assertions and 17 captures at the same three direct viewports. The journey saved and reloaded the synthetic criteria document and both links.
- All 25 final captures were opened and read; see `capture-review.md`. The expected-red and green results JSON files carry capture hashes and dimensions. `verify-wave37.mjs` checks each retained PNG against those values.
- Both runs recorded 0 browser errors, 0 failed responses and 0 unexpected request failures. Expected best-effort pricing-research GET cancellations were 3 in expected-red and 6 in green.
- The desktop captures also include draggable MVA phone and tablet frames. The result JSON records `access=read-only` and `hydrated=false`; the green frame body text is “Project is currently open in another window (Read-Only Mode).” The frames do not render the N-06 screen, so no N-06 visual or interaction check is claimed inside them. `WorkspaceStartup.tsx` mounts editing only while a workspace session is exclusive; `workspaceRecoveryScreen.ts` displays the read-only state when another window holds the lease. This is a frame limitation. No takeover was attempted. Direct phone and tablet runs exercised the feature and found no horizontal overflow.
- One initial setup attempt did not source-switch the baseline and stopped before browser interaction. The next cold SSR navigation timed out and the source restore still completed byte-for-byte. After the route warmed, the final expected-red and green runs passed. Both earlier attempts and their logs are retained separately.

The data is synthetic. `0.4 ohm` is a user-entered expected criterion, not a measurement or standards value. The app stores user-reported review status, reviewer reference and date. It does not read the document, verify the reviewer or the qualified review, judge a measured test result, select conductors, design lightning protection or establish safety or compliance.

## Gates on the merged branch

- Focused electrical tests: 102/102 passed.
- `node scripts/run-src-tests.mjs`: 15 batches, 5,781 tests; 5,780 passed, 1 skipped, 0 failed.
- Planning tests: 34/34 passed.
- `npx tsc --noEmit`: exit 0.
- Local foreground `npm run build`: exit 0. `DATABASE_URL` was unset, so migration skipped. This is not a DANS1 build-worker result.
- `node scripts/proof-expiry.mjs`: 20 verified rows current, 0 expired, 0 unpinned; 38 partial rows with pins, 2 fresh and 36 stale.
- `node scripts/proof-expiry.mjs --register`: the log covers 56 ticked rows outside the pricing-rows package; 56 current, 0 expired. This command output does not report the pricing-rows package.
- No package was installed. This N-06 follow-up did not edit the register, generated coverage or source-test manifest.
- The task-owned Vite listener on loopback port 8145 was stopped after the browser runs; `vite-owner.json` records the process identity and cleanup.

Logs, browser results and the verifier are in this `h3/` folder. Run `node proof/growth/2026-10-30-electrical-n06-current-reproof/h3/verify-wave37.mjs` to check the integration pin, source restoration, test summaries, expiry summaries, capture hashes and dimensions, plus the MVA read-only, unhydrated lock-screen state.

## Content review

Jev model review receipt r6: approve, lowest confidence 0.46. The exact request and response are `review/jev-n06-wave37-r6-request.json` and `review/jev-n06-wave37-r6-receipt.json`. This is a content review only, not owner approval or electrical sign-off.

Review r7 returned `revise` on accuracy and actionability; review r8 returned `revise` on accuracy; review r9 returned `revise` on test/browser counts. Their responses contain no explanatory text. Investigating r8 found the MVA frames were unhydrated lock screens, not N-06 views. Investigating r9 found that the expiry command output covers 56 ticked rows outside the pricing-rows package; an earlier summary had overgeneralized this as all ticked register rows. The README and delivery note now limit the claim to the checked subset, and the verifier reports that subset explicitly. No N-06 visual or interaction check is claimed inside MVA frames. The r10 exact-content review returned approve for all eight checks.

Jev model review receipt r10: approve, lowest confidence 0.25. The request and response are `review/jev-n06-wave37-r10-request.json` and `review/jev-n06-wave37-r10-receipt.json`. This is a content review only, not owner approval or electrical sign-off. Requests and receipts r6-r10 are retained under `review/`. The chief-owned register remains `Jev review pending` until Daniel says a model receipt counts.

N-06 stays partial and unchecked. A criteria document, reviewer identity, measured test result and lightning-protection design were not independently validated. No engineering, safety, standards, compliance, production, native or hardware claim is made. The register remains `Jev review pending` until Daniel says a model review receipt counts.
