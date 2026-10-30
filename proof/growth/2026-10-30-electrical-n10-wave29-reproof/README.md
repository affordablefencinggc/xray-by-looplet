# N-10 telecommunications and fibre: wave 30 recheck

## Disposition

N-10 remains partial and unchecked. This branch rechecked the existing worksheet on requested integration `b2ad468e9f0edb16d50d1bb50d1c45731226f8d0` (wave 30). Browser and gate runs identify checkout commit `f28ef77e00bf16f5a0f48bd5106e3501e2c16360`, which includes that integration after the wave 29 evidence checkpoint and merge. No electrical product source changed after the integration, and this delivery does not edit the chief-owned register, coverage files or test manifest.

The unclosed boundary is actual network route, device and splice records confirmed by a person, optical measurement, licensed attenuation source, applicable standard, installed route and qualified design review. No real network or engineering outcome is represented.

## Wave 30 results

- Focused N-10 tests: 94 passed, 0 failed.
- Expected-red browser: 17/17 checks at 1280x800 and 17/17 at 834x1112; zero browser errors.
- Green browser: 97/97 checks at 1280x800 and 88/88 at 834x1112; zero browser errors.
- All 14 wave 30 captures were opened and read. Evidence and per-capture notes are in `h3/capture-review.md`; hashes and dimensions are verified by `h3/verify-wave30.mjs`.
- Multi-view audit phone 390x844 and embedded tablet 820x1180 frames showed Read-Only Mode. N-10 behavior in those frames is unverified. The direct 834x1112 feature journey passed.
- Full source suite: 5,629 passed, 1 skipped, 0 failed of 5,630 tests, across 14 batches.
- Exact `npx tsc --noEmit`: exit 0.
- Required planning suites: 34/34.
- `npm run build`: exit 0 under a verified 20 percent Windows Job Object CPU hard cap; zero active build children after exit.
- Default proof expiry: 20/20 verified rows current, 0 expired. Register expiry: 55/55 ticked rows current, 0 expired. No ticked row expired.

## Supplied-number hand check

The synthetic worksheet supplies route length 2.5 km, loss 0.2 dB/km and splice loss 0.05 dB per listed splice.

- F-01: 2.5 x 0.2 + 2 x 0.05 = 0.60 dB. A duplicate S-01 makes the splice reference ambiguous and F-01 is withheld.
- F-02: 2.5 x 0.2 + 1 x 0.05 = 0.55 dB. It remains calculated after the duplicate.

These are calculations from supplied synthetic inputs, not a licensed attenuation table.

## Evidence map

- `h0/` and `h1/` retain the wave 29 checkpoint, expected-red baseline setup and historical captures.
- `h1/runs-red-wave30-r4/` contains the successful wave 30 expected-red captures. The copied red runner initially kept the h1 output directory; its wave 30 report records the actual location.
- `h3/` contains the refreshed wave 30 scenarios, reports, green captures, capture review, focused and repository gate logs, source switch/restore records, and commit-pinned verifier. `h3/verification.log` is generated after the wave 30 H1 proof commit and committed with the verifier.
- Delivery note: `codex-work/deliveries/feature-electrical-n10-wave29-reproof.md`.

The desktop result table is compressed into a narrow center pane and long source references wrap heavily; record this as a separate layout follow-up. The direct tablet table is more readable but its source column remains dense.

No package was installed. The Jev receipt is carried in the delivery outbox after review. The register remains Jev review pending until Daniel says a model receipt counts.
