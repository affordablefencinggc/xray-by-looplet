# Delivery: N-07 guidance for a three-phase circuit with an unstated way phase

## Branch and row

- Branch: `feature/electrical-3phase-wording`.
- H2 verified tip: `043005a40d34b208e44b56f9fea60c7a41c52a1`.
- The branch includes the N-03 delivery tip `d9ab3505f38683b6d89d1c42c3a372a9275a7760` and integration commit `0887f1c9c79c9f7b84411dd6ec04edfec384508b`. The latest integration fetch was still `0887f1c9`; it is an ancestor of this branch. N-03 remains pending the chief's merge.
- Row movement: N-07 remains unchecked and partial. Verified count stays 57/375.
- Fresh review: `fb934c816db70f8997ae0b0c70801e9971953246`.
- H0 code: `1b9736a486f2a7128456fc3993481be2cfe73c24`; wording refinement: `7a33b92dfbb2f2b25b3e2b06297a4d302bc41309`.
- H1 browser proof and register description: `9106c27c8f783a14eb57cf7122cc464131208ea6`.
- H2 gate evidence: `3f744b0d352b4f69e91b69141df200404f0c6abf`; commit-pinned verifier: `043005a40d34b208e44b56f9fea60c7a41c52a1`.

## Change

For a 3-phase circuit whose way phase is not stated, the result now explains that the person can record three ways, one each for L1, L2 and L3, or identify the 3-pole device in the way equipment fields. It then says the supplied records do not show which arrangement applies, so the tool cannot tell. The guidance does not infer an installed arrangement or claim that phase balance was checked.

Code changed in `src/studio/industries/electrical/circuitBoardJoin.ts`, `src/studio/industries/electrical/circuitBoardJoin.test.ts`, and `src/studio/industries/electrical/ElectricalDraftResult.tsx`. The focused test suite is already registered in the source-test manifest.

## Proof and self-walk

The synthetic browser fixture used board DB-1 with three ways and one circuit C3, marked 3-phase, on way 1 with the way phase not stated. Its 3 kW load was only a fixture value to reach the result screen.

- The expected-red run used the pre-change source and confirmed that the result named the unknown phase but omitted the record options and uncertainty statement.
- The green run confirmed both record options and the uncertainty statement.
- Both modes passed six checks at desktop 1280x800 and tablet 834x1112, with zero browser errors. Each mode captured before and after reload at both sizes; the records and wording remained after reload.
- All eight red and green screenshots were inspected. The page had no horizontal overflow, and the tablet wording remained readable.
- The harness installs the pointer-lock guard before navigation. H1 evidence and details are in `proof/growth/2026-10-26-3phase-wording/h1/`, with the per-row record at `h1/steps/N-07.md`.
- H0 and H0b each include a red-first failing assertion followed by 10/10 focused tests and a passing typecheck. Logs are in `proof/growth/2026-10-26-3phase-wording/h0/`.

## Gates

- Source tests: 4,324 tests, 4,323 passed, 0 failed, 1 skipped; exit 0.
- `npx tsc --noEmit`: exit 0.
- Required planning suites: 34 passed, 0 failed; exit 0.
- `node planning/professional-coverage/generate.mjs`: completed; the checklist and generated coverage outputs had no diff.
- Production Vite build: exit 0 on DANIELS using `node scripts/with-app-env.mjs vite build`. DANS1 keyless SSH was denied, so the authorized local fallback used a Windows Job Object 20 percent CPU hard cap, read back before resume; no child processes remained. Build records are under `proof/growth/2026-10-26-3phase-wording/h2/`.
- The build emitted non-blocking warnings recorded in `web-build.stderr.log` and `web-build.stdout.log: DEP0190 for a subprocess using shell mode, an ineffective dynamic import for GLTFLoader which is also statically imported, and bundle-size warnings above 500 kB. A trailing space on the plugin reporter line was removed from the saved stderr log and recorded in `web-build-stderr-normalization.log`.
- Proof expiry: 15 verified rows current, 43 partial rows fresh, 0 expired and 0 stale.
- H2 verifier: 21/21 checks passed. `verify.mjs` and `verification.log` pin the review, H0, H1, integration and gate-evidence commits and validate the red/green results, screenshot hashes, gate outputs and row state.

## Decisions taken and remaining limits

The conservative state is still partial and unchecked: this wording explains what records to supply but cannot determine the installed board arrangement when the way phase is missing. No real board schedule, installed equipment record, checked electrical calculation or qualified electrical review was supplied. N-03 cable selection and its separate phase-count wording are unchanged by this follow-up. No standards values were added.

Jev delivery-content review request and receipt are retained at `proof/growth/2026-10-26-3phase-wording/h2/review/jev-request.json` and `jev-review-receipt.json`. The receipt covers this delivery note and the proposed handoff response; it is not an electrical engineering review.
