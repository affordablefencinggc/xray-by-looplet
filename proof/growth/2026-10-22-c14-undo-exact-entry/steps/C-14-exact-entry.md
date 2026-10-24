# C-14 fix: undo and redo from the Exact entry field

Defect from the Chrome walk (proof/growth/2026-10-24-chrome-checklist, row C-14): Ctrl+Z only worked with the Select tool and was ignored while the Exact entry field had focus. With a drawing tool active the Exact entry field is the field that has focus, so undo looked broken whenever someone was drawing.

Cause: the workspace key handler returned early for any input, textarea or select, so Ctrl+Z and Ctrl+Y never reached the design history from the Exact entry field.

Fix (`src/studio/architect/historyKeys.ts`, used by `ArchitectWorkspace.tsx`): when the Exact entry field is empty there is no typed text to undo, so Ctrl+Z and Ctrl+Y step the design history there, as they do elsewhere in the workspace. When something is typed, the field keeps its own text undo. Every other text field is unchanged.

Evidence, at desktop 1280x800 and tablet 834x1112, real keyboard events, a new empty design, two walls drawn with the Wall tool:

- With the empty Exact entry field focused, Ctrl+Z took the design from 2 walls to 1.
- With 4500 typed in the field, Ctrl+Z left the design at 1 wall (the field's own undo).
- With the field empty again, Ctrl+Z reached 0 walls and Ctrl+Y brought back 1.
- Break on purpose: with the helper changed back to ignore every text field, the unit test fails (tests/red-text-fields-ignore-undo.log) and the harness fails at the first undo, 2 walls where 1 was expected (tests/red-text-fields-ignore-undo.json). The file was then restored.
- Unit tests: `src/studio/architect/historyKeys.test.ts` (4 tests). tsc clean, the full src suite has 0 failures, and the smoke gate shows 90 screens with 0 problems.

Limits: the register row C-14 stays verified on its original package (`proof/growth/2026-10-21-c14-undo-history`), whose verifier still passes; this package adds the evidence for the fix and does not change that row's wording. Undo from other text fields (names, notes) still belongs to those fields. Only the architectural workspace was exercised. Verified in the live development browser at the two viewports only; Jev review is pending.
