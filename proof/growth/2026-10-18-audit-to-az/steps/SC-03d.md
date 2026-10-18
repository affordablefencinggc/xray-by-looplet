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
