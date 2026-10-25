# N-01 baseline review - 2026-10-25

Requirement: Circuit identity is consistent across drawings and schedules.

Result before Wave 2: partial and unticked. This review is the first N-01 commit on feature/electrical-diagram.

## What the current code does

- `circuitRegistry.ts` compares the listed circuit id and board with references in typed drawing and schedule records. It reports duplicate ids and mentions, unknown circuits, board mismatches, and circuits absent from drawings or schedules. Id matching is exact after trimming; C1 and c1 remain separate.
- `ElectricalDraftPanel.tsx` lets the user type circuit, document, and mention rows. `mentionImport.ts` imports only document, circuit, and board mentions from CSV, retaining the file and line in `sourceReference`. The same identity check judges imported and typed mentions.
- `loadSchedule.ts` and `boardSchedule.ts` calculate the load and way schedules separately. The current form has no generated diagram and no circuit rename operation that propagates ids between its schedule records.
- No electrical issue-sheet PDF export path is present in `src/studio/industries/electrical/*.ts` or `*.tsx`. Wave 2 can export an SVG; adding a PDF is out of scope unless an existing electrical issue path is found during implementation.

## Executed evidence

Command: `node --experimental-strip-types --test src/studio/industries/electrical/circuitRegistry.test.ts src/studio/industries/electrical/mentionImport.test.ts src/studio/industries/electrical/electricalForm.test.ts`

Result: 52 passed, 0 failed. Output: `proof/growth/2026-10-25-n-diagram/review/baseline-tests.log`.

Earlier browser evidence for the baseline is in `proof/growth/2026-10-22-n01-mentions-import/steps/N-01-mentions-import.md`. It describes synthetic CSV import with real pointer events at desktop 1280x800 and tablet 834x1112, line-specific refusal, reload persistence, and the identity findings. This review did not run a new browser journey.

## Limits and next slice

The records are manually entered or CSV-imported structured data, not extracted from a drawing or CAD file. Identity has no aliases or renumbering model. Existing schedules have not been independently checked, no standard is encoded, and no qualified electrical review is claimed. Generate a view only from supplied registry, board/way, and load records; preserve imported CSV mentions and report an old id as unknown after a registry rename. N-01 remains partial and unticked until the diagram and propagation journey is proved.

No compliance, safety, permission, production, native, or hardware claim is made. Jev review remains pending for this feature row.