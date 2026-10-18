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
