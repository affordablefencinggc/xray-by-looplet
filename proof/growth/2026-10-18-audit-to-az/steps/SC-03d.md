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

## Recheck — Source-bound Project dialog rendering (2026-10-19)

The supplied screenshot shows a navy register panel and tall, vertically stacked mode choices. A fresh isolated capture against the running 8080 preview uses a generated synthetic SVG only. The machine report records the checkout root, branch, HEAD (`4efe6654ab3fdd2b3296b499092542ab2089bc24`), listener ownership, and SHA-256 for four relevant UI source files; every source hash matches that HEAD.

At 1280×800 and 390×844, the light theme uses the workbench paper/surface colors (`rgb(242, 237, 227)` and `rgb(28, 24, 18)`), mode choices have aligned 18×18px radios, 44px labels and a 9px label gap, and the register/dialog have no horizontal overflow. The alternate dark-theme capture resolves to the charcoal surface and light text. The report records zero browser errors. I inspected the light desktop, dark desktop and narrow screenshots.

Evidence: `proof/growth/2026-10-19-project-dialog-recheck/evidence-live-8080/browser-results.json`, `capture-run.exit-code.txt`, `register-light-desktop.png`, `register-dark-desktop.png`, and `register-light-mobile.png`; the repeatable capture is `capture.mjs`. These artifacts contain no user-supplied plan or screenshot.

## Follow-up — Industry Coverage route isolation (2026-10-19)

The browser context for the supplied screenshot points at `/industry-coverage/index.html`. A fresh isolated visit to that exact route returned the standalone A–Z report with HTTP 200, zero dialogs, no Project register, no Project buttons, no iframe, and zero browser errors. In a separate source-bound workspace capture, the Project register renders with the current theme and compact controls. Therefore the A–Z report document itself does not render the visible Project dialog from the screenshot; these checks do not identify the overlay's origin.

Evidence: `route-isolation-results.json`; the repeatable check is `route-isolation-check.mjs`. It reads no customer document or saved browser state. No application-source change or A–Z tick was made. No production/native build or deployment is claimed; the user-facing preview remains running.

## Follow-up — App-themed register surface and mode controls (2026-10-19)

The Project source register now follows the current workbench palette in both themes. Its new-drawing/revision options render as compact two-column cards with native 18×18px radios aligned beside the text; the shared dialog label rule no longer stretches or stacks those controls.

Verification: the repeatable isolated browser capture uses a generated SVG fixture only. At desktop 1280×800 and mobile 390×844, the register and dialog have no horizontal overflow; the 44px choices keep the radio and label aligned with a 10px gap. The light palette is paper (`rgb(242, 237, 227)`) with ink (`rgb(28, 24, 18)`); the alternate theme is charcoal with light text. Browser errors: zero. I inspected the light desktop, mobile, and dark desktop captures.

Evidence: `proof/growth/2026-10-18-audit-to-az/evidence-sc-03d-ui-repair-latest/capture.mjs`, `browser-results.json`, `register-light-desktop.png`, `register-light-mobile.png`, `register-dark-desktop.png`, and the dedicated synthetic layout regression output (`source-register-layout-test.log`, 1/1). This visual change does not complete an A–Z acceptance item; no checkbox changed. No customer document or screenshot was used. The local development preview remains running; no native build or deployment is claimed.

Checkpoint: `project-register-theme-radio-fix`, commit `3142feb6`.

## Source-bound refresh — current project register (2026-10-19)

The screenshot supplied in the latest turn still differs from the current source-bound render. A fresh, isolated Fast CDP run opened the Project register with only the synthetic `Synthetic-A101-P1.svg` fixture. The result is bound to branch `codex/automatic-live-plan-trace-20261017` at `48ffd27970a208629db99fbbbfe98c1ac6a3722b`; the four register/workspace source files match that commit. It does not identify which cached tab or separate render produced the supplied image.

The run passed all 16 operations with zero browser errors. At 1280×800, the visible new-drawing/revision choices use 18×18px radios, 44px option rows and a 10px gap; the panel and dialog have matching client/scroll widths. The light surface is the app paper color (`rgb(242, 237, 227)`) with dark ink; the alternate charcoal skin uses light ink. At tablet size 1024×768, the dialog and register also have matching client/scroll widths. I inspected the light desktop, dark desktop and tablet screenshots. The user-facing 8080 preview remained running; the isolated temporary preview and browser profile were cleaned up.

Evidence: `proof/growth/2026-10-19-project-register-current/synthetic-register.scenario.json`, `cdp-proof-r2/browser-results.json`, `cdp-proof-r2/launcher-results.json`, `source-binding-cdp-r2.json`, `cdp-proof-r2/sha256-manifest.json`, `cdp-proof-r2/register-light-desktop.png`, `cdp-proof-r2/register-dark-desktop.png`, and `cdp-proof-r2/register-light-tablet.png`. No customer drawing or user screenshot was loaded into the test browser. This remains a visual repair and preview verification; it does not complete or newly tick an A–Z feature requirement.
