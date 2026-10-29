# N-13 H1 - instrumentation and loop reproof

## Requirement and state

Acceptance: tag and loop changes propagate through affected documents.

Result remains partial and unchecked. This branch began at integration `d39b1ab417829f0332b68ac2ad2c8b7823e1dca2`; wave 23 integration `cc3e40ed7a9fc4be721f6495d37b63e5faa476b5` arrived during the work and was merged as `4997be5b175566d11aeec3b68d54625bf8e01a18` before final proof. The N-13 delta after cc3 is proof-only: H2 verifies its 107 added paths are confined to `proof/growth/2026-10-30-electrical-n13-reproof`. Inspection found no N-13 source-file changes between d39 and cc3. Final r5 browser evidence pins the current N-13 source files to cc3. The inherited final H0 source commit remains `71bda4aa266e38a0a691aced7b44542b66ecdde4` (schedule implementation `5d0d62c96d1f4cdd7c7c82a88d3131680d5415e7`; strict-input correction `df39999fcb75f2be632f1115327f507e204ae01e`).

The chief-owned checklist still records N-13 as partial and unchecked. The N-13 delta after cc3 changes no application source, source-test manifest, checklist or public coverage.

## Browser journey and hand check

The synthetic journey enters two typed instrument tags and one fixed-header CSV tag, records one loop and two typed document lines in two documents, previews `LT-101` to `LT-101A`, applies the exact rename and reloads. The preview names two affected lines across two documents. The replacement appears in the tag list, loop endpoint and both document lines; `LT-101X` remains distinct. The result remains draft and unverified.

Hand check: 2 typed tags + 1 imported tag = 3 tags; 1 loop; 2 lines in 2 documents; rename preview affects those same 2 lines in 2 documents. This is a count and propagation check; it does not validate an engineering calculation.

The final r5 expected-red run switches the five shared worksheet files to review parent `5a929941281d5a9770e71aaad9fa58a7abe50d8b`, which predates the N-13 schedule. The schedule-absent assertion passes at both required viewports. The green run restores files pinned to integration `cc3e40ed7a9fc4be721f6495d37b63e5faa476b5`; each source file hash matches its pinned blob.

| Page view | Expected red | Green | Captures |
|---|---:|---:|---:|
| Desktop 1280x800 | 4/4 checks | 10/10 checks | 3 red, 9 green |
| Tablet viewport 834x1112 | 1/1 check | 7/7 checks | 1 red, 7 green |

Zero browser errors were recorded. All 20 final r5 captures were opened and inspected. Every screenshot file, dimension and SHA-256 is recorded in the red and green manifests and individually linked in [steps/N-13.md](steps/N-13.md).

The earlier r1-r3 screenshots are retained as diagnostic history. Attempt r4 used the wrong clone-local URL, reached no page assertions and is retained in [the r4 log](browser-run-red-r4.log). Final r5 used the loopback URL `http://127.0.0.1:8128/` and passed.

## Multi-view audit

| View | Result |
|---|---|
| Desktop page | The 1280x800 red and green journeys above passed. |
| Phone frame | MVA frame 390x844 showed the absent schedule in red and saved draft result in green. Green app content is 390 px wide; result tables scroll internally with a visible hint. The surrounding workspace is 10 px wider than the frame. |
| Tablet frame | MVA frame 820x1180 showed the absent schedule in red and saved result in green; body and document have no horizontal overflow. |

The MVA phone and tablet states are separately named in the final desktop captures. The 834x1112 tablet journey is also exercised directly.

## Executed checks

- Historical red record: both instrumentation test files stopped at import with `ERR_MODULE_NOT_FOUND` because their implementation modules were absent; no behavior assertions ran in that record: [red instrumentation tests](../../2026-10-27-electrical-loops/h0/red-instrumentation-tests.log). The focused N-13 source tests passed 13/13 against the merged source pin: [focused test log](../h0/focused-tests-current-integration.log).
- `node scripts/run-src-tests.mjs`: exit 0; 5,514 tests across 14 suite summaries, 5,513 passed, 1 skipped, 0 failed: [source suite log](../h2/gates/source-tests.log).
- Exact `npx tsc --noEmit`: exit 0: [TypeScript log](../h2/gates/tsc-noEmit.log).
- `npm run build`: exit 0 under a Windows Job Object 20% hard CPU cap, read back before resume. The cap log records 32 logical processors and zero active job processes after exit. `DATABASE_URL` was unset, so the migration script reports its local skip. Vite emitted chunk-size and ineffective dynamic-import warnings: [build stdout](../h2/gates/npm-build.stdout.log), [build stderr](../h2/gates/npm-build.stderr.log), [cap record](../h2/gates/npm-build-cap.json).
- Planning and governance suites: 34/34 passed: [planning log](../h2/gates/planning-and-governance-tests.log).
- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired/unpinned; 40 partial rows pinned, 2 fresh and 38 stale. `node scripts/proof-expiry.mjs --register`: 50 ticked rows outside the pricing-rows package current, 0 expired. No ticked row expired: [default expiry](../h2/gates/proof-expiry.log), [register expiry](../h2/gates/proof-expiry-register.log).
- `npm ci` was run in this clean clone because `node_modules` was absent, under the user's explicit authorization: [install log](../setup/npm-ci.log). No other package installation was run.
- The loopback browser server lifecycle is recorded at [start](dev-server-process-r4.json) and [stop](dev-server-stop-r4.json); port 8128 is free.

## Remaining limits

Inputs are synthetic or typed by the user. There is no drawing-file or native loop-diagram parsing, installed instrument or wiring check, process validation, encoded standard, safety or compliance conclusion, or qualified engineering review. The result remains draft and unverified. No production, native-app or hardware claim is made.

