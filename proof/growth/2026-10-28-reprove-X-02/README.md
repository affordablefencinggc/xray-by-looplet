# X-02 re-proof, 2026-10-28 (w-reprove)

Row: **X-02 Versioned data schema** - Unsupported schema is rejected with
original bytes preserved.

Why: the ticked row named no code commit (`no-pin`). Its 10-21 proof used a
fast-CDP scenario. Daniel's decision of 2026-10-28: re-run on current code and
pin, or send back to partial.

Result: **PASS**, in the dev bundle and the production build.

## What was run

- Code commit `6bdf2f330` (integration tip); runs made at branch commit
  50193cf4, which differs only by proof files (`srcChanges: ""`).
- Harness: `browser/x02-unsupported-schema.mjs`, NEW: a Playwright port of
  the 10-21 scenario (same synthetic 108-byte record seeded before boot, same
  checks), each size in its own fresh context, plus two real clicks the old
  run did not make: "Retry loading saved project" (still refused, bytes
  unchanged) and "Download saved project record" (the file equals the stored
  bytes).
- Dev: own vite dev server on 127.0.0.1:8137,
  `node proof/growth/2026-10-28-reprove-X-02/browser/x02-unsupported-schema.mjs http://127.0.0.1:8137/ dev`
  exit 0 at 14:47 (`browser/x02-dev.log`, `browser/x02-dev.json`).
- Built: `node scripts/with-app-env.mjs vite build` (exit 0; the `npm run
  build` script also runs a database migration, which was not run), served
  with `PREVIEW_PORT=8138 node scripts/with-app-env.mjs node scripts/preview-built.mjs`,
  then the same harness with `http://127.0.0.1:8138/ built`, exit 0 at 14:48
  (`browser/x02-built.log`, `browser/x02-built.json`). The two bundles are told
  apart by their scripts: dev loads `@id/virtual:tanstack-start-dev-client-entry`,
  the build `/assets/index-BXL2dk6O.js`.

## Results (dev and built, both sizes)

- The project recovery notice "Your saved project has been preserved" is the
  only thing in the central workspace (no editing pane), with "Editing is
  paused so a blank workspace cannot replace your saved work." and both
  recovery actions.
- The refusal reads "This project was saved by a newer version of X-Ray.
  Unsupported project schema version 99; expected 2." Since 10-21 the
  sentence has the "newer version" prefix; the harness checks that the text
  ends with the version sentence (the 10-21 check was an exact match).
- The stored record is unchanged: 108 bytes, FNV-1a `eec8a721` (the value the
  row names), no legacy v1 record created; unchanged again after Retry; the
  downloaded record is byte-identical to it. No horizontal overflow. Zero
  browser errors.

## Captures (all 8 opened and inspected)

`runs/<dev|built>-<size>/01-refused.png` and `02-after-retry-and-download.png`:
the notice, the refusal text and both buttons; header "Not saved: needs
attention". Downloads are kept beside them.

Observation outside the row: every page, dev and built, loads
`https://grok.com/grok-app-builder/extensions.js`, injected by the grok PWA
plugin (`scripts/grok-pwa-shared.mjs`). Noted for the owner; not part of X-02.

## Code the behaviour depends on

`src/studio/persistence.ts`; `src/studio/persistence.test.ts` (the row's own
list) and `src/studio/ProjectRecoveryNotice.tsx` (the notice and its two
actions).

## Proposed register text (append to the X-02 row)

Code commit `6bdf2f33`. Code: `src/studio/persistence.ts`; `src/studio/persistence.test.ts`; `src/studio/ProjectRecoveryNotice.tsx`. Re-proof: `proof/growth/2026-10-28-reprove-X-02/README.md`.

## Limits

A local production build served by the repository's preview script, not a
deployment. Headless Chrome. No production, native, hardware or
customer-data claim. Jev review pending; not an approval.
