# Delivery: Topic 2 wave 4 - protection, earthing, lighting

Date: 2026-10-26
Branch: `feature/electrical-protection`
Latest integration merged: `3eb85960851c9d7f30185e2a90ea47106e9a5d69`
Merged source tip before this delivery record: `4a39189b51466443ca772608665e0d810df65ac7`

## Rows assessed

| Row | Before | After | Register tick |
| --- | --- | --- | --- |
| N-04 | Gap (stale register text) | Partial | Unchecked |
| N-05 | Partial | Partial | Unchecked |
| N-06 | Partial | Partial | Unchecked |

The N-04 register now describes the protection checker that already existed and the supplied curve-table record added in this wave. The three rows remain partial and unchecked; no acceptance sentence is claimed complete.

## Checkpoints and evidence

- N-04: review `b1c0288e`, H0 `bffa7f84`, H1 `5e02d082`, H2 `198abcdc`. H2 verifier passed 11/11. The red and green browser proof covers desktop 1280x800 and tablet 834x1112, eight pinned captures, zero browser errors and no page overflow. The step record says all eight captures were inspected.
- N-05: H0 `3ca2f0fb`, H1 `0b3c72e6`, H2 `a78b396b`. H2 verifier passed 12/12. Playwright and raw CDP red/green proof covers desktop and tablet, 15 pinned captures in total, zero browser errors and no failed responses. The step record says all captures were inspected.
- N-06: H0 `d35bd627`, H1 `deedca33`, H2 `0494c560`. H2 verifier passed 11/11. The red and green browser proof covers desktop and tablet, ten pinned captures, zero browser errors and no page overflow. The step record says all ten captures were inspected.
- Proof packages and per-row limits: `proof/growth/2026-10-26-electrical-wave4/`.

## Merged-tip gates

All gates below ran on merged source tip `4a39189b51466443ca772608665e0d810df65ac7`:

- `npx tsc --noEmit`: pass, exit 0, no diagnostics.
- `node scripts/run-src-tests.mjs`: pass, 13 batches, 4,340 passed, 0 failed, 1 skipped.
- Required professional-coverage and coordination suites: 34 passed, 0 failed.
- `node scripts/with-app-env.mjs vite build`: pass, exit 0 on DANIELS under a Windows Job Object CPU hard cap of 20 percent. The 2000/10000 rate and flags were read back before resume; no active job processes remained at exit. Receipt and ASCII build output: `proof/growth/2026-10-26-electrical-wave4/post-merge/web-build-cap.json` and `web-build.txt`.
- `node scripts/proof-expiry.mjs`: pass, 15 verified rows current, 43 partial rows fresh, 0 expired, 0 stale and 0 unpinned.
- `git diff --check`: pass.

DANS1 keyless SSH authentication was unavailable, so the authorized local web-build fallback was used. The build reported the existing `GLTFLoader` static/dynamic import warning, a Node child-process deprecation warning and chunks larger than 500 kB. The build exited successfully. No native build was run.

## Changed surfaces

- Electrical checker and form surfaces: `src/studio/industries/electrical/protectionCheck.ts`, `lightingCheck.ts`, `earthingCheck.ts`, `electricalForm.ts`, `ElectricalDraftPanel.tsx`, `ElectricalDraftResult.tsx`, `electricalIssueText.ts`, and their affected tests.
- Register and generated coverage: `PROFESSIONAL-A-Z-CHECKLIST.md`, `public/industry-coverage/catalogue.json`, `public/industry-coverage/index.html`, and `public/industry-coverage/requirements.csv`.
- Proof ledgers: `walkthrough.md` and the proof package above.

## Decisions taken and limits

- Keep N-04, N-05 and N-06 partial and unchecked because the browser journeys and synthetic fixtures do not demonstrate the full acceptance sentences.
- N-04 records a supplied curve-table id, revision, source and points and marks a result stale when that identity changes. It does not evaluate curve shape, time-current coordination, discrimination, backup, fault-loop impedance or device selection.
- N-05 records a supplied fixture-table id, revision and source beside the calculated average. Fixture values remain manually typed. There is no measured illuminance, approved or published reference case, photometric data, point-by-point layout or qualified review.
- N-06 records supplied test-point criteria linked to a conductor. It does not compare a measured test result with reviewed design criteria; lightning protection design is absent.
- All public proof uses synthetic fixtures. No standards data was added. No safety, permission, compliance, production, native or hardware claim is made. Jev review remains pending; no approval is claimed.

## Coordination handoff

The board currently claims the Wave 4 paths for `codex-t2`. I did not edit the external board or `C:\repos\xray-coordination\codex-outbox.md`, because this task is restricted to files in the clone. The claim therefore remains active and the external outbox line has not been sent. The next Topic 2 item is Wave 5, N-08; no N-08 files were edited under the current Wave 4 claim.
