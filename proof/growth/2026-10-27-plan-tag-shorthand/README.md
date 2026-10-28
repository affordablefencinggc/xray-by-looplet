# Shorthand opening tags: "12-30asw", "21-24SD", "30-30roller door", "870" then "CSD"

No register row is ticked or moved by this work. It is Topic 4 (a PDF plan makes a trustworthy 3D model), wave 10 (tags). Public sample sets, one synthetic fixture and the owner's plan (local, counts only, nothing from it is kept here). Jev review is pending and no approval is claimed. Development browser only: no production, native or hardware claim.

## Errata (2026-10-28, after review)

Corrected below in place; the code fixes and the committed outputs and logs are in `proof/growth/2026-10-28-plan-shorthand-fixes/`.

- Objects did change on one page: Ruffles page 20 went from 13 to 15 objects (the matched window's glass and the wall under its sill) and its framing from 285 to 298 parts. Walls and openings are unchanged on every page.
- Tags do add geometry: a matched window tag gives its opening glass and a wall under the sill, as a printed tag does. What is never made from a shorthand tag is a gap or an opening.
- "21-24SD" is not matched to any gap on any public sheet; it is not evidence for the decimetre order. The order rests on page 20: "12-30asw" (matched to a 2997 mm gap) is the only matched tag whose two numbers differ.
- The corpus is 1,345 pages (thornton-fire.pdf is byte-identical to thornton-alerting.pdf and counted once), not 1,349.
- Per-page results for every Ruffles page and Crown Wharf, and the gate and break logs, were not committed with this package; they are now in the fixes package (`outputs/`, `logs/`). The gate numbers quoted in this README were not logged at the time.
- The reader as first merged read shorthand before an opening schedule, mis-measured turned text with spaces, called "870 CSD" (which stands at a 1190 mm gap the wall reader found) a missing door on pages 11 and 13, and stated a code's type ("sectional door") as fact. All four are fixed (fixes package).

## What the engine did with them before

Nothing. The tag reader (`engine/python/xray/opening_tags.py`) knew two printed forms, "900H -1200W ASW" and "870 @ 2040" (the second often on two lines), and an opening schedule with marks. A line such as "12-30asw" matches none of them, and the digits-only line "870" is measured but needs an "@ 2040" line after it, so on every sheet of the public Ruffles set `openingTags` was empty.

## The vocabulary printed on the public sheets (text layer only)

`analysis/vocabulary.py` reads the text of every third-party PDF tracked in the repository (Ruffles, Crown Wharf, Caroline, the shed, the electrical schedule and the Thornton sets; 1,345 pages; the duplicates of Ruffles and Caroline in `engine/fixtures`, and thornton-fire.pdf, which is identical to thornton-alerting.pdf, count once) and writes `analysis/vocabulary.txt`. Characters that an export breaks into one line each are rejoined first.

| Family | String | Count | Pages | Door or window? |
|---|---|---|---|---|
| shorthand | `21-24SD` | 7 | Ruffles 5, 6, 8, 11, 12, 13, 14 | door (sectional or sliding: both doors) |
| shorthand | `21-48panelift door` | 5 | 5, 6, 11, 12, 13 | door (the words say so) |
| shorthand | `30-30roller door` (and `30-30rollerdoor` where turned) | 4 + 4 | 5, 7 and 20, 21 | door (the words say so) |
| shorthand | `12-30asw` | 3 | 5, 7, 20 | window (ASW is the code the printed tags already map to a window) |
| width, then a code line | `870` / `CSD` | 6 | 5, 6, 8, 11, 13, 14 | door (cavity sliding), width only |
| width, then a code line | `282` / `SUB`, `820` / `SKL`, `1883` / `TOW` | 1 each | Ruffles 7 and 5, Crown Wharf 9 | not openings (left unmapped) |
| other `NN-NN word` | Crown Wharf "03-10 Layouts", "04-07 Main Slab", "08-11 Floor Schedule" and 10 more; Caroline "34-38 INCHES", "24-30"; Thornton "14-30 R RECEPTACLES", "30-60 DEG"; the Thornton specifications 36 distinct strings (450 in all, "23-09" 395 times) | 54 distinct | | not openings (left unmapped) |
| printed size tags | none on any public sheet | 0 | | |
| schedule header | the shed fixture (every page) | 5 | | already read (marks D0 to D3) |

Other opening words on the Ruffles text ("3x vl/sl/dr", "existing windows", "REF.", "SKL") name no kind and size together and are not tags.

What the numbers say about the code: on page 20 "12-30asw" is matched to a 2997 mm gap and "30-30rollerdoor" to a 2999 mm and a 2997 mm gap, so the second number is the width in decimetres (3000); "12-30asw" is the only matched tag whose numbers differ, so the 30 is the width that fits the 2997 mm gap and the 12 is the other number, the height (1200). "21-24SD" stands at no gap of its width on any public sheet and is no evidence either way. The sheets print no legend for the codes; ASW (aluminium sliding window), SD (sectional or sliding door), CSD (cavity sliding door) are the usual Australian abbreviations, and for each of them the kind (door or window) is the same under every reading of it.

## The reader

`shorthand_tags_from_lines`, `_read_shorthand` and `_run_candidates` in `opening_tags.py`, reached only when the page prints no size tag (a sheet that prints "900H -600W ASW" keeps only those, and, since the review fix, an opening schedule's marks come before the shorthand):

1. Text: `<height>-<width>` as two digits each, in decimetres, then exactly one code: `ASW` (window), `ASD`, `SD`, `ROLLER DOOR` or `PANELIFT DOOR` (doors; the space is optional). The match may not follow a letter, digit, dot, hyphen or slash, nor be followed by a letter or digit, so a date, a part number or "A12-30asw" is not a tag. Sizes outside an opening's are left out (windows 300 to 6000 wide and 300 to 3000 high; doors 500 to 6000 wide and 1800 to 4500 high, wider and taller than a printed door tag because garage and shed doors are).
2. A door's width alone: a line of 3 or 4 digits (500 to 3600) and, on the next line and close beside it, the code `CSD`. The tag has no height (`heightMm` is None); the opening takes the sheet's door head, or the default head, and its note says "the tag states no height".
3. Turned text that an export breaks into one line per character (Ruffles pages 13, 20 and 21): consecutive one-character lines are rejoined from their visible characters, cut only where neighbouring characters are more than 2.2 character sizes apart, and a piece is kept only when its characters run in order along a straight line (none more than 0.6 of a character off it); a piece that fails is dropped whole, not cut. Scattered or zigzag characters that happen to spell a code are not a tag.
4. A roller, sectional or panelift door (`overhead`) never sets the sheet's door head, whatever its height; neither does a door with no stated height. The head of the other openings follows ordinary doors only.
5. Matching is the existing strict matcher, unchanged: a tag belongs to the gap of about its width (12 percent or 60 mm) that its text sits nearest, within 1500 mm. A tag that fits no gap is counted and said: away from every opening it is called missing; within 1500 mm only of openings of another width it is counted beside and both readings are said (review fix). No gap is made from a shorthand tag: the two recoveries that bring a printed tag's gap back from a short wall piece or a crossing wall are not run for one.

The note and the assumptions say how the sizes were read ("the sheet's shorthand tags (height and width in decimetres, then a code: 21-24SD reads as a door 2100 high and 2400 wide)", with the type said to be read from the code), that overhead doors set no head, and that no opening is made from a tag. The summary carries `openingTags.shorthand` (optional, positive, absent otherwise), and the view's openings line gains one sentence only for such a sheet.

## What changed on the public sheets

Walls and openings are identical on every page of Ruffles and Crown Wharf; objects too, except on Ruffles page 20 (13 to 15). Per-page outputs: `proof/growth/2026-10-28-plan-shorthand-fixes/outputs/`.

| Ruffles page | Tags read | Tags at an opening | Openings before | Openings now |
|---|---|---|---|---|
| 20 (shed floor plan) | 3: a window, two roller doors | 3 of 3 | 1 door, 0 windows, 3 not classified | 3 doors, 1 window, 0 not classified; the window gets a 900 mm sill and glass, 15 objects (was 13); framing 298 parts (was 285) |
| 21 (shed roof plan) | 2 roller doors | 1 of 2 | 0 doors, 2 not classified | 1 door, 1 not classified |
| 5, 6, 7, 8, 11, 12, 13, 14 | 6, 3, 3, 2, 3, 2, 3, 2 | 0 | unchanged | unchanged, and each says its tags are not at an opening |

On pages 11 and 13 (checked by position) the tags are not beside a gap of their width: "870 CSD" stands at a 1190 mm gap (37 percent wider than the 870 mm leaf, so the strict matcher refuses it), "21-48panelift door" is 4800 mm and no gap that wide is read (the opening limit is 3600 mm), and "21-24SD" stands at no gap of its width. They are counted and said, not guessed (since the review fix, a tag beside an opening of another width is not called missing). Crown Wharf: all 36 pages identical, 0 tags. The shed fixture, Caroline and the Thornton sets read no shorthand tag.

## Evidence

- Python: 24 new tests, 16 in `engine/python/xray/test_opening_tags.py` (`ShorthandTagTests`) and 8 in `test_plan_trace.py` (`ShorthandOpeningSceneTests`), written first and red for the missing function. 21 deliberate breaks of the reader and its use were each caught by a named test: any letters as a code; the lookbehind removed; width and height swapped; sizes not limited; overhead flag never set; overhead doors setting the head; CSD without its neighbour; scattered or zigzag characters accepted; a run never cut; turned text not read; shorthand read beside printed tags; shorthand dropped from cleaned tags; a missing height allowed for any tag; a stated-less height crashing the levels; a shorthand tag making a gap (both recoveries); the summary count dropped; the stacking sum dropped; the note forgetting the type; the no-height wording; the overhead sentence. Three breaks first stayed green and led to tighter tests (zigzag and out-of-order characters, an exact no-height note, a summary break that keeps the file valid).
- TypeScript: 2 new tests (`planTraceNotes.test.ts`, `planTrace.server.test.ts`); 5 breaks caught (schema field dropped, zero allowed, sentence never said, sentence always said, overhead sentence dropped).
- Matrix `proof/growth/2026-10-26-plan-coverage/matrix.json`, 101 plans: the 94 earlier plans compared field by field (everything but `seconds`): 0 changed. The 7 new cases: three shorthand tags on the three gaps read 1 door and 2 windows; a roller door and a sliding window with the third gap untagged read 1 door, 1 window, 1 not classified; "2800" with CSD on the next line and a window tag read 1 door (no height) and 1 window; codes that map to nothing ("21-28R", "12-28xyz", "09-33 R") read 3 not classified; a printed size tag with shorthand on the same sheet keeps only the printed tag; a shorthand tag away from every gap reads nothing; a shorthand tag beside a gap a short wall piece hides reads 2 openings, not 3 (a printed tag brings that third one back, a shorthand tag must not).
- Owner's real plan (local, counts only, nothing from it kept): all 14 sheets give exactly the counts they gave before (sheet 6: 27 wall runs, 14 openings, 58 objects, 13 tags; 10 sheets read, 4 need a scale).
- Browser `browser/shorthand-tags.mjs`, headless, desktop 1280x800 and tablet 834x1112, fresh profile per sheet and size, every capture read. Green `browser/shorthand-tags.json` (28 checks, 6 captures in `runs/`, 0 browser errors, clean tree at aacff09e): Ruffles page 20 shows "Openings: 4 (3 doors, 1 window, 0 not classified)", "3 of the 3 window and door tags on the sheet sit at an opening and give it its size" and the shorthand sentence; page 13 shows "0 of the 3 ... sit at an opening" and "3 tags sit away from every opening found, so 3 doors are missing from this model"; the synthetic house shows "3 (1 door, 2 windows, 0 not classified)" and its two windows are visible in the 3D wireframe. Red, shorthand reader switched off in the engine (`shorthand-tags-red-engine-reader-off.json`, 18 checks fail, `runs-red-engine-reader-off/`): page 20 reads "4 openings (1 door, 0 windows, 3 not classified)" with 13 objects and 285 framing parts, the house "3 not classified". Red, view sentence switched off (`shorthand-tags-red-note-sentence-off.json`, 6 checks fail, `runs-red-note-sentence-off/`): the counts stay and the sentence is gone.
- Gates (not logged at the time; see the fixes package `logs/gates.log` for logged gates): `node scripts/run-src-tests.mjs` 4452 tests (4451 pass, 0 fail, 1 skipped) in 13 batches; `npx tsc --noEmit` exit 0; `npm run build` exit 0; the Python suite 456 tests OK (1 skipped, as before); the planning suites 34 of 34; `node scripts/proof-expiry.mjs`: 15 verified rows, 15 current, 0 expired (the 10 stale partial rows name other files).

## Limits

- The kind and size come from one drawing office's convention, on one set (Ruffles). A code that is not in the table of five (and CSD) is not read, however likely its meaning: "FW", "AWN", "SGD" and the like stay unmapped until a public sheet prints them.
- The code meanings are the usual Australian abbreviations, not a legend printed on the sheets. For each, door or window is the same under every reading, which is all this reader relies on (since the review fix the note says the type is read from the code) (and "SD" is treated as overhead, which sets no sheet head, because a sliding reading would only add a head the sheet did not otherwise give).
- Two sheets in ten match a tag to a gap (pages 20 and 21). Elsewhere the tag is not within reach of a gap of its width, and the model says so.
- A door with no stated height ("870 CSD") takes the sheet's door head or the default head; that head is an assumption and the note says so.
- Turned text is rejoined only when its characters are single-character lines in reading order along one line; other broken-up text is not.

## Findings outside this slice (reported, not fixed)

1. Door gaps are measured wider than the leaf. "870 CSD" stands at a 1190 mm gap on Ruffles pages 11 and 13 (the door pocket and frame are probably in the gap), so the strict width match refuses it. A tolerance wide enough to take it would also take wrong tags; this needs a decision, not a tweak.
2. Garage doors wider than 3.6 m ("21-48panelift door", 4800 mm) can never be an opening: the engine's opening limit is 3600 mm. A shorthand or printed tag of such a door is always reported as missing.
3. The Ruffles garage doors ("21-24SD" and "21-48panelift door") stand where no gap is read. The model has no garage door on those sheets, and says 2 or 3 doors are missing (why no gap is read there was not investigated).
4. A tall door's note contradicts its own head. On Ruffles page 20 the roller door's note reads "3000 mm wide and 3000 mm high as stated ... Head 2600 mm, the stated door height": the head is capped at the wall height less 100 mm (2600), so "the stated door height" is wrong for any door taller than that. This was already so for tall doors from a schedule; a public sheet now shows it. Turned labels also lose their space ("30-30rollerdoor" in the note), which is cosmetic.
5. Whole-document extraction (`extract_pdf` without a page) fails on Crown Wharf and Thornton architecture with "Path or segment limit exceeded", so page-by-page is the only way to read those sets (the app already does that).

## Proposed wording for the handover (no register row is touched)

Topic 4 wave 10 (shorthand tags): when a sheet prints no size tag, "<height>-<width><code>" in decimetres with ASW, ASD, SD, ROLLER DOOR or PANELIFT DOOR, and a 3 or 4 digit width followed by CSD, are tags (`shorthand_tags_from_lines`, `_read_shorthand` in `opening_tags.py`, commit 55e242f7, matrix 883a7f78, proof `proof/growth/2026-10-27-plan-tag-shorthand`). They give a gap of about their width its kind and size, no gap or opening is made from them (a matched window tag does add its glass and the wall under its sill, as a printed tag does), and roller, sectional, panelift and unheighted doors never set the sheet's door head. Ruffles page 20 reads 3 doors, 1 window, 0 not classified (was 1, 0, 3) and 15 objects (was 13); page 21 1 door (was 0) (per-page outputs in the fixes package); pages 5 to 8 and 11 to 14 read 0 matched tags and say so. Owner's sheet 6 and all other sheets unchanged. Next: door gaps measured wider than the leaf, doors wider than 3.6 m, garage doors in unbroken wall lines, and a tall door's note that calls its capped 2600 mm head "the stated door height".

## Reproduce

```
python -I proof/growth/2026-10-27-plan-tag-shorthand/analysis/vocabulary.py                  (the table above, to stdout)
node proof/growth/2026-10-26-plan-coverage/matrix.mjs                                       (compare with git show e6fe47a5:proof/growth/2026-10-26-plan-coverage/matrix.json, the 94 plans before this package)
node proof/growth/2026-10-27-plan-tag-shorthand/fixtures/make-shorthand-house.mjs
node proof/growth/2026-10-27-plan-tag-shorthand/browser/shorthand-tags.mjs http://127.0.0.1:<port>/ [--expect-red --tag=name]
```
