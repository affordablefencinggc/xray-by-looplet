# C-04 combined merge re-proof

Tested branch: feature/exchange-wave43-reprove. Tested commit: c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. No source changed.

The byte-identical typed-entry acceptance harness passed all 6/6 functional checks at desktop 1280x800 and all 6/6 at tablet 834x1112 on the exact combined merge tip. The final standalone run reports zero console errors, page errors or forbidden external requests. All 10 final captures were opened individually.

The screenshots show the 4500 mm angled wall, the relative offset, the refusal sentence for a zero length, the 2500 mm pointer-aimed polar wall, and unchanged geometry after reload at both sizes. Stored endpoints and lengths were checked by the unchanged harness.

An earlier supplemental audit attempt passed the same six functional checks per viewport but failed its zero-console-errors assertion with aborted loopback module requests. The supplemental frames were closed while loading. That attempt is retained under audit-attempt/ with all 14 captures opened. Rerunning the unchanged harness standalone, without the preload, passed including all error assertions. This isolates the observed error to the supplemental audit attempt; it is not reported as a combination defect.

MVA phone/tablet captures show only Opening your workspace / Checking saved work in the embedded frames. They do not establish the feature in those frames. Direct desktop and tablet acceptance passed; embedded phone/tablet feature verification is incomplete.

Harness origin and matching SHA-256: browser/harness-copy-sha256.json. Full browser evidence and command log: browser/. Captures: runs/. Synthetic local-development data only. No production, native, hardware or owner-approval claim. Jev review pending; register edits belong to the chief.

This is a proof-only request: no feature was implemented and no deliberate source break was introduced on the mandated immutable tested tip.

Pin: Code commit c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/typedEntry.test.ts`. Re-proof: proof/growth/2026-10-31-wave43-reprove-C-04/README.md.
