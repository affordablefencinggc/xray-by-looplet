# F-15 foundation and site-to-building audit

Read-only checkout audit — 2026-10-19. No customer documents were opened, no source/catalogue/checklist/ledger files were changed, and no tests or shared preview were run by this audit.

## Finding

**F-15 is already verified and checked for its exact, deliberately narrow acceptance.** Its criterion is: “Source-traced and derived framing stages reveal individually identified parts in order; completed source geometry stays visible, visible counts match unique identities, and missing foundation evidence remains unresolved at zero generated parts” (PROFESSIONAL-A-Z-CHECKLIST.md:177; catalogue entry public/industry-coverage/catalogue.json:1128-1150). The zero-part foundation display is therefore correct. This is not a missing-proof defect in F-15.

The larger feature Daniel describes—site/setout, earthworks, below-ground services, foundations/slab, and a cumulative foundation-up build—is a **real implementation gap beyond F-15**, already recorded as uncovered findings AF-28 and AF-41 through AF-44 in the current crosswalk (catalogue lines 7682, 8116, 8150, 8178, 8204). Existing proof explicitly says those stages have not been implemented.

## What works today

- /floor-lab routes to ProjectFloorLab (src/routes/floor-lab.tsx:2-4). resolveFloorLabSource binds the hydrated active project, exact active document, hash, bytes and sheet; it currently accepts PDF only and refuses substitution (src/studio/floorLabSource.ts:42-89).
- The project view runs the active PDF through generatePlanTrace, then derives wall framing from that same trace, checks the source binding, and builds the three-stage sequence (src/studio/ProjectFloorLab.tsx:82-139). The sequence has a foundation evidence/context step, source-trace step, and wall-framing step (src/studio/floorConstructionSequence.ts:24-79). Identity and cumulative visibility are enforced (lines 15-17, 82-87).
- The existing synthetic F-15 proof packet reports five individually revealed source parts followed by 214 individually revealed framing parts, retaining the five source parts for 219 cumulative unique parts. It records the honest zero-foundation stage, replay, project/source guards and mobile checks (proof/growth/2026-10-19-construction-sequence/step-01-source-bound-staging/README.md:5-61).
- A separate Python survey path can read DXF survey POINTs, terrain-mesh vertices and contour/breakline polylines. The DXF adapter records points and some lengths/areas/elevations; SurveyPack summarizes spot-level count/fall and mesh/contour/breakline counts (engine/python/xray/sources/dxf.py:346-395, engine/python/xray/sources/base.py:105-173, engine/python/xray/packs_survey.py:59-144). This is survey quantity evidence, not a site model connected to Floor Lab.

## Actual gaps versus missing proof

- **Foundation geometry is not generated or consumed.** In floorConstructionSequence.ts:20-58, the foundation stage is always unresolved with an empty stepPartIds list; its text explicitly says the active automatic trace does not extract foundation/slab components. No footing, slab-level/recess, reinforcing or underground-service geometry enters the active sequence.
- **The site source is not joined to the project floor model.** Floor Lab is PDF-only (floorLabSource.ts:59-72); its generation path calls the PDF plan tracer and wall-framing generator only. Survey DXF quantities are not passed into the viewer or sequence. The model viewer could display source-linked parts, but that alone does not create them.
- **The current DXF representation is insufficient to place a building on a lot.** LWPOLYLINE parsing computes length/area but stores a Measure, not its vertex ring (sources/dxf.py:346-360; Measure has no coordinate array at sources/base.py:105-146). Heavy POLYLINE meshes become XYZ points but the returned data does not preserve face connectivity (lines 361-379). Consequently there is no renderable property-boundary/terrain surface or verified transform between site survey and plan coordinates.
- **A slab category in the general source-building schema is only a data option**, not an active foundation extraction path; the schema has slab but no explicit footing, reinforcement or below-slab service categories (src/studio/sourceBuilding.ts:59-94). The automatic PDF tracer is documented as a wall/opening/roof-estimate tracer (engine/python/xray/plan_trace.py:1-31), not a foundation/site generator.
- floorConstruction.ts and its floor-studio stages describe an authored, illustrative 12 × 9 m apartment (src/studio/floorConstruction.ts:3-76). That fixed example is not evidence for the active project-specific /floor-lab flow.

## Crosswalk and dependencies

- AF-28 is the broader reversible/cumulative foundation-up visualization. Its uncovered statement says F-15 only covers source tracing and derived wall framing (catalogue line 7682).
- AF-41 is site review/survey setout before earthworks/slab; AF-42 is preparation/earthworks before services/foundations; AF-43 is below-ground services before foundations/slab; AF-44 is footings, slab preparation, reinforcement and concrete with evidence/counts (catalogue lines 8116-8238).
- Related A–Z rows include G-01/G-02 (gap, explicitly moved to POST-V1), F-06 (gap), S-07/S-10/S-13 (gaps), T-03/T-05/T-07 (partial), and Q-04 (partial). These are engineering/survey dependencies and should remain honest: a visual model must not be represented as a geotechnical/structural calculation, construction instruction, or verified quantity.
- Site overlay needs a local coordinate/units basis and an explicit, reviewable plan-to-survey registration (or a validated CRS path) before it can claim the building is positioned on the block. Do not infer cut/fill from the survey alone; the existing survey pack intentionally requires a separate design surface before calculating cut/fill.

## Smallest useful independently testable slice

Start with **site-evidence geometry fidelity**, before foundation generation or UI animation: extend the DXF read result with a typed, source-identified closed-boundary ring and terrain-mesh topology (entity handle, layer, units, vertices/faces, and source hash). Add generated synthetic-DXF tests proving exact ring vertices/closed state, spot-level XYZ and mesh faces survive parse/reload, while unit ambiguity or invalid topology is rejected. Do not produce cut/fill, align a house automatically, or create foundation parts in this slice.

That gives the next slice a safe input to display: a project-bound “Site & setout” stage can then render the supplied boundary and levels, require operator control-point registration against the active PDF footprint, and keep foundation output at zero until source foundation evidence or a disclosed assumption is available. Footings/slab/services and their piece-count animation should follow as separate evidence-backed stages under AF-42/43/44; they must not be filled from the old illustrative apartment.

## Existing verification evidence

I did not rerun tests during this read-only audit. The current F-15 proof packet records:

- Focused sequence: 2/2; full source suite: 2,502/2,502; A–Z crosswalk: 13/13. Saved outputs: verification-r2/focused-tests-final.log, verification-r2/source-tests-final.log, and the crosswalk log in the same proof packet.
- Recorded commands suitable for recheck: node --experimental-strip-types --test src/studio/floorConstructionSequence.test.ts; npm run test:src; node --test planning/professional-coverage/audit-crosswalk.test.mjs; npm run typecheck; npm run build:dev.
- Existing visual evidence: browser-r5/browser-results.json (37/37, zero browser/cleanup errors) and the five inspected captures listed in the proof README. The prior run used the explicitly synthetic one-page PDF described there.

This report makes no F-15 status change and contains no customer-source evidence.
