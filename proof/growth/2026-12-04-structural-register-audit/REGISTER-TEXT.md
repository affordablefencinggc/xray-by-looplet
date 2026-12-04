# Proposed structural register updates

These are proposed assessments for the chief. The authoritative register at combined code commit `c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74` still records all eight rows as unchecked gaps. Each paragraph is prepared for use after the chief chooses partial for that row.

## First handoff

### S-05

Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; S-05). A fixed-base one- or two-storey shear model shows the supplied floor masses and stiffnesses, signed mode shapes, natural and damped frequencies, damping source and stated hazard assumptions. A versioned spectrum yields an ordinate only within its supplied period range and at matching damping. Hand-calculated one- and two-storey cases and 288 equilibrium checks reproduced the modes. General structural dynamics, wind or seismic load derivation, and qualified engineering review remain open. Code commit `311161631ed606b7faba98b9299ccf06a9bcdb45`. Code: `src/studio/industries/structural/modalStudy.ts`; `src/studio/industries/structural/StructuralModalStudyPanel.tsx`; `src/studio/industries/structural/modalStudy.test.ts`. Proof: `proof/growth/2026-12-04-s05-modal-study/steps/S-05.md`.

### S-06

Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; S-06). For a named hot-rolled or cold-formed steel member, the worksheet compares a supplied demand with its supplied capacity in matching units and retains the load case, source, method revision and every tied governing check. An independent exact-arithmetic reference agreed with all 168 ratios and governing results across 35 synthetic members. Resistance derivation, buckling, combined actions, capacity source verification and qualified engineering review remain open. Code commit `10b699535d9fa7ab7a99dbbcc650a5808a875633`. Code: `src/studio/industries/structural/steelMemberCheck.ts`; `src/studio/industries/structural/SteelMemberCheckPanel.tsx`; `src/studio/industries/structural/steelMemberCheck.test.ts`. Proof: `proof/growth/2026-12-04-s06-steel-member/steps/S-06.md`.

### S-07

Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; S-07). A named reinforced or prestressed member retains its load case, stage, method and the revisions of four source records. Synthetic benchmarks reproduced 375.375 mm2 of passive reinforcement, a 38.25 kN effective tendon group, and signed serviceability and detailing margins. Ten focused tests covered missing evidence and zero or full tendon losses. Deriving service response or design resistance, verifying the cited documents, complete detailing and qualified engineering review remain open. Code commit `0d7be6502a9b824b82128cc336ab6bd12adcac52`. Code: `src/studio/industries/structural/concreteMemberCheck.ts`; `src/studio/industries/structural/ConcreteMemberCheckPanel.tsx`; `src/studio/industries/structural/concreteMemberCheck.test.ts`. Proof: `proof/growth/2026-12-04-s07-concrete-check/steps/S-07.md`.

### S-12

Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; S-12). The modal solver checks asset type before reading numerical inputs. Its supported fixed-base one- or two-storey shear-building model produced modes. The gate refused bridge, tank, tower, other specialty, blank and unknown selections. Widening the gate to every nonempty string failed the expected tests. Specialist solvers, independent validation for those assets and qualified engineering review remain open. Code commit `311161631ed606b7faba98b9299ccf06a9bcdb45`. Code: `src/studio/industries/structural/structuralSolverScope.ts`; `src/studio/industries/structural/structuralSolverScope.test.ts`; `src/studio/industries/structural/modalStudy.ts`; `src/studio/industries/structural/StructuralModalStudyPanel.tsx`. Proof: `proof/growth/2026-12-04-structural-studies/steps/S-12.md`.

## Second handoff

### S-08

Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; S-08). Timber, masonry and composite records retain the named member and case, material condition, issuer, method revision, source and declared limitations beside each result. An independent exact-arithmetic comparison reproduced 57 examples using a directly supplied capacity or a capacity multiplied by a supplied factor. Removing a limitation or ignoring the supplied factor failed the predicted checks. Material properties, grade selection, code applicability, stability, interaction and qualified engineering review remain open. Code commit `fa83e643ba7fdf49fbf12b5d1be2098bbf419557`. Code: `src/studio/industries/structural/materialMethodCheck.ts`; `src/studio/industries/structural/MaterialMethodCheckPanel.tsx`; `src/studio/industries/structural/materialMethodCheck.test.ts`. Proof: `proof/growth/2026-12-04-s08-material-method/steps/S-08.md`.

### S-09

Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; S-09). A connection, base plate or anchor can retain supplied signed force components, directions, matching units, sources and revisions against one unique member, section and load case in the active project's current typed schedule review. Across two synthetic projects, all 120 saved links restored, all 120 cross-project attempts and all 240 member or case substitutions were refused. Independent engineering verification of the member and case, calculated connection reactions, bolt or plate capacity, anchor detailing and qualified engineering review remain open. Code commit `f9d2a01ce481f34639cff62be89865230d9982c8`. Code: `src/studio/industries/structural/connectionDemandForm.ts`; `src/studio/industries/structural/connectionDemand.ts`; `src/studio/industries/structural/StructuralConnectionDemandPanel.tsx`; `src/studio/industries/structural/connectionDemand.test.ts`. Proof: `proof/growth/2026-12-04-s09-connection-demand/steps/S-09.md`.

### S-10

Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; S-10). A cited service compression on a member and load case in the active project's current typed schedule review is compared with a supplied geotechnical record. A 400 kN fixture reproduced 100 kPa mean spread bearing, 100 kN per pile for four equally loaded piles, and 10 mm settlement interpolated within the supplied table. A changed schedule fingerprint withheld results. Unequal pile shares, eccentric loading, ground or pile capacity derivation, independent verification of the load assignment and report, and qualified engineering review remain open. Code commit `0f385083f25d0a5e5f58df3ecb2d59f0727b81ce`. Code: `src/studio/industries/structural/foundationProjectBinding.ts`; `src/studio/industries/structural/foundationInteraction.ts`; `src/studio/industries/structural/FoundationInteractionPanel.tsx`; `src/studio/industries/structural/foundationInteraction.test.ts`. Proof: `proof/growth/2026-12-04-s10-foundation-interaction/steps/S-10.md`.

### S-11

Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; S-11). Each hydrostatic comparison at a named elevation retains the stage, stage revision, datum, observation point, water levels, unit weights and sources on both sides. Independent exact arithmetic reproduced 280 head, pressure and difference values across 56 synthetic stages, including reversal of the higher side. Incompatible stage, datum or units withheld the result. Total water force, earth pressure, seepage, wall or excavation stability and qualified engineering review remain open. Code commit `39533ecabf1a659dceca88f746ef0384b4ea4ae5`. Code: `src/studio/industries/structural/retainingStages.ts`; `src/studio/industries/structural/RetainingStagesPanel.tsx`; `src/studio/industries/structural/retainingStages.test.ts`. Proof: `proof/growth/2026-12-04-s11-retaining-stages/steps/S-11.md`.
