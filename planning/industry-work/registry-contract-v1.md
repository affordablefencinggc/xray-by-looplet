# Industry workflow and feature registry contract

Status: proposed foundation for the industry workflow ledger. This document defines the identifiers, links, isolation boundaries, and proof needed for implementation; it is not a claim that all workflows or construction-code checks are complete.

## Why this is separate from the A–Z checklist

The existing A–Z IDs (`A-01`, `C-07`, `F-15`, and so on) remain the acceptance checklist IDs. They must not be renumbered or overloaded as industry codes. Existing `IND-##` profile labels remain compatibility references, but they are generated from row position and must not be used as the new permanent industry identity. A new codebook assigns a unique mnemonic code to each industry profile. Display order can change without changing a code or stage ID. Retired IDs remain searchable aliases and are never reused.

New records use typed IDs under the owning industry code:

```text
RBL.STG.001       residential building stage
RBL.ACT.001       user action or button
RBL.SET.001       setting
RBL.TOOL.001      tool or engine capability
RBL.LAY.001       industry layout/focus profile
RBL.EVD.001       evidence requirement
RBL.FEAT.001      app feature
RBL.AZ.A-01       cross-reference to the unchanged A–Z row
```

The example code `RBL` is reserved for Residential Building — decks through low-rise buildings. All other profile codes must be unique and explicitly registered. IDs are identities, not sequence positions. The `order` property controls presentation. Exact ID lookup takes priority over text, aliases, and tags. `C44.1` is accepted as an exact search string only if a registry entry or alias is explicitly assigned to it; it is not a current A–Z requirement ID.

## Industry-specific workflow and interface records

Each industry profile has a stable industry code, its legacy profile alias, a workflow-family reference, explicit cross-industry/work-package links, and an interface profile. The interface profile identifies its primary actions, layout, focus area, navigation, and the stage-specific controls. Different industries can emphasize different actions and layouts while reusing the same shell and shared components.

Each workflow is a graph rather than a forced universal list. A stage record contains:

- stable stage ID and a separate display order;
- required, conditional, or not-applicable applicability, with the condition stated;
- prerequisites and dependency edges, including permitted parallel lanes;
- required inputs, their project/revision scope, and assumptions that must be declared;
- expected outputs and evidence types;
- referenced settings, tools, interface controls, and exact A–Z requirement IDs;
- deep-research references with issuing body, jurisdiction, title/edition, effective date, official URL or local uploaded-document identity, access/licensing note, and reviewed date;
- independent research state and implementation/readiness state.

Project construction progress (not started, in progress, blocked, complete, not applicable) is separate from X-Ray product capability state (not assessed, gap, partial, in progress, failed, dependency blocked, verified). Neither state implies the other. A stage cannot be called complete without its declared evidence and review.

## Residential Building starter map

The first detailed journey starts with the site and below-ground work, then rises from the foundation. It includes: scope, jurisdiction and project rulebook; source drawing register and revisions; boundary/topographic survey with coordinate and vertical datums; geotechnical/site constraints and existing service records; set-out; conditional clearing, demolition and hazard isolation; cut/fill and excavation; underground service location, documented routes/levels/crossings, inspection/testing and backfill; conditional retaining and footing systems; subgrade, subbase, moisture/termite layers and embeds; reinforcement and slab preparation; slab placement, curing and any drawing/user-confirmed recesses; deck or floor-platform branch; ground/upper floor and wall framing; plates, openings, lintels, tie-downs and roof framing; envelope, windows and roofing; above-ground rough-ins; insulation, linings and waterproofing; fit-out, fixtures and finishes; external works, drainage, landscape and access; inspections, tests and authorized certification evidence; commissioning, handover and warranties; operations and maintenance. Procurement, quantities, and quality evidence attach to every applicable stage. A datum, service route, depth, slab recess, or structural member is never invented from an absent source; any display estimate is separately labelled and cannot feed the takeoff.

Other industries use shared lifecycle building blocks and genuinely different specialist workflow families (built environment, digital/documentation, land/site, civil/infrastructure, building services, energy/performance, commercial delivery, fabrication/products, demolition/circularity, temporary/events, operations/assets, and assurance/forensic). Each profile composes the relevant blocks and adds its own ordered stages, actions, layout/focus, research, and A–Z row-level links. A family link does not count as a completed industry map.

## Strict project, industry, user, and setting boundaries

