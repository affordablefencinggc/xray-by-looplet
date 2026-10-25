# Delivery: N-01 duplicate-source rename regression follow-up

Branch: `feature/electrical-n01-edge-cases-v2`.

Source and proof tip before the delivery note was first written: `ded95befdd892efcd649090b7ff6ebeebd561281`. The current note contains the evidence correction and Self-walk added in later note-only commits.

Integration `f96b1f6abcd3dcf71a0f777247d69223ce861659` is already an ancestor through merge commit `571bffc530d53b9a6bf5b33935e9c8bf1299ffbd`; the final fetch found no newer integration changes, so no new merge was needed.

## Row state

| Row | Before | After | Outcome |
| --- | --- | --- | --- |
| N-01 | partial | partial | A permanent regression now covers refusal to rename when the existing source circuit ID is duplicated. N-01 remains unchecked because source-linked drawing/CAD extraction, alias reconciliation, independent calculation checking, and qualified electrical review are open. |

Verified count remains 56 / 375. No row was ticked.

## Changes

- The follow-up adds one persistent test to `src/studio/industries/electrical/singleLineDiagram.test.ts`. It supplies two `DUP-1` registry rows, a linked load, way and containment route, and `calculated=true`. Renaming to `UNIQUE-1` must report the ambiguity and return the exact original form object with all linked records and calculated state unchanged.
- Red-first proof runs the same assertion against the implementation from baseline `c008d8a388f1f5184e811a1ba4db4167defe57b2`. It fails as expected: the selected row becomes `UNIQUE-1` and `calculated` becomes false. The current focused suite passes 9/9.
- No runtime application code changed in this follow-up. The current source suite passes 203/203 and `npx tsc --noEmit` exits 0.
- The headless browser journey was rerun against the H0 test commit at desktop 1280x800 and tablet 834x1112. It passes five checks per viewport, produces four captures per viewport, and records zero browser and HTTP errors. All eight current captures were inspected. Existing browser expected-red baselines for blank and duplicate destination IDs remain pinned to the pre-fix implementation.
- The N-01 checklist remains partial and unchecked. The generated public coverage catalogue now links the new named step file. `planning/professional-coverage/validation.json` did not need a change because its 56 / 375 verified count is unchanged.

## Commits

Previous N-01 implementation and evidence chain:

- Initial review: `d7e6f80ad1071565f5b0361028a2a0c78571339f`.
- H0 implementation: `4566357798ac21137b490f2b3de1964899e1a51e`.
- Expected-red log whitespace correction: `540f23b0fd13a0085ef4ecc054b47c2d7065c478`.
- H1 proof and partial row update: `472fb4d725e1195a1c8c4ef32ce6948e52f3ca44`.
- H2 verifier: `153c74df7c03db75f07f76e497c2458f31215bb9`.
- Post-merge gates and DANS1 evidence: `3776da7aba29b96f5f12cf96946a5d47828c7af4`.
- DANS1 web-only scope correction: `7a08957eb9a38356f2bab44e365bf82854f2ea1f`.
- Duplicate-source refusal direct check: `5ba339cc615291386ef9442ff82e750d0285295a`.
- Prior delivery note: `04ccbf89f807eaddd43c2f49da1563bab83a2cc8`.
- Integration merge: `571bffc530d53b9a6bf5b33935e9c8bf1299ffbd`.

Current regression-test follow-up:

- Fresh review: `f03791dbdf763565fb73d32ce2f098fe34289d85`.
- H0 test and baseline red proof: `78898551aed2469370b60b41bf5abfbaff4e344a`.
- H1 browser proof, step, checklist and first generated coverage update: `09c47f2f7799fe9d48e43e15f6c686f9535b001b`.
- H2 commit-pinned verifier and final step pointer: `fadbc13afbb9ec3b91249a5702ea683f36860b40`.
- Generated public coverage pointer sync: `ded95befdd892efcd649090b7ff6ebeebd561281`.

## Final gates

