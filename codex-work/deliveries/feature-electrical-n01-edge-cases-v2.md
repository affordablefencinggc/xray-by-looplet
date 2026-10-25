# Delivery: N-01 diagram edge-case follow-up

Branch: `feature/electrical-n01-edge-cases-v2`.

Source and proof tip before this delivery note: `5ba339cc615291386ef9442ff82e750d0285295a` (`proof(N-01): exercise duplicate-source rename refusal`). The final branch tip will include this note commit.

Integration `f96b1f6abcd3dcf71a0f777247d69223ce861659` was merged into the feature branch as `571bffc530d53b9a6bf5b33935e9c8bf1299ffbd` before the final gates.

## Row state

| Row | Before | After | Outcome |
| --- | --- | --- | --- |
| N-01 | partial | partial | Follow-up defects are fixed and demonstrated; source-linked extraction and independent electrical review remain open. The row is unchecked. |

The verified count remains 56 of 375. No row was ticked by this wave.

## Changes

- Refused blank and duplicate destination renames without changing the old registry row or linked records. A separate synthetic direct check also exercised refusal when the existing source id is duplicated; that case is not covered by the browser journey or persisted source test. The panel now uses a controlled rename edit and presents a plain refusal message.
- Built the diagram from unique supplied circuit loads and boards, avoiding duplicated loads for multi-way circuits. Added schedule-only circuit and board notes, a diagram-to-schedule load total, the supplied phase label, full SVG titles for long ids, a 300-unique-row limit, and a visible sideways-scroll instruction.
- Expanded the existing diagram unit suite to cover these edge cases. No new test suite or manifest line was needed.
- Added headless red and green browser evidence at desktop 1280x800 and tablet 834x1112, plus commit-pinned H2 verification.
- Kept the register row partial and refreshed the generated industry coverage without changing the verified count.

## Commits

- Fresh review: `d7e6f80ad1071565f5b0361028a2a0c78571339f`.
- H0 code: `4566357798ac21137b490f2b3de1964899e1a51e`.
- H0 expected-red log whitespace correction: `540f23b0fd13a0085ef4ecc054b47c2d7065c478`.
- H1 proof and partial row update: `472fb4d725e1195a1c8c4ef32ce6948e52f3ca44`.
- H2 verifier: `153c74df7c03db75f07f76e497c2458f31215bb9`.
- H2 post-merge gate and DANS1 evidence supplement: `3776da7aba29b96f5f12cf96946a5d47828c7af4`.
- DANS1 web-only scope correction: `7a08957eb9a38356f2bab44e365bf82854f2ea1f`.
- Duplicate-source rename refusal check: `5ba339cc615291386ef9442ff82e750d0285295a`.
- Latest integration merge before delivery: `571bffc530d53b9a6bf5b33935e9c8bf1299ffbd`.

## Gates

- Red-first focused run: 8 tests, 4 expected failures on the pre-fix tree; green focused run: 8/8 pass.
- Post-merge source tests: 202/202 pass; TypeScript check: exit 0; planning suites: 34/34 pass.
- Coverage generator: 28 categories, 375 requirements, 68 profiles, workflow revision `99950e12748040cf`.
- Proof expiry: 14 verified rows current; 44 partial proofs fresh; 0 stale and 0 unpinned. N-01 remains partial.
- Commit-pinned N-01 verifier: 8/8 checks pass.
- A focused synthetic direct check confirms that a duplicate existing id is refused without changing linked records; the case is not a persisted regression test or browser journey.
- DANS1 web-only run `202610251342`: dependency install, typecheck, focused tests (150/150), and production web build all exited 0. The worker verified 1512 web files and 140 native-source files from SHA-256 manifests. It produced 24 hashed production assets. No deployment or installation was performed.
- Browser red runs reproduced the rename and diagram defects at both required viewports. The green run passed 10 checks across those viewports with 0 browser or HTTP errors. All 8 green captures and all 6 red baseline captures were inspected. The proof harness used headless Chromium and real fill, click, and pointer-wheel actions.

## Proof paths

- Review, baseline findings, H0 logs, browser harness, red/green JSON, captures, and row steps: `proof/growth/2026-10-25-n01-edge-case-followup/`.
- H2 verification: `proof/growth/2026-10-25-n01-edge-case-followup/verify.mjs` and `verification.log`.
- Post-merge local gates: `proof/growth/2026-10-25-n01-edge-case-followup/h1/merged-gates/`.
- DANS1 transfer manifests, run results, logs, and output hashes: `proof/growth/2026-10-25-n01-edge-case-followup/h1/dans1/`.

## Shared files touched

- Electrical code and its existing test: `src/studio/industries/electrical/` and `src/studio/industries/industryDrafts.css`.
- Register and walkthrough: `PROFESSIONAL-A-Z-CHECKLIST.md` and `walkthrough.md`.
- Generated coverage: `planning/professional-coverage/validation.json` and `public/industry-coverage/`.

## Decisions taken and remaining limits

- Kept N-01 partial and the checklist unchecked. The proof covers supplied records and local draft behavior; it does not provide drawing or CAD extraction, alias reconciliation, an independent calculation check, or qualified electrical review.
- Kept this pass web-only. Native packaging, installer acceptance, hardware checks, deployment, and production use were not demonstrated.
- No licensed standards, code values, or price-list values were added. The proof makes no safety, compliance, or engineering sign-off claim.
- No phone captures were taken; the proof protocol covers only desktop and tablet.
- Local `npm ci` reported 15 dependency audit findings and that `tesseract.js` install scripts were not approved. No audit fix or install script approval was performed. DANS1 used `--ignore-scripts --no-audit --no-fund`.
- The DANS1 build emitted an ESLint deprecation warning, Node child-process warning, GLTFLoader dynamic-import warning, and chunk-size warning. All build steps still exited 0; details are in the retained logs.
- Jev review is pending at this draft. No external delivery will be made before review.
