# SC-01l — Correct AF-13 audit-gap attribution

**Status:** verified crosswalk correction. No A–Z requirement state or checkbox changed.

## Scope

AF-13 is the audit note about the complete evidence-export field set. The crosswalk's previous uncovered text instead described independent geometric validation of an operator-selected model-part link. That is a separate product gap from later Takeoff work, not the acceptance gap identified by AF-13's source reference. This slice restores the audit-to-A–Z distinction without changing application behavior or checklist states.

## Change

- `planning/professional-coverage/audit-crosswalk-relations.mjs`: AF-13 now states that the A–Z has no single acceptance criterion for the complete export field set: item, quantity, unit, evidence state, source reference, and related part identities.
- `planning/professional-coverage/audit-crosswalk.test.mjs`: assert the export-field gap is attributed to AF-13 and that geometric-correspondence language is absent from that audit mapping.
- Regenerated `public/industry-coverage/catalogue.json`, `public/industry-coverage/index.html`, and `planning/professional-coverage/validation.json` from the canonical catalogue.
- The independent geometric-correspondence limitation remains a post-audit product gap in the Takeoff/model-link work record; it is not represented as source-audit text. T-12 and the parent implementation slice remain open.

## Verification

- Local generalized-audit reference-lock verification — passed; all 109 locked audit reference positions matched. The source document and its local path are not copied into the repository or proof package.
- `node planning/professional-coverage/generate.mjs` — passed and regenerated only the catalogue report and validation outputs.
- `node --test planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs` — recorded in the evidence folder.
- Generated catalogue parity check — 375 unique requirement IDs, 68 unique industry IDs, 58 audit notes, 109 positional references, and unchanged checked/verified row IDs; output recorded in the evidence folder.
- The current `/industry-coverage/index.html` preview returned HTTP 200 and included the corrected AF-13 export-gap wording; the previous geometric attribution was absent. This content fetch did not measure browser console errors or capture a screenshot.
- `git diff --cached --check` — passed after removing a temporary source-diff artifact that contained a whitespace-only patch context line; the superseded attempt is summarized in the evidence folder.

## Limits

This corrects scope attribution only. It does not implement or prove the audit's export-field acceptance, independently validate geometric model-part correspondence, change the A–Z count, or check any A–Z row. It uses no customer plan or derived geometry and makes no engineering, code-compliance, production-build, native-build, or deployment claim.

## Checkpoint

`az-af13-crosswalk-scope`; selected by Codex under Daniel's updated checkpoint naming rule. Jev review receipt and exact request are in the adjacent evidence folder. Commit SHA is recorded in the campaign ledger after the reviewed commit.