- Focused electrical suite: 9/9 passed. Baseline regression test: expected exit code 1, with the old mutation visible.
- Full source suite: 203/203 passed. TypeScript check: exit code 0.
- Planning coverage suite: 40/40 passed. Generator output: 28 categories, 375 requirements, 68 profiles, workflow revision `99950e12748040cf`.
- Proof expiry on source/proof tip `ded95befdd892efcd649090b7ff6ebeebd561281`: 14 verified rows current, 0 expired and 0 unpinned; 44 partial proofs fresh, 0 stale. Later commits change only this delivery note.
- Commit-pinned N-01 verifier: 13/13 checks passed. It verifies the review/H0/H1 order, baseline snapshot, red/green test logs, both browser viewports, screenshot hashes, partial unchecked state, and proof expiry.
- Fresh browser JSON records 5/5 checks at each viewport, four screenshots per viewport, and empty browser-error and HTTP-error arrays. The older baseline browser proof at `c008d8a388f1f5184e811a1ba4db4167defe57b2` reproduces blank and duplicate destination rename defects at both viewports.
- Previous DANS1 web-only run `202610251342` passed dependency install, typecheck, 150/150 focused tests and production web build. That runtime source is unchanged by this test-only follow-up. No deployment, native packaging, installation or hardware testing was done.
- `git diff --check` passed.

## Proof paths

- Review, H0 test, baseline source snapshot and expected-red log: `proof/growth/2026-10-26-n01-ambiguous-rename-followup/review/N-01.md` and `h0/`.
- Browser JSON, harness, process lifecycle log and eight inspected captures: `proof/growth/2026-10-26-n01-ambiguous-rename-followup/browser/`.
- Named row step: `proof/growth/2026-10-26-n01-ambiguous-rename-followup/steps/N-01.md`.
- H1 generation, planning test, countdown and diff logs: `proof/growth/2026-10-26-n01-ambiguous-rename-followup/h1/`.
- H2 verifier, verification log and proof-expiry log: `proof/growth/2026-10-26-n01-ambiguous-rename-followup/h2/`.
- Final source, type, planning and proof-expiry logs: `proof/growth/2026-10-26-n01-ambiguous-rename-followup/final/`.
- Earlier N-01 implementation, browser red/green baseline and DANS1 evidence: `proof/growth/2026-10-25-n01-edge-case-followup/`.

## Shared files touched

- `src/studio/industries/electrical/singleLineDiagram.test.ts`.
- `PROFESSIONAL-A-Z-CHECKLIST.md` and `walkthrough.md`.
- Generated public coverage files: `public/industry-coverage/catalogue.json`, `index.html`, and `requirements.csv`.
- The new N-01 proof package under `proof/growth/2026-10-26-n01-ambiguous-rename-followup/`.
- Delivery note: this file.

## Self-walk

At desktop 1280x800 and tablet 834x1112, the headless browser walk used real clicks and inputs to try renaming LGT-2 to an empty ID and to the existing ID PMP-3. Both renames were refused with visible messages. LGT-2 and its linked load, way, containment route, protection records, device link, required test, and test result stayed unchanged. The walk then renamed LGT-2 to LGT-9 and to a long synthetic ID; it checked that the new ID reached those linked records and reloaded with the same values.

With two ways assigned to the long ID and an 11.5 kW load, the diagram shows the load once and the diagram and schedule totals both read 21.1 kW. It names schedule-only circuit X-9 and board-only DB-2, shows the 3PH-1 phase label, truncates the long ID with the full ID in its title, and displays a sideways-scroll instruction. The page has no horizontal overflow, and a real pointer wheel scrolls within the diagram. The proof step lists the inspected captures and the browser JSON records each viewport check.

The duplicate-source-ID case added in this follow-up is covered by a baseline-red/current-green unit test; it was not exercised as a browser UI journey. Source drawing/CAD extraction, alias reconciliation, independent calculation checking, and qualified electrical review remain open.

## Decisions taken and remaining limits

- Kept N-01 partial and unchecked. The new direct test covers duplicate source IDs; the browser flow remains unchanged and does not claim a UI journey for this case.
- The baseline and current regression fixtures are synthetic. No customer source, address, plan, or derived model was used.
- No licensed standard or manufacturer value was added. No safety, compliance, or engineering sign-off claim is made.
- The prior DANS1 build remains applicable because this follow-up changes only a test file and evidence/docs; it is not a new production build of the test-only commit.
- No new phone evidence was taken. The required proof sizes are desktop and tablet.
- The DANS1 `web-build.stderr.log` records a Node DEP0190 child-process warning, an ineffective GLTFLoader dynamic-import warning, and a chunk-size warning for bundles over 500 kB; all recorded build steps exited 0. This test-only follow-up did not rerun `npm ci`, so it adds no dependency-audit result or install-script approval.
- Jev review is pending at this draft. No external branch push or outbox delivery will occur before a fresh review of this note and its evidence.
