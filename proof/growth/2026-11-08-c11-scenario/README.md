# C-11, the findings of the analysis on screen: (a) fixed, (b), (c) and (d) (2026-11-08)

Written for: the chief (xray-engine-1c), who ordered it in waves 111 to 114; the table below is in plain words so that Daniel can read it too.

Proof only: **no source file changed**, the register untouched. Branch `feature/proof-c11-scenario-1108` on the wave 114 integration tip `0c79fab1f`, clone `C:\repos\xray-engine-w-editor`, not pushed. One browser scenario, real clicks and typing, headless Chromium on my own dev server: `browser/c11-findings.mjs`, **12 of 12 checks at desktop 1280x800, 12 of 12 at tablet 834x1112 and 12 of 12 at a phone look 390x844**, 15 captures, every one inspected. The design is the loaded demonstration with four free walls 20 metres east of it, written to the browser's storage by the page's own modules with Wall B kept the same length as Wall A (4000 mm) and a door D98 on Wall B; every step after that is the person's.

## What the page says today

| | What the person does | What the page says | Where it stands |
|---|---|---|---|
| **(a)** | A room at (40000, 0); Width typed as 999999 in the Parameters panel (the far wall would end at x = 1,039,999 mm, past the design's 1,000,000 mm limit) | "Making Width 999999 mm would put the end of Wall 10 at x = 1,039,999 mm, past the 1,000,000 mm a design can reach from its origin. Choose a smaller Width. What you typed is still in the box." (capture 04) | **Fixed in wave 113.** Before it the page printed the schema's JSON error list. |
| **(b)** | Wall A's end typed as 23000 in the inspector, so Wall A is 3000 long, Wall B (kept the same length) follows, and door D98 on B would be outside it | "Opening must fit within its host wall. What you typed is still in the box." It names neither the door nor a wall (capture 01). **The same shortening through a parameter** (ALen, which drives Wall A's length, typed as 3000) says: "Making ALen 3000 mm would put D98 outside Wall B: it needs the wall from 3050 mm to 3950 mm and the wall would be 3000 mm long. Move or narrow D98 first." (capture 02) | **Stands.** Two routes, one fact, two sentences; the register promises the named one for the parameter route only. Not fixed: it waits on ROAD question 130 (your wave 111 order). |
| **(c)** | The room's four walls, floor slab and roof selected together (shift-click in the design tree), Move by 1000, 0 asked for | The preview first lists the six changes it would make ("6 items will change. Nothing has changed yet."), then refuses: "Wall 10 is driven by the parameters Width and Depth: its ends cannot be changed directly. Change the parameter, or remove the constraint to edit the wall freely." The Move button is disabled and nothing moved (capture 05) | **Stands.** A rectangle room cannot be relocated as a whole; the only ways offered are to change a parameter or remove the constraint. Not fixed: it waits on ROAD question 129. One oddity worth a word: the preview says "6 items will change" and then refuses. |
| **(d)** | Wall C's end X typed as 2000000 in the inspector (past the limit) | "Wall C end X must be 1,000,000 mm or less. The design was not changed. What you typed is still in the box." (capture 03) | **No defect: answered.** At the model level a wall end of 2,000,000 mm does give the schema's error list (`revise`, probed), but the inspector words it first (`designProblems.ts`). The route that leaked was the parameter route, now fixed, so I did not find another way to the raw list. |

## What the checks hold

The checks hold the words the page says today. (a) is the fixed state; (b), (c) and (d) are characterised, so the day one of them changes this scenario goes red at that check and is updated for it ("journey updated for ..."). Each scene also checks that nothing was changed or saved by the refused step (the revision number, Wall A and Wall C's ends, ALen, the room's corner).

## Reproduce

With a dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`, `node_modules/.bin` on PATH): `node proof/growth/2026-11-08-c11-scenario/browser/c11-findings.mjs http://127.0.0.1:8127/` (`--only=desktop` or `--only=tablet` for one size). It writes `c11-findings.json` and its captures into `runs/`.

## Limits

Headless Chromium and a development server; no production, native or hardware claim; Jev review pending. The seed is synthetic (the relations fixture, Wall B made equal in length to Wall A through the app's own function, one door cloned from the demonstration's). This is a look at what the page prints, not a fix: (b) and (c) are unchanged by this work, and the follow-up the chief suggested for (d) found nothing to fix. No new owner question: (b) and (c) are the ROAD questions already open (130 and 129). Every non-duplicate capture is also filed in the screenshot library under `C/C-11/2026-11-08`.
