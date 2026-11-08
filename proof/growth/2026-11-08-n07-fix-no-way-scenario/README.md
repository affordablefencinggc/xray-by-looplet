# N-07 fix: a three-phase circuit with no way is one finding, on screen (2026-11-08)

Part of `proof/growth/2026-11-08-n07-fix-advice/README.md`. Proof only. New script, written for this fix: `h1/n07-no-way-scenario.mjs`.

What it does, with real typing and clicks in headless Chromium against my dev server, at desktop 1280x800, tablet 834x1112 and a phone look 390x844 (look only). The worksheet is seeded through its own saved-draft storage from the application's own schema: board DB-1 (12 ways), circuits C1, C2 and C4 on their ways, and C3 (6 kW, three-phase) listed in the load schedule with NO way.

1. Calculate electrical draft: the join section under "Circuits against board ways" says "The load schedule and board schedule have differences. Phase agreement could not be checked for every assignment because phase details are not stated." and lists exactly ONE finding, "Circuit C3 is on board DB-1 in the load schedule but has no way in the board schedule." (capture 01).
2. ONE way for C3 on phase L1 is typed (board DB-1, circuit C3, way 3, phase L1): Calculate: the per-phase check applies again because the circuit now has a way: "The load schedule and the board schedule do not agree." with "Three-phase circuit C3 has no way recorded for phase L2 on board DB-1." and "... for phase L3 ...", and no longer the no-way finding (capture 02).

Results:
- On the pre-fix source of the integration tip 38132d620 (swapped in byte for byte, restored and checked afterwards): **FAIL** at the second check of step 1, "no-way-no-finding-for-phase-L1-L2-or-L3" (3 of 4 checks passed): the page listed the no-way sentence AND "Three-phase circuit C3 has no way recorded for phase L1 ... L2 ... L3", under the heading "The load schedule and the board schedule do not agree." (`h1/results.on-old-source.json`, `source.fileStatus` records the swapped file as modified; console `h1/n07-no-way-scenario.mjs.on-old-source.out.txt`).
- On the committed fix 0d49ce893: **PASS**, 12 of 12 checks at each of the three sizes, 2 captures a size (6), no sideways overflow of the page, 0 browser errors, 0 HTTP failures (`h1/results.on-fix.json`, `source.fileStatus` empty; console `h1/n07-no-way-scenario.mjs.on-fix.out.txt`). One check is marked in its name and goes red the day the per-phase check runs again for a circuit with no way.

Captures in `h1/runs/<viewport>/` (all 6 opened). One thing they show that the fix did not touch: the heading for a circuit with no way says "phase agreement could not be checked ... because phase details are not stated". For a circuit with no way the phase details are not missing, the way is; the same sentence is shown today for a single-phase circuit with no way. Left as it is.
