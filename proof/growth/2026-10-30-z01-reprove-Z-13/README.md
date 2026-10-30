# Z-13 re-proof after the Z-01 and Z-05 lines in About this build (w-lifecycle, 2026-10-30)

Row: **Z-13 Release notes and capability contract** (ticked).

Why: this branch changes `src/studio/AboutBuildSection.tsx`, a file the row lists: About this build now also says which source this
copy was built from (Z-01: a sentence and a line with the whole commit and, for a dirty tree, the changed-file count and changes
SHA-256) and links the third-party notices (Z-05). Code commits `2649bca4`, `f0688310`, `2af878e6`. The capability contract text, the
platform table and the known limits are unchanged.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Commit `34e4bed8` (branch feature/lifecycle-save-status, clone `C:\repos\xray-engine-w-lifecycle`), clean tree (`srcChanges` empty).
  Own vite dev server on 127.0.0.1:8126 through `scripts/with-app-env.mjs`, started on that clean tree. Headless Chromium, real pointer
  and keyboard events. Nothing installed. No file this row lists changed after `34e4bed8` (`git diff --name-only 34e4bed8 HEAD` on the
  five files is empty).
- Harness `browser/z13-capability-contract.mjs`, copied unchanged from `proof/growth/2026-10-29-ux-units-reprove-Z-13/browser` (SHA-256
  identical, 4B5A0F51...E34F). Command: `node proof/growth/2026-10-30-z01-reprove-Z-13/browser/z13-capability-contract.mjs
  http://127.0.0.1:8126/`; exit 0; `browser/run.log`, `browser/z13-capability-contract.json`.
- Checks at both sizes: about-this-build PASS (build id on screen 8e14ac427997, 4 platform rows, 4 limits shown, the record's 3 limits
  among them); reachable-after-reload PASS.

## Captures (all 4 opened)

- `runs/desktop-1280x800/01-about-this-build.png`, `runs/tablet-834x1112/01-about-this-build.png`: Settings > About this build: the
  latest verified build 8e14ac427997, the new "This copy: Built from commit 34e4bed8a096, with no uncommitted changes." and the full
  commit line, the underlined Third-party software notices link, then the summary and What it delivers.
- `runs/desktop-1280x800/02-known-limits.png`, `runs/tablet-834x1112/02-known-limits.png`: the platform table (Windows desktop Verified;
  web app Verified for the declared journeys only; installed application Not verified; macOS and Linux Not tested) and the four known
  limits, the last line clear of the assistant bar.

## Proposed register text (append to the row)

Re-run 2026-10-30 after About this build gained this copy's source and the notices link (w-lifecycle): the row's own harness
unchanged, PASS at desktop 1280x800 and tablet 834x1112, zero browser errors. Code commit `34e4bed8`. Code:
`src/studio/capabilityContract.ts`; `src/studio/AboutBuildSection.tsx`; `src/studio/SettingsRail.tsx`; `src/studio/workspacePanels.css`;
`src/studio/capabilityContract.test.ts`. Re-proof: `proof/growth/2026-10-30-z01-reprove-Z-13/README.md`.

## Limits

As in the row: the text is static and kept honest by tests; headless Chromium on a development server. No production, native or
customer-data claim. Jev review pending; not an approval.
