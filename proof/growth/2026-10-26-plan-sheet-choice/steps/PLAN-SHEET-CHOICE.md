# Topic 4: which sheet of a set is the plan, and every sheet not checked is counted

No register row is ticked by this package (the PDF-to-3D chain has no row of its own). Running the whole chain on the public sample sets in this repository (`proof/growth/2026-10-26-plan-sheet-choice/samples/samples.py`, counts only) found two flaws that the owner's one-plan sheet set never shows.

## What was wrong

- **A roof plan won.** In the public set `public/models/ruffles` (24 sheets) the automatic choice was page 16, a roof plan whose roof sheeting is hundreds of parallel lines. Read as paired lines it came out as 722 "walls" and 43 "openings" (read mode "outline"), and the choice scored raw counts (walls x 3 + openings x 5 + the title text), so 2,278 beat the real floor plans (469 for page 9). The model of that house was a roof plan read as 722 walls.
- **Sheets not checked were under-counted.** In `public/models/crown-wharf` (36 sheets, 28 with a scale) the line under the model said 10 more sheets were not checked; 18 were, because the 8 sheets beyond the 20-sheet candidate cap were never counted.

## What changed (`engine/python/xray/plan_trace_protocol.py`)

- **The score of a sheet** (`_scene_score`): a sheet whose text reads like a plan (a floor plan or proposed plan scores 45 or more) ranks above any sheet that does not, by a bonus of 1,000; the counts only decide among sheets of the same kind. The counts are capped at what a floor plan can hold (150 walls, 40 openings, 40 rule-confirmed windows). Walls read from paired lines, outlines or single lines count for half of walls read as filled bands. A set with no plan-like title anywhere is ranked by the (capped, weighted) counts, as before.
- **Sheets not checked** (`selection.notChecked`, automatic mode only): every sheet with a scale that was not checked, including those beyond the candidate cap, is counted; a page the person chose never reports it.
- Code: `plan_trace_protocol.py` only, plus the coverage generator (`../2026-10-26-plan-coverage/matrix.mjs`, a `roofSheet` option).

## Proof

- **Sample sets** (`samples/samples.json` and `samples/samples.py`; `--old-score` runs the old score): `ruffles` chosen page 16, 722 walls, 43 openings, read mode outline, before; page 9, 54 walls, 11 openings, filled bands, now. `crown-wharf` page 10 (95 walls, 21 openings) before and now, sheets not checked 18 now (10 before; the old-score flag changes the score only, so it shows 18 too: the 10 was measured before the change in this session). `caroline` has no verified scale and still asks for one. Times on this machine: 10.8 s and 28.1 s.
- **Matrix** (`../2026-10-26-plan-coverage/MATRIX.md`, regenerated): 81 plans, 59 read as drawn (it was 79 and 57); no earlier row changed. Two rows added: the house followed by a roof plan of 1,200 and of 2,400 parallel strokes read as drawn (8 walls, 3 openings: the model is of page 1).
- **Python:** 244 tests in the four plan-trace suites pass (238 before). New: `SheetChoiceTests` (6: a roof sheet read as 722 paired-line walls loses to the floor plan; a plan-like title ranks a sheet above any count on a sheet without one; with no plan-like title the counts decide and filled walls outweigh paired lines; the cap; every sheet with a scale not checked is counted including those beyond the candidate cap; a chosen page never reports sheets not checked).
- **Red runs:** each rule undone alone fails 1 to 3 tests (the title tier, the wall cap, the opening cap, the paired-line weight, the count beyond the cap, the chosen page); with all three scoring rules undone together (the old score) the roof-sheet test fails and the browser journey fails (`browser/plan-sheet-choice-red-old-score.json`: the model is of "Plan sheet 2 | 240 wall runs").
- **Gates:** `npx tsc --noEmit` clean; `node scripts/run-src-tests.mjs` 4,365 tests, 4,364 pass, 0 fail, 1 skipped; no TypeScript changed.
- **Real-plan guard** (the owner's plan, counts only): sheet 6 is still chosen from 10 checked of 14 sheets, 27 walls, 14 openings, 58 objects, 4 roof faces; sheet 12 26 walls and 12 openings; it is the only sheet with a plan-like title.
- **Browser:** `browser/plan-sheet-choice.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(); 4 checks at each size pass on a synthetic set of a floor plan and a roof plan of 2,400 strokes: the model is of "Plan sheet 1 of 2", 8 wall runs, and the roof plan is not offered as a floor; choosing page 2 in Source page reads it as asked (240 wall runs, 4,080 framing parts). Evidence `browser/plan-sheet-choice.json` (source commit 7c03a1f3, clean tree).
- All 4 captures were opened and read (`runs/`).

## Self-walk (edge cases tried)

- The three public sets, the owner's plan, a synthetic set with a roof plan (1,200 and 2,400 strokes), a chosen page, a cap of two candidates over five sheets with a scale.
- Not tried: a set whose plan sheets all have no plan-like title and one of them is a hatched roof plan (it then competes by the capped, weighted counts; a roof plan read as 150 paired-line walls scores 225 + 100 against a filled-wall plan of 30 walls at 90 + the rest, so a small plan could still lose to a hatched sheet in that case).

## Limits

- The choice is still a guess from text and counts; the person can always choose the page in Source page, and the view says how many sheets were not checked.
- The roof plan read as hundreds of walls is not refused when the person chooses it: it reads as asked. It is only no longer the default.
- Crown Wharf's sheet titles are drawing numbers, so its choice rests on the counts alone.
- No Jev review, and no production, native or hardware claim.
