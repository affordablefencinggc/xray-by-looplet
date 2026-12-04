# S-02 Source revisions for section mass

Selected values retain source and design units. [Known answers, negative controls and limits](steps/S-02.md) / [Synthetic saved record](fixture.mjs) / [Executable project replay](verify.mjs).

## Decisions taken

Record up to 100 sourced section revisions per project. Preserve the entered value and unit in the applied record. Applying to an existing member schedule explicitly previews the three-decimal kg/m value and asks before replacing an existing sourced mass.

## Self-walk

The real storage save and fresh module read restored 10.000 lb/ft and its original table location. The integrated top-level form accepted the complete restored slot. Four deliberate changes to unit conversion, original-unit preservation, revision lookup and rounding each failed their predicted checks. Further checks covered conflicting revisions, identical re-entry at capacity, manual schedule changes, a second section and a foreign project. The row checks did not exercise live browser entry, repeated paste, repeated import or browser Undo. The combined worksheet has its own [milestone evidence folder](../2026-12-04-structural-milestone-two/steps/).

## Remaining scope

Other properties, structural material or member catalogue families, source authentication and qualified engineering review remain open. The [local proposal](REGISTER-TEXT.md) matches the [three-row register handoff](../2026-12-04-structural-milestone-two-register/REGISTER-TEXT.md#s-02).

Row-specific source commit `6adbb5e752ada522338ae6e947c93dffb3ec35ad`. The final integrated pin includes the parent worksheet and persistence schema.

Pin: Code commit fd717fb507fea7c480a4ab88ce6b0cfd23072ec9. Code: src/studio/industries/structural/sectionRevisionLibrary.ts; src/studio/industries/structural/StructuralSectionRevisionPanel.tsx; src/studio/industries/structural/sectionRevisionLibrary.test.ts; src/studio/industries/structural/memberSchedule.ts; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralReport.ts. Re-proof: proof/growth/2026-12-04-s02-material-revisions/README.md
