# SC-05a — Architect 3D lifecycle colors and element counts

Status: implementation and scoped synthetic browser evidence complete; parent SC-05 and the A–Z checklist remain open.

## Scope

The Architect 3D view now distinguishes the lifecycle states already stored on authored model elements. Existing, demolished, new, and repaired elements have distinct colors; elements without an explicit lifecycle assignment remain visibly **Unassigned**. A compact key shows the visible element count for each state and includes a toggle to restore the source-material appearance. Selection highlighting and window-glass tint are preserved.

Counts are scoped to the selected level or all levels and follow roof visibility. Walls, non-void openings, slabs, and visible roofs count once per authored source element, regardless of the number of 3D meshes used to render them. Void openings are excluded. These colors and counts are display-only: this slice does not change geometry, quantities, lifecycle records, or construction suitability.

## Verification

- Focused tests: 20 passed, 0 failed, 0 skipped. The suite covers distinct lifecycle labels/colors and source-element count behavior, including level scope, roof visibility, void exclusion, and unassigned elements. Log: `../checks-r2/focused-tests.log`.
- `npm run typecheck`: exit 0. Log: `../checks-r2/typecheck.log`.
- Isolated raw-CDP scenario: 20/20 operations passed, with zero browser errors. The fixture was a generated synthetic Architect demonstration project with 5 walls, 3 openings, 1 slab, and 1 roof; no customer plan or customer-derived geometry was used. Exact expected visible counts were Unassigned 4, Existing 3, Demolished 1, New 1, and Repaired 1. Hiding the roof updates the visible count; the color toggle restores the source-material appearance and can be turned back on. Framebuffer sampling detected all four assigned lifecycle hues.
- Mobile assertions at 390×844 confirmed the key stays within the 3D panel, the toggle is 44px high, and the document width is 390px. The full-page mobile layout was not treated as acceptance for this slice.
- Desktop and mobile captures were visually inspected: `../browser-r2/lifecycle-desktop.png` and `../browser-r2/lifecycle-mobile.png`. Full machine report and operation receipts: `../browser-r2/browser-results.json`.
- The existing user-facing preview on port 8080 was confirmed listening under PID 30192 and returned HTTP 200; it was left running. The isolated browser verification used its own temporary preview and cleaned up its own processes.

## Boundaries

No A–Z requirement was checked or reassessed. Parent SC-05 remains pending. This is not evidence of plan/code compliance, engineering adequacy, construction quantities, or a complete lifecycle/procurement workflow. No production build, native build, deployment, or customer drawing test is claimed.

## Files

- `src/studio/architect/Architect3D.tsx`
- `src/studio/architect/architect.css`
- `src/studio/architect/lifecycleAppearance.ts`
- `src/studio/architect/lifecycleAppearance.test.ts`
- `proof/growth/2026-10-19-lifecycle-visuals/scenarios/lifecycle-visual-review.json`
- `proof/growth/2026-10-19-lifecycle-visuals/checks-r2/`
- `proof/growth/2026-10-19-lifecycle-visuals/browser-r2/`

Checkpoint: `architect-lifecycle-colors` (Codex-selected under Daniel's updated naming rule). Jev approved the exact pre-commit source/evidence report; request SHA-256 `d8f6d9b74ca69c700ed9f8b3d0a603041db1684a40674dfeb09eeecdfe07606b`; request and response receipt: `../jev-review-request-r1.json` and `../jev-review-receipt-r1.json`. The local commit SHA is recorded in branch history.
