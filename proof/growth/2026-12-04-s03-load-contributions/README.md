# S-03 Applied load and scheduled member contributions

Applied load totals and combination factors reconcile. [Known answers and eight focused tests](steps/S-03.md) / [Synthetic fixture](fixture.ts) / [Independent arithmetic and negative controls](verify-contributions.py).

## Decisions taken

Bind the contributor list to the active project and schedule fingerprint. Keep the component sign, source, revision and supplied gravity beside each selected member weight. Compare individual cases before reporting combined totals. The fingerprint records the state of the local worksheet.

## Self-walk

The synthetic DL and W cases gave 3.6 and -0.8 kN in the combination. Separate checks covered negative weight, cross-unit forces, cancelling discrepancies, absent evidence, repeated members, changed schedules and a foreign project. Independent fractions matched 120 case sums, 120 factored contributions, 60 totals and 40 model weights. Two deliberate changes to weight signs and factors failed their predicted tests. The row checks did not exercise live browser entry, repeated paste, repeated import or browser Undo. The combined worksheet has its own [milestone evidence folder](../2026-12-04-structural-milestone-two/steps/).

## Remaining scope

The worksheet covers sourced applied forces and selected schedule member weights. General CAD extraction, surface and line loads, rotational actions, generated factors and engineering approval remain open. The [local proposal](REGISTER-TEXT.md) matches the [three-row register handoff](../2026-12-04-structural-milestone-two-register/REGISTER-TEXT.md#s-03).

Row-specific source commit `4fe3c4e94b9514fd24bf09d78ba3e79416da088e`. The final integrated pin includes the parent worksheet and persistence schema.

Pin: Code commit fd717fb507fea7c480a4ab88ce6b0cfd23072ec9. Code: src/studio/industries/structural/loadContributionForm.ts; src/studio/industries/structural/loadContributions.ts; src/studio/industries/structural/LoadContributionsPanel.tsx; src/studio/industries/structural/loadContributions.test.ts; src/studio/industries/structural/StructuralDraftPanel.tsx; src/studio/industries/structural/structuralForm.ts; src/studio/industries/structural/structuralReport.ts. Re-proof: proof/growth/2026-12-04-s03-load-contributions/README.md
