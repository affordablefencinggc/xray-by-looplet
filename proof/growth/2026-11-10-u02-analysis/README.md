# U-02 analysis: Search, command palette and shortcuts (2026-11-10)

Proof only; no file under `src/` is edited. Nothing here ticks U-02: it stays partial. Jev review is pending and nothing here is an approval. Third of the four UX-lane rows (U-06, U-05, U-02, Q-07), analysis-first, as ordered by the chief.

Run on the integration tip `f8a96b102` (wave 132; it does not yet hold the U-05 fixes the chief merged afterwards, and none of them touches the command list). The final measurements are on a PRODUCTION build served by `scripts/preview-built.mjs` on my own port 8128; the dev server (port 8127) was used for the cited journeys and for a comparison run. Why that matters is finding F2.

## Verdict, clause by clause

The row: "Common commands work from keyboard and show discoverable labels."

**"Common commands work from keyboard": yes for what the list is, with four gaps.**
- Ctrl+K opens the command list on all eight screens I opened (Drawings, Takeoff > Measure, Takeoff > Quantities & components, Design, Design > Architectural workspace, Visualise, Estimate, Checks) at 1280x800 and 834x1112: focus is in the search box, 21 commands are listed, Esc closes it and focus goes back to the control it came from. From inside a text field it opens, and after Esc the field has focus again with its text intact. Arrow keys move the highlight (no wrap at the ends), Enter runs, typing narrows and resets the highlight to the first row, a search with no match says so in a status line. A real touch tap on a result works at 390x844. Result: `../2026-11-10-u02-analysis-keyboard/browser/palette-keyboard-prod.json` (`.out.txt` is the readable form).
- Gaps (details below): Ctrl+K only works on Latin keyboard layouts (F4); the list cannot be opened from inside another dialog (F6); a pointer resting over the list takes the highlight at once, so Enter runs the row under the pointer, not the first (F5); the shortcut-list view leaves keyboard focus on the page body (F3).
- What "common commands" means here is navigation only (the row says so). Of 110 things a person might type, 35 find nothing; most of those are places or actions that exist (F8).

**"and show discoverable labels": partly.**
- The header's Commands button shows "Ctrl+K" and a title; the list says "Ctrl+K opens this from any screen"; "Show keyboard shortcuts" lists 17 keys. The list's accessibility semantics are good (below).
- But the shortcut list names screens by old pane names (Overview, Sheets, Sketch, Model...), not the tab names the rest of the list uses; key 1 opens a "Project overview" that no tab and no list entry names (F7). The tool letters need a locked scale and the list does not say so (F7). The canvases' own keys (plan cross-hair arrows, 3D orbit and walk keys) are not in the list, though the plan canvas describes itself to assistive technology (F7). Only 2 of 62 controls on Takeoff carry their key in a title or a visible `kbd`, and `aria-keyshortcuts` is used nowhere (F9). There is no way to turn the single-letter shortcuts off (F11).

## The cited journeys (run unchanged on this tip)

