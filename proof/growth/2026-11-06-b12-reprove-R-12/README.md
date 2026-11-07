# R-12 Federated model coordination: re-proof on the B-12 tree (wk-b12, 2026-11-06)

Requirement: **R-12 Federated model coordination** - "Different origins, versions and disciplines align explicitly."

Why: the B-12 federation hook-in (`src/studio/ModelFederationControls.tsx`, commit `c831a749e`) expires R-12 by the register method (`node scripts/proof-expiry.mjs --register`: R-12 changed since `77b3fc60`). The chief asked for R-12 to be re-proved on the ordinary route in the same delivery: copy the three R-12 harnesses UNCHANGED, run them on the final tree at both sizes, expect the same 22, 7 and 10 checks per size. The behaviour R-12 claims is not touched by the hook-in (the saved alignment is still stored and read the same way; the only addition is that a save over bytes the window did not read is refused and says so). Jev review is pending; nothing here claims approval or a production, native or customer-data result.

## Result

| Harness (copied unchanged, `cmp` identical) | Last wave | This tree, desktop 1280x800 | This tree, tablet 834x1112 |
|---|---|---|---|
| `browser/r12-explicit.mjs` (from `proof/growth/2026-11-06-r11-r12/browser/`; with `button-lib.mjs`) | 22 per size | **PASS 22 of 22** (`r12-explicit-green.json`) | **PASS 22 of 22** |
| `browser/r12-backup.mjs` (from `proof/growth/2026-11-06-r11-r12-baseline/browser/`) | 7 per size | **PASS 7 of 7** (`r12-backup-green.json`) | **PASS 7 of 7** |
| `browser/r12-federation.mjs` (from the same baseline folder) | 10 per size | 10 of 10 checks when the run gets past its own race (12 of 14 runs) | **0 of 14 runs get past the race**: the file asserts at its identity read, before any check |
| `browser/r12-federation-race-fixed.mjs` (a DERIVED copy: one wait line changed, `r12-federation-race-fixed.diff`) | 10 per size | **PASS 10 of 10** (`r12-federation-race-fixed-green.json`) | **PASS 10 of 10** |

All runs: headless Chromium, real pointer events, `source.commit` `6e3f40bcd` (the B-12 tree; the later commit `3bd486f59` changes one unit test only), `source.srcChanges` empty, 0 browser errors. Server: `vite dev` on 127.0.0.1:8128 from `C:/repos/xray-engine-w-reprove`.

## The federation harness's race (not caused by the hook-in)

`r12-federation.mjs` chooses Caroline as model B, then waits until both model identities are 64 hexadecimal characters and reads them. The model that was loaded BEFORE Caroline was chosen already has a hexadecimal identity, so the wait can end before Caroline has loaded, and the read then gets that other model's identity (`1f6ea2a2...`) or the empty "reading" value, and the harness's first assertion ("model B's identity is the SHA-256 of the Caroline scene file") fails. The baseline package met the same race once at tablet (`proof/growth/2026-11-06-r11-r12-baseline/README.md`, attempt 1 FAIL, attempt 2 PASS). On this tree 14 runs of the unchanged file were made (`browser/r12-federation-attempt1-FAIL.log` to `attempt14`, with the matching `r12-green-attempt<n>-FAIL-*.json`): 12 of them passed all 10 checks at desktop, none got past the assertion at tablet, and two failed at desktop too (attempts 3 and 4).

Is it the hook-in? No: `diagnosis-tip-version-of-controls/` runs the same unchanged file with the integration tip's version of `ModelFederationControls.tsx` (`git show b16dee271:src/studio/ModelFederationControls.tsx` written over the file for four runs, restored afterwards: blob `57144cda...` equal to HEAD, `git status -- src` clean): run 1 failed at tablet ('1f6ea2a2...'), run 2 failed at tablet (''), run 3 PASSED at both sizes (10 and 10), run 4 failed at tablet (''). So the race is the harness's, with or without the hook-in.

Because the chief's condition was "copy unchanged" and the unchanged file cannot finish at tablet on this machine, I made ONE derived copy and say so here: `browser/r12-federation-race-fixed.mjs` differs from `r12-federation.mjs` in one statement (`browser/r12-federation-race-fixed.diff`, 6 lines): the wait now ends only when model B's identity IS Caroline's scene SHA-256 (the same condition `r12-explicit.mjs`'s `waitIdentities` uses). Every assertion and check after it is unchanged. It passes 10 of 10 at both sizes (`r12-federation-race-fixed-green.json`, `r12-federation-race-fixed-green.log`). Decision for the chief: accept the derived copy's 10 of 10 per size as the federation harness's re-run, or fix the race in the original and re-run (a one-line change to a proof harness, not to `src`).

## What I read myself

Captures opened at full size, from the final runs: `runs-r12/desktop-1280x800/03-stated-values.png` (the stated versions, disciplines, origins, rotations, extents and gap of the two models), `runs-r12/tablet-834x1112/04-after-reload-saved-alignment.png` (the saved alignment after a reload says "matches the model loaded now" for both models), `runs/tablet-834x1112/03-saved-alignment-matches-after-reload.png` (the same card in the federation-views run). Not opened: the other captures in `runs/` and `runs-r12/` (the checks read page text and stored bytes; the harnesses are the unchanged ones of the last wave, whose authors read their captures).

## Limits

Headless development-browser proof only, Chromium, the dev server, synthetic design and bundled models only (the design and Caroline); no production, native or hardware claim. The derived copy is not the unchanged file (above). The R-12 harnesses do not exercise the new refusal (two windows): that is walked in `proof/growth/2026-11-06-b12-remaining-stores/README.md` (federation: 11 checks per size, both phases, and ten expected-red layers).

## Files

`browser/` the harnesses and their evidence, `run-all.sh` and `run-federation-until-pass.sh` (the chain as run), `diagnosis-tip-version-of-controls/` (four runs of the unchanged federation file against the tip's panel), `runs/` and `runs-r12/` (captures; filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row R-12 --apply`).

Pin: Code commit `3bd486f594fec39f45f010b55e516b93e6f9df87`. Code: `src/studio/modelFederation.ts`; `src/studio/federatedScene.ts`; `src/studio/FederatedModelView.tsx`; `src/studio/ModelFederationControls.tsx`; `src/studio/modelFederation.test.ts`; `src/studio/projectBackupStorage.ts`. Re-proof: proof/growth/2026-11-06-b12-reprove-R-12/README.md.
