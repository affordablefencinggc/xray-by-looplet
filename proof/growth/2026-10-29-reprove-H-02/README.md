# H-02 re-proof, 2026-10-29 (w-reprove)

Row: **H-02 Duct routing and fittings**

Why: Expired (HvacCoordinationPanel.tsx and hvacNetwork.ts changed after 193d708f).

Result: **PASS (same run as H-01).**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: The H-01 package's `proof/growth/2026-10-29-reprove-H-01/browser/hvac-topology.mjs` (one journey covers both rows, as in the original package).
- Command: `node proof/growth/2026-10-29-reprove-H-01/browser/hvac-topology.mjs http://127.0.0.1:8137/`
  exit 0; evidence `proof/growth/2026-10-29-reprove-H-01/browser/hvac-topology.json`.

## Results and hand checks

Both sizes: the sample's beam, ceiling-void and size-change faults clear as the run is resized, given a 0.5 m void and raised; a cited elbow against the ceiling void is flagged (J-1 fitting-plenum), then coordinated ("No bounded clash detected", QA synthetic fitting sheet revision A); an oversized elbow radius is refused ("Elbow bend radius consumes an entire connected run"); after a reload the review and the elbow return unchanged and the saved sealed record is listed (Saved HVAC records (1)).

## Captures

In the H-01 package; opened tablet topology-03b-fitting-refused and desktop topology-04-saved-record.

## Proposed register text (append to the H-02 row)

Code commit `b8bb1d4e`. Code: `src/studio/industries/hvac/hvacNetwork.ts`; `src/studio/industries/hvac/hvacFittings.ts`; `src/studio/industries/hvac/hvacRunGeometry.ts`; `src/studio/industries/hvac/HvacCoordinationPanel.tsx`. Re-proof: `proof/growth/2026-10-29-reprove-H-02/README.md`.

## Limits

As in the row: round runs and fittings screened with conservative boxes; declared geometry. No standard encoded; qualified review outstanding; not a compliance tool. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
