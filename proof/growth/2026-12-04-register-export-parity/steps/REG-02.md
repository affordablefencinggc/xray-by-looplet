# REG-02. Regenerate the coverage export with three reviewed acceptance sentences

[The source patch](../align-reviewed-acceptance.patch) replaces three acceptance definitions in `planning/professional-coverage/catalogue.mjs`. The reviewed Markdown already carries these sentences. The November chief handover assigns catalogue source and published artifacts to the chief. This package supplies the tested patch for that handoff.

| ID | Reviewed acceptance |
|---|---|
| C-13 | Plot output matches declared styles. |
| D-14 | A named saved view restores the correct original page and viewport. |
| T-10 | Each quantity opens the exact source page, focuses its region, visibly highlights the linked geometry, and confirms the current source revision. |

The trial used a separate full Git clone at `9ccb02123114f1d68dfe45ba282cbd2be9f7743b`, on Windows with Node 24.19.0. Running the normal generator on the original catalogue produced 28 categories, 375 requirements and 68 profiles. The checker still exited 1 and identified these same three acceptance differences.

The following commands reproduce the correction in a disposable full checkout that includes this proof package. Both generator invocations write into that checkout.

```powershell
node planning/professional-coverage/generate.mjs
node scripts/register-status.mjs --check-export
git apply --check proof/growth/2026-12-04-register-export-parity/align-reviewed-acceptance.patch
git apply proof/growth/2026-12-04-register-export-parity/align-reviewed-acceptance.patch
node planning/professional-coverage/generate.mjs
node scripts/register-status.mjs --check-export
node --test --test-reporter=tap 'planning/professional-coverage/*.test.mjs' planning/industry-work/coordination.test.mjs scripts/register-status.test.mjs
```

After applying and regenerating, the checker exited 0 and printed `Checked 375 register rows against 375 CSV rows. Differences: 0.` The combined suite passed 48 of 48 on the delivery source and 48 of 48 in the corrected trial.

SHA-256 comparison of two consecutive generations on 4 December covered all six output files. Three changed.

| Output | Observed difference |
|---|---|
| `public/industry-coverage/requirements.csv` | Python's CSV reader found only the three acceptance cells changed across 375 IDs and ten columns. The corrected file's SHA-256 was `8e9e62a27cbf9072d17a5fdacafce27f22d09bf21f3aba53c7ffe50f6d74f64e`. |
| `public/industry-coverage/catalogue.json` | The parsed objects differed only in the same three acceptance fields and the catalogue revision, from `9e0b1c4caad7f0f9` to `529bba502080c3a1`. |
| `public/industry-coverage/index.html` | The generator refreshed the public report with the updated catalogue content and revision. Its countdown also depends on the day it is generated. |

`workflows.json`, `industries.csv` and `planning/professional-coverage/validation.json` matched byte for byte. The checked-in export retains the three differences until the chief applies the source change and regenerates. These are data and generator checks on local files. UI rendering and product acceptance are separate work.
