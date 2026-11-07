# Project library layout at phone width: a CSS-only defect fix, test first (wk-b12, 2026-11-07)

Answers ROAD question 75 (chief GO, 2026-11-07; a defect fix, not a new register row). Worker `wk-b12`, own clone `C:\repos\xray-engine-w-reprove`, branch `feature/proof-b14-b08-1107` from the wave tip `b28160016`. Own `vite dev` on 127.0.0.1:8128 and headless Chromium only. Synthetic projects only. No production, native or hardware claim. Jev review is pending; nothing here is an approval. Nothing was installed.

## The defect

At 390 px wide the Project library's project rows were broken: the four buttons of a row took the whole row and squeezed the project's name and id into a column one character wide (the id set one character per line, 40 lines), and the "Find a project" box shrank until its placeholder was cut ("Name or pro"). wk-b02 saw it in B-03 (owner question 75), wk-b14 in B-14, I again in B-14 and B-08. The cause is `src/studio/projectLibrary.css` only: `.project-library-list li` is a flex row with `justify-content: space-between` and `.project-library-actions` does not wrap; `.project-library label` is `flex: 1`. No register row lists `projectLibrary.css`.

## The change (one file, one media query)

`src/studio/projectLibrary.css`, appended: `@media (max-width: 520px)` stacks each row (text above, the buttons wrapping below), lets the filter group wrap, and gives the search label its own line. Nothing applies above 520 px, so the two gated sizes (1280x800, 834x1112) and the 820 look are untouched by construction; the pixel comparison below checks it.

## Test first, as far as a layout can be (`browser/library-layout.mjs`)

