# U-13 — Header Project → New isolation

Status: **This route is verified; U-13 remains partial and the A–Z checkbox stays unchecked.** The project still lacks a dedicated onboarding flow, and other switching routes remain unverified.

## Requirement and source scope

U-13 requires sample work to stay distinguishable from the user’s source project. The existing header route is in `src/studio/Studio.tsx`; it opens the Project dialog, then `ProjectPlanSwitcher.tsx` calls `startNewProject()`, which confirms before saving and switching through `assistant/projectSwitch.ts`. The project shelf/index and source-byte storage use `projectRegistry.ts` and `documents.ts`.

No product source changed in this checkpoint. It adds a repeatable synthetic acceptance scenario and its proof for the existing header route; it does not change or claim completion of the broader onboarding requirement.

## Executed journey

Scenario `scenario-header-new-r2.json` imported an inline synthetic SVG, confirmed it was bound to the starting project and saved, then followed the visible header Project → New controls and selected **Save and start new project**. The run verified:

- The new project has a fresh ID and only `doc-sample` with `source: sample` and no SHA-256, active bytes, project binding, runs, gates or annotations.
- The prior project appears in the project registry and shelf. Its original SVG remains readable under the original project ID, and its SHA-256 still matches after the switch and after reload.
- Visualise says no placed CAD components are available and no source drawing is open. That empty state survives reload.
- At 1024 × 768, the document width remains 1024 px with no horizontal overflow.

Result: Fast CDP **26/26 operations passed**, zero browser errors, zero cleanup errors. The isolated test preview and browser were stopped by the runner; the user-facing 8080 preview remained open. No typecheck or source test suite was run because this slice contains no product source changes.

Scenario SHA-256: `c8876697a5d8a167e622e31c622db5c87677f3264d8994c9f7ec13f36bcd7ed2`.
Synthetic source SHA-256: `e3dd82b7e645a139741fab77954f8b65ce7a373c50f3236f45de6f84c632f798`.

## Visual evidence

- [Header New save confirmation](../evidence-header-new-r2/header-new-save-confirmation.png)
- [Empty model after switching](../evidence-header-new-r2/header-new-empty-model.png)
- [Empty model at 1024 × 768](../evidence-header-new-r2/header-new-empty-model-tablet.png)
- [Empty model after reload](../evidence-header-new-r2/header-new-empty-model-after-reload.png)
- [Sanitized verification summary](../evidence-header-new-r2/verification-summary.json)

All source data in this run was generated inline as a synthetic SVG. No customer drawing, address or derived customer geometry was used.

## Remaining scope

This proves only the header Project → New path and recoverability of its prior synthetic project. It does not prove other project-switch routes, onboarding, production deployment, a native build or customer-document behavior. U-13 remains partial and unchecked.

Recovery: branch `codex/automatic-live-plan-trace-20261017`; checkpoint `u13-header-new-isolation`.
