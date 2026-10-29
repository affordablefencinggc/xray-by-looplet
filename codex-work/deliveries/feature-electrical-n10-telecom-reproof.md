# N-10 telecommunications delivery

## Branch and state

- Branch: `feature/electrical-n10-telecom-reproof`.
- Existing N-10 implementation commit named by the register row: `f04a118f2fd692dcab6a9f1edf1a96555f5d81e1`.
- Tested integrated product commit: `b614b730c6094de2b12fa9868b89c87b63eecc19`.
- H2 evidence checkpoint: `d4a6aef93`.
- Row: N-10 remains partial and unchecked; this branch is a proof-only recheck. No register state changed.
- No source, test, manifest, coverage, package manifest, or lockfile changed on this branch. No dependency was installed.

## What the recheck covers

The current-integration green browser journey covers synthetic typed ports, fibres and splices; bounded CSV import with physical line references; user-supplied loss operands; duplicate-splice findings; local save/reload; and withheld calculation when a duplicate reference makes a budget invalid. The expected-red journey uses historical no-N-10 review baseline `cb536986c4137eb01f38643a32e10b5779ad7cc8`. It confirms the exercised flows are absent from that baseline; it is not a counterfactual source removal from current integration.

Direct runs use real pointer and keyboard events at desktop `1280x800` and tablet `834x1112`:

- Green: 97 operations on desktop and 88 on tablet, no browser errors.
- Expected-red: 17 operations at each viewport, with the missing N-10 state observed.
- Captures: 7 direct desktop green, 5 direct tablet green, 1 expected-red per viewport. The failed earlier green attempt is preserved as historical evidence.
- Every capture from the red and green attempts was opened and reviewed. The hash and dimension verifier passed for the 20 reviewed attempted captures.

Multi-view-audit results are separate from the direct viewport runs:

- Desktop direct run: passed at `1280x800`.
- Tablet direct run: passed at `834x1112`.
- Phone frame: the page showed the existing Read-Only Mode workspace lease, so phone behavior was not verified.
- Tablet frame: the same lease prevented feature interaction in the overlay; the direct tablet run is the tablet result.
- The paired desktop/frame screenshots are `06-mva-phone.png` and `07-mva-tablet.png` in `h1/runs-green-r4/desktop-1280x800/`.

## Hand-checked figures

- Base scenario before adding the duplicate S-01 record: F-01 is `2.5 km * 0.2 dB/km + 2 * 0.05 dB = 0.60 dB`; F-02 is `2.5 km * 0.2 dB/km + 1 * 0.05 dB = 0.55 dB`.
- After duplicate S-01 is added, F-01 is marked ambiguous and its budget is withheld; F-02 remains calculated at `0.55 dB`.

The route lengths, per-kilometre losses and per-splice losses are synthetic or user-entered values. No default factor or licensed attenuation table is asserted.

## Gates on the tested code pin

- Focused N-10 tests: 94 passed, 0 failed.
- Registered source suite: 5,519 tests; 5,518 passed, 1 skipped, 0 failed across 14 batches.
- Planning tests: 70 passed, 0 failed across 9 files.
- Exact `npx tsc --noEmit`: exit 0, no diagnostics.
- `npm run build`: exit 0 under a verified 20 percent CPU hard cap; the job had 0 active processes after exit. Existing toolchain warnings and the unset `DATABASE_URL` migration skip are recorded in H2.
- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired, 0 unpinned; partial rows: 40 pinned, 2 fresh and 38 stale.
- `node scripts/proof-expiry.mjs --register`: 51 of 51 ticked rows current, 0 expired; no ticked row expired.
- No package install ran; the previously approved `@pdf-lib/fontkit` package was already present.

## Self-walk and limits

I exercised valid typed rows, CSV import, supplied arithmetic, local reload and duplicate-splice rejection. The duplicate makes F-01 uncalculated while valid F-02 remains calculated. I checked the screen states and manually recomputed both displayed loss totals.

This does not establish actual network records, installed routes, device or splice data, optical measurement, licensed attenuation values, a standard, safety or compliance, a qualified design review, production readiness, native behavior, hardware behavior, or fitness for construction. N-10 remains partial and unchecked. No register wording change is proposed; keep the existing open boundaries. The chief owns register edits and will re-gate and merge this branch.

## Evidence paths

- Package overview and proposed unchanged row wording: `proof/growth/2026-10-30-electrical-n10-telecom-reproof/README.md`.
- Browser runs, capture review and attempted setup history: `proof/growth/2026-10-30-electrical-n10-telecom-reproof/h1/`.
- H2 gates and verifier: `proof/growth/2026-10-30-electrical-n10-telecom-reproof/h2/`.
- Focused tests: `proof/growth/2026-10-30-electrical-n10-telecom-reproof/tests/n10-focused-tests.log`.

The chief-owned register remains `Jev review pending` until Daniel says a model review receipt counts. A content-review receipt is not a register decision.
