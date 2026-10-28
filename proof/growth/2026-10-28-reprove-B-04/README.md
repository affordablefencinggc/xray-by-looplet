# B-04 re-proof, 2026-10-28 (w-reprove)

Row: **B-04 Reopen recent projects** - Latest saved revision and source sheets
return after restart.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip); the run was made at branch
  commit e60c8ef0, which differs only by proof files (`srcChanges: ""`).
  Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/restart-acceptance.mjs`, a copy of
  `proof/growth/2026-10-21-b04-browser-restart/browser/restart-acceptance.mjs`
  with only its fixture path changed (read from that package). Assertions
  unchanged. Installed Chrome, headless, one persistent profile; the browser
  process is closed and relaunched between phases.
- Command: `node proof/growth/2026-10-28-reprove-B-04/browser/restart-acceptance.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:36; evidence `browser/browser-restart.json`
  ("result": "PASS"), log `browser/restart-acceptance.log`.

## Results

- Seed (1280x800): the synthetic SVG imported through the file chooser
  (274 bytes, sha256 c0bfbc2a...13c08, the same hash the row names), project
  revision 2, saved revision 2; a sibling project "B04 Restart Sibling"
  created from the library (revision 1).
- Browser closed. Relaunch at 1280x800 (a new OS process: PIDs seed 107556,
  desktop 13564, tablet 44120): the last active project (the sibling)
  restored; project A reopened from the library with revision 2, saved
  revision 2, the same document id and the same drawing bytes.
- Closed and relaunched again at 834x1112: the same result.
- Zero browser errors.

## Captures (all 5 opened and inspected)

`browser/desktop-seeded.png` (Synthetic-B04-Source.svg, 274 B, its SHA-256),
`desktop-project-library.png` and `tablet-project-library.png` (both
projects listed with their revisions and ids), `desktop-reopened-project.png`
and `tablet-reopened-project.png` (A reopened with its drawing and hash).
Seen: the header reads "Untitled project" for the project the library lists
as "New project" (the app's label for a default name); not part of this row.

## Code the behaviour depends on

`src/studio/ProjectLibrary.tsx`; `src/studio/projectRegistry.ts`;
`src/studio/assistant/projectSwitch.ts`; `src/studio/persistence.ts`;
`src/studio/documents.ts` (the row's own list).

## Proposed register text (append to the B-04 row)

Code commit `6bdf2f33`. Code: `src/studio/ProjectLibrary.tsx`; `src/studio/projectRegistry.ts`; `src/studio/assistant/projectSwitch.ts`; `src/studio/persistence.ts`; `src/studio/documents.ts`. Re-proof: `proof/growth/2026-10-28-reprove-B-04/README.md`.

## Limits

A browser-process restart on one profile, not an installed or native app
restart. Headless Chrome. No production, hardware or customer-data claim.
Jev review pending; not an approval.
