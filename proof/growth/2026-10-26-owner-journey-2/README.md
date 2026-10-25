# Owner journey, part 2: Walk 39 (L1, L4, L5) and Walk 37 (S1)

Harness: `browser/journey2.mjs` (desktop 1280x800 and tablet 834x1112, real clicks and key presses, synthetic fixture only).
Result: `browser/journey2.json`. Captures: `runs/<viewport>/01..05-*.png`, all inspected.
Red runs: `browser/journey2-red-<tag>.json`, one per fix: the fix was undone on its own, the harness failed at the named check, and the file was restored and compared byte for byte.

| # | Finding | Fix | Checks that show it | Red run |
|---|---|---|---|---|
| L1 | Commands "electrical" finds nothing; the electrical worksheet is the 9th of 9 in a closed section that opens on Roofing | Every industry worksheet has a command by name ("Estimate: Electrical worksheet", also found by "electrician"); running it goes to Estimate and opens the Industry worksheets section on that worksheet | `the-command-list-finds-electrical-by-name`, `it-goes-to-estimate`, `the-section-is-open-on-electrical` | `command-list-does-not-know-worksheets`, `section-opens-closed-on-roofing` |
| L4 | The next day opens on "Open a drawing / This project starts empty" although the work is 3 clicks away | With the earlier reopen-where-left-off change the app opens on Estimate; the section now also remembers the worksheet last used and whether it was open, including a worksheet chosen by hand and a section the person closed | `the-next-day-the-app-opens-on-estimate`, `with-the-section-open-on-the-worksheet-last-used`, `a-worksheet-chosen-by-hand-is-remembered-too`, `a-section-the-person-closed-stays-closed` | `section-opens-closed-on-roofing`, `worksheet-chosen-by-hand-forgotten` |
| L5 | Checks opens on "3 blockers BLOCKED" for plan steps on a job that has no plan | A job with no drawing says "No drawing yet, so the drawing checks do not apply" (status: not applicable) with a button to Drawings; with a drawing the readiness list is back | `a-job-with-no-drawing-says-the-drawing-checks-do-not-apply`, `it-does-not-list-blockers-for-steps-that-cannot-have-happened`, `its-button-goes-to-drawings`, `with-a-drawing-the-checks-are-listed-as-before` | `checks-lists-blockers-with-no-drawing` |
| S1 | The 3D screen leads with "Wall framing could not be generated ... wall-h-1 ... (and 8 more)" although the model is fine | The 3D model comes first; the notice sits under it and says "Wall framing was not drawn: No wall in this trace could be framed. 8 walls are thicker than the framing rules allow (212 mm against a limit of 200 mm), so they were not framed. ..." with counts and no internal ids; it says the 3D model above is not affected | `the-notice-is-under-the-3d-model-not-above-it`, `it-says-in-builder-words-how-many-walls-are-too-thick`, `it-shows-no-internal-ids-and-no-and-more`, `it-says-the-model-is-not-affected`, `nothing-about-framing-is-above-the-model` | `framing-notice-above-the-model-with-ids`, `framing-words-with-ids` |

## Self-walk lines

L1. Pressed Ctrl+K, typed electrical: the first result is Estimate: Electrical worksheet; Enter put me on Estimate with the Electrical worksheet open and its first field on screen.
L4. Reloaded: Estimate, section open on Electrical; chose Plumbing by hand and reloaded: Plumbing; closed the section and reloaded: closed.
L5. Opened Checks on a new project: "No drawing yet, so the drawing checks do not apply" and a way to Drawings; opened a plan and came back: the readiness list is there. Found while doing it that the design model check above it still shows its own "no design saved" message, which is true and left as it is.
S1. Opened the plan trace of the synthetic plan at both sizes: the model leads; scrolled to the notice under it and read it as a builder would. The first version still named "Opening opening-1" in the notice, so the left-out openings are now counted by reason too.

## Real-plan guard (the plan trace code was touched)

Run locally on the owner's real drawing (never committed; no capture kept): sheet 6 of 14, 25 wall runs, 13 openings, hip roof, scale 1:50 verified, framing 568 parts, no browser errors. The numbers did not move.

## The ten guessed words (Walk 37)

Each word the checker had to guess now says what it means: hover text from one glossary (`src/studio/glossary.ts`) on MCP, Checks, Scope, Run, Gate, Marker, Evidence layers, Drawing lineage, Source-linked components, Existing building visualisation, Isometric and Regenerate from current PDF; and, because a tablet has no hover, a line on the page under Evidence layers ("What the project has recorded so far.") and under the two model views.
Checks: `mcp-says-what-it-is`, `checks-says-what-it-is`, `run-says-what-it-is`, `gate-says-what-it-is`, `marker-says-what-it-is`, `scope-says-what-it-is`, `drawing-lineage-says-what-it-is`, `evidence-layers-says-what-it-is-on-the-page`, `the-two-model-views-are-explained-on-the-page`, `source-linked-components-says-what-it-is`, `existing-building-visualisation-says-what-it-is`, `isometric-says-what-it-is`, `regenerate-says-what-it-is`.
Red runs: `word-mcp-unexplained`, `word-run-unexplained`, `word-isometric-unexplained`, `evidence-layers-unexplained-on-the-page`, `model-views-unexplained-on-the-page`.
Self-walk: hovered each at desktop, read the two page lines at both sizes. Not done: the first-screen control count (21 to 46 buttons) is unchanged; only the words were explained, no control was removed or renamed.
