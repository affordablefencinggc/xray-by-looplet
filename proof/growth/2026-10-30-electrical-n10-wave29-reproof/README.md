# N-10 telecommunications and fibre: wave 31 recheck

## Current disposition

N-10 remains partial and unchecked. The branch was refreshed after merging integration wave 31 (2afdefae51ec4ae9968b7d6c44fdd903b9d08480) into the open branch; the tested checkout is a7722dd61b3199ebc79610fbb1ef9ce44af9d699. Both wave 29 (7683fbe5) and wave 31 are ancestors. There are no N-10 electrical UI, form, result, style or test changes after wave 31. This is an evidence-only recheck; no chief-owned register, coverage file or test manifest was edited.

The remaining boundary is actual route, device and splice records confirmed by a person, optical measurement, licensed attenuation source, applicable standard, installed route and qualified design review.

## Wave 31 results

- Focused N-10 tests: 94 passed, 0 failed.
- Expected-red browser: 17/17 checks at 1280x800 and 17/17 at 834x1112; zero browser errors.
- Green browser: 97/97 checks at 1280x800 and 88/88 at 834x1112; zero browser errors.
- All 14 successful captures were opened and read. Capture names, SHA-256 values, dimensions, results and per-image notes are in h4/browser/capture-manifest.json and h4/capture-review.md. The image files remain in the ignored clone-local node_modules/.cache directory and were not copied or committed.
- Multi-view phone 390x844 and embedded tablet 820x1180 frames showed Read-Only Mode; N-10 behavior in those two frames is unverified. The direct 834x1112 feature journey passed.
- Full source suite: 5,635 passed, 1 skipped, 0 failed of 5,636 tests.
- Exact npx tsc --noEmit: exit 0.
- Required planning suites: 34/34.
- npm run build: exit 0 under a verified 20 percent Windows Job Object CPU hard cap; zero active build processes remained.
- Default proof expiry: 20 verified rows current, 0 expired. Register expiry: 55 ticked rows current, 0 expired. No ticked row expired.

## Supplied-number hand check

The synthetic worksheet supplies route length 2.5 km, loss 0.2 dB/km and splice loss 0.05 dB per listed splice.

- F-01: 2.5 x 0.2 + 2 x 0.05 = 0.60 dB. A duplicate S-01 makes the splice reference ambiguous and F-01 is withheld.
- F-02: 2.5 x 0.2 + 1 x 0.05 = 0.55 dB. F-02 remains calculated after the duplicate.

These are calculations from supplied synthetic inputs, not a licensed attenuation table.

## Evidence map

- h0 through h3 retain wave 29 and wave 30 checkpoints and historical proof.
- h4 contains the wave 31 scenarios, raw-CDP reports, source switch/restore records, gate logs, verifier and capture metadata/review.
- Successful screenshot files stay in the ignored clone-local cache; the branch contains no large capture folders.
- h4/setup-failures.md records one initial runner setup mismatch; it occurred before checks, and the corrected wave 31 runs passed.
- Delivery note: codex-work/deliveries/feature-electrical-n10-wave29-reproof.md.

The desktop results table is squeezed into a narrow center pane and long source references wrap heavily. The direct tablet result table is easier to read, though its source column remains dense; treat this as a separate layout follow-up.

No package was installed. The Jev receipt wording is recorded in the delivery outbox after review. The register remains Jev review pending until Daniel says a model receipt counts.