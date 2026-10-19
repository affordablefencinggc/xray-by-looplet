# SC-03l — Project-bound component inventory and isolated source trial

Date: 2026-10-20
Branch: codex/automatic-live-plan-trace-20261017
Starting commit: 8b39f7c2e74c26d32f3d2f65da34d36c645f4c89

## Scope completed

- Removed the hard-coded example inventory from application startup and moved a synthetic-only inventory fixture into test code.
- New projects now start with an empty component inventory whose projectId matches the active job; no component is selected.
- Inventory writes, reads, live store updates, and project backup validation reject a foreign projectId. A mismatch preserves existing bytes, blocks autosave and shows an empty project-bound view while recovery is pending.
- Replaced the demo reset action with an explicit, confirmed empty-inventory recovery action.
- The sample bolt-count source-trial action now creates a separate project before importing its bundled public reference drawing. It checks hydration/readiness and project/source identity, saves the active project, and reports an isolated-import failure without pretending the import succeeded.
- The Components right rail shows a neutral restore message while the project is hydrating or its inventory identity does not match.

## Verification

- npm run typecheck — passed, exit 0.
- npm run test:src — 2,530 tests across seven batches; 2,530 passed, 0 failed, 0 skipped.
- Focused inventory, project-switch and backup tests — 73 passed, 0 failed.
- node scripts/verify_review_fixes.mjs — all four proof cases passed.
- npm run build — passed, exit 0.
- Dev browser: 22/22 operations passed, 0 browser errors; exercised empty project inventory, its project identity, filter/search controls, mismatch rejection/recovery and project-pane navigation at desktop and mobile widths.
- Isolated source-trial browser flow: 15/15 operations passed, 0 browser errors; proved the original project retained its own synthetic drawing, the trial drawing appeared only in the separate trial project, and switching back and forth restored each project's own source and inventory identity.
- Built production preview: 22/22 operations passed, 0 browser errors; confirmed the empty state, separate-project CTA/copy, cleared search and mobile width without horizontal overflow. Desktop and mobile screenshots were visually inspected.
- The existing user preview on port 8080 remained running. Browser checks used isolated temporary preview and browser processes.

Evidence is in this folder:
- typecheck-final.log and typecheck-final.exit-code.txt
- source-tests-final.log and source-tests-final.exit-code.txt
- focused-tests-final.log and focused-tests-final.exit-code.txt
- review-fix-proof-final.log and review-fix-proof-final.exit-code.txt
- build-final.log and build-final.exit-code.txt
- browser-run-r5/ (dev), isolated-trial-browser-run-r3/ (cross-project trial), and built-browser-final-r3/ (production bundle), including scenarios, reports, manifests and inspected screenshots

## A–Z handover status

No A–Z checkbox or assessment state was changed in this slice. This work closes only a bounded project-isolation defect; it does not satisfy or check off the broader A–Z acceptance row.

The last audited A–Z catalogue contains 375 requirements, 28 categories and 68 industry profiles. The crosswalk has 53 actionable findings and 5 strengths across 109 positional references (96 direct links, 328 related links); 61 acceptance gaps remain uncovered, and 29 actionable findings still lack a direct A–Z link. The last reviewed status register reports 8 verified/checked, 98 partial, 249 gap, 19 dependency-blocked and 1 failed; 187 rows are explicitly deferred to Post-V1. See proof/growth/2026-10-18-audit-to-az/LEDGER.md, proof/growth/2026-10-19-az-parallel-resourcing/foundation-next-wave/AUDIT.md, and proof/growth/2026-10-19-az-parallel-resourcing/acceptance-reassessment/REPORT.md for the prior evidence and limitations.

## Next work

Continue the residential-building ledger in construction order, while preserving the distinction between proven, partial, blocked and open rows:
1. Site boundary, survey elevation and setout (AF-41).
2. Excavation and earthworks (AF-42).
3. Below-ground services (AF-43).
4. Footings, slab preparation/recesses, reinforcement and concrete (AF-44).
5. Ground structure and framing, then roof/weatherproofing and envelope (AF-45–AF-47).
6. Above-ground services and internal linings/finishes (AF-48–AF-49).

The existing F-15 verification is narrow: it proves source-traced parts and derived wall framing remain individually identified and cumulative, while honestly showing no generated foundation parts when foundation evidence is absent. It does not implement the site-to-slab stages above. The last audits note that Floor Lab traces PDF walls/openings and derives framing but has no active foundation/slab or below-ground-service generator; survey DXF data is not yet joined to the building model. Do not describe this slice as implementing a construction sequence or engineered quantities.

For each further topic, define its acceptance and evidence IDs first, keep project/industry/user/settings namespaces isolated, prove the user journey in the browser at desktop and mobile widths, inspect the screenshots, then commit. Update A–Z status only after its exact acceptance is proven and the relevant change is committed.