| Journey | Result | Where |
|---|---|---|
| `2026-10-22-u02-command-palette` (byte-identical copy, run unchanged) | **FAILS at check 4**, the empty-result wording: it expects `No command matches "zzzz"` and the list now says `Nothing matches "zzzz". Try a tab name such as Takeoff, Estimate or Checks, or the name of a sheet, run or takeoff item.` (commit 982f80f56 reworded it when it added project content). Checks 1 to 3 pass before it. | `../2026-11-10-u02-analysis-cited-palette/browser/u02-command-palette.out.txt` |
| the same journey, derived copy of `../2026-11-08-u06-fix-ripple-header-derived` (one regular expression updated, the file's header and `diffs/` say what differs) | **PASS, 5 checks per size** | `../2026-11-10-u02-analysis-derived-palette/browser/u02-command-palette.out.txt` |
| `2026-10-29-ux-palette-content` (project content: drawings, sheets, runs, takeoff items; byte-identical copy, run unchanged) | **PASS, 5 checks per size**, 0 browser errors | `../2026-11-10-u02-analysis-cited-content/browser/palette-content.out.txt` |

`chains/chain-cited.sh` and `chains/cited-chain.log` are the three runs. The stale-wording finding of the chief's brief is therefore the old journey, not the app: the list works, the old check is out of date (the derived copy is the journey to carry forward; updating the cited file itself is a proof-folder change for the chief to decide).

## Findings

**F1. The cited palette journey is stale** (above). Known; nothing else in it moved.

**F2. Development-server artefact, NOT an app defect: in the dev server focus is lost to the page body after the list closes.** On `localhost:8127` Esc, the Close button and running a command all leave `document.activeElement` on the body; on the production build the same steps return focus to the opener (`../2026-11-10-u02-analysis-keyboard/browser/focus-diag.out.txt` against `focus-diag.prod.out.txt`). Cause, traced with a log of every `focus()` and `showModal()` call (`focus-diag3.out.txt`): `WorkspaceDialog` captures "the element to return to" in a `useEffect` and calls `old?.focus()` in its cleanup; React's StrictMode (development only) runs that effect twice, the first cleanup's `focus()` is ignored because the dialog is still modal, so the second run captures the dialog's own search box, and closing focuses a detached input. A button added outside React behaves the same in dev (`focus-diag2.out.txt`), which rules out a re-rendered opener. Consequence for proof, not for users: any journey that asks where focus is after a dialog closes gives the wrong answer on the dev server; this analysis took those numbers from the production build. `src/studio/WorkspaceDialog.tsx` is listed by no ticked row.

**F3. The shortcut-list view leaves focus on the body (production build too).** "Show keyboard shortcuts" swaps the dialog's content in the same `<dialog>` element: the search box that had focus is removed, focus falls to the body while the modal stays open (`focus-diag.prod.out.txt`, D: `list shown: body(BODY)`, one Tab reaches "Back to commands"). A screen-reader or keyboard user gets no announcement and no focus on the new content. Esc still closes it and returns focus to the opener.

**F4. Ctrl+K depends on the keyboard layout; Ctrl+Z does not.** `isPaletteShortcut` compares `e.key.toLowerCase() === "k"`; `handleStudioKeyDown` takes Z and Y by `e.code` as well ("the physical key wins on layouts whose letters are not Latin"). On the live production page a synthetic Ctrl+K with `key` "k" is taken (`preventDefault` called); the same physical key with a Cyrillic character (`key` U+043B, `code` KeyK) is NOT taken and the list does not open; Ctrl+Z with a Cyrillic character IS taken (`focus-diag.prod.out.txt`, E). Also verified in node on the module (`isPaletteShortcut`: true for Latin, false for Cyrillic and Hebrew). On such a layout the browser's own Ctrl+K runs instead.

**F5. A pointer resting over the list's area takes the keyboard highlight at once.** The rows set the highlight on `onMouseEnter`. With the pointer parked where row 5 will be, Ctrl+K and nothing else leaves row 5 highlighted (0 would be the first), at 1280x800 and 834x1112 (`palette-look-prod.json`, `pointerParked`; opened: `palette-look-prod/desktop-1280x800-pointer-parked.png`). The list's own line says "Enter runs the highlighted command", so Enter runs "Visualise: Renders" in that capture. Two ArrowDowns with the pointer away highlight row 2 (the first look capture).

**F6. The list cannot be opened from inside another dialog.** With the Project menu open, Ctrl+K does nothing in the app: the studio's handler refuses when any `dialog[open]` exists, and `WorkspaceDialog` also stops key events at its React root, so the key never reaches the window handler (`palette-keyboard-prod.json`, `p3`: `keyReachedWindow` false). The row's "from anywhere" has that exception. Possibly right (one modal at a time); worth saying in the list's hint.

**F7. The shortcut list against behaviour** (`palette-keyboard-prod.json`, `p6`; the list's own rows are copied there):
- Keys 1 to 9 open, in order: Project overview (no main tab is current), Drawings > Sheets & files, Takeoff > Measure, Design > Sketch & redesign, Takeoff > Quantities & components, Visualise > 3D viewer, Visualise > Renders, Checks > Review issues, Estimate > Costs & pricing; 0 does nothing. The list says "Overview, Sheets, Measure, Sketch, Components, Model, Render, Review, Cost": the order is right and the words are the old pane ids (`PANES`, Studio.tsx:127), not the tab names; "Evidence & exports" (the tenth pane) has no key. The list's own test pins only that the handler's source contains the keys; it cannot see these names.
- "Overview" (key 1) is a screen the list cannot find: searching "overview" and "project overview" returns nothing (`palette-look-prod.json`, `overviewInList` 0).
- The tool letters L, A, C, K, R, E, B, N, M in a project with no locked scale open Measure and select no tool (`measuringBlocked`); the list says "L: Measure a run (length)" and does not say a locked scale is needed. S toggles snapping (the Snap button's state changed). No other letter or punctuation key of the 21 tried (d f g h i j p q t u v w x y z ? / . , ;) changed anything: there are no hidden shortcuts among them. The calibrated state of the tool letters was not measured here (it needs a locked scale; the handler's own tests cover it).
- Left out of the list: the plan canvas keys (focus the canvas: arrows move a cross-hair, Shift a larger step, Alt one pixel, Enter places, Escape cancels: `canvasKeyboard.ts`, added 2026-10-29), the 3D orbit keys (arrows pan, Shift+arrows orbit, plus and minus zoom, Home or 0 fits: `orbitKeyboard.ts`), W A S D to walk (`FirstPersonNavigation.ts`), and the Draftsman dock's own keys (R, S, Esc, T, B in titles: lead, not measured; S is also the studio's snapping key). The plan canvas describes its keys itself: its `aria-describedby` text reads "With the plan focused: arrow keys move a cross-hair (Shift for larger steps, Alt for one pixel), Enter places a point there as a click would, Enter again finishes, Escape cancels." (`palette-look-prod.json`, `canvas`; whether that text is visible on screen was not measured), and the 3D canvases show a key line while focused (`orbitKeyboard.ts`; not measured here).

**F8. What the list finds** (`../2026-11-10-u02-analysis/probe/palette-findability.out.txt`; the same search function the list uses, 110 queries): 75 return something, 35 return nothing.
- Words for places and actions the app has but the list does not offer: wall, theme, skin, dark mode, layers, blocks, revision, sheet set, history, backup, restore, diagnostics, report a problem, login, log in, mcp, overview, project overview, home, undo, redo, save (the row says the list is navigation only, so undo, redo and save are by design; the places are the gap: Settings > Appearance, the Project menu, Report a problem, Diagnostics, Log in, the Live assistant are all on screen).
- Not gaps: "run 01" (my synthetic project has no such run), "fencing", "concrete", "landscaping", "painting" (no such worksheet in the list of nine), three typos ("mesure", "pricng", "estmate": the matching is plain substring, no tolerance).
- Wrong or surprising results: "count" returns "Open Settings" (it matches inside "account"); "report" returns "Estimate: Construction worksheet"; "review" returns "Takeoff: Quantities & components" second (a keyword); "wall" returns nothing although walls are the core of Design (the Design entry's keywords are design, sketch, architectural, workspace, ai, layout, draw); "roof" finds the Roofing worksheet but not Design.

**F9. Key hints on controls.** On Takeoff, 62 visible controls at 1280x800 (57 at 834x1112): 2 carry a key in a title, label or `kbd` (the Commands button, "Ctrl+K"; the Snap toggle, "Toggle Vector Snapping (S)"); the tool buttons (Run, Area, Gate, Marker...) show no key; `aria-keyshortcuts` appears nowhere in `src/`. A person learns L, A, C, K only from the list, which is behind the list.

**F10. The list's look.** At 1280x800 and 834x1112 (identical): option text 15.14:1, group word ("Go to") 5.13:1, hint line 5.13:1, search text 17.67:1, placeholder 5.99:1; the search box border is **2.11:1** (under 3:1, the same class as the U-05 field-border finding and decision, ROAD 191); the highlighted row's fill is only 1.12:1 against the list but its 2px outline is 6.01:1, and in forced colors the highlighted option reads a cue on every edge (170, 170, 170, 170, corner 51 at 1280x800; 170, 170, 166, 166, 92 at 834x1112): the highlight survives forced colors. Accessibility tree: one combobox "Search commands", one listbox "Commands", 21 options named for example "Drawings: Sheets & files Go to" (the group word is read as part of each name), the dialog named "Commands"; `aria-expanded` stays "true" with no results. At 390x844 (touch, real tap): the Commands button is 134x44 and reads "Commands Ctrl+K" (the key hint is on a device with no keyboard: ROAD 174, the label is not changed here), the list is 374x642 inside the viewport, the search box 324x44 with focus, 21 options of 38 px, the placeholder is cut ("or tak"), and a real tap on "Takeoff: Measure" closes the list and opens it.

**F11. Single-letter shortcuts cannot be turned off.** L, A, C, K, R, E, B, N, M, S, O and the digits act whenever focus is not in a field, on a dialog-free screen; Settings has no option for them. The yardstick that asks for an off switch, a remap or "only while a control has focus" is WCAG 2.1.4 (Character Key Shortcuts, level A): this is a note against that yardstick, not a conformance claim.

## What held

- The list's mechanics on the production build (above): open anywhere, focus in, focus back, no browser errors (`browserErrors: []`), the content journey still passes, the empty list is the same 21 commands.
- The accessibility tree names are real and the roles are right; every text is over 4.5:1.
- Touch: a real tap runs a command at 390x844.

## Candidate fixes (none made; each needs your GO)

| # | Change | Files | Ticked rows that list them | First test |
|---|---|---|---|---|
| C1 | Ctrl+K also by the physical key (`e.code === "KeyK"`), as Ctrl+Z is | `src/studio/paletteCommands.ts` | none (U-02 unticked) | `paletteCommands.test.ts`: `isPaletteShortcut({key: "k"-in-Cyrillic, code: "KeyK", ctrlKey: true})` is true (red before) |
| C2 | The shortcut view puts focus on "Back to commands" (or the dialog heading) | `src/studio/CommandPalette.tsx` | none | the derived palette journey gains a step: focus is inside the dialog after "Show keyboard shortcuts" |
| C3 | The highlight follows the pointer when it MOVES (`onMouseMove`), not when a row appears under it | `src/studio/CommandPalette.tsx` | none | `palette-look.mjs` L6: with the pointer parked, Ctrl+K highlights row 0 |
| C4 | The shortcut list in the tab names; says the tool letters need a locked scale; adds the canvas keys; pinned against `PANES` and the nav labels | `src/studio/paletteCommands.ts` (list), the test | none | extend the existing handler pin: every pane name in the list is a tab or sub-tab label |
| C5 | Findability: word-start matching (stop "count" finding "account"); more keywords (wall, roof, slab, room, opening, theme, skin, appearance, overview); entries for places that exist (Project overview, Settings > Appearance, Report a problem, Diagnostics) | `paletteCommands.ts`, `CommandPalette.tsx`; new actions also `Studio.tsx` | the first two none; `Studio.tsx` T-01, T-09, D-02 (batch later) | `paletteCommands.test.ts`: "count" does not find Settings; "wall" finds Design (red before) |
| C6 | Key hints and `aria-keyshortcuts` on the tool buttons | `src/studio/Studio.tsx` | T-01, T-09, D-02 | batch with the other Studio.tsx work |
| C7 | An off switch for the single-letter shortcuts | `Studio.tsx` and Settings | T-01, T-09, D-02 | owner decision first |
| C8 | `WorkspaceDialog` StrictMode-safe (capture the opener once, not per run) | `src/studio/WorkspaceDialog.tsx` | none (U-05/U-06 do not list it either; who-lists) | a dev-server journey that reads focus after Esc |

C4 and C5 are the ones that make the list "show discoverable labels"; C1 to C3 are the small keyboard defects; C8 only changes what the dev server shows.

## Owner questions (for Daniel; unnumbered, with my suggestion)

1. Ctrl+K on non-Latin keyboard layouts (F4): fix it? Suggestion: yes (C1), it is one line and a test.
2. Should the list offer more PLACES that exist (Project overview, Settings > Appearance, Report a problem, Diagnostics, Log in) and keywords for Design (wall, roof, slab)? Suggestion: yes for places and keywords; keep it navigation only (nothing that changes or discards data), as the row says.
3. Single-letter shortcuts (F11): add a setting to turn them off? Suggestion: yes, default on, because field use relies on them and the yardstick asks for the choice.
4. Run focus-related browser proofs against the production preview (`scripts/preview-built.mjs`) from now on (F2)? Suggestion: yes for anything about focus after a dialog; `../2026-11-10-u02-analysis-keyboard/browser/open-drawing.mjs` opens a drawing on both servers (the shared fixture needs the dev-only `/src/studio/store.ts`).

## What this does not prove

A real screen reader, a Mac (Cmd+K), what each browser does with Ctrl+K when the page does not take it, the phone's on-screen keyboard over the list, the 3D viewer's and the Draftsman view's own key conflicts (leads), the tool letters in a calibrated project, a Windows high-contrast machine (Chromium's forced-colors emulation only), or any behaviour in the installed desktop app. U-02 is not verified.

## What I opened, and what I did not

**Opened:** `../2026-11-10-u02-analysis-keyboard/browser/palette-look-prod/desktop-1280x800-pointer-parked.png` (row 5 highlighted after Ctrl+K only), `phone-390x844-list-open.png` (the list fits at 390x844; the placeholder is cut; row 5 highlighted by the touch), and `desktop-1280x800-list-forced.png` (forced colors: row 2, the second ArrowDown's row, has a black frame). From the FIRST run of the look job (its captures were overwritten by the final run's files of the same names; only its result files are kept, in `first-runs/`) I also opened a normal-colours list capture (row 2 highlighted with its outline) and a forced-colors one that showed the highlight on row 5, which is how F5 was noticed. **Not opened:** the other captures of the final run (the look job's tablet ones, `desktop-1280x800-list-open.png`, the key-1 captures; the keyboard job's six: no-match, after-shortcuts and the shortcut list at both sizes). For those I rely on the result files and the counts above.

## How the work went (said plainly)

- My first keyboard run measured on the dev server and read "focus on the body after Esc" on every screen: F2 shows that is a development artefact. The first version also read "prevented" from a window listener registered before the studio's own (the studio re-registers its listener later), which says nothing; it was dropped and replaced by a synthetic cancelable keydown whose `dispatchEvent` return value says whether anyone took the key.
- The first run of the look job compared two UNhighlighted rows (the pointer had been left over the list, so the pointer took the highlight, F5) and read 0 in forced colors; I looked at the capture, saw the highlight, fixed the probe (parked pointer, highlighted row selected by its attribute) and kept the first result files in `first-runs/` (`palette-look-prod-run1.*`).
- The shared drawing fixture only works on the dev server; `open-drawing.mjs` is the version that works on both.
- The dev run of the keyboard job is kept (`palette-keyboard-dev.json`, `.out.txt`) beside the production run for the comparison; its captures were deleted to keep this folder small (about 4 MB in all).

## Pins, expiry and files

- Branch `feature/proof-u02-analysis-1110` at `f8a96b102`; the production build of that tree was made in my clone and removed afterwards (`.vercel` is not committed).
- Folders: this one (`probe/`, `chains/`, this README, `expiry.txt`), `../2026-11-10-u02-analysis-keyboard` (the probes and their results), and the byte-identical or derived copies `../2026-11-10-u02-analysis-{cited-palette,cited-content,derived-palette}` (`cmp` against the originals reported no difference at copy time).
- No source edit, no new suite, no package, nothing installed (the production build is `npm run build`'s own `vite build`).

## Expiry

Run on the merged committed tip 0c0580525 (the analysis commit on f8a96b102, then the merge of the wave 134 tip cc04ba830): **25 of 25 verified rows and 75 of 75 ticked rows current, none expired** (`expiry.txt`, with the raw output).
