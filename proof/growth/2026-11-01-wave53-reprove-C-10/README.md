# C-10 Blocks: re-run on the merged tree after I-05 and C-12 (b), 2026-11-01

Run by the chief (xray-engine-ad) on the merged tree 0fc9451f6786dd48c6623d9a2e35aaaa9ad910d4 (integration 6b39fcfdb with w-editor's C-12 (b) at 8ba2191de, branch merge/wave-1031q in C:/repos/xray-engine-b0). The row's files changed under both the I-05 LandXML work and the C-12 (b) issued-notes work, and each lane proved its own tree only; this is the one run on the tree with both. Jev review is pending; nothing here claims approval.

## What I ran

- Harness c10.mjs (with tests/read_dxf_blocks.py, the ezdxf reader), copied byte for byte from proof/growth/2026-11-01-i05-wave51-reprove-C-10/browser (cmp identical).
- A FRESH dev server on port 8140 started for this run (the port was free first; no "already in use" line in the server log).
- Result: PASS at desktop 1280x800 and tablet 834x1112, 86 of 86, browserErrors empty; evidence JSON in browser/, source.commit 0fc9451f6 with empty source.changes.
- First attempt, same tree: 76 of 86, the 10 failed checks were all the ezdxf reader checks, because I had not yet copied the unchanged reader script tests/read_dxf_blocks.py into this package (the harness got no output from it). I copied the reader (cmp identical to the I-05 package copy), checked it directly on the exported DXF, and ran the whole harness again; the committed evidence, captures and exported file are from that second, complete run (PASS 86 of 86).

## What I read myself

Capture opened: tablet 05-after-explode.png (Exploded Tick into 3 shapes; the attribute value is said not to be kept). I did not open every capture of this row; the run was the unchanged harness and its own checks passed.

## Limits

Unchanged from the earlier re-runs of this row: headless Chromium at two sizes, one synthetic design; the checks, not the captures, carry the evidence; no native, hardware or production claim.

Pin: Code commit `0fc9451f6786dd48c6623d9a2e35aaaa9ad910d4`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Re-proof: proof/growth/2026-11-01-wave53-reprove-C-10/README.md.
