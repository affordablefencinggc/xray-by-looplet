# S-05 Dynamic, seismic and wind studies

Modes, damping and hazard assumptions remain inspectable. The [row evidence](steps/S-05.md) records the executed checks, known answers and remaining engineering scope. The [initial review](steps/S-05-review.md) preserves the starting assumptions.

## Decisions taken

Keep the numerical model to one or two fixed-base shear storeys with supplied masses, stiffnesses, common damping, hazard description and sources. An optional spectrum requires a source, edition and matching damping.

## Self-walk

One-storey period pi seconds and the two-storey signed mode shapes matched hand calculations. The 288-mode independent check also tested mass orthogonality. Empty and negative operands, duplicate table periods, zero ordinates and outside-range requests were exercised. Four deliberate changes made their predicted checks fail.

The [earlier integrated browser observations](../2026-12-04-structural-studies/first-group-browser.json) cover opening synthetic, pre-saved views. The row-level checks did not exercise live entry, repeated paste or import, or browser Undo. The [combined gates](../2026-12-04-structural-register-audit/steps/GATE-01.md) record their own scope.

## Remaining scope

General wind and seismic load generation, code spectra, broader structural models and qualified engineering review remain open. See the [proposed row wording](REGISTER-TEXT.md) and [two-lot register handoff](../2026-12-04-structural-register-audit/REGISTER-TEXT.md#s-05).

Row implementation or last row-specific correction: `311161631ed606b7faba98b9299ccf06a9bcdb45`. The pin below includes the integrated worksheet entry point.

Pin: Code commit c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74. Code: src/studio/industries/structural/modalStudy.ts; src/studio/industries/structural/StructuralModalStudyPanel.tsx; src/studio/industries/structural/modalStudy.test.ts; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralStudies.css; src/studio/industries/structural/structuralSolverScope.ts. Re-proof: proof/growth/2026-12-04-s05-modal-study/README.md