One journey at four sizes: the two GATED sizes (1280x800, 834x1112) and, LOOK-ONLY because the repository does not gate on them and the multi-view device frame cannot host this app headless (a blank framed page and a bootstrap error; see the Z-01 package), plain viewports at 390x844 and 820x1180. Two projects are made (typed names), the first is moved to the bin; the Active view (the open project's row and a second row) and the Recycle bin view are measured in the page and judged by five assertions each: the row's name is at most two lines high and at least 60 px wide (`nameNotSqueezed`), its id at most three lines (`idNotSqueezed`), every row button lies inside the dialog (`buttonsInside`), the "Find a project" box can show its whole placeholder (`findProjectNotCut`, measured with the input's own font), and the dialog does not scroll sideways (`noSidewaysScroll`).

PREDICTION, written in the harness and committed in 2d23fb753 BEFORE the fix: on the current CSS only the 390 size fails, and it fails exactly `active-nameNotSqueezed`, `active-idNotSqueezed`, `active-findProjectNotCut` and `bin-findProjectNotCut`; the other three sizes pass everything; after the fix every size passes; with the fix broken on purpose (`@media (max-width: 520px) {` changed to `@media (max-width: 0px) {`, one line) the failing set is the same as before the fix.

| Run | Source | Result | Failing checks per size |
|---|---|---|---|
| before the fix (`browser/library-layout-before.json`) | `d972c6135`, `source.changes` empty | matched the prediction exactly | 390: the four predicted; 1280, 834, 820: none |
| after the fix (`browser/library-layout-after.json`) | `e6089d89a` (the CSS is that of `9f28a304d`), `source.changes` empty | all green | none at any size |
| fix broken on purpose (`browser/library-layout-red-css-media-disabled.json`) | the one line above, restored byte for byte (blob hash and `git diff` recorded) | RED AS EXPECTED | 390: the same four; the others none |

Measured at 390 before and after (Active view): the open project's neighbour row, name column 13 px wide and 8.9 lines high, id 40 lines, row 1139 px high, search box 90 px wide with a 68 px content width against the 104 px its placeholder needs; after: name 83 px wide and one line, id one line, row 199 px high, search box 332 px wide (310 px content). Numbers are in each JSON's `metrics`.

## Gated sizes, before and after (the chief's condition)

`browser/pixel-compare.mjs` decodes the Active and Recycle bin captures of both gated sizes (ids replaced by a fixed text before each capture so random ids cannot differ) and compares every pixel: `browser/pixel-compare-before-after.json`, result **IDENTICAL**: 1280x800 Active 0 of 1,024,000 pixels differ, Recycle bin 0; 834x1112 Active 0 of 927,408, Recycle bin 0. The capture order was changed once during this work (an earlier version scrolled the list for its rows captures before the Recycle bin capture, which moved the dialog's scroll position by 7 px at 1280x800: a different capture, not a different layout; the rows captures now come last and the comparison above is on the final harness).

## The six project and backup harnesses, unchanged, after the change

Each is a copy of the latest package's harness, `cmp` identical, in its own `proof/growth/2026-11-07-libfix-rerun-*` folder, run once at both sizes against my server on the committed fix:

| Row | Harness (copied from) | Result |
|---|---|---|
| B-01, B-07 | `b01-b07-project-library.mjs` (`2026-11-07-reprove-B-01`) | "B-01 and B-07 acceptance passed at desktop-1280x800 and tablet-834x1112" |
| B-04 | `restart-acceptance.mjs` (`2026-11-07-reprove-B-04`) | passed, profile removed |
| B-08 | `b08-bin-retention.mjs` (`2026-10-27-b08-bin-retention`) | PASS, 2 sizes, 10 captures |
| B-14 | `b14-upgrade-audit.mjs` and `b14-older-backups.mjs` (`2026-11-06-b14-migration-retention`) | PASS and PASS (24 of 24 checks) |
| B-03 | `b03-copy-isolation.mjs` (`2026-11-06-b03-save-as-duplicate`) | see below |

B-03, said exactly: the cmp-identical copy ran 136 checks at the two sizes with 0 red and 0 browser errors, but the harness's own post-run cleanliness check recorded FAIL: it excludes only wk-b02's three folder names from `git status` and so flagged its own output folder in my package (`?? proof/growth/2026-11-07-libfix-rerun-b03/runs-after-fix/`). That is bookkeeping of the harness, not an app result. I did not edit it; I kept that run (`2026-11-07-libfix-rerun-b03/browser/after-fix.json`, result FAIL, `changesAfterRun` naming only its output folder) and ran a DERIVED copy that is NOT unchanged: `2026-11-07-libfix-rerun-b03-derived/browser/b03-copy-isolation.mjs` differs from the original in exactly one line, the `MINE` list (two folder names added), exact diff in `2026-11-07-libfix-rerun-b03-derived/DIFF-from-original.txt`. The derived copy, run on a clean tree with nothing else writing to the repository, PASSED: 136 checks, 0 red, 0 browser errors, 16 captures (`2026-11-07-libfix-rerun-b03-derived/browser/clean.json`, source `5c27f2f49`). Two earlier runs are kept: the unchanged copy (`2026-11-07-libfix-rerun-b03/browser/after-fix.json`: 136 of 136 checks green, recorded FAIL by the harness's own bookkeeping naming only its output folder) and a first derived attempt (`attempt1-FAIL-bookkeeping-README-written-mid-run.json`: 136 of 136 green, recorded FAIL because I wrote a README into the repository while it ran). So B-03 passes unchanged except for that one bookkeeping line.

## Phone and 820 look-only captures (opened)

`captures/red-css-media-disabled/phone-390x844/active-rows.png` (the broken CSS: the open project's name and id one character per line down the whole dialog, its buttons squeezed to the bottom), `captures/after/phone-390x844/active-rows.png` (the fixed rows: name, "Open now - Revision 2 - date", id on one line each, the buttons wrapping under the text, "Find a project" on its own full-width line above), `captures/after/phone-390x844/bin-rows.png` (the binned row with Restore and Delete permanently under the text), `captures/after/small-tablet-820x1180/active-rows.png` (unchanged layout: text left, buttons right), and `captures/after/tablet-834x1112/active-rows.png`, `captures/before|after/desktop-1280x800/bin.png` (the 1280x800 Recycle bin before and after: the same layout; the eye sees no difference and the pixel comparison says 0). Not opened: the other captures of the three folders (their assertions read the measurements).

## Limits

Development server and headless Chromium only; one machine. The 390 and 820 sizes are look-only. At 390 the Active view's first screen still needs scrolling to reach the rows (the archive panel above them is tall): that is the existing page height, not this defect. Other screens' phone layouts (for example the main tab bar clipping at 390) are not part of this fix.

## Owner questions

None new. ROAD 75 (the 390 px library layout) is answered by this fix; the register wording is the chief's.
