# N-10 wave 30 recheck

## Pin and disposition

- Requested integration: `b2ad468e9f0edb16d50d1bb50d1c45731226f8d0` (wave 30).
- Checked-out evidence commit: `f28ef77e00bf16f5a0f48bd5106e3501e2c16360`, after the wave 29 proof checkpoint and wave 30 merge.
- Product files under `src/studio/industries/electrical/` are unchanged from the integration pin. N-10 remains partial and unchecked; no register or coverage change is proposed.
- The remaining boundary is actual route, device and splice data confirmed by a person, optical measurement, licensed attenuation source, applicable standard, installed route and qualified design review.

## Focused and browser results

- Focused N-10 suite on the wave 30 checkout: 94 passed, 0 failed.
- Expected-red run: 17/17 at desktop 1280x800 and 17/17 at tablet 834x1112; one screenshot per viewport; zero browser errors. The five UI/form/result/style files were temporarily sourced from the reviewed no-N-10 baseline `cb536986c4137eb01f38643a32e10b5779ad7cc8`, then restored byte-for-byte to the checked-out commit. The red captures are under `h1/runs-red-wave30-r4/` because the copied harness initially kept the prior output root; its run report now points to those actual paths.
- Green run: 97/97 at desktop 1280x800 and 88/88 at tablet 834x1112; 12 captures; zero browser errors. It exercises typed synthetic port, fibre and splice records, CSV import with physical source lines, arithmetic from the supplied inputs, local draft reload and duplicate-splice handling.
- All 14 wave 30 red and green captures were opened and read. See `h3/capture-review.md`.
- Multi-view audit phone (390x844) and embedded tablet (820x1180) frames both displayed Read-Only Mode. Feature behavior in those two frames is unverified; no takeover was attempted. The direct tablet 834x1112 feature journey passed.
- Desktop shows the result table squeezed into a narrow central pane, with long source references wrapping heavily. Record this as a separate layout follow-up.

## Hand calculation

The synthetic inputs supply route lengths of 2.5 km, 0.2 dB/km, and 0.05 dB per listed splice.

- F-01: 2.5 x 0.2 = 0.50 dB; 2 x 0.05 = 0.10 dB; total 0.60 dB. After a duplicate S-01, F-01 is ambiguous and its budget is withheld.
- F-02: 2.5 x 0.2 = 0.50 dB; 1 x 0.05 = 0.05 dB; total 0.55 dB. F-02 stays calculated after the duplicate.

These are calculations from user-supplied synthetic figures. They do not use a licensed attenuation table or verify a live route, installed splice, device, standard, design, safety, compliance or engineering sign-off.

## Current gate logs

Wave 30 gates are recorded in `h3/gates/` and are rerun after the merge: full source tests, exact `npx tsc --noEmit`, required planning suites, build, and both proof-expiry commands. The package verifier will bind their exit codes and results to the checkout commit.

No package was installed. The chief owns the register, coverage and test manifest. Jev review remains pending in the register until Daniel says a model receipt counts.
