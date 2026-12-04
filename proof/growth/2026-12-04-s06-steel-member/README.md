# S-06 Steel and cold-formed design

Utilization and governing checks match benchmark calculations. The [row evidence](steps/S-06.md) records the executed checks, known answers and remaining engineering scope. The [initial review](WAVE-0.md) preserves the starting assumptions.

## Decisions taken

Compare each supplied action magnitude only with a matching-unit supplied capacity. Carry the member, section, load case, method revision and sources, including every equal governing ratio.

## Self-walk

The exact-arithmetic reference checked 168 ratios over 35 hot-rolled and cold-formed records. Cases included tied and nearly equal governing checks, zero demand, duplicate names, missing references, oversized drafts and incompatible units. Reversing the governing comparison failed the three predicted cases.

The [earlier integrated browser observations](../2026-12-04-structural-studies/first-group-browser.json) cover opening synthetic, pre-saved views. The row-level checks did not exercise live entry, repeated paste or import, or browser Undo. The [combined gates](../2026-12-04-structural-register-audit/steps/GATE-01.md) record their own scope.

## Remaining scope

Combined actions, resistance derivation, buckling, verifying supplied capacities and qualified engineering review remain open. See the [proposed row wording](REGISTER-TEXT.md) and [two-lot register handoff](../2026-12-04-structural-register-audit/REGISTER-TEXT.md#s-06).

Row implementation or last row-specific correction: `10b699535d9fa7ab7a99dbbcc650a5808a875633`. The pin below includes the integrated worksheet entry point.

Pin: Code commit c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74. Code: src/studio/industries/structural/steelMemberCheck.ts; src/studio/industries/structural/SteelMemberCheckPanel.tsx; src/studio/industries/structural/steelMemberCheck.test.ts; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralStudies.css. Re-proof: proof/growth/2026-12-04-s06-steel-member/README.md
