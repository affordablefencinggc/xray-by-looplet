# D-01 re-proof, 2026-10-28 (w-reprove)

Row: **D-01 Multi-file and multi-page import** - PDFs with different page sizes
preserve every original page.

Why: the ticked row named no code commit, so `node scripts/proof-expiry.mjs
--register` could never expire it (status `no-pin`). Daniel's decision of
2026-10-28: re-run every such row on current code and pin it, or send it back
to partial.

Result: **PASS**.

## What was run

- Code commit: `6bdf2f330` (integration tip
  `codex/automatic-live-plan-trace-20261017` after the chief's 14:01 merge
  instruction), clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`. No
  product code changed; `git status --porcelain -- src` was empty and the
  evidence file records `srcChanges: ""`.
- Server: `node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8137
  --strictPort` (own server; port 8127 was already held by another chat's
  server, so 8137 was used).
- Harness: `browser/d01-multipage-import.mjs`, a copy of
  `proof/growth/2026-10-22-d01-multipage-import/browser/d01-multipage-import.mjs`.
  The only changes: its outputs are written to this package, and the two
  fixtures (and `make-fixture.mjs` page specs) are read from the original
  package. Assertions unchanged.
- Command: `node proof/growth/2026-10-28-reprove-D-01/browser/d01-multipage-import.mjs http://127.0.0.1:8137/`
  - first run at `c4aec021` (06:30): exit 0, every one of its 56 captures
    opened and inspected; after the merge to `6bdf2f33` (none of the files
    below changed in between) re-run 14:03: exit 0, identical numbers, and
    the re-run captures (the ones committed here) spot-checked by eye. Log
    `browser/d01-multipage-import.log` ends "D-01 acceptance passed at desktop-1280x800 and tablet-834x1112."
- Browser: installed Chrome, headless, a fresh on-disk profile per run,
  desktop 1280x800 and tablet 834x1112. Input: the real file chooser,
  Playwright locator clicks (CDP mouse events), and a real ArrowUp key press
  on the Current plan selector.

## Numbers checked by hand

Fixtures (synthetic, unchanged from the original package):
`Synthetic-D01-Mixed-Sizes.pdf` sha256 `ff093258...62867`, and
`Synthetic-D01-Second-File.pdf` sha256 `b2400993...a7222`.

| Page | Original (pt) | Expected aspect (hand) | Rendered natural px | Rendered aspect | Shown aspect |
|---|---|---|---|---|---|
| 1 A3 landscape | 1191 x 842 | 1191/842 = 1.4145 | 2382 x 1684 | 1.4145 | 1.4145 |
| 2 A4 portrait | 595 x 842 | 595/842 = 0.7067 | 1190 x 1684 | 0.7067 | 0.7066 |
| 3 A1 landscape | 2384 x 1684 | 2384/1684 = 1.4157 | 4096 x 2894 | 1.4153 | 1.4157 |
| 4 A4, /Rotate 90 | 595 x 842 shown 842 x 595 | 842/595 = 1.4151 | 1684 x 1190 | 1.4151 | 1.4151 |
| File 2 p1 A3 | 1191 x 842 | 1.4145 | 2382 x 1684 | 1.4145 | 1.4145 |
| File 2 p2 Letter | 612 x 792 | 612/792 = 0.7727 | 1224 x 1584 | 0.7727 | 0.7727 |

Pages 1, 2, 4 and the second file render at exactly 2 px per pt (2382 =
2 x 1191, 1684 = 2 x 842, 1224 = 2 x 612). The A1 page is capped at 4096 px
wide (4096 / 2384 = 1.718 px per pt), which costs 0.03% of aspect, inside the
1% tolerance. The pixel under each page's original top-left red marker read
RGB 217/51/51 on every visit; on the rotated page it sat at the top right, as
the page's own geometry says it must. The same numbers held after the import,
after a reload, for the second file, and after switching back, at both sizes.

Checks per run: imported-four-pages, each-page-matches-original,
after-reload, second-file, switch-back, browser-errors (0). 2 runs, 6 checks
each, 28 captures each.

## Captures (56; all opened at c4aec021, re-run set spot-checked)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`, each with
`01-mixed-p1..p4`, `02-reload-p1..p4`, `03-second-p1..p2`,
`04-switched-back-p1..p4`, as a full viewport capture and a `-drawing` crop.
What they show: the Takeoff > Measure screen with the named file and page
("Page n / N") in the viewer bar; A3 and A1 pages landscape with the red
square top left; A4 portrait and Letter portrait with the red square top
left; page 4 landscape with its label turned and the red square top right
("Page rotation 90" shown in the file bar); the project sheet rail lists
4 sheets (2 for the second file) at desktop and is hidden at tablet width,
where the viewer's own page control shows the count. On the Letter page the
fixture's own label "PAGE 2 - FILE TWO LETTER PORTRAIT" runs off the right
edge of the page; that is the synthetic fixture's text placement (612 pt
page), not the app, and it was the same in the original package.

## Code the behaviour depends on

`src/studio/documents.ts` (PDF import and page rendering);
`src/studio/store.ts`; `src/studio/DocumentPreview.tsx` (page image and
rotation); `src/studio/documentViewport.ts` (page rotation geometry);
`src/studio/ProjectPlanSwitcher.tsx` (Current plan selector).
Driven but not listed: the sheet rail lives in `src/studio/Studio.tsx`; it
is not listed because it changes almost daily and the row's claim is about
page preservation, which the tablet run proves without the rail.

## Proposed register text (append to the D-01 row)

Code commit `6bdf2f33`. Code: `src/studio/documents.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/ProjectPlanSwitcher.tsx`. Re-proof: `proof/growth/2026-10-28-reprove-D-01/README.md`.

## Limits

PDF only; two files and six pages. Headless Chrome. No production, native,
hardware or customer-data claim. Jev review is pending; this is not an
approval.
