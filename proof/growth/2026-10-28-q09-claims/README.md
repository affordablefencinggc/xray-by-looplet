# Q-09 no unbacked compliance claim in the service worksheets (w-services, 2026-10-28)

Branch `feature/services-q09-claims` in `C:\repos\xray-engine-w-services`, on top of
`feature/services-fire-demand` (daa10e1b), because the guard sits beside the H-09 basis tests.
Commit: `0e9c7914f` (test only; no product code changes).

## What the row asks and what was measured

Q-09 "Every compliance claim identifies applicable published criteria." A search of `src` for
compliance, certification, conformance and approval wording on 2026-10-28 found no positive
compliance claim anywhere: every match is a negation ("Nothing here ... certifies",
"not a compliance statement"), an exclusions list, or a business approval (price-book approval,
submittal approval), which is not a compliance claim. The only place a standard is named is the
fire worksheet's design basis (H-09), which counts only when its edition and jurisdiction are
stated and is kept with the result and the review.

## What changed

- `src/studio/industries/fire/fireForm.test.ts`: a guard test that reads every source file of the
  HVAC, plumbing, fire and structural worksheets (more than 40 files) and fails if any compliance,
  certification or conformance wording appears outside a negated sentence or an exclusions list.
  Comments that run over several lines are read as one sentence. The H-09 tests in the same file
  already require a named standard to carry its edition and jurisdiction.

## Evidence

- `tests/red-planted-claim.log`: with "This sprinkler layout complies with the standard." planted
  in `firePolicy.ts`, the guard goes red and names the file and sentence; restored.
- The fire worksheet's basis line ("Worked to <standard>, <edition>, <jurisdiction> (as you state
  it).") is shown in the H-09 captures: `proof/growth/2026-10-28-fire-demand/runs/`.
- Gates on this tip: run-src-tests 4766 tests, 4765 pass, 0 fail, 1 skipped; tsc 0; build 0;
  planning suites 34/34; proof-expiry 15 current, 0 expired.
- No browser journey: the guard is a property of the source text, not of a screen; the screen
  side (the basis line) is the H-09 journey.

## Limits (the row stays partial)

- The guard covers the four service worksheet folders. The rest of the product was searched by
  hand once (no positive claims found) but is not guarded; electrical (Codex A) and construction
  (w-field) are outside this lane and not scanned.
- There is no project-wide register of jurisdictions and editions: only the fire worksheet states
  a basis. HVAC thresholds (6 and 8 m/s, plus or minus 10 per cent) are labelled project criteria,
  not a standard.
- Remaining boundary: no project-wide jurisdiction and edition register, and the no-claim guard
  covers only the HVAC, plumbing, fire and structural worksheets.
- No standard encoded, qualified review outstanding, not a compliance tool. Jev review pending.
