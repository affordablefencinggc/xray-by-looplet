# C-03 combined merge re-proof

Tested branch: feature/exchange-wave43-reprove. Tested commit: c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. No source changed.

The byte-identical object-snap acceptance harness passed at desktop 1280x800 and tablet 834x1112 on the exact combined merge tip. In each viewport it checked four off-target snaps (midpoint, intersection, endpoint and perpendicular), all eight pointer picks, and all four saved drawn-line endpoints. There is no explicit check counter in this harness; no check total is invented. Browser errors: zero.

All 10 acceptance PNGs and four supplemental audit PNGs were opened individually. The desktop and tablet status bars show the expected coordinates: midpoint (0,0), intersection (1500,0), endpoint (-3000,0), and perpendicular (2500,0) mm. The final stored lines retain the snapped endpoints.

The supplemental MVA screenshots show desktop/tablet alongside phone 390x844 and embedded tablet 820x1180 frames, but the frames were still displaying Opening your workspace / Checking saved work. They do not establish feature behavior inside those frames. Direct tablet acceptance passed; embedded phone/tablet feature verification is incomplete. Audit injection is in a separate preload file; acceptance harness bytes are unchanged.

Infrastructure history: initial attempts found no listener; a later Vite server crashed with EBUSY while watching the browser cookie file inside .codex-temp. Browser TEMP/TMP was moved to the clone's node_modules/.cache, excluded by Vite. The final acceptance ran on port 8136 after the server served the app. Failed startup logs are retained separately; they are not feature failures.

Harness origin and matching SHA-256: browser/harness-copy-sha256.json. Full browser evidence and command log: browser/. Captures: runs/. Synthetic local-development data only. No production, native, hardware or owner-approval claim. Jev review pending; register edits belong to the chief.

This is a proof-only request: no feature was implemented and no deliberate source break was introduced on the mandated immutable tested tip.

## Combined gates

On the exact combined merge tip: source tests 5824 passed, 1 skipped, 0 failed (5825 total); exact npx tsc --noEmit exit 0; planning 34/34; npm run build exit 0 under a Windows Job Object CPU hard cap of 20 percent, established before the suspended process resumed. DATABASE_URL was unset and migration was skipped. Python engine source was not changed, so its suite was not run. Raw logs and gates-summary.json are in browser/.

Default expiry reports 20 current, 0 expired, 0 unpinned. Register expiry reports 56 ticked rows outside pricing-rows: 43 current and the expected 13 expired pins. The passing combined re-proofs in these folders are supplied for the chief to re-pin; this branch does not edit the register or claim that the existing register pins are current.

All 156 captures across the thirteen folders were individually opened; 138 are final acceptance captures and 18 are supplemental/earlier audit captures. Library hashes for every capture are present. The package validator confirms all thirteen exact pin lines and the byte-identical harness copies. See browser/package-validation.json and browser/combined-summary.json. Process cleanup and the two policy-blocked remaining cache folders are recorded in browser/process-cleanup.json.

Pin: Code commit c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/architect.test.ts`. Re-proof: proof/growth/2026-10-31-wave43-reprove-C-03/README.md.
