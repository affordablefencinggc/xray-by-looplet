# T-09 re-run on the import-progress tip (w-services, 2026-10-29)

Why: code commit `8338856a4` (U-08 import status and stop) changes `src/studio/Studio.tsx` again, after
the first-screen re-run (`proof/growth/2026-10-29-ux-reprove-T-09/`). The change adds a status line
above the Drawings pane while files are being opened and a stop for that import; nothing this row
exercises.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, harness unchanged, on branch
`feature/ux-import-progress` with a clean source tree (tip includes `662e0f626`), dev server
127.0.0.1:8131. Captures opened and read: the end-state capture at each size; they match the
earlier re-run.

Proposed register change: the code commit citation for T-09 becomes `8338856a4`, with this file as the
added proof (this supersedes the 3165ff9a4 re-run if both merge together).

First attempt, kept: the first tablet run passed every assertion but logged one console error,
"Failed to load resource: net::ERR_FILE_NOT_FOUND" (`first-attempt-tablet-834x1112/`). Three
further tablet runs logged none, and the recorded tablet run (`runs/tablet-834x1112/`) is clean. I
read it as a revoked object URL racing a load in the dev server, not a product fault, but it is
not proven either way.
