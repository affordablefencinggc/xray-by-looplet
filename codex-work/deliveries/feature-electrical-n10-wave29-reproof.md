# N-10 wave 31 recheck

Branch: feature/electrical-n10-wave29-reproof
Clone: C:\repos\xray-engine-codex-b-n13
Requested base: integration 7683fbe5 (wave 29)
Wave 31 merged before rerunning: 2afdefae51ec4ae9968b7d6c44fdd903b9d08480
Tested source checkout: a7722dd61b3199ebc79610fbb1ef9ce44af9d699

## Row disposition

N-10 remains partial and unchecked. This is an evidence-only refresh of the existing telecom worksheet. No N-10 electrical UI, form, result, style or test changed after wave 31. No chief-owned register, coverage file or test manifest was edited.

## Wave 31 proof

- Focused N-10 tests: 94/94.
- Expected-red browser: 17/17 at desktop 1280x800 and tablet 834x1112; zero browser errors.
- Green browser: 97/97 desktop and 88/88 tablet; zero browser errors.
- All 14 successful captures were opened and read. The clone-local image files were not copied or committed; h4/browser/capture-manifest.json records their local paths, SHA-256 values, sizes and dimensions.
- Multi-view phone 390x844 and embedded tablet 820x1180 frames displayed Read-Only Mode, so N-10 behavior in those frames is unverified. The direct 834x1112 tablet journey passed.
- Full source tests: 5,635 passed, 1 skipped, 0 failed of 5,636.
- Exact npx tsc --noEmit: exit 0; its command, log and exit code are committed under h4/gates/.
- Planning suites: 34/34.
- npm run build: exit 0 with a verified 20% Windows Job Object CPU hard cap and no active build child after exit.
- node scripts/proof-expiry.mjs: 20/20 verified rows current, 0 expired.
- node scripts/proof-expiry.mjs --register: 55/55 ticked rows current, 0 expired. No ticked row expired.

Supplied synthetic figures hand-check to F-01 = 2.5 x 0.2 + 2 x 0.05 = 0.60 dB and F-02 = 2.5 x 0.2 + 1 x 0.05 = 0.55 dB. A duplicate S-01 causes F-01's ambiguous budget to be withheld; F-02 remains calculated.

## Review notes and limits

The desktop result table is squeezed into a narrow central pane and long source references wrap heavily. The direct tablet table is clearer, but its source column remains dense. Treat this as a separate layout follow-up.

Only synthetic port, fibre, splice, route and user-supplied loss values were used. The run does not establish an actual route, device, splice, optical measurement, licensed attenuation source, applicable standard, installation, safety, compliance or qualified engineering review. No production, native or hardware claim is made.

The first red runner attempt used port 8138 while the scenario requires 8116; it failed with INFRA_FAILURE before checks and is documented in h4/setup-failures.md. Corrected red and green runs passed on 8116. No package was installed. The chief owns the register, coverage and test manifest. Jev review remains pending in the register until Daniel says a model receipt counts; the outbox line carries the exact reviewed receipt wording.