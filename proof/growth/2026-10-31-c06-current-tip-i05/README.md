# C-06 current-tip re-proof

C-06 was flagged by the expiry gate because I-05 commit `c2a184cabb5df98f87c667a12531cc3cb5115a7c` changed `src/studio/architect/model.ts`. The existing drawing-layers browser harness was copied byte-for-byte and run against current branch tip `811c74cbf2ebc4ca5d9b67a37e09cacc5620cb2b`.

- Command: `node proof/growth/2026-10-31-c06-current-tip-i05/browser/layers.mjs http://127.0.0.1:8136/`
- Result: PASS, 128/128 checks: hide 20, sheet 6, lock 19, current layer 7 and DXF 12 at desktop 1280x800 and tablet 834x1112.
- Browser captures: 16 total. Every capture was opened and read.
- Copied harness SHA-256: `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`.
- Copied helper SHA-256: `086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`.
- This is a green current-tip re-proof. The original C-06 proof retains its test-first and deliberate-red evidence. This proof is kept outside the other lane's active C-06 claim.

## Pin for the chief

Code commit: `c2a184cabb5df98f87c667a12531cc3cb5115a7c`.
Code changed: `src/studio/architect/model.ts`.
Re-proof: `proof/growth/2026-10-31-c06-current-tip-i05/README.md`.
