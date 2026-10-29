# B-02 design harness re-run on the save-chip branch (2026-10-30, w-field)

B-02 is partial, so nothing expired. This re-run shows the design case of B-02's browser proof still holds after the header chip moved
to `saveChip.ts` (`proof/growth/2026-10-30-save-chip-observations`).

- Code commit `be14c5b7` on `feature/lifecycle-save-chip-observations` (integration `d39b1ab4` plus the four B-02 observations). Source
  tree clean (the JSON's `source.changes` is empty). Own vite dev server on 127.0.0.1:8137; headless Chromium; real clicks.
- Harness: `browser/b02-module-save-status.mjs`, copied unchanged from `proof/growth/2026-10-29-b02-module-save-status/browser`.
- Command: `node proof/growth/2026-10-30-save-chip-reprove-B-02-design/browser/b02-module-save-status.mjs http://127.0.0.1:8137/`;
  exit 0; log `browser/run.log`; evidence `browser/b02-module-save-status.json`.
- Result: PASS at desktop 1280x800 and tablet 834x1112, 4 captures, 0 browser errors. With storage full, the header says "Not saved:
  needs attention (the design)", with hover text "The project record is saved, but the design was not: ..."; storage freed, "Saved on this
  device".
- Capture opened: tablet 01 (the design's "was not saved" box under the header "Not saved: needs attention (the design)").

Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
