# D-02 re-run after the K-13 guide change (w-services, 2026-10-29)

Why: code commit b08038db0 (K-13) changes src/studio/Studio.tsx. It passes the measuring progress to the Measure notice, so a
locked sheet now says the next stage: measure, assign, then price. Nothing this row exercises depends on it.

Result: PASS at desktop 1280x800 and tablet 834x1112. The harness is unchanged (copied from
proof/growth/2026-10-29-ux-reprove2-D-02/browser). It ran on branch feature/ux-guide-walk with a clean source tree (tip e3ffe4e5e,
base b8bb1d4e9) against the dev server at 127.0.0.1:8131. I opened and read the end-state capture at each size; they match the
earlier re-run, except that the new notice line shows on Measure.

Proposed register change: the code commit citation for D-02 becomes b08038db0, with this package as the added proof.
