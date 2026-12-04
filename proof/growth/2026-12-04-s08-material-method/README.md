# S-08 Timber, masonry and composite design

Declared material method and limitations accompany results. The [row evidence](steps/S-08.md) records the executed checks, known answers and remaining engineering scope. The [initial review](WAVE-0.md) preserves the starting assumptions.

## Decisions taken

Keep separate records for the three materials. Let the user supply either capacity directly or an explicit sourced multiplier. Return the method, issuer, revision, material condition, limits and operand references beside the result.

## Self-walk

Across 57 synthetic records, an independent exact-arithmetic calculation matched the capacities, ratios and classifications. Tests exercised missing limitations, unfinished inputs, material switching, a stray direct-method factor and a missing factor reference. Dropping limitations and ignoring the multiplier each failed their predicted tests.

The [combined worksheet evidence folder](../2026-12-04-structural-studies/steps/) holds the integration records. The row-level checks did not exercise live entry, repeated paste or import, or browser Undo. The [combined gates](../2026-12-04-structural-register-audit/steps/GATE-01.md) record their own scope.

## Remaining scope

Strength and grade derivation, interaction, stability, determining code applicability and qualified engineering review remain open. See the [proposed row wording](REGISTER-TEXT.md) and [two-lot register handoff](../2026-12-04-structural-register-audit/REGISTER-TEXT.md#s-08).

Row implementation or last row-specific correction: `fa83e643ba7fdf49fbf12b5d1be2098bbf419557`. The pin below includes the integrated worksheet entry point.

Pin: Code commit c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74. Code: src/studio/industries/structural/materialMethodCheck.ts; src/studio/industries/structural/MaterialMethodCheckPanel.tsx; src/studio/industries/structural/materialMethodCheck.test.ts; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralStudies.css. Re-proof: proof/growth/2026-12-04-s08-material-method/README.md
