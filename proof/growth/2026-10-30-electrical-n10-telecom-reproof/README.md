# N-10 telecommunications current-integration recheck

## Scope and finding

This is an evidence-only recheck of the existing N-10 telecommunications and fibre worksheet. The existing register row names implementation commit `f04a118f2fd692dcab6a9f1edf1a96555f5d81e1`; this recheck tested the integrated product tree at `b614b730c6094de2b12fa9868b89c87b63eecc19`. No product source, test file, package manifest, register, coverage output, or test manifest changed on this branch.

No new product defect was found in the exercised scenarios. The expected-red run used the historical no-N-10 review baseline `cb536986c4137eb01f38643a32e10b5779ad7cc8`; it confirms the tested N-10 flows were absent there. It is not a counterfactual removal from the current integration commit.

## Evidence

- `h0/RESULTS.md`: baseline selection and expected-red setup.
- `h1/RESULTS.md`: green and expected-red browser runs, scenario limits, hand calculations, and MVA read-only limitation.
- `h1/capture-review.md`: review of every attempted browser capture, including failed attempts.
- `h1/verify-captures.log`: capture verifier result.
- `h2/RESULTS.md`: source, planning, typecheck, build, and proof-expiry gates.
- `h2/verify-gates.log`: mechanical gate-verifier result.
- `tests/n10-focused-tests.log`: focused N-10 tests.

The current-integration green flow covers synthetic typed telecom records, bounded CSV import with physical line references, user-supplied loss operands, duplicate-splice findings, and local save/reload. Direct browser runs passed at desktop `1280x800` and tablet `834x1112`. Expected-red runs were captured at both sizes against the historical baseline. Every capture from the attempted red and green runs was opened and reviewed; the failed setup attempts and their limitations are recorded in `h1/setup-failures.md`.

Hand checks for the supplied examples:

- F-01: `2.5 km * 0.2 dB/km = 0.50 dB`; two splices at `0.05 dB` each add `0.10 dB`; total `0.60 dB`.
- F-02: `2.5 km * 0.2 dB/km = 0.50 dB`; one splice at `0.05 dB` gives `0.55 dB`.

The `0.60 dB` F-01 value is from the base scenario before adding the duplicate S-01 record. After that duplicate is added, F-01 is marked ambiguous and its budget is withheld; F-02 remains calculated at `0.55 dB`. These values were supplied by the synthetic scenario; they are not defaults or a calibrated attenuation table.

## Viewport limits

- Desktop: direct `1280x800` green and expected-red runs passed.
- Tablet: direct `834x1112` green and expected-red runs passed.
- Phone: the multi-view-audit phone frame loaded, but the existing workspace lease showed Read-Only Mode, so N-10 behavior was not verified in the phone frame.
- Multi-view-audit tablet frame: it also showed the existing Read-Only Mode lease, so that overlay frame does not add tablet verification. The direct `834x1112` run is the tablet evidence.

## Gates

- Focused N-10 tests: 94 passed, 0 failed.
- Registered source tests: 5,519 total; 5,518 passed, 1 skipped, 0 failed.
- Planning tests: 70 passed, 0 failed.
- Exact `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0 under a verified 20 percent CPU hard cap; 0 active build processes remained. Existing toolchain warnings are recorded in H2 logs.
- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired, 0 unpinned.
- `node scripts/proof-expiry.mjs --register`: 51 of 51 ticked rows current, 0 expired; no ticked row expired.
- No package was installed.

## Proposed register wording

No state change is proposed. Keep N-10 partial, unverified, and unchecked, with its existing open boundaries: no actual route, device, or splice records or operands were supplied or confirmed by a person; no optical measurement, licensed attenuation table, standard, installed route, or qualified design review was checked. This recheck confirms only synthetic and user-entered worksheet behavior at the stated code pin. The chief owns any register edit.

## Limits

This evidence does not establish real-network behavior, standards compliance, optical measurement, installation correctness, production readiness, native behavior, hardware behavior, safety, or qualified engineering approval. The chief-owned register remains under its existing Jev review pending rule.
