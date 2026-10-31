# C-05 re-proof after the combined I-10 merge

Tested commit: d2e463d607242f4c9e797b65862ba396ebc6703a. Branch: feature/exchange-i10-referenced-files.

The coordinate readout shows design X 6000.0 Y 0.0 mm, world E 503216.500 N 6945120.250 m, and Grid A U 5856.9 V 544.5 mm. The panel shows the project origin and rotated local origin; duplicate-name input is refused. Restored coordinates and imported DXF corners remain visible. The harness checks the readout (26/26), export (8/8), and import (12/12) independently at each viewport: 46/46 per viewport.

All 10 captures were individually opened. Inspection names and hashes: browser/capture-inspection.json. Browser assertions, stored records and command outcomes: browser/ and browser/results-summary.json. Original and copy hashes: browser/harness-copy-sha256.json. Acceptance harnesses are byte-identical to their recorded sources. C-10 also copies its independent Python reader unchanged, using existing ezdxf 1.4.4; nothing installed.

The headless browser used real pointer and keyboard events at desktop 1280x800 and tablet 834x1112 on port 8136. This re-proof follows the same acceptance boundary; no new row behavior was added. The combined I-10 package contains red-first producer tests, a deliberate PDF-guard break and a browser stale-reference break, each restored byte-identically. Its separate phone journey passed. The simultaneous device audit shows the single-writer read-only notice, so no feature behavior inside its embedded device frames is claimed. No production, native, hardware or engineering approval claim. Jev review pending; the chief owns register re-pinning.

Executed step: [steps/C-05.md](steps/C-05.md).

Pin: Code commit d2e463d607242f4c9e797b65862ba396ebc6703a. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: proof/growth/2026-10-31-i10-reprove-C-05/README.md.
