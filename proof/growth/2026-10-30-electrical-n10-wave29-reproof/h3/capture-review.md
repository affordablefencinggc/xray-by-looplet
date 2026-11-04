# Wave 30 capture review

Every successful capture from the wave 30 N-10 red and green runs was opened and inspected. The image dimensions and hashes are checked by `verify-wave30-captures.mjs`.

## Expected-red, 1280x800 and 834x1112

- `h1/runs-red-wave30-r4/desktop-1280x800/01-n10-absent-before.png`: Estimate workspace appears; no telecommunications and fibre worksheet is present. 17/17 expected absence checks passed.
- `h1/runs-red-wave30-r4/tablet-834x1112/01-n10-absent-before.png`: same expected absence at the direct tablet viewport. 17/17 checks passed.

## Green, desktop 1280x800

- `h3/runs-green-wave30-r1/desktop-1280x800/01-typed-telecom-records.png`: synthetic F-01 and S-01 records show source references.
- `.../02-telecom-csv-imported.png`: imported F-02 retains the physical CSV line reference.
- `.../03-calculated-loss-budgets.png`: F-01 shows 0.60 dB and F-02 shows 0.55 dB from supplied operands.
- `.../04-reloaded-telecom-draft.png`: calculated rows remain after local draft reload.
- `.../05-duplicate-splice-finding.png`: duplicate S-01 is disclosed; F-01 budget is withheld and F-02 remains 0.55 dB.
- `.../06-mva-phone.png`: phone frame at 390x844 is Read-Only Mode; N-10 behavior is unverified there.
- `.../07-mva-tablet.png`: embedded tablet frame at 820x1180 is Read-Only Mode; N-10 behavior is unverified there.

## Green, direct tablet 834x1112

- `h3/runs-green-wave30-r1/tablet-834x1112/01-typed-telecom-records.png`: typed F-01 and synthetic route provenance are visible.
- `.../02-telecom-csv-imported.png`: imported F-02 keeps its line reference.
- `.../03-calculated-loss-budgets.png`: 0.60 dB and 0.55 dB outputs, source columns, and supplied formula are visible.
- `.../04-reloaded-telecom-draft.png`: calculated rows and records persist after reload.
- `.../05-duplicate-splice-finding.png`: duplicate S-01 is shown as a finding; the ambiguous F-01 budget is withheld.

The result table fits more comfortably at the direct tablet size, but the source column remains dense. The desktop central pane is narrow and wraps long source text heavily. No production, native, hardware or real-network condition is represented by these synthetic captures.
