# I-04 BCF issue exchange proof (partial)

Code commit: `71508fdd1` (`feat(i-04): BCF issue exchange`).

## Scope and row wording

I-04 adds a BCF 2.1 issue workflow in the architectural design workspace. It imports and exports issue topics, comments, viewpoints, selected-component IFC GlobalIds, and view data; validates input before changing the local project store; persists issue data per project; and merges same-GUID topics without replacing prior comments or IFC references.

Proposed register wording: **Partial - BCF 2.1 issue topics, comments, viewpoints and selected IFC GlobalId associations can be imported/exported with validation, project-local persistence and same-GUID merge. A second BCF application round trip remains untested.** Keep the row partial until cross-application interoperability is established. No register edit was made.

## Changed source

- `src/studio/architect/ArchitectWorkspace.tsx` - issues tab and panel integration.
- `src/studio/architect/ifc.ts` - shared stable IFC GlobalId derivation.
- `src/studio/architect/bcfExchange.ts` - BCF 2.1 archive/XML validation, import/export, per-project persistence and GUID merge.
- `src/studio/architect/bcfExchange.test.ts` - BCF validation and merge tests.
- `src/studio/architect/BcfIssuesPanel.tsx` and `src/studio/architect/bcfIssuesPanel.css` - issue workflow UI.
- `src/studio/persistence/adversarialCancelFiles.test.ts` - hostile-file entry census.

## Test and build gates

- Focused BCF and adversarial file tests: 15/15 passed.
- Full source tests: 563 files, 5,779 passed, 0 failed. The protected source-test manifest was not edited; all source test files were run directly in batches, so the registered runner's manifest check was not used for the new test.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed; the database migration step was skipped because `DATABASE_URL` was not set.
- Planning suite: 70/70 passed.
- `git diff --check`: passed.

Tests were written before the BCF implementation was complete. A merge collision regression was made red by reverting the fix; invalid ZIP/XML cases and sequential viewpoint indexes were covered. The first broad source run exposed the missing adversarial-file census entry, which was added before the final green run.

## Browser and archive proof

The headless browser run used port 8136 with real pointer and keyboard events. Green journeys passed at desktop 1280x800, tablet 834x1112 and phone 390x844. Each creates an issue, selects Wall 1, enters a title, description and comment, reloads to check persistence, exports a BCF archive and reimports the same GUID. There was no horizontal overflow or browser error.

Expected-red journeys at all three sizes refused a package with BCF VersionId 3.0, displayed the BCF 2.1 restriction and left the previous topic and storage byte-for-byte unchanged.

The independent Python standard-library reader (`verify/read_bcf.py`) opened all three exported archives. Each contains BCF 2.1, a topic folder with `markup.bcf` and its referenced `viewpoint.bcfv`, and 22-character IFC GlobalIds. It confirmed the comments and camera values. The design is 9 m by 6 m at 2.7 m height; the camera is X=4.5 m, Y=3.0 m, Z=12.6 m with a 9.9 m view-to-world scale. `verify/bcf-reader.json` records PASS for each archive.

All nine I-04 browser captures were opened and read. The desktop MVA view with phone frame and the desktop view with tablet frame were also opened. In both, the frame remained at the workspace gate/read-only state; those frames do not verify the feature. Direct phone and tablet journeys passed separately.

## Expired-row proof refresh

After commit `71508fdd1`, `node scripts/proof-expiry.mjs --register` reported eight ticked rows expired because their named `ArchitectWorkspace.tsx` code changed: C-03, C-04, C-05, C-06, C-09, C-14, T-07 and T-12. Each was rerun with its newest harness copied unchanged. The result README and row pin are in each package:

| Row | Result package |
| --- | --- |
| C-03 | `proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-03/README.md` |
| C-04 | `proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-04/README.md` |
| C-05 | `proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-05/README.md` |
| C-06 | `proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-06/README.md` |
| C-09 | `proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-09/README.md` |
| C-14 | `proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-14/README.md` |
| T-07 | `proof/growth/2026-10-30-codex1-i04-expiry-reproof-T-07/README.md` |
| T-12 | `proof/growth/2026-10-30-codex1-i04-expiry-reproof-T-12/README.md` |

All 96 refreshed screenshots were opened and read in 16 labeled contact sheets under `verify/reproof-sheets/`. The T-07 and T-12 runs' ephemeral browser data was removed. The remaining untracked persistent Chromium profile directory under this I-04 package was excluded from staging; a prior cleanup attempt was rejected by automatic approval review, so it remains in the working clone.

Final expiry reports are included in the delivery record: the general scanner reports 20 verified rows current with no expired or unpinned verified row; the register scan reports 56 ticked rows, 48 current and the eight listed above expired pending the chief's re-pin. These proof reruns do not edit the register.

## Limits

No second BCF application was tested. This is a browser proof only and does not claim production, native or hardware behavior. The I-04 row remains partial pending external interoperability evidence.
