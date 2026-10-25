# Owner journey, part 3: Walk 41 (a designer with no plan file): L3, L4, S6, S1

Harness: `browser/journey3.mjs` (desktop 1280x800 and tablet 834x1112, real clicks and key presses, the demonstration design, no customer file).
Result: `browser/journey3.json`. Captures: `runs/<viewport>/01..05-*.png`, all inspected.
Red runs: `browser/journey3-red-<tag>.json`, one per fix: the fix was undone on its own, the harness failed at the named check, and the file was restored and compared byte for byte.

| # | Finding | Fix | Checks that show it | Red run |
|---|---|---|---|---|
| S1 | The first screen and Design only talk about source plans; Design opens on "Source annotations" asking to calibrate | The first-screen card says "No plan file? Draw it yourself in Design" (a button), the guide's first step says it too, and Design opens on the architectural workspace when the project has no plan to annotate | `the-first-screen-names-drawing-from-scratch`, `design-opens-on-the-architectural-workspace-not-source-annotations` | `no-draw-it-yourself-route`, `design-opens-on-source-annotations` |
| S6 | Three names for one job: "Untitled project", the design name, Visualise "New project" | One project name everywhere: the header, the Design screen title and Visualise all use the same label (Untitled project until named); the design name is a sub-label under the Design title ("Design: ...") | `the-design-screen-uses-the-project-name-with-the-design-name-under-it`, `a-3d-model-of-the-design-is-on-screen` (project label in Visualise) | `design-name-as-the-title`, `visualise-says-new-project` |
| L3 | Sync saves the design as "Authored design revision 42.pdf"; the next day it asks to calibrate it, and Design reopens on Source annotations | The sync calibrates the sheet at the scale the design's own sheet was drawn at (no scale to read or type, no calibration prompt), and Design remembers which part the person was in, per project | `the-sync-saves-the-design-as-its-own-sheet`, `and-the-sheet-is-calibrated-at-the-design-sheet-scale`, `the-next-day-the-app-reopens-on-design`, `and-design-reopens-in-the-architectural-workspace`, `design-remembers-the-part-the-person-chose`, `source-annotations-does-not-ask-to-calibrate-the-authored-sheet` | `authored-sheet-not-calibrated`, `design-part-not-remembered` |
| L4 | Visualise cannot show the design: it traces the exported sheet, "no walls were found" plus a server 422 | For X-Ray's own export Visualise opens on the Authored design model (built from the saved design), says why it is not traced, and makes no trace request | `visualise-says-it-shows-the-design-itself`, `visualise-does-not-say-no-walls-were-found`, `no-trace-was-requested-for-the-export`, `a-3d-model-of-the-design-is-on-screen` | `authored-export-traced` |

## Self-walk lines

S1. Opened a new project: under Open a drawing the line says No plan file? Draw it yourself in Design; the button put me on the architectural workspace with its tools, not on Source annotations.
S6. Loaded the demonstration design: header, Design title and Visualise all say Untitled project; the design name sits under the Design title.
L3. Synced the design (Materials & cost, Sync, Confirm): the open drawing became Authored design revision N.pdf and its scale was already set at the design sheet's 1:50. Reloaded: Design came back where I was; chose Source annotations, reloaded: Source annotations came back; no calibration prompt in either.
L4. Opened Visualise on that export: the design itself in 3D with the line "This sheet is X-Ray's own export of your design, so Visualise shows the design itself, not a trace of it", and no trace request was made.

Limits. An export is recognised by its file name ("Authored design revision N.pdf", "Reviewed alteration revision N basis ....pdf"); a renamed copy is treated as an ordinary plan. Only the first sheet of the export is calibrated; its quantity pages have no scale. A design with no walls cannot be shown and Visualise says so. The generic line above the Visualise tabs still reads "Existing building visualisation is a 3D model traced from your plan", which is not true of an export; the notice under it says what it is.
