# Owner journey, checker Walk 37: S2, S3 and the reopen part of S7

Harness: `browser/journey.mjs` (desktop 1280x800 and tablet 834x1112, real clicks and key presses, synthetic fixture only).
Result: `browser/journey.json`. Captures: `runs/<viewport>/01..04-*.png`, all inspected.
Red runs: `browser/journey-red-<tag>.json`, one per fix: the fix was undone on its own, the harness failed at the named check, and the file was restored and compared byte for byte.

| # | Finding in Walk 37 | Fix | Checks that show it | Red run |
|---|---|---|---|---|
| S2 | After the plan opens nothing says what to do next, and the guide never mentions 3D | A card above the plan: "Your drawing is in. What next?" with See it in 3D, Measure it and Price it (each goes to its screen); it can be hidden and a line brings it back; the first-screen guide gains a "See it in 3D" step | `a-card-says-what-to-do-next-once-the-plan-is-open`, `it-sits-above-the-plan-and-leaves-room-for-it`, `it-offers-three-buttons`, `see-it-in-3d-goes-to-visualise`, `measure-it-goes-to-takeoff`, `price-it-goes-to-estimate`, `the-card-can-be-hidden`, `the-choice-is-remembered`, `and-the-line-brings-it-back` | `no-next-steps-card` |
| S3 | No visible save; the job stays "New project" and the header's "New project" reads like a command | The header shows "Untitled project" (italic, dotted underline, pencil) until it is named, and a save state in words ("Saved on this device" with a tick; "Saving...", "Not saved: needs attention" otherwise). Clicking the name opens the Project dialog with the name editor already open and the old name selected, so typing replaces it. "Open project overview", which the name used to open, is the first button of the Project dialog | `an-unnamed-project-reads-untitled-not-new-project`, `the-name-is-marked-as-editable`, `the-header-says-saved-in-words`, `clicking-the-name-opens-the-editor-already-open`, `the-name-is-selected-so-typing-replaces-it`, `the-header-shows-the-new-name-and-still-says-saved`, `the-project-keeps-its-name-after-the-reload` | `name-reads-new-project`, `save-only-in-small-print`, `name-opens-an-empty-header-editor`, `name-not-selected` |
| S7 | The next day the app reopens on Drawings, not where the person was | The screen the person was on is remembered per project on this browser and restored once after loading; a damaged value is ignored | `after-a-reload-the-app-is-where-the-person-was`, `and-it-follows-the-person-to-another-screen`, `a-damaged-remembered-screen-is-ignored` | `reopens-on-drawings` |

## Self-walk lines

S2. Opened the synthetic plan at both sizes: the card sits above the plan on the first screen, the plan still shows below it, and each button took me to its screen; hid it, reloaded, and the line brought it back.
S3. Looked at the first screen as a stranger would: the header now reads Untitled project with a pencil and a tick and "Saved on this device". Clicked the name, typed Smith job, pressed Enter: the header shows it and still says saved. Found while doing it that the editor opened with "New project" as ordinary text, so typing would have appended; it now selects the old name.
S7. Went to Estimate, reloaded: the app reopened on Estimate with the name and save state; went to Takeoff, reloaded: Takeoff; damaged the remembered value by hand: Drawings, as before.

Not done here (left with the chief, who holds the pricing files): the jump to "Explicit sheet coverage inputs" after "Mark quote as issued" (S7, second half).

## Order of precedence (found by the U-01 role-preset harness)

Where the app opens is now: an explicit link first, then the screen the person was last on in this project, then their role preset, then Drawings. Choosing a role preset in Settings forgets the remembered screens, so the preset just chosen decides the next open. The first version let the remembered screen beat a freshly chosen preset: the U-01 harness failed at "Everyone opens on Drawings again" (actual Estimate, expected Drawings), which is the red run for this rule; the rows U-01, U-02, U-13 and others were re-proved at the final code.

The "Price it" step of the first-screen guide now says a typed rate needs no price sheet (the chief's request, after the typed-rate worksheet landed).
