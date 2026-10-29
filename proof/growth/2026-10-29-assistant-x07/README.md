# X-07 AI layout/design proposals

Worker `w-assistant`, branch `feature/assistant-verify` (from integration `558acd24`), own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the wording at the end is a proposal for the chief. **No live model**: the provider is a scripted stand-in behind the app's own `/api/architect-ai` route (the owner's default, 2026-10-29, accepts this for the AI rows when it is stated). Synthetic design only (the app's demonstration design). Development browser only. Jev review is pending; nothing here is an approval.

## The named boundary and where each part stands

Acceptance: "Proposal is separately reviewable before modifying authored design." The row's remaining text named two gaps:

1. "An edit the Live assistant proposes is reviewed through the permission prompt ... but it has no geometry preview." **Closed earlier by X-12** (`25eb15e3`, merged in wave 4): the permission prompt for `draw_architect_elements` and `edit_architect_elements` draws the result on a copy of the design, new or changed elements green, removed ones red and dashed, with a sentence, and a proposal the app would refuse is shown as that refusal (`proof/growth/2026-10-27-assistant-boundaries/README.md`, X-12 journey: 84 checks at both sizes, red when the preview is removed).
2. "The comparison is two drawings side by side, not an overlay or a diff of changed elements." **Closed here** (`14ee3671`): under the two drawings the AI layout review now shows the changes on the level in one drawing: walls and openings the proposal keeps drawn as they are, removed ones red and dashed (from the current design), added ones green, with a sentence ("4 walls kept, 1 wall removed, 3 openings removed, 1 wall added."). A layout proposal replaces the level with new records, so elements are matched by position (a wall's two end points to 1 mm either way round; an opening by host wall, kind, size, sill and position), not by id.

## What changed (code `14ee3671`)

- `src/studio/architect/layoutDiff.ts` (new): `layoutChanges(current, proposed, levelId)` returns the kept, removed and added walls and openings, the overlay drawing and the sentence.
- `src/studio/architect/ArchitectAi.tsx`: the overlay figure under the side-by-side comparison, on the same extents; `layoutDiff.css` (new) for it.
- Tests: `src/studio/architect/layoutDiff.test.ts` (new, 5 tests; register it in `scripts/src-test-files.json`).

## Evidence

Headless Chromium, fresh context per viewport, real pointer events, at 1280x800 and 834x1112, on the app's own dev server (port 8133, started, warmed and stopped by the harness). Journey `browser/x07-layout-changes.mjs`, evidence `browser/x07-layout-changes.json`. The expected sentence is worked out by the harness from the saved design and the fixture by matching wall end points itself.

Green on `bfd237bf` (code `14ee3671`; the commits after it change the test file only) with no uncommitted change to the source paths it exercises: **24 checks, 4 captures, PASS at both viewports**, zero unexpected browser errors.

At each viewport: Design > Architectural workspace > Load demonstration (5 walls, 3 openings); AI layout > Generate AI proposal. Proposal A (the four outer walls, no openings): side by side, and "Changes on this level: 4 walls kept, 1 wall removed, 3 openings removed, no walls added." with the partition, the two doors and the window red and dashed and nothing green; the saved design is byte-identical; Discard: byte-identical. Proposal B (the outer walls and a partition at x = 4500 mm): "4 walls kept, 1 wall removed, 3 openings removed, 1 wall added." with the new partition green; byte-identical until Apply; Apply: 5 walls and 0 openings as a new design revision (2 to 3), exactly the reviewed change; Undo in the Drawing studio: 5 walls and 3 openings again. One provider request per Generate.

Captures (`runs/<viewport>/`), each opened and read: `01` proposal A, the two drawings and the overlay (partition, doors and window red dashed); `02` proposal B, the new partition green beside the removed one.

### Red runs

Each fails at BOTH viewports. Reproduce by applying the edit by hand, running the journey with `--expect-red --tag=<tag>`, then `git checkout` the file. `tests/breaks.mjs` applies each break, runs the guard and restores the file (`tests/breaks.json`).

| Tag | Break | What failed |
|---|---|---|
| `no-overlay` | `ArchitectAi.tsx` does not render the overlay (the code before this row) | proposal-A-changes-sentence: no overlay, only the two drawings |
| `match-by-id` | `layoutDiff.ts` matches walls by id | "5 walls removed, 3 openings removed, 4 walls added": every wall of the proposal reads as new |
| `removals-not-drawn` | removed elements not drawn | proposal-A-overlay-marks: no red dashed marks, the partition and openings simply vanish |

Each keeps `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` (all six opened) and `browser/x07-layout-changes-red-<tag>.json`.

Unit breaks against `layoutDiff.test.ts`: matched by id, a reversed wall not the same wall, openings matched without their size, removals not drawn, additions not green, the overlay not rendered. The first run left the last one green (the test read the declaration, not the render); the test was tightened (`bfd237bf`) and the six re-run: 6 of 6 red. With the three browser reds, 9 of 9.

## Gates

Logs in `tests/`, each headed with the tip it ran on (`bfd237bf`).

| Gate | Result |
|---|---|
| Source tests | the repo runner logic with the manifest plus `layoutDiff.test.ts` (not yet registered): 519 files, 5,164 tests, 5,163 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,048 client modules transformed (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | 15 of 15 pricing rows and 45 of 45 other ticked rows current: nothing expired (`proof-expiry.log`) |

## Proposed register wording (X-07: proposed verified, the chief decides)

State: verified (no live model). A design proposal is reviewable on its own before it modifies the authored design, on both paths that propose one. The AI layout review shows the current level and the proposal side by side on the same extents and, under them, an overlay of what changes: walls and openings kept as they are, removed ones red and dashed, added ones green, with a sentence ("4 walls kept, 1 wall removed, 3 openings removed, 1 wall added."), matched by position because a layout proposal brings new records; the saved design is byte-identical until Apply, Discard leaves it byte-identical, Apply makes exactly the reviewed change as a new revision and Undo returns the authored level (`14ee3671`, `proof/growth/2026-10-29-assistant-x07/README.md`). An edit the Live assistant proposes is drawn the same way in its permission prompt before Allow or Deny (X-12, `25eb15e3`). Browser runs at 1280x800 and 834x1112 with real input against a scripted stand-in provider (no live model); red when the overlay is removed, when elements are matched by id, or when removals are not drawn. Limits: the overlay compares the selected level only (a layout proposal changes only that level); rooms are shown in both drawings but not counted in the sentence; what a live model proposes is not shown.

## Commits

- `14ee3671` code and tests.
- The proof commit that adds this package (and the warm-up added to the shared harness library `proof/growth/2026-10-27-assistant-boundaries/browser/lib.mjs`: a fresh dev server is loaded once before a journey starts).
