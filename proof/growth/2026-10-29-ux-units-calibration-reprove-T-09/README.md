# T-09 re-run after U-11 delivery 3 (w-services, 2026-10-29)

Why: U-11 delivery 3 (code commit 458596769, branch feature/ux-units-calibration, from integration 558acd24 with delivery 2
merged in) changes files this row lists. The changed files are src/studio/Studio.tsx and src/studio/CalibrationPanel.tsx:
- the known-distance Unit box starts on ft when imperial is chosen
- feet and inches can be typed in a ft or in box
In metric, the default, nothing this row exercises changes.

Result: PASS at desktop 1280x800 and tablet 834x1112, in metric. It ran at 56b5d767c with a clean source tree against the dev
server at 127.0.0.1:8131. The harness is unchanged, copied from proof/growth/2026-10-29-ux-units-reprove-T-09. I opened and read the end-state capture at each
size.

Proposed register change: the code commit citation for T-09 becomes 458596769, with this package as the added proof.

Tablet attempts: two. Attempt 1 logged the intermittent "Failed to load resource: net::ERR_FILE_NOT_FOUND"; it is kept in
attempts/tablet-attempt-1. Attempt 2 was clean and is the recorded run.
