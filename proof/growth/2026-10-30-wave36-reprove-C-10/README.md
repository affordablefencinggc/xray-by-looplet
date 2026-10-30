# C-10 blocks: the chief's re-run on the wave 36 merged tree (2026-10-30, xray-engine-ad)

Row: **C-10 Blocks and reusable symbols**

Why: w-editor delivered C-10 (code commit `62a6a4e97`, proof `proof/growth/2026-10-30-c10-blocks/README.md`) on a branch based on wave 34. Before ticking it the chief merged it with wave 35 and ran the harness again on the result.

Result: **PASS at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors.** 86 checks (make 18, redefine 11, explode 4, dxf 10 at each size).

## What was run

- Tree: `merge/wave-1030v` in C:/repos/xray-engine-b0, wave 35 tip `bc2477a36` plus the C-10 branch tip `dd5bd6d48` plus the manifest line for the four new suites. Gates on that tree: tsc 0, run-src-tests 0, build 0. The chief's dev server on 127.0.0.1:8140, headless Chromium, real pointer and keyboard input, TEMP and TMP inside the clone. Nothing installed.
- Harness: `browser/c10.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-c10-blocks/browser/c10.mjs`, with `tests/read_dxf_blocks.py` (the independent ezdxf reader).
- Command: `node proof/growth/2026-10-30-wave36-reprove-C-10/browser/c10.mjs http://127.0.0.1:8140/`; exit 0; evidence `browser/c10.json`.

## Captures

Opened with the Read tool: desktop-1280x800/03-redefined.png (two Tick instances selected after Redefine, the Blocks section reading 'Tick: 2 shapes, NO=1, REV=X, 2 instances', Insert at 6000 / -1500, turn 180, scale 1.5), tablet-834x1112/02-two-instances.png (Block Tick selected: 'Tick, 3 shapes, turned 90 degrees, scale 2', its own NO field 'B-2', Explode block with the sentence that exploding drops the attributes) and desktop-1280x800/06-block-read-from-file.png (a design read back from a DXF file, Blocks in this design: Tick, 3 shapes, 2 instances). The other captures were not opened by the chief; w-editor's README says it read desktop 00 to 06 and tablet 00 and 06.

## Not re-run by the chief

The expected-red runs (16 breaks), the 54 unit mutations and the prior-code check are w-editor's; the chief relies on its README for them. The five re-proofs of C-05, C-06, D-07, D-13 and D-15 are w-editor's too (`proof/growth/2026-10-30-c10-reprove-*`); the chief ran the expiry check on the merged tree, which names exactly those five as the rows this change expired.

## Limits

Headless development browser, synthetic geometry. No production, native or hardware claim. The limits in w-editor's README stand: no nested blocks, drafted shapes only, one scale per instance, insertion by typed place, plain-text attributes, DXF read by ezdxf not a CAD application, DWG translator not checked. Jev review pending; not an approval.
