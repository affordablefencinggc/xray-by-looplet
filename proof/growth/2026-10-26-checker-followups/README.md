# Checker follow-ups, Re-walk 34 and Re-walk 36 (Takeoff, Render, 3D export)

Harness: `browser/followups.mjs` (desktop 1280x800 and tablet 834x1112, real clicks and key presses, synthetic fixtures only).
Result: `browser/followups.json` (PASS, source commit pinned in the file). Captures: `runs/<viewport>/01..09-*.png`, all inspected.
Red runs: `browser/followups-red-<tag>.json`, one per fix; each fix was undone on its own, the harness failed at the named check, and the file was restored and compared byte for byte.

| # | Finding | Fix | Checks that show it | Red run |
|---|---|---|---|---|
| 1 | Apply printed scale did nothing, the field stayed empty although the sheet prints 1:100 | The sheet's own text is read (pdf.js), the ratio goes into the field, the card names what it found or says none was found, and says in a line why the button is off; clicking applies. Card parts stack so the sentences stay readable in the narrow column | `the-sheets-own-scale-text-is-found-and-named`, `the-ratio-is-in-the-field`, `clicking-apply-sets-the-scale`, `a-sheet-without-scale-text-says-so`, `the-reason-it-is-off-is-a-line-on-the-page` | `no-printed-scale-reading`, `card-squeezed` |
| 2 | A damaged old record showed only "Not recorded" | The page says the saved view could not be read and was left in place; the value stays in storage; recording a new view replaces it | `a-record-that-cannot-be-read-is-said-on-the-page`, `the-damaged-value-is-still-in-storage`, `recording-a-new-view-replaces-it` | `unreadable-record-not-said` |
| 3 | The note counter counted an emoji as two and said "1 characters" | Characters are counted as the person sees them; "1 character" is singular | `300-emoji-are-300-characters`, `301-emoji-are-1-character-over-and-it-says-1-character` | `emoji-counts-as-two`, `one-characters` |
| 4 | The reason Record camera is off for a new project was a hover title only | The reason is a line on the page for every cause | `the-reason-is-a-line-on-the-page-not-only-a-hover-title` | `reason-only-in-the-hover-title` |
| 5 | The advice named the Prepared reconstruction, which no real drawing has | The advice is the PNG button in Model | `the-advice-names-something-the-person-can-do`, `it-no-longer-sends-the-person-to-a-reconstruction-they-do-not-have` | `advice-names-the-reconstruction` |
| 6 | Zooming in the Design 3D view could put the camera inside the building | The near limit is the radius of the sphere round the model | `a-long-wheel-zoom-in-keeps-the-camera-outside-the-building`, `and-the-model-is-still-on-the-canvas` | `design-near-limit-inside-the-building` |
| 7 | "no vector lines to snap to (it may be a scan)" on a vector sheet | Reworded: no stroked lines, walls may be filled shapes, or a scan. The fixture draws its wall bands as filled rectangles and the snap source counts only stroked paths on purpose, so this was the fixture and a misleading sentence, not a snap-source bug | `the-snap-sentence-no-longer-calls-a-vector-sheet-a-scan` | `snap-sentence-calls-it-a-scan` |
| 8 | (R-14) After Escape from a walk the PNG was blank with a valid footer and no warning | An export refuses a blank view with a sentence (Press Fit and try again); after Fit the PNG is saved | `after-a-walk-the-orbit-view-has-no-structure`, `a-blank-view-is-refused-with-a-sentence`, `fit-brings-the-model-back`, `after-fit-the-png-is-saved` | `blank-png-saved` |

## Self-walk lines

1. Opened the printed-scale fixture and the unscaled fixture in Takeoff at both sizes: the card read 1:100 from the sheet and applied it with one click; on the unscaled sheet it said none was found, kept the button off and said why, and applying a typed 100 worked. Found on the way that the extra sentences squeezed into one word per line in the narrow column; fixed with a stacked layout and a width check.
2. Recorded a view on the Ruffles reconstruction, damaged its stored value by hand, reloaded: the page said it could not be read and left the value; a new record replaced it.
3. Typed 300 and 301 emoji into the note: 300 / 300 and "1 character over".
4. Started a new project after a model had been open: the reason is on the page at both sizes.
5. Opened a drawing's plan trace and read the advice: it names the PNG button.
6. Zoomed the Design view all the way in: the camera stops outside the building. The first version of my own building-box check had the wrong depth range; the red run caught it and I corrected the harness.
7. Read the snap sentence on the printed-scale sheet.
8. Walked in the Design view, pressed Escape, pressed Download design PNG: nothing saved and the sentence shown; pressed Fit, the PNG saved. My first blank test (one colour) did not catch the real case, a dark wall with a soft lighting gradient; the test now looks for structure (steps of colour between neighbouring pixels).

Still open from the checker, not done here: a Level 1 start that is refused only because the roof is shown still says the generic "no clear, supported landing" (to name the roof), and a door prompt that disappears when the person backs off more than about 1.2 m from a door that swings toward them (to state the reach or the limit).
