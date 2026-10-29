# N-13 H1 - instrumentation and loop reproof

## Requirement and state

Acceptance: tag and loop changes propagate through affected documents.

Result remains partial and unchecked. This branch refreshes the proof on integration commit `d39b1ab417829f0332b68ac2ad2c8b7823e1dca2`; it changes no application source, test manifest, register or public coverage. H0 source is inherited, with final H0 layout commit `71bda4aa266e38a0a691aced7b44542b66ecdde4` (schedule implementation `5d0d62c96d1f4cdd7c7c82a88d3131680d5415e7`; strict-input correction `df39999fcb75f2be632f1115327f507e204ae01e`).

The checklist already records N-13 as partial and unchecked. The exact current row is not edited here. N-13 source test suites were present in the source-test manifest at the integration pin.

## Browser journey and hand check

The synthetic journey enters two typed instrument tags and one fixed-header CSV tag, records one loop and two typed document lines in two documents, previews `LT-101` to `LT-101A`, applies the exact rename and reloads. The preview names two affected lines across two documents. The new identifier appears in the tag list, loop endpoint and both document lines; `LT-101X` remains distinct. The result remains draft and unverified.

Hand check: 2 typed tags + 1 imported tag = 3 tags; 1 loop; 2 lines in 2 documents; rename preview affects those same 2 lines in 2 documents. No engineering numeric calculation is made.

The expected-red run switches the five shared worksheet files to review parent `5a929941281d5a9770e71aaad9fa58a7abe50d8b`, which predates the N-13 schedule. The schedule-absent assertion passes at both required viewports. The green run restores the working-tree files pinned to `d39b1ab417829f0332b68ac2ad2c8b7823e1dca2`; the JSON records matching SHA-256 hashes for each source file.

| Page view | Expected red | Green | Captures |
|---|---:|---:|---:|
| Desktop 1280x800 | 4/4 checks | 10/10 checks | 3 red, 9 green |
| Tablet viewport 834x1112 | 1/1 check | 7/7 checks | 1 red, 7 green |

Zero browser errors were recorded. The 20 final r3 captures were opened and inspected. Each filename and SHA-256 is in the result JSON; links to all captures are in [steps/N-13.md](steps/N-13.md). Earlier r1 and r2 harness attempts remain diagnostic records; r3 is the final browser evidence.

## Multi-view audit

| View | Result |
|---|---|
| Desktop page | The 1280x800 red and green journeys above passed. |
| Phone frame | MVA frame 390x844 showed the absent schedule in red and saved draft result in green. On green, the workspace surrounding the app content is 10 px wider than the frame; the document remains 390 px wide and result tables scroll internally with a visible hint. |
| Tablet frame | MVA frame 820x1180 showed the absent schedule in red and the saved result in green; body and document have no horizontal overflow. |

The MVA phone and tablet states are captured in the desktop screenshots and described individually in the red and green JSON manifests. The separate 834x1112 tablet journey is also exercised directly.

## Executed checks

- Historical tests-first red evidence for the H0 source change: [red instrumentation tests](../2026-10-27-electrical-loops/h0/red-instrumentation-tests.log). The current integration focused source tests passed 13/13: [focused test log](../h0/focused-tests-current-integration.log).
- `node scripts/run-src-tests.mjs`: exit 0; 5,505 tests across 14 suite summaries, 5,504 passed, 1 skipped, 0 failed: [source suite log](../h2/gates/source-tests.log).
- Exact `npx tsc --noEmit`: exit 0: [TypeScript log](../h2/gates/tsc-noEmit.log).
- `npm run build`: exit 0 under a Windows Job Object 20% hard CPU cap, read back before resume. The cap log records 32 logical processors and zero active job processes after exit. `DATABASE_URL` was unset, so the migration script reports its documented local skip. Vite emitted chunk-size and ineffective dynamic-import warnings: [build stdout](../h2/gates/npm-build.stdout.log), [build stderr](../h2/gates/npm-build.stderr.log), [cap record](../h2/gates/npm-build-cap.json).
- Planning and governance suites: 34/34 passed: [planning log](../h2/gates/planning-and-governance-tests.log).
- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired/unpinned; 40 partial rows pinned, 2 fresh and 38 stale. `node scripts/proof-expiry.mjs --register`: 50 ticked rows outside the pricing-rows package current, 0 expired. No ticked row expired: [default expiry](../h2/gates/proof-expiry.log), [register expiry](../h2/gates/proof-expiry-register.log).
- `npm ci` was run in this clean clone because `node_modules` was absent, under the user's explicit authorization: [install log](../setup/npm-ci.log). No other package installation was run.
- The browser server was task-owned, loopback-only and stopped after proof. The exact process record and stop confirmation are [here](dev-server-process.json) and [here](dev-server-stop.json).

## Remaining limits

Inputs are synthetic or typed by the user. There is no drawing-file or native loop-diagram parsing, installed instrument or wiring check, process validation, encoded standard, safety or compliance conclusion, or qualified engineering review. The result remains draft and unverified. No production, native-app or hardware claim is made.
