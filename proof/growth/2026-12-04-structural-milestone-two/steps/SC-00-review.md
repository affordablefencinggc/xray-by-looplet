# Structural milestone two

Starting local checkpoint `77436c6d75f5b71848a60648b87fafd890adbdf8`. The work order assigns S-02, S-03 and S-13 to Codex. All three already have partial status. The existing member schedule, load combinations and bar schedule passed 10, 11 and 9 tests respectively.

| Row | Required result for this increment | Case that must fail |
| --- | --- | --- |
| S-02 | Apply a selected revision's mass per length to an actual section, retaining its source, revision, original value and design unit. | Selecting a different catalogue revision cannot silently rewrite a section already applied. Another project's catalogue cannot supply the value. |
| S-03 | Trace the case total and combination to sourced component loads, masses, conversion parameters and factors. | A source or amount that differs from a bound current project schedule cannot supply the original total. |
| S-13 | Compare the project bar schedule against a transcribed issue whose drawing identity, revision and file fingerprint match the current project register. | Identical total counts with different marks must expose the discrepancies. A different or superseded issue cannot supply the comparison. |

The integrated checks will open the existing Structural worksheet from Estimate, change between its studies, and reload pre-seeded synthetic projects in normal desktop, phone and tablet views. The device-frame audit is look-only. The sources will retain their engineering limitations and the shared register stays under chief ownership.
