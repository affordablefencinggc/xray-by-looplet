# Visualise: no plan-trace request until there is a scale to verify

Not a register row, so there is no tick. A defect I introduced and the chief asked me to fix first.

## The defect

Earlier today I made Visualise open on "Existing building visualisation" for a PDF, so a person is not
left on the CAD-only empty page. That view asks the local Python plan tracer for a 3D trace. The tracer
refuses a sheet whose printed scale it cannot verify with HTTP 422, and the browser logs every refused
request as a console error. So the plain Visualise screen logged a console error on every visit for a
fresh PDF, and the standing smoke gate flagged it.

## Where to see it (click path)

1. Open the app, click **Drawings > Open drawing** and choose a PDF.
2. Click **Visualise**. It opens on **Existing building visualisation**.
3. With no scale set, the screen says one plain line: "Set and verify the scale in Takeoff (Measure,
   Pick two points, Lock scale) to see the traced building. Nothing is guessed." The 2D source lines are
   still drawn below it.
4. Do what it says in **Takeoff > Measure**, then click **Visualise** again: the tracer is asked.

## Change (`b7362892`)

- `src/studio/planTraceGate.ts` (+ test, registered): the app asks for a trace only when some sheet has
  a locked scale or a detected printed-scale candidate; otherwise it returns the plain message.
- `src/studio/LiveWireframeViewer.tsx`: before requesting a trace it asks the gate, and shows the gate's
  message through the existing error path (which still draws the 2D outlines). The status line no longer
  repeats the instruction in a second sentence when the gate is the cause. The effect re-runs when the
  project gains a locked scale.

## Evidence

Harness `browser/visualise-gate.mjs`, real clicks, installed Chrome, desktop 1280x800 and tablet 834x1112.
It records console errors and every request to `/api/plan-trace`.

- **Red on the old behaviour**: with the gate disabled (the code as it was), the harness fails at both
  viewports: `browser/visualise-gate-red-desktop.json` and `visualise-gate-red-tablet.json` each record
  1 console error and 1 request to `/api/plan-trace` answered 422 on the plain Visualise screen
  (`runs-red/`).
- **Green on the fix**: `browser/visualise-gate.json`, both viewports: zero console errors on the plain
  Visualise screen, zero requests to `/api/plan-trace`, the plain line visible; then, after a real scale
  lock in Takeoff, Visualise does ask the tracer (so the gate opens when there is something to verify)
  (`runs/<viewport>/01-plain-visualise.png`, `02-after-scale-locked.png`). All 8 images were viewed.
- Gates: `h0/src-tests.log` (full `node scripts/run-src-tests.mjs`, exit 0), `h0/typecheck.log` (exit 0),
  `h0/gate-tests.log` (the two gate tests).
- The standing smoke gate: see the report; its result is recorded in `smoke/`.

## Observations

- With the T11 test PDF the tracer still refuses after the scale is locked, because the tracer verifies a
  scale from the drawing's own marks and this synthetic sheet has none it accepts. The honest message
  from the tracer is shown in that case. A locked scale in the app is a necessary condition for asking,
  not a promise that the tracer will accept the sheet.
- A PDF that has a printed scale the tracer can verify but that the app has not detected and the person
  has not locked would no longer be traced automatically on first visit; the person locks a scale first.
  I could not test such a PDF here.

## Limits

- Development browser only; no production, native, mobile or hardware claim. The tablet run is an
  834x1112 viewport, not a device.
- Jev review pending; no Jev approval is claimed.

## Update, 25 Oct 2026

The gate described above (do not ask the tracer until something is scaled) was replaced: the app now asks once for every PDF and the "no scale" refusal comes back as an ordinary HTTP 200 needs-scale answer, so there is still no console error. This harness now asserts that every answer before a scale exists is a 200. See `proof/growth/2026-10-25-plan-trace-always-ask/steps/PLAN-TRACE-ALWAYS-ASK.md`.
