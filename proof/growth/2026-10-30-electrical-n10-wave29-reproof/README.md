# N-10 telecommunications and fibre recheck

## Row and boundary

N-10: telecommunications and fibre records, ports, splices and supplied loss budgets remain traceable. State stays partial and unchecked. This is an evidence-only recheck on integration `7683fbe5d2223dae570a744277ac999d5ba56e5d`; the existing implementation is at `f04a118f2fd692dcab6a9f1edf1a96555f5d81e1`. No application source, test, manifest, lockfile, coverage or register file changed.

The remaining boundary is still real route, device and splice data confirmed by a person, optical measurement, licensed attenuation source, standards, installed route and qualified design review. The synthetic worksheet does not close it.

## What was rechecked

The expected-red run temporarily used the five interface and form files from review baseline `cb536986c4137eb01f38643a32e10b5779ad7cc8`, which predates N-10. The telecom schedule was absent at both required sizes: 17/17 checks at 1280x800 and 17/17 at 834x1112. Those five files were restored byte-for-byte from integration before the green run.

The green run on integration passed 97/97 checks at 1280x800 and 88/88 at 834x1112 with zero browser errors. It exercises typed synthetic port, fibre and splice records, fixed-header CSV import with physical line references, calculation from the exact supplied operands, local draft reload, and duplicate splice handling. All fourteen successful red and green captures were opened and read; `h1/capture-review.md` records what each shows. `h1/verify-captures.mjs` checks capture hashes and dimensions.

The MVA phone frame at 390x844 and tablet frame at 820x1180 showed the existing Read-Only Mode lease. Those frame states do not verify N-10 behavior. No takeover was attempted. The direct 834x1112 tablet feature journey passed. On desktop the result table is compressed into a narrow central pane and long source references wrap heavily; this is a separate layout follow-up.

## Supplied-number hand check

The test input supplies 2.5 km route lengths, 0.2 dB/km and 0.05 dB per splice.

- F-01: 2.5 x 0.2 = 0.50 dB; 2 x 0.05 = 0.10 dB; total 0.60 dB. Once duplicate S-01 is added, F-01 is ambiguous and its budget is withheld.
- F-02: 2.5 x 0.2 = 0.50 dB; 1 x 0.05 = 0.05 dB; total 0.55 dB. F-02 stays calculated after the duplicate.

These are calculations from supplied synthetic values, not defaults or a licensed attenuation table.

## Gates

- Focused N-10 tests: 94 passed, 0 failed.
- `node scripts/run-src-tests.mjs`: 5,601 passed, 1 skipped, 0 failed of 5,602.
- Exact `npx tsc --noEmit`: exit 0; full command and log in `h2/tsc.command.txt` and `h2/tsc.log`.
- Planning suites: 34/34.
- `npm run build`: exit 0 under a verified 20 percent Windows Job Object CPU hard cap. DATABASE_URL was not set, so the migration was skipped; no build child remained active after exit.
- `node scripts/proof-expiry.mjs`: 20 verified rows current, 0 expired; 36 partial proof pins are stale.
- `node scripts/proof-expiry.mjs --register`: 54/54 ticked rows current, 0 expired. No ticked row expired.
- Final gate verifier: `h2/verify-gates.mjs`, its committed result is `h2/verification.log`.

No package was installed. The register remains under the chief's ownership and Jev review remains pending until Daniel says a model receipt counts.

## Proposed register wording

No state change. Keep N-10 partial and unchecked. Existing application-owned supplied data can be entered, imported with source lines and used for draft loss arithmetic, but this does not verify an actual network route, device, splice, optical measurement, licensed attenuation source, standard, installation or qualified engineering review. No safety, compliance, production, native, hardware or engineering sign-off claim.

## Evidence paths

- `h0/RESULTS.md`: current focused tests and expected-red baseline.
- `h1/RESULTS.md`, `h1/capture-review.md`, `h1/setup-failures.md`: browser results, visual review and discarded harness attempts.
- `h1/runs-red-r3/` and `h1/runs-green-r1/`: required captures and raw browser/launcher results.
- `h2/`: source suite, typecheck, planning, build, expiry logs and final gate verifier.
- Delivery handover: `codex-work/deliveries/feature-electrical-n10-wave29-reproof.md`.