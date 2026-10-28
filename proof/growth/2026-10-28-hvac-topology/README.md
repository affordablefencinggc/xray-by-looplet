# H-01 connected topology and H-02 routing, size, clearance and fitting rules (w-services, 2026-10-28)

Branch `feature/services-hvac-topology` in `C:\repos\xray-engine-w-services`, on top of
`feature/services-hvac-selection` (193d708f). Proof only: no source file changes on this branch.
The code proven is the HVAC network at 193d708f; the rules themselves date from September
(hvacNetwork.ts, hvacFittings.ts, hvacRunGeometry.ts), with this session's H-12, H-14 and H-05
additions in the same files (8279cdfc, d5fa9f84, 59d5bcb2).

## What the register said and what exists

The register still calls H-01 and H-02 gaps ("no mechanical engine exists"). The HVAC network
worksheet already validates a declared network: duplicate ids, runs to missing nodes, zero-length
runs, nodes not reached from air equipment or a pump, duct and pipe services that do not match
their nodes, size changes without a reducer, insulated envelopes against beams and ceiling
voids, and declared elbows, tees and reducers coordinated from cited dimensions (conservative
bounds, oversized or folded geometry refused). The unit suites (hvacNetwork, hvacFittings,
hvacSchedules; 122 tests) cover these. What was missing was an in-app journey.

## Evidence

`browser/hvac-topology.mjs` (headless Chrome, fresh profile, 1280x800 and 834x1112, real clicks,
select choices and typing), `browser/hvac-topology.json`, `runs/`, `tests/browser-green.log`:
PASS at both sizes, 10 checks and 7 captures per viewport, 0 browser errors.

0. Sample review: S-1 beam, S-1 plenum, J-1 transition.
1. H-01: Add terminal: it is reported disconnected. A run from AHU-1 to it: connected. That run
   set to pipe: service fault on the run and at AHU-1. Back to a rectangular duct.
2. H-02: S-2 made 400x300 (transition clears), S-1 void 0.5 m (plenum clears), AHU-1 and J-1
   raised to 3.4 m (beam clash clears): 0 issues, "No issues detected".
2b. J-1 made a declared elbow, radius 0.4 m, from "QA synthetic fitting sheet, revision A": the
   conservative fitting box (0.57 m tall for this 0.3 m duct) exceeds a 0.5 m void
   (J-1 fitting-plenum); with 0.6 m voids it is clean and listed in "Declared coordination
   fittings"; a 10 m radius is refused ("Elbow bend radius consumes an entire connected run");
   back to 0.4 m, 0 issues.
3. Reload: the elevations, the added terminal, the elbow type and radius come back, and the review
   and the fitting row equal the ones before the reload. A sealed draft record is saved; after a
   second reload "Saved HVAC records (1)" is listed with its seal.

Expected-red runs (source broken in the working tree, restored after each):
- `tests/browser-red-connectivity.log`, `runs-red/*-red-connectivity.png`: with the
  disconnected check removed the journey goes red at both sizes; the capture shows the terminal
  added and only 3 issues, none for it.
- `tests/browser-red-size-rule.log`, `runs-red/*-red-size-rule.png`: with the size-change rule
  removed it goes red at step 0; the capture shows 2 issues, J-1 transition missing.

Captures read: all green captures of the final run that changed from the previous run's
(03b, 03c at both sizes, 04 tablet) and every capture of the previous full run (identical steps
00 to 04), plus the decisive red captures at both sizes.

## Limits

- The network is the declared schedule (typed, or imported as JSON), not routing read from the
  project's drawing or a 3D model; Y is elevation in metres in the network's own frame.
- Round runs and fittings are screened with conservative boxes, so a void that would fit the
  real elbow can still be flagged (here 0.57 m against 0.5 m). This is stated on the screen.
- The 6 and 8 m/s velocity thresholds are fixed project criteria, not a code assessment.
- No standard encoded, qualified review outstanding, not a compliance tool. Jev review pending.
- Seen, not changed: the 3D legend says "Blue: duct core" but duct cores render teal, close to
  the pipe green.

## Gates

No source change on this branch since 193d708f, whose gates are in
`proof/growth/2026-10-28-hvac-selection/tests/gates.log` (src tests 4773/4772 pass, 0 fail,
1 skipped; tsc 0; build 0). On this tip: planning suites 34/34, HVAC folder 122/122,
proof-expiry 15 current 0 expired.
