# C-10: I-05 merged-tree re-proof

Unchanged harnesses on feature/exchange-i05-landxml-codex1-1031 after merging dfcd89015. Actual harness commits: 804fd7efedfd55c3f95ce9a56293ad0c75a86e5d. All named source/script/dependency bytes match merged code 4b234c12c3f5c65dc1f29544157405c3636a0a23; only proof checkpoints followed.

- desktop-1280x800/make / c10: 18/18 checks.
- desktop-1280x800/redefine / c10: 11/11 checks.
- desktop-1280x800/explode / c10: 4/4 checks.
- desktop-1280x800/dxf / c10: 10/10 checks.
- tablet-834x1112/make / c10: 18/18 checks.
- tablet-834x1112/redefine / c10: 11/11 checks.
- tablet-834x1112/explode / c10: 4/4 checks.
- tablet-834x1112/dxf / c10: 10/10 checks.

14 captures individually opened; all hashes in the screenshot library. Actual records: browser/results-summary.json and browser/capture-inspection.json. Harness identities: ../2026-10-31-i05-dfcd/tests/harness-copy.json. The I-05 main proof supplies full gate logs and independent arithmetic. No feature/source change was made for this re-proof. Register remains chief-owned and Jev review pending.

The unchanged independent ezdxf reader has SHA-256 388b9f4e93635e39bf4c0145f0d44be1fa7a47f6ddb8c5ca1e6002ce6b305e9e. Hand check: a 200 mm circle at scale 2 has radius 400 mm; design Y=-1500 maps to DXF Y=1500 and design turn 90 degrees becomes DXF 270 degrees under the mirrored Y axis.

Pin: Code commit 804fd7efedfd55c3f95ce9a56293ad0c75a86e5d. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Re-proof: proof/growth/2026-10-31-i05-dfcd-reprove-C-10/README.md.
