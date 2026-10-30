# N-12 current-integration reproof

## Requirement and result

N-12 checks supplied solar-string voltage and array power against supplied inverter limits, calculates usable battery energy from a supplied usable fraction, and compares charger load only when supplied simultaneity is known. This delivery is proof-only. The row remains partial and unchecked because equipment values and assumptions are typed, no equipment library or connection rule is encoded, and no qualified electrical review was performed.

The integrated application source pin is `9253473d2b570ab3967c586dda5c71c037280211`. Proof and gates ran at branch commit `19ee645067289a553ddfc9fd1d1abbae9447a329`, after merging that integration tip. No electrical worksheet source files changed between those commits.

## Expected-red and green

At the current branch pin, the expected-red runner temporarily loaded the pre-fix source from `6ae725d7df36eda02d2f30e1fa6071bdd59c6234`. Two calculation assertions and one N-12 issue-wording assertion failed as expected. Both source files were restored byte-for-byte. The current-source suites then passed 30/30.

Headless installed Chrome used visible form input and clicks with isolated contexts at desktop 1280x800 and tablet 834x1112. The expected-red and green runs each passed six assertions at both viewports, captured two screenshots per viewport, reported zero browser errors, and recorded source restoration. The red screenshots show the fractional findings absent on the prior source. The green screenshots show the voltage, array-power and charger-supply findings.

## Hand checks

- `12 * 50.0001 V = 600.0012 V`, which is 0.0012 V above the supplied 600 V inverter limit.
- `12 * 500.001 W = 6000.012 W = 6.000012 kW`, which is 0.012 W above the supplied 6000 W limit.
- `10 kWh * 0.8 = 8 kWh` usable battery energy.
- With charger simultaneity blank, the load is Unknown. At simultaneity 1, `7.4001 kW * 1 = 7.4001 kW`, 0.1 W above the supplied 7.4 kW supply. The issue reports the precise value; the summary line formats the calculated load to one decimal place.
- The displayed DC/AC ratio is `6.000012 / 5 = 1.2000024`, shown rounded to 1.2 and not judged.

## MVA inspection

- Desktop 1280x800: the current N-12 findings are visible.
- Phone frame 390x844: the project shows `Project is currently open in another window (Read-Only Mode)`; no takeover was used.
- Tablet frame 820x1180: the same read-only notice appears; no takeover was used.
- Direct tablet 834x1112: the N-12 fields and findings are visible in both expected-red and green captures.
- All ten current-pin captures were opened and read. There were zero console and page errors.

## Gates and limits

The source suite passed 5,529 of 5,530 tests, with one skipped and zero failures. Planning and governance passed 34/34. The exact `npx tsc --noEmit` command exited 0. The web build exited 0 with a verified 20 percent Windows Job Object CPU hard cap and zero active job processes after exit. Default expiry reported 18 verified rows current and zero expired; register expiry reported 52 ticked rows current and zero expired. No ticked row expired.

Inputs are synthetic and typed. This worksheet does not select equipment, encode a standard or connection rule, estimate energy yield, or establish safety, permission or compliance. No packages were installed. No production, native or hardware claim is made.

## Evidence paths

- H0 current-pin expected-red and green: `proof/growth/2026-10-30-electrical-n12-energy-reproof/h2/reproof/`.
- H1 expected-red and green browser evidence: `proof/growth/2026-10-30-electrical-n12-energy-reproof/h1/browser-red-r2.json`, `browser-green-g2.json`, and their `runs-red-r2/` and `runs-green-g2/` folders.
- MVA evidence: `proof/growth/2026-10-30-electrical-n12-energy-reproof/h1/mva-current/`.
- Current-pin test, TypeScript, build, planning and expiry logs: `proof/growth/2026-10-30-electrical-n12-energy-reproof/h2/reproof/gates/`.
- Screenshot-by-screenshot visual notes: `proof/growth/2026-10-30-electrical-n12-energy-reproof/h1/capture-review.md`.

## Proposed register wording

Keep N-12 partial and unchecked. The current integration reproof confirms the existing bounded comparisons but does not close the remaining equipment-library, connection-rule, standard or qualified-review boundaries. The chief alone updates the register and coverage files.
