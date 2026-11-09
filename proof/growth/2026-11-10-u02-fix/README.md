# U-02 fixes C1 to C5 and C8: the command list and the shortcut list (2026-11-10)

Source change plus proof. Nothing here ticks U-02: it stays partial. Jev review is pending and nothing here is an approval. No production, native or hardware claim; the browser runs are Chromium with touch emulation, not a real device or a real non-US keyboard.

Chief GO of 2026-11-10 for the findings of the U-02 analysis (`../2026-11-10-u02-analysis/README.md`): C1, C2, C3, C4, C5 limited to what needs no new action, and C8, one delivery, test first, files listed by no ticked row, `Studio.tsx` NOT edited, NOT C6 and C7, focus proofs on the production preview (ROAD 212).

## Verdict in one screen

| Finding | Before (tip 5ae85a549) | After | Measured by |
|---|---|---|---|
| F4 Ctrl+K only on Latin layouts | a Cyrillic, Hebrew or Greek character on the K key: not taken, the list does not open | taken on every layout; Dvorak (k on the physical V key) works; Dvorak's physical K key (types t) stays the browser's Ctrl+T | `paletteCommands.test.ts` (one test, 14 assertions), the journey J1 (synthetic and trusted key events) |
| F3 shortcut view: focus on the body | focus on the page body inside the modal until a Tab | focus on "Back to commands"; Enter returns to the list with focus in the search box | journey J2, production and dev |
| F5 a resting pointer takes the highlight | pointer parked over row 5, Ctrl+K only: row 5 highlighted | row 0 highlighted; a pointer MOVE highlights the row under it; a click runs the clicked row | journey J3 |
| F7 the shortcut list | old pane names, no scale caveat, no canvas, 3D or walk keys | tab names in the order keys 1 to 9 open them, the eight measuring letters say they need a locked scale, rows for the plan canvas, 3D and walking; every claim pinned to the code it describes | five tests, journey J4 (the list text against what keys 1 to 9 really open) |
| F8 what the list finds | 75 of the analysis's 110 queries returned something; "count" found Settings (inside "account"); no "wall", "theme", "overview" | 82 of 110; word-start matching; keywords for what people say; Project overview offered | four tests, `probe/summary.out.txt` section 2, journey J5 |
| F2 dev-server focus loss | on the dev server focus fell to the body after every dialog (StrictMode) | focus returns to the opener on the dev server too, for the command list, the shortcut view and the Project menu dialog | journey J6 on BOTH servers, with a red run on dev |

Journey (`browser/u02-fix-journey.mjs`, real key presses, 1280x800 and 834x1112): **before 15 of 28 checks pass per size on the unchanged tip's production build; after 32 of 32 per size on the fixed production build and 32 of 32 on the fixed dev server** (`probe/summary.out.txt` section 1).

Cost, said plainly: (a) typing the MIDDLE of a word no longer matches ("ricing" finds nothing; "count" no longer finds Settings through "account"); the START of a word still does, and keywords were added for what people say; (b) the list is 22 commands with nothing typed (21 before) and "Project overview" is the first, because key 1 opens it; (c) the shortcut view is longer (22 rows, was 17) and its key column wraps, so the 3D keys row is a narrow tall cell on a phone; (d) three screens' details of the list changed wording ("Measure a run (length); needs a locked scale (without one the key opens Measure and picks no tool)"); the cited palette journey's own checks for the list's wording still pass.

## What changed

Five code commits on `feature/fix-u02-palette-1110`, each with its tests first (red, then green), then this proof. `git diff --shortstat 5ae85a549 <branch before this proof> -- src`: 5 files, +246 -32. `node scripts/who-lists.mjs` on all five: no ticked row lists any (the palette files are listed by the unticked U-02 only; `WorkspaceDialog.tsx` by none). `Studio.tsx` is not edited; no new suite (`paletteCommands.test.ts` is registered), no package, nothing installed.

