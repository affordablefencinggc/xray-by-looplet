# S-09 Connections, base plates and anchors

Connection forces link to a verified member/load case. The [row evidence](steps/S-09.md) records the executed checks, known answers and remaining engineering scope. The [initial review](steps/S-09-review.md) preserves the starting assumptions.

## Decisions taken

Bind only supplied signed components to the project's current typed schedule review and an exact, unique member, section and force case. Preserve the component values, source revision and sign convention.

## Self-walk

120 stored links reopened across two projects. All 120 wrong-project attempts and 240 member or case substitutions were rejected. The six focused tests also exercised zero demand, missing references, duplicates, stale reviews and edits to saved demand. Each of five deliberately removed guards failed its predicted test.

The [combined worksheet evidence folder](../2026-12-04-structural-studies/steps/) holds the integration records. The [joint project review](../2026-12-04-s09-s10-project-reviews/README.md) exercised stale and cross-project bindings. The row-level checks did not exercise live entry, repeated paste or import, or browser Undo. The [combined gates](../2026-12-04-structural-register-audit/steps/GATE-01.md) record their own scope.

## Remaining scope

Independent engineering verification of the member and case, calculation of reactions, plate and bolt capacity, anchor detailing and qualified review remain open. See the [proposed row wording](REGISTER-TEXT.md) and [two-lot register handoff](../2026-12-04-structural-register-audit/REGISTER-TEXT.md#s-09).

Row implementation or last row-specific correction: `f9d2a01ce481f34639cff62be89865230d9982c8`. The pin below includes the integrated worksheet entry point.

Pin: Code commit c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74. Code: src/studio/industries/structural/connectionDemandForm.ts; src/studio/industries/structural/connectionDemand.ts; src/studio/industries/structural/StructuralConnectionDemandPanel.tsx; src/studio/industries/structural/connectionDemand.test.ts; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralStudies.css; src/studio/industries/structural/structuralReport.ts. Re-proof: proof/growth/2026-12-04-s09-connection-demand/README.md
