# SC-03d — Source register visual repair

**Status:** verified as a scoped UI repair in the development browser.

## Scope

- Replace the register's hardcoded slate palette with the active X-Ray workbench theme tokens.
- Keep source mode radio choices at their intended 18px native size inside the Project dialog; the shared dialog text-field selector had been stretching them to the full row width.
- Keep the change within the source register so unrelated dialog controls retain their current behavior.

## Verification

- `evidence-sc-03d-ui-repair/browser-results.json` — development route returned HTTP 200; zero browser errors; exact theme and control dimensions inspected in isolated browser contexts at 1280×800 and 390×844; no horizontal overflow.
- The same run switched the workbench skin temporarily and confirmed the source register follows the dark theme tokens, then ended the isolated browser without touching saved project/browser data.
- `register-light-desktop.png` and `register-light-mobile.png` — inspected screenshots use only the synthetic source `Synthetic-A101-P1.svg`.
- `capture.mjs` is the repeatable, isolated visual capture. It imports a generated SVG fixture and refuses to capture if any source name is not synthetic.
- No source drawing, customer screenshot, account data, or saved local project was opened or added.

## A–Z tracking and limits

This presentation repair does not complete a new acceptance requirement and does not add an A–Z tick. D-09 remains checked from its earlier, separate revision-lineage evidence. This slice does not claim a production build, native build, or deployment qualification. The existing local development preview remained running.

## Follow-up — Responsive Project dialog width (2026-10-18)

The source drawing register was still constrained by the generic 680px Project-dialog rule, which left its intended two-column content squeezed. The register gets a responsive 1180px desktop maximum while the separate compact Project dialog retains its 680px maximum.

Verification: the isolated browser session used only `Synthetic-A101-P1.svg`. At 1280×800, the Project dialog is 1178px wide and the register is 1128px wide, split into two columns (419.484px / 658.516px); both have matching client and scroll widths. The 18×18px radio controls are left aligned with a 9px label gap. The alternate dark skin resolves to the app's charcoal and light-text tokens. Browser errors: none. The current desktop and dark desktop captures are `evidence-sc-03d-ui-repair-latest/project-register-wide-desktop.png` and `project-register-dark-desktop.png`; the corresponding measurements are in `evidence-sc-03d-ui-repair-latest/browser-results.json`.

This layout follow-up does not satisfy a product acceptance row, so no A–Z checkbox changes. The host preview remained running. No production or native build was run for this CSS-only follow-up.

## Recheck — Project dialog appearance (2026-10-19)

The user's screenshot shows the retired dark register panel and oversized, vertically spaced mode controls. A fresh isolated browser run against the current checkout used only the synthetic source `Synthetic-A101-P1.svg`; it passed 13/13 operations with zero browser errors and clean browser-context cleanup. At 1280×800 and 1024×768, the register uses the light workbench tokens, the radio controls are 18×18px with a 9px label gap, and the dialog/register have no horizontal overflow.

Inspected captures: `proof/growth/2026-10-19-project-dialog-recheck/evidence-r5/project-register-desktop.png` and `project-register-tablet.png`. Machine report: `proof/growth/2026-10-19-project-dialog-recheck/evidence-r5/browser-results.json`; scenario: `proof/growth/2026-10-19-project-dialog-recheck/scenario-synthetic.json`.

This verifies the current checkout in a clean synthetic browser context; it cannot establish which checkout or cached stylesheet produced the user's screenshot. No application-source changes were made in this recheck, no A–Z row was newly checked, and no production/native build or deployment is claimed. The 8080 preview remains running.

## Hardening follow-up — Shared dialog radio controls (2026-10-19)

The shared Project-dialog field rules now exclude `input[type="radio"]` from text-field width, padding, surface, and minimum-height styling. This removes the global cascade hazard that could stretch native radio controls outside the source-register-specific override; the register retains its explicit 18×18px rule.

Verification: `proof/growth/2026-10-19-project-dialog-recheck/evidence-live-8080/browser-results.json` was regenerated against the running 8080 checkout using only `Synthetic-A101-P1.svg`. It passed with zero browser errors, 18×18px radios, a 9px label gap, and no horizontal overflow at 1280×800 and 390×844; the light and alternate dark-theme captures were visually inspected. This CSS hardening does not complete an A–Z acceptance row, so no checkbox changed. The dev preview remains running; no production build or deployment is claimed.
