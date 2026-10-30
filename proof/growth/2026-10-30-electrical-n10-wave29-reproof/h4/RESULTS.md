# N-10 wave 31 evidence package

## Pin and status

- Integration requested by the lane: 7683fbe5 (wave 29).
- Wave 31 integration merged before rerunning: 2afdefae51ec4ae9968b7d6c44fdd903b9d08480.
- Tested source checkout: a7722dd61b3199ebc79610fbb1ef9ce44af9d699.
- Branch: feature/electrical-n10-wave29-reproof.
- N-10 remains partial and unchecked. No electrical source or test changed after wave 31; no register, coverage file or test manifest changed.

## Results

- Focused tests: 94/94.
- Expected-red: 17/17 at desktop 1280x800 and direct tablet 834x1112; no browser errors.
- Green: 97/97 at desktop and 88/88 at direct tablet; no browser errors.
- Fourteen successful captures were read. The phone 390x844 and embedded tablet 820x1180 frames show Read-Only Mode; feature behavior in those frames is unverified. The direct 834x1112 feature journey passed.
- Source tests: 5,635 passed, 1 skipped, 0 failed of 5,636.
- npx tsc --noEmit: exit 0.
- Planning suites: 34/34.
- Build: exit 0 under the verified 20% Job Object CPU hard cap, with no active child processes after exit.
- Proof expiry: 20/20 verified rows current; 55/55 ticked register rows current; no ticked row expired.
- Supplied-number hand check: F-01 = 2.5 x 0.2 + 2 x 0.05 = 0.60 dB and is withheld after duplicate S-01; F-02 = 2.5 x 0.2 + 1 x 0.05 = 0.55 dB and remains calculated.

The captured loss table is very narrow on desktop with heavily wrapped source references. The direct tablet table is clearer; its source text remains dense.

## Limits

The worksheet uses synthetic identifiers and supplied numbers only. It does not establish an actual route, device, splice, optical measurement, licensed attenuation source, applicable standard, installation, safety, compliance or qualified engineering review. No production, native or hardware claim is made.

Capture images remain only in the ignored clone-local node_modules/.cache/xray-n10-wave31-runs/ folder, per the disk instruction. h4/browser/capture-manifest.json records file hashes and dimensions without copying the images. No package was installed. The chief retains ownership of the register, coverage and test manifest. Jev review is still pending in the register until Daniel says a model receipt counts; delivery wording includes the receipt as directed.