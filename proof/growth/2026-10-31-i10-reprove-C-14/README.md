# C-14 re-proof after the combined I-10 merge

Tested commit: d2e463d607242f4c9e797b65862ba396ebc6703a. Branch: feature/exchange-i10-referenced-files.

The synthetic line appears after drawing, survives reload, disappears on Undo and returns on Redo at both sizes. The UI labels switch between Undo: add line and Redo: add line. The unchanged harness checks stored records and history. It does not provide a numbered checks array; no assertion count is invented.

All 8 captures were individually opened. Inspection names and hashes: browser/capture-inspection.json. Browser assertions, stored records and command outcomes: browser/ and browser/results-summary.json. Original and copy hashes: browser/harness-copy-sha256.json. Acceptance harnesses are byte-identical to their recorded sources. C-10 also copies its independent Python reader unchanged, using existing ezdxf 1.4.4; nothing installed.

The headless browser used real pointer and keyboard events at desktop 1280x800 and tablet 834x1112 on port 8136. This re-proof follows the same acceptance boundary; no new row behavior was added. The combined I-10 package contains red-first producer tests, a deliberate PDF-guard break and a browser stale-reference break, each restored byte-identically. Its separate phone journey passed. The simultaneous device audit shows the single-writer read-only notice, so no feature behavior inside its embedded device frames is claimed. No production, native, hardware or engineering approval claim. Jev review pending; the chief owns register re-pinning.

Executed step: [steps/C-14.md](steps/C-14.md).

Pin: Code commit d2e463d607242f4c9e797b65862ba396ebc6703a. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: proof/growth/2026-10-31-i10-reprove-C-14/README.md.
