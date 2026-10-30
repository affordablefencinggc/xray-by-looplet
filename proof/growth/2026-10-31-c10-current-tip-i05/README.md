# C-10 current-tip re-proof

C-10 was flagged by the expiry gate because I-05 commit `c2a184cabb5df98f87c667a12531cc3cb5115a7c` changed `src/studio/architect/model.ts`. The existing block-round-trip harness and independent DXF reader were copied byte-for-byte and run against current branch tip `811c74cbf2ebc4ca5d9b67a37e09cacc5620cb2b`.

- Command: `node proof/growth/2026-10-31-c10-current-tip-i05/browser/c10.mjs http://127.0.0.1:8136/`
- Result: PASS, 86/86 checks: make 18, redefine 11, explode 4 and DXF 10 at desktop 1280x800 and tablet 834x1112.
- Browser captures: 14 total. Every capture was opened and read.
- Copied harness SHA-256: `f7ced8fa44554f477d8b2d6b1a9b3e9e683b8a7ab4c8cab3a2f41d60cf548c14`.
- Copied independent DXF reader SHA-256: `388b9f4e93635e39bf4c0145f0d44be1fa7a47f6ddb8c5ca1e6002ce6b305e9e`.
- This is a green current-tip re-proof. The original C-10 proof retains its test-first and deliberate-red evidence.

## Pin for the chief

Code commit: `c2a184cabb5df98f87c667a12531cc3cb5115a7c`.
Code changed: `src/studio/architect/model.ts`.
Re-proof: `proof/growth/2026-10-31-c10-current-tip-i05/README.md`.
