# S-02 Source revisions for structural section mass

Selected values must retain their source and design units. The [row evidence](steps/S-02.md) records the original value, exact conversion, real member schedule result and a project round trip. The [register proposal](REGISTER-TEXT.md) keeps this row partial.

## Decisions taken

Keep a project-local library of up to 100 person-supplied source revisions and apply one to an existing unique schedule section. Preserve source document, table location, designation, revision, original number and original unit. Keep kg/m and lb/ft mass explicit. When the existing kg/m schedule needs rounding, display the result first, preserving the original in the bound record. A new revision requires an explicit selection to supersede one already in use.

## Self-walk

The [verification](verify.mjs) and focused row tests exercised missing source fields, unfinished drafts, an overlength source, duplicate/conflicting revisions, two independently linked sections, repeated entry at the 100-revision limit, tiny and oversized values, rounding ties, a manual change to the schedule, empty and duplicate section IDs, and a foreign project. A fresh adapter read recovered the saved source, original unit and calculated member mass. The [four deliberate changes](red.mjs) each failed their predicted checks. Interactive paste, repeated imports, Undo and visual inspection belong to separate integration evidence.

## Remaining scope

Other physical section properties, material and member catalogue families, authentication of supplied source data and qualified engineering review remain open. The synthetic [saved record](fixture.mjs) is available to the normal-route integration proof.

Pin: Code commit 6adbb5e752ada522338ae6e947c93dffb3ec35ad. Code: src/studio/industries/structural/sectionRevisionLibrary.ts; src/studio/industries/structural/StructuralSectionRevisionPanel.tsx; src/studio/industries/structural/sectionRevisionLibrary.test.ts; src/studio/industries/structural/memberSchedule.ts. Re-proof: proof/growth/2026-12-04-s02-material-revisions/README.md
