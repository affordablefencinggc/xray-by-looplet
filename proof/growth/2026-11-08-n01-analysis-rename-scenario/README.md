# N-01 analysis: rename scenario (new, shown on screen at three sizes)

PASS: 13 of 13 checks at desktop 1280x800, 13 of 13 at tablet 834x1112 and 13 of 13 at a phone look 390x844 (the phone look is plain looking, as the multi-view-audit frame cannot host this app headless); 12 captures, all opened; 0 browser errors, 0 HTTP failures. No source file changed. Evidence: `h1/results.json`.

`h1/n01-rename-scenario.mjs` (new, written for this analysis) shows what a registry rename does when a design has a containment cable table. The worksheet is seeded through its own saved-draft storage from the application's own schema (synthetic board DB-1, circuit C1 in the circuit list, the load schedule, route R1 and one cable table row; no source plan, no external standard); every step after that is a real click or real typing: Calculate (fill 22.62 percent); type C9 into the listed circuit row and press Tab (the load row and the route's circuit list say C9, the cable table row still says C1); Calculate again (the error line reads "Route 1: the supplied cable table has no diameter row for C9.", no result is shown); type C9 into the cable table row and Calculate (the fill comes back).

The checks hold today's behaviour. Two are marked in their names ("goes red the day the rename reaches it"): `rename-did-NOT-reach-the-cable-table-row` and `calculate-stops-with-a-sentence-naming-the-route-and-the-new-id`. The day the rename reaches the cable table they go red and the scenario is updated for it.

Captures (`h1/runs/<size>/`): `01-before-rename-fill-calculated`, `02-after-rename-cable-row-still-C1`, `03-calculate-stops-no-diameter-row-for-C9`, `04-after-typing-C9-in-the-cable-row`. Seen in passing in 01 and 04: at 1280 the fill value 22.62 wraps to two lines in the centre panel and header words split mid-word; at 390 the whole fill table breaks letter by letter.

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd h1` then `node n01-rename-scenario.mjs http://127.0.0.1:8127/`. What it proves and the verdict: `../2026-11-08-n01-analysis/README.md`.
