# U-13 — Synthetic new-project isolation

Status: **partial; checklist row remains unchecked.** This proof covers the Project Library create-project path. It does not complete onboarding or establish every project-switch route.

## Source change

`src/studio/Studio.tsx` — `ModelPane` now supplies an empty-state message that says no source drawing is open when the active document is missing or is the `sample` placeholder. A project with no plan no longer describes a drawing as if it were loaded. The loaded-source and CAD error messages remain on their existing paths.

## Executed journey

`scenario-r9.json` imports an inline synthetic SVG into a fresh isolated project, checks that its active plan bytes are bound to that project, then uses the Project menu and Project Library UI to create a separately named project. It verifies the new project has a fresh ID, only the `doc-sample` placeholder with no SHA-256, no active plan bytes or project binding, and zero runs, gates and annotations. It opens Visualise, checks the no-source empty-state copy, reloads the page and repeats the isolation checks.

- Result: 24/24 operations passed; no browser errors; no cleanup errors.
- Scenario SHA-256: `eda372e94d588b934f5d06ca87cf62ccd0aed50c13f7f691e9ade8cd429f70b3`.
- `npm run typecheck`: passed.
- The synthetic source itself had a valid SHA-256 and was bound to its starting project before project creation.

## Visual evidence

- [Empty model after project creation](../evidence-r1/new-project-empty-model.png) — the viewer says no placed CAD components are present and clearly says no source drawing is open in this project.
- [Empty model after reload](../evidence-r1/new-project-empty-model-after-reload.png) — same project remains empty after reload.
- [Sanitized run summary](../evidence-r1/verification-summary.json).

## Limits

This run uses a synthetic SVG only. It does not cover the header New workflow, alternate project-switch paths, onboarding completion or any customer drawing. U-13 remains partial and unchecked.
