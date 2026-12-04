# S-10 Foundations and soil interaction

Bearing, settlement and pile assumptions match geotechnical inputs. The [row evidence](steps/S-10.md) records the executed checks, known answers and remaining engineering scope. The [initial review](wave-0.md) preserves the starting assumptions.

## Decisions taken

Compare one supplied service compression with a cited geotechnical record. Bind the foundation inputs to the current project, member, section, case, source and typed review. Use a whole-foundation settlement table only inside its supplied interval.

## Self-walk

The spread footing, four-pile and interpolation benchmarks reproduced 100 kPa, 100 kN per pile and 10 mm. The 18 tests covered unequal pile assumptions, incompatible pressure bases, table endpoints, forbidden extrapolation, changed or missing review and cross-project reuse. Breaking interpolation or the live fingerprint made the predicted tests fail. The final component check preserved the supplied settlement location in its result.

The [combined worksheet evidence folder](../2026-12-04-structural-studies/steps/) holds the integration records. The [joint project review](../2026-12-04-s09-s10-project-reviews/README.md) exercised stale and cross-project bindings. The row-level checks did not exercise live entry, repeated paste or import, or browser Undo. The [combined gates](../2026-12-04-structural-register-audit/steps/GATE-01.md) record their own scope.

## Remaining scope

Eccentric loading, unequal pile shares, deriving bearing or pile capacity, verifying that the case actually applies to this foundation and qualified geotechnical review remain open. See the [proposed row wording](REGISTER-TEXT.md) and [two-lot register handoff](../2026-12-04-structural-register-audit/REGISTER-TEXT.md#s-10).

Row implementation or last row-specific correction: `0f385083f25d0a5e5f58df3ecb2d59f0727b81ce`. The pin below includes the integrated worksheet entry point.

Pin: Code commit c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74. Code: src/studio/industries/structural/foundationProjectBinding.ts; src/studio/industries/structural/foundationInteraction.ts; src/studio/industries/structural/FoundationInteractionPanel.tsx; src/studio/industries/structural/foundationInteraction.test.ts; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralStudies.css; src/studio/industries/structural/structuralReport.ts. Re-proof: proof/growth/2026-12-04-s10-foundation-interaction/README.md
