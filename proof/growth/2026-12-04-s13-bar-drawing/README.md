# S-13 Compare scheduled bars with an issued drawing

Marks, quantities and geometry reconcile issued drawings. [Known answers and nine focused tests](steps/S-13.md) / [One-page synthetic drawing](SYN-S13-R2.pdf) / [Independent mark comparisons](verify.mjs).

## Decisions taken

Use the live project bar schedule and require the current drawing issue to match its registered document ID and source SHA-256. Preserve one transcription per identified issue and compare individual marks even when the overall count agrees.

## Self-walk

The synthetic issued PDF contained three drawing marks. Its source fingerprint and row locators were checked. Tests exercised reordered and duplicated marks, a changed or unconfirmed source, missing marks, equivalent metre and millimetre values, and submillimetre differences. Comparing only totals or ignoring metre-to-millimetre conversion caused the expected failures. Ninety-six independently constructed cases reproduced their signed differences. The row checks did not exercise live browser entry, repeated paste, repeated import or browser Undo. The combined worksheet has its own [milestone evidence folder](../2026-12-04-structural-milestone-two/steps/).

## Remaining scope

This comparison uses an operator transcription. It covers count, nominal diameter and cut length; further shape dimensions, hooks, bends, automated extraction, shop release and qualified engineering review remain open. The [local proposal](REGISTER-TEXT.md) matches the [three-row register handoff](../2026-12-04-structural-milestone-two-register/REGISTER-TEXT.md#s-13).

Row-specific source commit `307d74b8e3091600ebd8bddbc7b61c8cd18b5619`. The final integrated pin includes the parent worksheet and persistence schema.

Pin: Code commit fd717fb507fea7c480a4ab88ce6b0cfd23072ec9. Code: src/studio/industries/structural/barDrawingComparison.ts; src/studio/industries/structural/BarDrawingComparisonPanel.tsx; src/studio/industries/structural/barDrawingComparison.test.ts; src/studio/industries/structural/StructuralBarDrawingHost.tsx; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralReport.ts. Re-proof: proof/growth/2026-12-04-s13-bar-drawing/README.md
