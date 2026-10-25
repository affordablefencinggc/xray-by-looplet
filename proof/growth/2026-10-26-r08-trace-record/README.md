# R-08 (a): record and restore a viewpoint on the automatic plan trace

Harness: `browser/r08-trace-record.mjs` (desktop 1280x800 and tablet 834x1112, real clicks and drags, the synthetic printed-scale plan).
Result: `browser/r08-trace-record.json`. Captures: `runs/<viewport>/01..05-*.png`, all inspected.
Red runs: `browser/r08-trace-record-red-<tag>.json`, one per part; each part was undone on its own, the harness failed at the named check, and the file was restored and compared byte for byte.

What changed: the automatic plan trace (the model made from the owner's own PDF, the one they actually use) publishes its camera, so Record camera is on while it is on screen (it used to be off with a reason), and Restore camera in Model reopens the trace and puts back wireframe or solid, roof shown or hidden, plan or isometric, the selected part and the exact camera. A record is applied only to the same trace (same drawing, page, framing state and mode, by a digest); if the trace has changed since, the viewer says so in words and keeps its own view.

| Part | Checks | Red run |
|---|---|---|
| Record camera is on for the trace | `record-camera-is-on-while-the-plan-trace-is-on-screen`, `the-card-says-recorded-with-the-note`, `it-is-stored-as-a-plan-trace-view-with-the-roof-off` | `trace-publishes-no-camera`, `far-plane-not-clamped` (the viewer's 1e14 far plane is outside the store's bounds, so the record was refused until it was clamped) |
| Restore puts the same picture back | `the-view-was-really-changed`, `restore-puts-the-same-picture-back` (image hash equal to the recorded one), `and-the-roof-is-hidden-again` | `restore-does-not-move-the-camera`, `restore-forgets-the-roof` |
| It survives a reload | `after-a-reload-the-record-is-still-there`, `restore-after-a-reload-puts-the-same-picture-back` | (the reload path shares the restore red runs) |
| A record of an earlier trace is refused | `a-record-of-an-earlier-trace-is-refused-in-words` | `earlier-trace-applied-anyway` |

## Self-walk line

Opened the synthetic plan's trace, hid the roof and orbited, recorded with a note on the Render page, then showed the roof, switched to Plan and orbited the other way; Restore camera in Model brought back exactly the recorded picture with the roof hidden; reloaded and restored again with the same result; damaged the stored digest by hand and restore said the saved view was taken of an earlier trace and changed nothing. While doing it I found the first version recorded nothing: the trace viewer's far plane (1e14) is outside what the record store accepts, which the harness showed as Record camera staying off.

## Real-plan guard

The trace code was touched, so the owner's real drawing was run locally (never committed, no capture kept): sheet 6 of 14, framing 568 parts, 25 bottom plates, scale 1:50 verified, no browser errors; Record camera is on for it and Restore camera re-opens the trace without a stale-trace notice.

## Limits

The Walls and Openings show and hide choices are not part of a record. A designed model and the source-linked components still cannot record a camera. After Restore the trace is traced again if the viewer had been left (the trace is not cached), so the picture appears after the trace finishes.
