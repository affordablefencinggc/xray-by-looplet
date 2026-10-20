# Branch comparison: automatic live plan trace and Claude scene-render

**Checked:** 2026-10-20
**Purpose:** Keep the current development line clear while carrying forward any useful work from the parked scene-render branch by capability, with project and customer data isolated.

## Branch facts

| Line | Reference | State at this check |
| --- | --- | --- |
| Active development | `codex/automatic-live-plan-trace-20261017` | `b286199bb657e0d182708b74ccc8f996dd12aa9b` |
| Read-only comparison | `claude/scene-render-3js-20261017` | `e9de1bfd3362ca52e7631a5f86dafe7d7a2fac4f` |
| Shared base | `df750711a62ba90efd9e7cda4ef5de5c9fdce9df` | 2026-10-17, “Add estimated roof to live plan trace” |

Since the shared base, the active line has 145 commits of its own and the comparison line has 42. `git cherry` found no matching patch IDs for those 42 commits on the active line. This is a deeply diverged history, not a safe fast-forward or a reason to merge the old branch wholesale. A missing patch ID does not mean its capability is absent; the current app may implement it through different files.

The comparison checkout was left untouched. Its tracked source files have no local edits; its local changes are proof materials plus a handover. The active checkout also has unrelated ledger and proof changes, which were excluded from the checklist-isolation commit and from this comparison.

## Capability crosswalk

| ID | Capability | Active line | Parked line | Finding and disposition |
| --- | --- | --- | --- | --- |
| BR-01 | Drawing-specific 3D trace and wall framing | `ProjectFloorLab` resolves the active project drawing, validates source hash/name, generates the trace and frames that trace. `LiveWireframeViewer` shows individually tagged framing parts, a ribbon plate, and staggered studs. | Automatic trace, framing, parts controls, and visual proof are in its commit history. | The core trace/framing path is present on the active line. Do not re-merge old code just because implementations differ. |
| BR-02 | Foundation-to-finish visual construction sequence | `floorConstructionSequence.ts` currently exposes `foundation`, `source-trace`, and `wall-framing`. Foundation is explicitly `unresolved`; the trace does not extract a slab or under-slab services. | The Oct 18 remaining-work ledger leaves later foundation, services, slab, roof, and trade phases open. Its apartment animation is explicitly illustrative, not tied to an active project drawing. | Still open on both lines. The current project-bound sequence is the right base; extend it in plan-backed stages from site/excavation through services and slab, then vertical work. Preserve cumulative part IDs and distinguish drawn, derived, and assumed geometry. |
| BR-03 | Editable property boundary and site layout | `SiteImport` imports a Looplet 3D site, hands off to the map app, and stores/reopens site files under the selected project ID. This is project-scoped intake and preview, not an interactive boundary editor. | 49 boundary TypeScript files plus 3 assistant-layout integration files cover site data types, GeoJSON/KML/KMZ/Looplet imports, layout edits, history, ground/elevation, quantities, and script/assistant operations. | **Confirmed capability gap.** This is the clearest relevant carry-forward for the requested property boundary, block elevations, and house placement. The old ledger still left real-property validation open, so re-use requires fresh synthetic and real-format proof before any A–Z completion. Map it to current `RBL.TOP.002` Survey, ground model, and setout and `RBL.TOP.003` Site establishment and excavation. Rebuild or port by capability on the active line; do not merge branches. |
| BR-04 | Construction references, industry index, and rate templates | The active line has the current 375-row A–Z coverage view, stable `RBL.TOP.001`–`RBL.TOP.009` topics, and a residential stage registry through `RBL.STG.026`; price-book features also exist in the app. | The parked line adds an older Construction Encyclopedia, variable/rate templates, workbook generators, and supplier/CRM price exports. | **Partial overlap; crosswalk before reuse.** Keep the current A–Z and RBL registry authoritative. Compare generic template mechanics only; do not copy customer-specific examples, CRM records, or supplier price exports into shared application content. |
| BR-05 | “You are here / do this next” guidance | `WorkflowNavigation` provides workflow tabs and static hints. | `WhereNextStrip` derives a next pane from project readiness and blockers. | No dynamic next-action equivalent was found on the active line. Compare the interaction against the current navigation before deciding whether to restore it. |
| BR-06 | Scene renderer and tower showcase | The active line uses the source-linked `SourceModelViewer` and current scene capture/export path. | Adds a Python standalone scene renderer/viewer, tower-frame generator, and a tower showcase. | Treat as optional tooling and illustrative material, not missing project functionality. Do not surface old showcase/customer imagery by default. |
| BR-07 | Native packaging and build worker | The active line contains the DANS1 worker, packaging, and resource-check scripts. | The same named native worker and packaging scripts are present. | No missing native packaging helper was identified in this comparison. |

## Remaining-work ledger interpretation

The parked branch's `XRAY-REMAINING-LEDGER-20261018.md` has 31 slices; only SC-01 is marked done. The remaining slices are pending or blocked, including real-site validation, framing evidence and takeoff linkage, later construction phases, exports, and integrating the encyclopedia. Treat it as historical discovery evidence, not as a current completion ledger or an instruction to merge.

## Moving forward on one line

1. Keep `codex/automatic-live-plan-trace-20261017` as the only active development branch. Preserve the old checkout read-only until its proof materials can be archived without loss.
2. Start with BR-03: map the boundary-editor operations to current RBL topic/stage IDs and the current project-ID isolation contract. Separate source import, survey confidence, coordinate/datum, geometry edits, and generated presentation from verified measurements.
3. Continue BR-02 from the active drawing: the current foundation stage must stay visibly unresolved until the plans or verified survey provide evidence. Then add under-slab services, slab, and vertical stages as explicit, individually counted parts with cumulative animation.
4. For each implemented topic, record exact code paths, evidence, browser checks, and a commit. Only then update the corresponding A–Z requirement; this comparison itself changes no A–Z status.
5. Keep the two histories separate. Port only a capability that maps to a current ID and has current evidence; do not cherry-pick or merge the 42-commit branch wholesale.

## Evidence and limits

- Machine-readable branch facts and exact-path checks: `proof/growth/2026-10-20-branch-comparison/comparison.json`.
- Branch graph and patch comparison: `git worktree list`, `git rev-list --left-right --count`, `git merge-base`, `git log --right-only`, `git cherry`, and read-only tree diffs on 2026-10-20.
- Current source inspection: `src/studio/ProjectFloorLab.tsx`, `src/studio/floorConstructionSequence.ts`, `src/studio/LiveWireframeViewer.tsx`, `src/studio/SiteImport.tsx`, `src/studio/siteLibrary.ts`, `src/studio/WorkflowNavigation.tsx`, and `planning/industry-work/workflows.mjs`.
- Comparison source inspection: `src/studio/boundary/`, `src/studio/assistant/siteLayoutTools.ts`, `WhereNextStrip.tsx`, `tower_frame.py`, and `XRAY-REMAINING-LEDGER-20261018.md` at the comparison branch tip.
- This is a history and capability-path audit. It does not claim full function-by-function parity, re-run the parked branch's test suite, or mark any A–Z requirement complete.