| Commit | What | Files |
|---|---|---|
| cc5cd6883 C1 | `isPaletteShortcut` takes the event's `code` as well: the typed Latin letter k wins wherever its key is; the physical K key counts only when the layout types a single non-Latin character on it (or "Unidentified"); no other modifier on any layout | `paletteCommands.ts` |
| 3f371921b C2, C3 | the Back button has a ref and an effect focuses it when the shortcut view shows; the rows use `onMouseMove` (only when the row is not already highlighted) instead of `onMouseEnter` | `CommandPalette.tsx` |
| 7bd6df5e7 C4 | new `SCREEN_KEYS`; the 1 to 9 row built from it; the locked-scale caveat on L, A, C, K, R, E, B, N; rows for the plan canvas (arrows with Shift and Alt, Enter, Esc), the 3D canvases (arrows, Shift + arrows, + and -, Home or 0) and walking (W A S D); the key column wraps | `paletteCommands.ts`, `commandPalette.css` |
| 8e98f7c9f C5 | `filterCommands` matches the start of a word (any script, punctuation words ignored); keywords for Measure (count, length, perimeter, snap, angle, rectangle, circle, arc), Design (wall, roof, slab, room, opening, door, window, floor, elevation, building), Estimate (invoice), Settings (theme, skin, appearance, cream, charcoal, colour); the new first entry "Project overview" on the existing `pane` action | `paletteCommands.ts` |
| 1243cb5d9 C8 | `WorkspaceDialog` captures the opener ONCE (a ref), opens only if not open already, and returns focus in a microtask only if the dialog has really left the page (`isConnected` is false after a real unmount, true after StrictMode's simulated one); the `ref.current?.close()` of the cleanup is gone | `WorkspaceDialog.tsx` |

C5 entries NOT added, because each needs a new command action that `Studio.tsx` would have to carry out: Report a problem, Diagnostics, Log in, MCP, the Project menu, Settings > Appearance as a section, backup and restore, layers and blocks. They stay for the Studio.tsx batch (with C6 and C7). The sweep's queries for them still return nothing.

## C1: how both layouts were proved

The rule is "the typed letter k wins; the physical key counts only for a non-Latin character", so that Dvorak is not broken the other way. Proved four ways, none of which needs a real foreign keyboard:
1. **Unit test** (`paletteCommands.test.ts`, red before, 14 assertions): QWERTY and AZERTY (k on KeyK: the same place), Cmd+K, Dvorak (k on KeyV: opens), Dvorak's physical K (types t, KeyK: does NOT open), Cyrillic, Hebrew and Greek on KeyK (open), "Unidentified" (opens), a dead key (does not), a non-Latin letter on another physical key (does not), Shift or Alt (never), no modifier (never), no `code` at all (the old behaviour).
2. **Journey J1, synthetic events** on the live page: a cancelable `keydown` on `window`; `dispatchEvent` returns false when the studio took it and the list opened. Before: the three non-Latin cases were not taken (13 of 28 checks failing included them).
3. **Journey J1, trusted events**: `Input.dispatchKeyEvent` through the DevTools protocol (the browser itself delivers the event, with the key and code a layout would give): QWERTY opens, Russian opens, Dvorak (k on KeyV) opens, Dvorak's physical K (key t) does not. These four checks were added after the red run, so they have no "before"; the unit test and the three synthetic checks are the red evidence.
4. The old test that no other modifier opens the list is still green (a break that allows Shift is caught by it and by the new test).
Not proved: a real keyboard with a real input method editor, and the browsers' own Ctrl+K when the page does not take the key.

## C8: StrictMode, proved on both servers

- Red on dev: with ONLY the tip's `WorkspaceDialog.tsx` swapped into the dev server's tree (sha256 `8585eed4...`; restored by `git checkout` and checked identical to the fixed file `10a60c48...`), the journey fails 6 checks per size (the Esc in J2 and five in J6, every dialog tried: the command list by Esc, by the Close button and by running a command, the shortcut view, and the Project menu dialog): focus on the body (`browser/u02-fix-journey-c8-red-dev.out.txt`).
- Green: the fixed tree on the dev server, 32 of 32 per size (`...after-dev`); on the production build (where the tip was already right), 32 of 32 per size, so the fix does not disturb production (`...after-prod`).
- Ripple on other dialogs: the Project menu dialog is one of the J6 checks; the derived palette journey, the cited project-content journey, the cited T-14 journey and the keyboard-only journey (which opens dialogs and imports a price book) all pass (below).
- The test is a source pin (the opener in a ref, captured on the first run, `!dialog.open` before `showModal`, the `isConnected` microtask, no per-run capture, no `close()` of a cleared ref); the behaviour is the journey. A model of StrictMode's effect sequence in a unit test would need the hide/show fixture and was not built.

## The journey, before and after

`browser/u02-fix-journey.mjs` (J1 layouts, J2 shortcut view focus, J3 pointer and highlight, J4 the shortcut list against keys 1 to 9 and its table layout, J5 typed queries, J6 focus return), `browser/u02-fix-journey-*.out.txt` and `.json`:

| Run | Server | Result per size |
|---|---|---|
| before | the unchanged tip, production build | 15 of 28 pass (13 fail: J1 Russian, Hebrew, Greek; J2 two; J3 the parked pointer; J4 the rows and the 1-to-9 names; J5 five) |
| C8 red | dev server, tip's `WorkspaceDialog.tsx` only | 22 of 28 pass (6 fail: J2 Esc and five J6) |
| after | the fixed tree, production build | 32 of 32 |
| after | the fixed tree, dev server | 32 of 32 |

Two changes to the journey after the "before" run, named: four trusted-key checks were added to J1 (C1), and J3's click check reads the label of row 5 instead of assuming it (the new Project overview entry moved "Visualise: Renders" from row 5 to row 6; the click runs the row it lands on). The "before" run's J3 click check passed under the old assumption and would pass under the new one (row 5 was "Visualise: Renders" and ran it).

J4 reads the list's own words ("1 Project overview, 2 Drawings > Sheets & files, ...") and presses 1 to 9: each key opens exactly the screen the list names, in the tab names. The table stays inside the dialog and the window at both sizes (J4), and at 390x844 (`browser/u02-fix-phone-after-prod.json`): dialog 374 wide inside a 390 window, table inside the dialog, 22 rows, vertical scroll, no horizontal overflow, focus on "Back to commands".

## The tests, test first

`tests/*.tap.txt`: `c1-red-before`, `c2c3-red-before`, `c4-red-before` and `c4-css-red-before`, `c5-red-before`, `c8-red-before` (each red before the code), `c1-green` to `c8-green` (20 of 20 at the end). The suite has 20 tests, 14 new; three are green-by-design guards (the list still names what the cited journeys look for; non-Latin names and "page 2" still match on project content; plus the older tests). The C4 pins read the sources they describe: the order of keys 1 to 9 from `PANES` in `Studio.tsx` and the names from the labels in `WorkflowNavigation.tsx`, the letters that need a scale from `MEASURING_TOOL_KEYS` in `measureGate.ts`, the plan canvas keys from `keyboardIntent` in `canvasKeyboard.ts`, the 3D keys from `ORBIT_KEYBOARD_HINT` in `orbitKeyboard.ts` and the walk keys from `FirstPersonNavigation.ts`.

**Breaks on purpose:** `breaks/run-breaks.mjs` mirrors the test and the sources it reads into a hidden folder inside the repository (zod must resolve; removed afterwards; src untouched, hashes the same at the start and the end). **29 runs, all as expected** (`breaks/breaks.out.txt`): the control passes 20 of 20; each source as on the tip is caught by the tests named for it; 24 single breaks (the physical-key branch removed; the physical K accepted for a Latin letter; Unidentified dropped; Shift allowed; the focus effect or the ref removed; onMouseEnter back; two screens swapped; an old pane name; the scale words removed or put on the wrong letter; Alt or Home or 0 or the W A S D row removed; nowrap back; substring matching back in the label words or the keyword words; the wall or theme keywords removed; the overview entry removed; the dialog opened again, focus returned at once, the opener captured in every run) are each caught by the tests named for them; rewording the scale caveat stays green (the same outcome another way). One expectation was wrong the first time: "Shift allowed" is also caught by the older modifier test.

## What the list finds now

`probe/palette-findability.mjs` (a byte-identical copy of the analysis's) on the same 110 queries: 75 -> 82 with a result. Changed: count (Open Settings -> Takeoff: Measure), wall, invoice, theme, skin, overview, project overview, home (nothing -> a screen). Still nothing: fencing, concrete, landscaping, painting (no such worksheet), undo, redo, save (not navigation), backup, restore, history, layers, blocks, revision, sheet set, diagnostics, report a problem, login, log in, mcp (they need new actions in `Studio.tsx`), dark mode, language, units, metric, imperial (not checked for existence), and my own synthetic "run 01" and three typos.

## Ripple (the committed fix tree, dev server, 1280x800 and 834x1112)

The derived command palette journey (`../2026-11-10-u02-fix-ripple-palette`): PASS, 5 checks per size. The cited project-content journey (`...-ripple-content`, byte-identical): PASS, 5 checks per size, 0 browser errors. The cited T-14 Choose-box journey (`...-ripple`): PASS, 6 scenario runs, 54 checks per size. The U-05 keyboard-only journey (`...-ripple-keyboard`): 24 of 24 steps per size with the SAME 174 and 162 Tab presses as before (nothing in the tab order moved). The ORIGINAL cited 2026-10-22 palette journey still fails at its moved empty-result wording ("Nothing matches"), as the analysis said; this delivery does not touch that wording.

## Gates

`gates.txt`: tsc exit 0; the whole source suite 16 batches, 6445 tests, 6444 pass, 0 fail, 1 skipped (the 14 new tests found passing by exact name; 6445 is the wave 135 tip's 6431 plus 14); planning suites 70 of 70; build exit 0.

## Owner questions (for Daniel; unnumbered, with my suggestion)

1. "Project overview" is now the first row of the list, because key 1 opens it. Keep it first, or put it after the six tabs? Suggestion: keep it first (it matches key 1 and the shortcut list).
2. The commands that need new actions (Report a problem, Diagnostics, Log in, MCP, the Project menu, Settings > Appearance, backup and restore) go in the Studio.tsx batch with C6 and C7: agree? Suggestion: yes, one batch, one who-lists, three ticked rows expire once.
3. On a phone the 3D keys row of the shortcut view is a narrow tall cell. Acceptable, or give the key column more width on phones? Suggestion: accept; it is a reference list.

## What this does not prove

A real keyboard with a non-Latin layout or an input method editor, the browsers' own Ctrl+K handling, a Mac (Cmd+K), a screen reader announcing the shortcut view's new focus, the phone's on-screen keyboard over the list, the Q-02 smoke gate (90 screens), or the production bundle in a real browser outside the preview server.

## What I opened, and what I did not

**Opened (final-run files):** `browser/u02-fix-journey-after-prod/desktop-1280x800-pointer-parked.png` (the pointer parked, Ctrl+K only: the first row, "Project overview", highlighted), `desktop-1280x800-shortcut-view.png` (the new rows, the scale words, "Back to commands" with a black focus ring), `browser/u02-fix-phone-after-prod/phone-390x844-shortcut-view.png` (the table inside the dialog, the 3D keys row narrow and tall, "Back to commands" in view). **Not opened:** the other captures of the before and after runs (tablet pointer-parked and shortcut views, before-run captures); the ripple journeys' captures (filed in the screenshot library under `U/U-02`, `T/T-14` and `U/U-05`, and deleted from the repository to keep it lean, about 2 MB in all). For those I rely on the result files and counts above.

## How the work went (said plainly)

- My scripted edit of the matching function lost its regex backslashes (the known trap): five tests failed, I looked at the generated line, and fixed it with the Edit tool.
- The first run of the journey on the tip crashed on a dialog left open by a failing check; the journey now closes any open dialog between steps, so a red state cannot stop it.
- The breaks runner needed its mirror INSIDE the repository because one imported module needs zod; the first "Shift allowed" expectation was wrong (see above).
- The tip's production build was made once, before any change, so the "before" is a real run of the unchanged tip; the dev "before" for C8 is the swap of one file with a hash-checked restore.

## Pins, expiry and files

- Branch `feature/fix-u02-palette-1110`: code commits cc5cd6883, 3f371921b, 7bd6df5e7, 8e98f7c9f, 1243cb5d9 on the wave 135 tip 5ae85a549; this proof after them.
- Folders: this one (`tests/`, `breaks/`, `browser/`, `probe/`, `chains/`, `gates.txt`, `expiry.txt`) and the byte-identical copies `../2026-11-10-u02-fix-ripple{,-palette,-content,-keyboard}` (about 2 MB in all). `chains/chain-ripple.sh` is the ripple browser jobs, one at a time; `chains/chain-u02fix-gates.sh` the gates.

## Expiry

Run on the committed tip after this commit; the result is added in `expiry.txt` by the next commit.
