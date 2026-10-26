# Walk 39 D: one row per circuit

Requirement: enter circuit id, board, connected load and source, way, phase, and an optional voltage-drop run in one row. Keep the existing detail sections below and write the row into their current records.

## Decisions

- Keep the existing saved form shape. Derive the table rows from the circuit identity, load, way, and voltage-run arrays already used by the worksheet.
- Do not migrate old drafts on open. Only a user edit writes new values.
- A newly added row creates one load and one way record. Its load source is typed by the user. An optional voltage run starts blank and remains visibly incomplete until its detailed values are supplied below.
- If an old draft has multiple or conflicting load/way records for one circuit, show one read-only table row and preserve every original record in the detailed sections.
- Keep N register rows partial and unchecked; this workflow entry change alone does not demonstrate their full acceptance sentences.

## Verification checklist

- [x] New test fails before implementation and passes after it.
- [x] An old-shape draft opens without changing any existing load, way, identity, or voltage-run details.
- [x] A single table row reflects circuit records across the existing sections; edits update those sections.
- [x] New rows require a non-empty, unique id and a user-entered load source; no source is invented.
- [x] The optional run can be added without replacing an existing run.
- [x] Duplicate records remain visible below and are not silently collapsed or overwritten.
- [x] Headless browser proof at 1280x800 and 834x1112 uses synthetic data and the pointer-lock guard before navigation.
- [x] Screenshots are inspected; no browser errors, page overflow, or hidden table columns without a visible sideways-scroll note.
- [x] Self-walk tries empty/duplicate/long ids, total-changing edits, repeated paste/import, reload, and undo once.
- [ ] Typecheck, source suite, planning suite, web build, and proof-expiry gates are recorded.

## Scope

- src/studio/industries/electrical/ElectricalDraftPanel.tsx
- src/studio/industries/electrical/electricalCircuitEntry.ts
- src/studio/industries/electrical/electricalCircuitEntry.test.ts
- src/studio/industries/industryDrafts.css
- scripts/src-test-files.json
- walkthrough.md
- proof/growth/2026-10-26-walk39-electrical-d/
