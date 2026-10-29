# H-01 re-proof, 2026-10-29 (w-reprove)

Row: **H-01 Connected system topology**

Why: Expired (src/studio/industries/hvac/HvacCoordinationPanel.tsx and hvacNetwork.ts changed after 193d708f).

Result: **PASS. (The same run re-proves H-02.)**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/hvac-topology.mjs`, a copy of w-services' harness (proof/growth/2026-10-28-hvac-topology/browser), unchanged. Only the green run was repeated; the red runs (rule removed) in that package were not repeated.
- Command: `node proof/growth/2026-10-29-reprove-H-01/browser/hvac-topology.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/hvac-topology.json` ("result": "PASS", 0 browser errors).

## Results and hand checks

Both sizes: the sample shows S-1 beam, S-1 plenum and J-1 transition; an added terminal is reported "disconnected"; a run from the air handler connects it (the disconnected issue goes); the same run set to pipe is reported as the wrong service; every rule clears when its cause is fixed (0 issues).

## Captures

14 captures in `runs/<size>/topology-*.png`; opened desktop topology-01-disconnected ("node-...: disconnected - Node has no connection to matching air equipment or a pump") and topology-04-saved-record, tablet topology-03b-fitting-refused.

## Proposed register text (append to the H-01 row)

Code commit `b8bb1d4e`. Code: `src/studio/industries/hvac/hvacNetwork.ts`; `src/studio/industries/hvac/HvacCoordinationPanel.tsx`. Re-proof: `proof/growth/2026-10-29-reprove-H-01/README.md`.

## Limits

As in the row: the network is the declared schedule, not routing read from a drawing. No standard encoded; qualified review outstanding; not a compliance tool. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
