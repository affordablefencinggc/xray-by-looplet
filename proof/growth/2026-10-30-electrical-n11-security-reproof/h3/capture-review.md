# N-11 wave 31 capture review

All paths below are clone-local under `node_modules/.cache/xray-n11-wave31-runs/`; image files are intentionally not copied into the proof package. Their byte counts and SHA-256 hashes are recorded in the corresponding browser JSON. Each listed image was opened and visually reviewed.

## Expected-red captures

| Viewport | Capture | Review |
| --- | --- | --- |
| 1280x800 | `runs-red-wave31-r2/desktop-1280x800/01-security-records-absent-before.png` | Estimate worksheet renders; the N-11 security section is absent as expected on the historical UI baseline. |
| 834x1112 | `runs-red-wave31-r2/tablet-834x1112/01-security-records-absent-before.png` | Same expected absence at the direct tablet viewport; browser result reports zero errors. |

## Green desktop captures at 1280x800

| Capture | Review |
| --- | --- |
| `01-typed-device-records.png` | Typed synthetic record fields and source reference are visible. |
| `02-credential-column-refused-and-cleared.png` | Paste area is empty; the password column is named as refused; nothing was imported. |
| `03-valid-csv-and-separate-record-flag.png` | Imported record retains its physical line reference; the existence-only flag is separate and checked. |
| `04-calculated-findings-and-status.png` | Draft, unverified status shows the repeated ID and missing-area findings with their sources. |
| `05-calculated-device-records.png` | Six supplied records remain visible with their supplied descriptions and sources. |
| `06-security-records-after-reload.png` | Findings and sourced rows persist after reload. |
| `07-mva-desktop-plus-phone-read-only.png` | Desktop remains visible beside the injected phone frame; phone frame reports Read-Only Mode. |
| `08-mva-desktop-plus-tablet-read-only.png` | Desktop remains visible beside the injected tablet frame; tablet frame reports Read-Only Mode. |

## Green direct tablet captures at 834x1112

| Capture | Review |
| --- | --- |
| `01-typed-device-records.png` | Inputs fit a single column and show their source labels. |
| `02-credential-column-refused-and-cleared.png` | Paste area is empty and the refused password-column finding is visible. |
| `03-valid-csv-and-separate-record-flag.png` | Two CSV records import with source lines; the existence-only flag remains separate. |
| `04-calculated-findings-and-status.png` | Six-record draft status and both supplied-record findings are visible. |
| `05-calculated-device-records.png` | All six device rows are visible in the direct tablet layout. |
| `06-security-records-after-reload.png` | The same findings and source references persist after reload. |

The direct 834x1112 journey passed all 73 planned operations. The separate MVA phone/tablet frames were not used for N-11 editing because they showed the existing shared-workspace read-only lease; no take-over action was attempted. The CUA browser host was unavailable, so these MVA captures came from the local raw-CDP browser session.
