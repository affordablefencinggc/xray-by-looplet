# D-15 re-proof after the combined I-10 merge

Tested commit: d2e463d607242f4c9e797b65862ba396ebc6703a. Branch: feature/exchange-i10-referenced-files.

Rev A versus Rev B lists one sheet added and geometry +1/-1/1. The overlay aligns the earlier drawing by X 1500 mm and displays revision clouds. Total wall run changes 38.00 to 42.00 m: 38 + 2 m longer wall + 4 m partition - 2 m screen = 42 m. Comparing working draft exposes the later Wall 2 height edit; reloading returns the same issued-revision comparison. All 6/6 checks pass per viewport. Quantities are authored design values.

All 14 captures were individually opened. Inspection names and hashes: browser/capture-inspection.json. Browser assertions, stored records and command outcomes: browser/ and browser/results-summary.json. Original and copy hashes: browser/harness-copy-sha256.json. Acceptance harnesses are byte-identical to their recorded sources. C-10 also copies its independent Python reader unchanged, using existing ezdxf 1.4.4; nothing installed.

The headless browser used real pointer and keyboard events at desktop 1280x800 and tablet 834x1112 on port 8136. This re-proof follows the same acceptance boundary; no new row behavior was added. The combined I-10 package contains red-first producer tests, a deliberate PDF-guard break and a browser stale-reference break, each restored byte-identically. Its separate phone journey passed. The simultaneous device audit shows the single-writer read-only notice, so no feature behavior inside its embedded device frames is claimed. No production, native, hardware or engineering approval claim. Jev review pending; the chief owns register re-pinning.

Executed step: [steps/D-15.md](steps/D-15.md).

Pin: Code commit d2e463d607242f4c9e797b65862ba396ebc6703a. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: proof/growth/2026-10-31-i10-reprove-D-15/README.md.
