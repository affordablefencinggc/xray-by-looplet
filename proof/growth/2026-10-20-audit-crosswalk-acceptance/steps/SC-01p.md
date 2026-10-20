# SC-01p — Historical A–Z count reconciliation

**State:** complete for this documentation-only checkpoint. The full A–Z product-mapping effort remains open. No A–Z assessment state or checkbox changed.

## Scope

Older checklist and audit-ledger paragraphs used “current” for historical snapshots that counted the legacy F-15 extension as a 376th requirement. This slice labels those figures by their original snapshot, preserves the historical evidence, and states that the current A–Z register has 375 rows while `XRAY.EXT.001` (legacy alias F-15) is separate.

This is not a claim that every A–Z target is implemented or that every industry has a complete product acceptance map. The live index structure covers 375 requirements, 28 categories, and 68 industry profiles. The current audit crosswalk classifies 59 entries (54 actionable findings and 5 observed strengths) across 110 positional references. It records 66 uncovered acceptance statements across 56 entries; 37 actionable findings have related A–Z links but no direct A–Z link. Residential Building is mapped as profile IND-39 and has an ordered 26-stage planning registry; the stage registry is not proof those capabilities exist in the app.

## Verification

- Current generated catalogue reconciliation: 375 requirements, 28 categories, 68 industry profiles; 10 verified/checked, 98 partial, 234 gap, 19 dependency-blocked, 1 failed, 13 not-assessed, and 0 in-progress. The extension remains separate.
- Current crosswalk counts were regenerated directly from the source modules and recorded with their SHA-256 hashes in [`crosswalk-current-metrics.json`](crosswalk-current-metrics.json): 59 entries, 54 actionable findings, 5 strengths, 110 positional references, 66 uncovered statements, and 37 actionable findings with no direct A–Z link.
- Focused crosswalk tests: 14 passed, 0 failed, 0 skipped. Output: `snapshot-reconciliation-tests.log`.
- Documentation diff check: exit 0. Output: `snapshot-reconciliation-diff-check.log`.
- Isolated raw-CDP browser scenario: 21/21 operations passed with zero browser errors and zero cleanup errors. It checked the default 375-row denominator, exact A-01 search, IND-39 filter, verified filter, reset and tablet overflow at 1280×800 and 1024×768. Machine result: `snapshot-reconciliation-browser-summary.json`; scenario: `snapshot-reconciliation-scenario.json`.
- Visually inspected captures: `snapshot-reconciliation-browser-r1/screenshots/desktop-default-1280x800.png`, `desktop-verified-filter-1280x800.png`, and `tablet-default-1024x768.png`.
- The browser runner recorded `sourceTreeClean: false`; the rendered-report assertions are recorded, but no clean-tree application-source binding is claimed. No customer drawing was used.

## Changed records

- `COMPLETE-CHECKLIST.md`
- `proof/growth/2026-10-18-audit-to-az/LEDGER.md`
- `proof/growth/2026-10-18-audit-to-az/steps/SC-01b.md`
- `proof/growth/2026-10-18-audit-to-az/steps/SC-01d.md`

These changes only correct the tense and date context of prior snapshots. They preserve each historical number and do not change any row's implementation state or acceptance status.

## Limits

The whole index is **not mapped end to end**. The catalogue and navigation are established, and some industry/workflow crosswalk exists, but 66 uncovered acceptance statements and 37 actionable findings without direct A–Z links remain in the current crosswalk. Product behaviour must be implemented and proven topic by topic. For residential construction, the safe sequence remains project-bound service evidence before excavation release, then site/foundation/slab evidence, then vertical work; the planning registry alone does not generate those stages. Do not mark an A–Z row complete until its exact acceptance is browser-tested where applicable and the change is committed.

No engineering, code-compliance, structural-design, quantity-certification, production/native-build, deployment, or customer-document claim is made.

## Recovery

Checkpoint: `az-snapshot-reconciliation` on `codex/automatic-live-plan-trace-20261017`.

## Current crosswalk count correction — 2026-10-20

The earlier current-count paragraph in this note used a stale crosswalk snapshot (58 entries, 109 references, 61 uncovered statements, and 29 actionable findings without a direct A–Z link). The source modules now report 59 entries, 110 references, 66 uncovered statements across 56 entries, and 37 actionable findings without a direct link. The regenerated snapshot and source hashes are in [`crosswalk-current-metrics.json`](crosswalk-current-metrics.json). This corrects documentation only; the A–Z denominator, assessment states, and checked flags are unchanged.

Checkpoint: `crosswalk-current-count-correction`.
