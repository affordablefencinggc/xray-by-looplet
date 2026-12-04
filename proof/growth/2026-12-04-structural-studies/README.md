# S-12 Scope of specialty asset solvers

Selected solver scope explicitly supports the asset type. The [row evidence](steps/S-12.md) records the executed checks, known answers and remaining engineering scope. The [initial review](steps/SC-00-review.md) preserves the starting assumptions.

## Decisions taken

Require a deliberate asset selection. The model accepts only the fixed-base shear-building idealisation implemented by this solver. Its numerical entry evaluates that choice before parsing the physical inputs.

## Self-walk

The scope and modal suites passed nine tests. Bridge, tank, tower, other specialty, empty and unknown selections withheld modes. Broader acceptance of all nonempty strings made specialty and unknown-input tests fail while the supported case still passed. The earlier saved-project browser run displayed the bridge refusal.

The [earlier integrated browser observations](first-group-browser.json) cover opening synthetic, pre-saved views. The row-level checks did not exercise live entry, repeated paste or import, or browser Undo. The [combined gates](../2026-12-04-structural-register-audit/steps/GATE-01.md) record their own scope.

## Remaining scope

Bridge, tank and tower analysis methods, validation against those assets and qualified engineering review remain open. See the [proposed row wording](REGISTER-TEXT.md) and [two-lot register handoff](../2026-12-04-structural-register-audit/REGISTER-TEXT.md#s-12).

Row implementation or last row-specific correction: `311161631ed606b7faba98b9299ccf06a9bcdb45`. The pin below includes the integrated worksheet entry point.

Pin: Code commit c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74. Code: src/studio/industries/structural/structuralSolverScope.ts; src/studio/industries/structural/structuralSolverScope.test.ts; src/studio/industries/structural/modalStudy.ts; src/studio/industries/structural/StructuralModalStudyPanel.tsx; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralStudies.css. Re-proof: proof/growth/2026-12-04-structural-studies/README.md
