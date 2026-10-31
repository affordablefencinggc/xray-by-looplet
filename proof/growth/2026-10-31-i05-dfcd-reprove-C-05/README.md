# C-05: I-05 merged-tree re-proof

Unchanged harnesses on feature/exchange-i05-landxml-codex1-1031 after merging dfcd89015. Actual harness commits: 4b234c12c3f5c65dc1f29544157405c3636a0a23. All named source/script/dependency bytes match merged code 4b234c12c3f5c65dc1f29544157405c3636a0a23; only proof checkpoints followed.

- desktop-1280x800/readout / coordinates: 26/26 checks.
- desktop-1280x800/export / coordinates: 8/8 checks.
- desktop-1280x800/import / coordinates: 12/12 checks.
- tablet-834x1112/readout / coordinates: 26/26 checks.
- tablet-834x1112/export / coordinates: 8/8 checks.
- tablet-834x1112/import / coordinates: 12/12 checks.

10 captures individually opened; all hashes in the screenshot library. Actual records: browser/results-summary.json and browser/capture-inspection.json. Harness identities: ../2026-10-31-i05-dfcd/tests/harness-copy.json. The I-05 main proof supplies full gate logs and independent arithmetic. No feature/source change was made for this re-proof. Register remains chief-owned and Jev review pending.

Hand check: E 503210.5 m + 6000 mm/1000 =503216.5 m. Local (4800,-3400) at 30 degrees gives U=4800*cos(30)+3400*sin(30)=5856.9 mm and V=-(4800*sin(30)-3400*cos(30))=544.5 mm, matching the cursor readout.

Pin: Code commit 4b234c12c3f5c65dc1f29544157405c3636a0a23. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: proof/growth/2026-10-31-i05-dfcd-reprove-C-05/README.md.
