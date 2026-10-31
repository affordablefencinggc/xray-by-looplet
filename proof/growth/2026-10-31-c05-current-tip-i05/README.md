# C-05 current-tip re-proof

C-05 was flagged by the expiry gate because I-05 commit `c2a184cabb5df98f87c667a12531cc3cb5115a7c` changed `src/studio/architect/model.ts`. The existing coordinate-systems browser harness was copied byte-for-byte and run against the current branch tip `811c74cbf2ebc4ca5d9b67a37e09cacc5620cb2b`.

- Command: `node proof/growth/2026-10-31-c05-current-tip-i05/browser/coordinates.mjs http://127.0.0.1:8136/`
- Result: PASS, 92/92 checks: readout 26/26, export 8/8, import 12/12 at desktop 1280x800 and tablet 834x1112.
- Browser captures: 10 total. Every capture was opened and read.
- Copied harness SHA-256: `067fe2a6104b554233a62f5bc9d82ae935d5fa49259e3c017506a58274ea88b7`.
- This is a green current-tip re-proof. The original C-05 proof retains its test-first and deliberate-red evidence.

## Pin for the chief

Code commit: `c2a184cabb5df98f87c667a12531cc3cb5115a7c`.
Code changed: `src/studio/architect/model.ts`.
Re-proof: `proof/growth/2026-10-31-c05-current-tip-i05/README.md`.
