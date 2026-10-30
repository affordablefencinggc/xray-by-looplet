# T-04 re-proof attempt on the wave 32 tree: FAILED (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **T-04 Areas, holes and net deductions**

Result: **FAIL.** The unchanged harness stops at the first opening at desktop 1280x800 in two out of two runs (the tablet run never started, because the harness runs desktop first and aborts). This package therefore carries NO pin line and nothing in it should be copied into the register. The row stays as it was pinned at `1f08d79a` and is expired by wave 32 until this is understood.

Why the row was re-run: wave 32 changed `src/studio/SourceAreaEditor.tsx` (commit `8649b7593`, Z-08: the area editor's error paragraph now goes through `safeErrorText`; nothing else in the file changed since the last pin `1f08d79a`).

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`), tree clean under src, scripts and planning; the chief's dev server on 127.0.0.1:8140; installed Chrome headless, real pointer events; TEMP and TMP inside the clone; the harness removes its own profile only on success, so I removed the profiles it left by hand.
- Harness: `browser/t04-area-deductions.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-t02-t06-reprove-T-04/browser`. Not edited.
- Command: `node proof/growth/2026-10-30-wave32-reprove-T-04/browser/t04-area-deductions.mjs http://127.0.0.1:8140/`.
- Attempt 1: `failed-attempt-1/` (run.log, partial evidence JSON, capture). Attempt 2 (same command, after the diagnosis below, to see whether it was a one-off): `failed-attempt-2-run.log`, `failed-attempt-2-runs/`. Both: `page.waitForFunction: Timeout 20000ms exceeded` at harness line 99, the wait after `addOpening(OPENING_A)` for the area result to show 1 deduction. Both got through the self-crossing refusal and the room trace first (checks self-crossing-outline-refused and room-traced pass, room 75 m2 against 75). Attempt 2's JSON was deleted by mistake; its two passed checks and the failure line are the same as attempt 1's and are recorded in the log.

## Diagnosis (diagnosis/, diagnostic copies of the harness, clearly not the proof)

All diagnostics are copies of the harness that stop at opening A and dump state; the harness itself was not touched.

1. `t04-diagnose-wait.mjs` (same wait, 8 s timeout, dump on timeout; `diag-wait-timeout.json/png`): the page shows an alert "Trace needs attention The deduction outline repeats a point. Cancel and redraw it so it does not cross itself.", the area still has 0 deductions (75.00 m2), and the `[data-testid=source-area-result]` element (exactly one on the page) reads "1 . 0 deductions", so the wait is correct and the app refused opening A. requestAnimationFrame fires normally (rules out a throttled-page explanation).
2. `t04-diagnose-pending.mjs` (the same four taps as `addOpening(OPENING_A)`, logging the pending trace points after each tap; `diag-pending-points.json`): the four taps meant for the corners (260,240), (300,240), (300,280), (260,280) produced pending points (260,239.77), (260,239.77), (300,279.74), (260,239.77). Taps 2 and 4 landed on the FIRST corner again instead of their own corners, so the outline has repeated points and is refused (`polygonProblem` returns "repeats a point"). The capture `diagnosis/diag-wait-timeout.png` shows opening A collapsed into a diagonal line.
3. `t04-diagnose-pending-movewait.mjs` (identical, but 150 ms between the pointer move and the press; `diag-pending-points-move-wait.json`): all four taps land on their own corners (260,240), (300,240), (300,280), (260,280) and opening A is accepted. A first diagnostic that evaluated `elementFromPoint` between taps (`t04-diagnose-opening-a.mjs`, `diag-opening-a.json/png`) also passed: holes 1, net 74.00 m2, "Geometry revision 2 . 1 deductions".

Conclusion: the failure is a race between the pointer move and the press. The harness presses the instant after moving; the app's point snap (the area opening corners are about 19 screen pixels apart and the fixture PDF draws both openings as vector rectangles, so snap candidates exist next to every corner) uses a stale candidate, the previously snapped vertex, when the press arrives before the move has been processed. With any pause (150 ms, or an extra evaluate) the same taps are exact. A real person's mouse always produces move events well before the press, so this is mainly a harness sensitivity, but it is a change in behaviour: the same unchanged harness passed on every earlier pin (the previous pin record on `1f08d79a` passed at the first attempt, and the README of that package describes one earlier timeout that passed on rerun).

What changed that the harness does not expect, as far as I can establish: not the file the row lists. The only change to `SourceAreaEditor.tsx` since the last pin wraps the error text in `safeErrorText`, which cannot move a point. `src/studio/snapping.ts`, `IsoCanvas.tsx` (the canvas and snap handler) and `linework.ts` are unchanged since before the last pin. What I could not establish is whether snap or hover processing became slower in the 160-file integration since `1f08d79a` (rendering cost of the screen, for example the new 'Report a problem' bar in the workbench is visible in the captures), or whether the machine was simply busier: the chief was running package refreshes at the same time on the same CPU, and the earlier T-04 README (2026-10-30, w-field) records a similar 20 s wait failure after a large merge that passed on a later attempt. I did not retry further and did not edit the harness. This is a FINDING for the chief: either decide the race is load and re-run T-04 when the machine is quiet, or the harness needs a pause after the pointer move (that is a harness change, which makes it a new harness, not an unchanged re-run).

## Captures

Opened with the Read tool: `diagnosis/diag-wait-timeout.png` (desktop 1280x800, Takeoff > Measure with the Area tool still active; opening A drawn as a thin diagonal line in the top-left of the room, opening B drawn as a rectangle; the area list shows 'Area . sheet 1 . perimeter 35.00 m  75.00 m2'; 'Report a problem' bar at the bottom), `diagnosis/diag-opening-a.png` (the passing diagnostic: opening A a proper square, area 74.00 m2) and `failed-attempt-2-runs/desktop-1280x800/01-self-crossing-refused.png` (the bow-tie refusal view: dashed crossing lines drawn right of the room, Area tool active, 0 measurements, 'Report a problem' bar). No tablet capture exists for this attempt.

## Limits

No verification claim of any kind comes out of this package. Headless Chrome on a development server. Jev review pending; not an approval.
