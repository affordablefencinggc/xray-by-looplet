# N-10 wave 30 proof recheck

Branch: `feature/electrical-n10-wave29-reproof`
Clone: `C:\repos\xray-engine-codex-b-n13`
Requested integration: `b2ad468e9f0edb16d50d1bb50d1c45731226f8d0` (wave 30)
Checked-out product-code commit for browser and gates: `f28ef77e00bf16f5a0f48bd5106e3501e2c16360`

## Row disposition

N-10 remains partial and unchecked. This delivery is evidence-only after the wave 30 merge. No product source or test changed; no register, coverage file or test manifest was edited. The N-10 code boundary stays as recorded by the chief.

## Evidence and gates

- Focused N-10 tests: 94/94.
- Expected-red browser: 17/17 at desktop 1280x800 and 17/17 at tablet 834x1112.
- Green browser: 97/97 at desktop 1280x800 and 88/88 at tablet 834x1112.
- All 14 successful captures were opened and read. The phone 390x844 and MVA tablet 820x1180 frames displayed Read-Only Mode; feature behavior in those frames is unverified. The direct 834x1112 tablet journey passed.
- Full source tests: 5,629 passed, 1 skipped, 0 failed of 5,630 across 14 batches.
- Exact `npx tsc --noEmit`: exit 0.
- Planning suites: 34/34.
- `npm run build`: exit 0 under a verified 20 percent Windows Job Object CPU hard cap; no active build child remained.
- Default proof expiry: 20 verified rows current, 0 expired. `--register`: 55 ticked rows current, 0 expired; no ticked row expired.
- Hand calculation from synthetic inputs: F-01 = 2.5 x 0.2 + 2 x 0.05 = 0.60 dB, withheld after duplicate S-01; F-02 = 2.5 x 0.2 + 1 x 0.05 = 0.55 dB and remains calculated.

Proof: `proof/growth/2026-10-30-electrical-n10-wave29-reproof/README.md`, `h3/RESULTS.md`, `h3/capture-review.md`, and the H2 verifier and log under `h3/`.

## Limits and decisions

Only synthetic port, fibre, splice, route and user-supplied loss values were used. The run does not establish an actual route, device, splice, optical measurement, licensed attenuation source, standard, installation, safety, compliance or qualified engineering review. Desktop loss results are tightly squeezed and source references wrap heavily; record a separate layout follow-up.

No package was installed. The chief owns register, coverage and manifest changes. Jev review remains pending in the register until Daniel says a model receipt counts. The final branch tip and Jev model review receipt wording are recorded in the DELIVERED line in `C:\repos\xray-coordination\codex-outbox.md`.

No production, native, hardware, safety, compliance or engineering sign-off claim.
