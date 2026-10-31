# D-07 re-proof after the combined I-10 merge

Tested commit: d2e463d607242f4c9e797b65862ba396ebc6703a. Branch: feature/exchange-i10-referenced-files.

Short linked title-block values are visible on A3. Long name/address values are shortened within the block with an ellipsis. A1 fits more text, restoring short values and reloading preserve the title. Independent PDF readback checks text positions. All 6/6 checks pass per viewport.

All 10 captures were individually opened. Inspection names and hashes: browser/capture-inspection.json. Browser assertions, stored records and command outcomes: browser/ and browser/results-summary.json. Original and copy hashes: browser/harness-copy-sha256.json. Acceptance harnesses are byte-identical to their recorded sources. C-10 also copies its independent Python reader unchanged, using existing ezdxf 1.4.4; nothing installed.

The headless browser used real pointer and keyboard events at desktop 1280x800 and tablet 834x1112 on port 8136. This re-proof follows the same acceptance boundary; no new row behavior was added. The combined I-10 package contains red-first producer tests, a deliberate PDF-guard break and a browser stale-reference break, each restored byte-identically. Its separate phone journey passed. The simultaneous device audit shows the single-writer read-only notice, so no feature behavior inside its embedded device frames is claimed. No production, native, hardware or engineering approval claim. Jev review pending; the chief owns register re-pinning.

Executed step: [steps/D-07.md](steps/D-07.md).

Pin: Code commit d2e463d607242f4c9e797b65862ba396ebc6703a. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: proof/growth/2026-10-31-i10-reprove-D-07/README.md.