- Every source document, revision, model, measurement, evidence item, construction-stage record, and project rulebook belongs to exactly one project ID. Names and filenames are labels, not ownership keys.
- A project has one explicit primary industry profile. Cross-industry work is represented as an explicitly linked work package with its own industry code and scope; switching an industry view never copies or exposes another project's documents or mutable state.
- Project settings are stored with that project and seeded from a clearly separate profile/device default. Updating one project's settings cannot silently modify another existing project. Presentation preferences have their own user/device scope.
- User-owned data is scoped to a verified user identity when account identity is available. A browser-local device workspace is not represented as multi-user account isolation; any unsupported account-sharing case stays visibly out of scope until identity/access controls are implemented.
- Breadcrumb project tabs show each project's identity and industry. Switching tabs switches the entire active project context. Search defaults to the selected project and its industry; the all-industry catalogue is a separate, clearly labelled scope. Cross-project documents are only visible after an explicit, auditable share/link action and permission check.
- Mutating operations carry and verify the expected user scope, project ID, industry/work-package ID, stage ID, and project revision. A mismatched or stale scope fails closed and does not write.

## Topic proof and A–Z completion gate

Every implementation topic has a registry ID, exact A–Z requirement links, deep-research record, changed-surface file list, focused executed checks, and a browser scenario. The scenario inventories every changed-surface control and clicks each actionable button, link, input, toggle, menu, and navigation control, then independently asserts the resulting state. It checks save/reopen behavior and confirms unrelated project, industry, and user/device preferences do not change; this protects saved work and the established layout. It verifies project/industry isolation with synthetic projects, checks responsive layout and console errors, and saves before/after screenshots and reports with hashes. Every topic also needs deep research records and exact A–Z row-level links, so users can find its complete task scope by stable ID. Existing A–Z checked states remain unchanged until the linked implementation is committed and its declared proof passes. A checklist row is only checked when the actual row acceptance is met; a mapping or research citation alone is not completion.

### RBL.TOP.004 control registry and completion proof

The underground-services topic's `browserControlInventory` and `additionalBrowserControlInventory` are the authoritative controls for the normal workbench surface. Every entry records its stable control ID, exact visible label, control kind, observable result, and a tag-specific selector using `data-topic-control-id`. The catalog IDs must match the rendered UI; adding, removing, relabeling, or changing a control requires updating the inventory and its focused assertions in the same topic slice. Current special controls include the two actor-consideration inputs (`RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION` and `RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION`) and the conditional shared-host recovery button `CORE.ACT.003.CTRL` (`button[data-topic-control-id="CORE.ACT.003.CTRL"]`). Keep this recovery button out of the normal workbench inventory: list it in `conditionalBrowserControlInventory` and enumerate it in the separate `RBL.TOP.004.ERR.001` scenario on `IndustryDraftHost.error-recovery`. The button is in scope only when the host reports a save/lock error and unsaved values are available. At desktop and tablet widths, the error scenario must induce a synthetic lock/save failure, activate the button with a user-like interaction, and prove the controlled export contains only that synthetic draft, preserves the draft, and cannot expose another project. Never trigger an operating-system download in automated proof; capture and inspect the export through a controlled browser download handler.

Each topic change requires a real user-like interaction and an independent observable assertion for every listed control on laptop/desktop and tablet viewports. Inputs are filled, selects changed, disclosure/actions activated, and links checked for the expected destination; a programmatic DOM `.click()` alone is not proof. Test disabled-to-enabled states where they apply, state persistence and reopen when values save, and project/industry isolation with synthetic records. Capture before and after visual snapshots at both viewport classes with viewport dimensions, paths, and SHA-256 hashes, then compare them for unintended layout changes. Also record zero uncaught browser console errors. Commit the topic's changed files before checking any linked A–Z item; re-run the browser proof against the committed revision and keep its evidence attached to that commit. A–Z status remains open until this post-commit evidence satisfies the row's actual acceptance criterion.

Deep research is claim-level, not merely a bibliography. Any legal, code, regulator, or standards claim records all required citation fields: source reference; claim or requirement supported; issuing body; jurisdiction; title and edition; effective date or in-force version; specific locator (section, clause, page, or paragraph); official URL or local uploaded-document ID; access/licensing note; date reviewed; and applicability/limitations. Prefer primary official sources for legal claims. Keep each statement within the cited source's scope, preserve unresolved applicability as research-needed, and distinguish source text from project self-reports, assumptions, and app behavior.

## Acceptance for the registry foundation

1. All current industry profiles receive unique, explicit, permanent mnemonic codes without removing their existing compatibility IDs.
2. Registry validation rejects duplicate IDs/codes, missing links, unknown A–Z references, invalid dependency targets, dependency cycles, and unresolved setting/tool/control references.
3. A search for a stable industry or item ID returns its exact stages/features/settings/tools and row-level A–Z links; scope is visible in each result.
4. Residential Building has the staged below-ground-to-handover map above, with explicit optional/conditional branches, source evidence, setting/control/tool links, and exact A–Z links where supported. Candidate links remain marked as candidates until acceptance text has been checked.
5. Workflow family reuse does not hide missing industry-specific research, stages, or interface differences; incomplete profiles stay visibly in draft/research-needed state.
6. Synthetic browser scenarios test all actions in each delivered topic and prove that switching projects/industries does not display or mutate another project's source or settings. User-account isolation is only claimed after a verified user scope and its own test exist.
