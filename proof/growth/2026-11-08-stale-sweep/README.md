# Stale-harness sweep, 2026-11-08: seven older journeys run unchanged on the wave 108 tip; six fail on drift the app made on purpose, one passes; six derived copies pass

Proof only, new folders only. No file under `src/` changed; every evidence JSON records commit `41eee06fb` and no source change. No row is ticked or edited here.
Pin: integration tip `41eee06fb` (wave 108), branch `feature/proof-stale-sweep-1108`, not pushed. Run on 2026-11-08, one browser job at a time on my own dev server (port 8127, stopped by an identity-checked script afterwards).

The chief's order (waves 107 and 108): run UNCHANGED, as byte-identical copies in their own folders, the journeys that read the exported CSV by the old column names (t08-area-duplicates, t08-marker-duplicates, t05-area-basis-csv, e05-unit-pack-normalization, and the original t03, t04, t11); for each that fails, a derived copy with the smallest change and its exact diff; say which rows cite each and whether the row is ticked.

## Result in one screen

| Journey (original) | Row(s) that cite it | Ticked? | Original, unchanged, on the tip | Why | Derived copy |
|---|---|---|---|---|---|
| `2026-10-22-t08-area-duplicates` | T-08 | no (partial) | **FAIL** at desktop, first CSV check | summary CSV `Quantity` and `OverlapExcludedQuantity` now carry their unit | 1 line; **PASS** both sizes |
| `2026-10-22-t08-marker-duplicates` | T-08 | no (partial) | **FAIL** at desktop, first CSV check | same two columns | 1 line; **PASS** both sizes |
| `2026-10-27-t05-area-basis-csv` | T-05 (also named in the T-08 text) | no (partial) | **FAIL** at desktop, check 11 (10 passed first) | evidence CSV `Quantity` now carries its unit | 1 line; **PASS** 20 checks per size |
| `2026-10-22-e05-unit-pack-normalization` | E-05 (also named in the T-08 text) | **YES** | **PASS** at desktop and tablet | not stale: it reads the priced-worksheet CSV, which U-11 did not rename | none needed |
| `2026-10-22-t03-sheet-set-totals` | T-03 | **YES** | **FAIL** at desktop, before the CSV | item rows start with a Choose check box (T-14), so the item-name read returns `on` | 2 lines; **PASS** both sizes |
| `2026-10-22-t04-area-deductions` | T-04 | **YES** | **FAIL** at desktop, `summary CSV carries the net area` | summary CSV `Quantity` now carries its unit (the value, 72.5, is right) | 1 line; **PASS** both sizes |
| `2026-10-22-t11-stock-lengths-packs` | T-11 | **YES** | **FAIL** at desktop, `Floor has a row` | the same Choose check box (T-14), then five CSV columns that carry their unit | 5 lines; **PASS** both sizes |

A failing original stops at its first failing check at desktop, so it has no tablet run. Each derived copy ran at desktop and tablet.

## Two causes, both on 2026-10-29, both made on purpose

1. **U-11** (`e00609835`, "CSV quantity headers name their unit"): `Quantity` is now `Quantity (m or m2 or ea per Unit)`, and the other quantity columns likewise (`OrderQuantity`, `OverlapExcludedQuantity`, `PackSize`, `PurchasedQuantity`, `SurplusQuantity`, the evidence CSV's `Purchased quantity`; see `takeoffItems.ts:1171` and `:1289`). The numbers in the files are right; the old journeys look for the old header.
2. **T-14 bulk edit** (merge `4df60e414`): each row of the Takeoff items table now starts with a Choose check box, so a journey that takes "the first input of the row" as the item name reads the check box.

Neither is an app defect. The app's behaviour is what the register says; the journeys are what drifted.

## The finding for the chief: what the ticked rows' proof actually is

T-03, T-04 and T-11 are ticked and their rows cite the ORIGINAL journeys (through the `steps/T-0x.md` pages and the first-run packages), which fail on the tip as written. What holds each row up is a chain of later re-proof packages, whose harnesses are COPIES of the original with lines changed. I diffed the newest cited copy against the original:

| Row | Newest cited re-proof copy | Code lines that differ from the original | Said in the copy's own header |
|---|---|---|---|
| T-03 | `2026-10-30-wave32-reprove-T-03` | `itemTotals` (T-14) and `csvQty` (U-11), plus the lines that read the fixture from the original package and write to its own | "Wave 9 re-proof copy (w-plan, 2026-10-29) ... One change, in itemTotals ...", "U-11 re-proof copy (w-services, 2026-10-29): the only change is that CSV quantity columns are looked up by their new names" |
| T-04 | `2026-11-07-reprove-T-04` | the net-area CSV line (U-11), plus the fixture-path lines | "One change: the summary CSV quantity column is read by its current name" |
| T-11 | `2026-11-07-reprove-T-11` | `rowIndex` (T-14) and four CSV lines (U-11), plus the fixture-path lines | the same two statements |

So: nothing is wrong with the rows' behaviour (the derived copies below, which use exactly those lines, pass on the tip at both sizes), and every copy says in its own header what it changed. But the register's dated lines read "Re-run and pinned ... PASS" and, for T-04 on 2026-10-30, "the harness copied unchanged": unchanged against the PREVIOUS copy (that copy's header carries the CSV change), not against the original journey. A reader who opens the original journey the row's `steps` page describes will see it fail. Whether the row text should say "journey updated for the U-11 column names and the T-14 check box, N lines" is the chief's call; I have not touched the register.

T-05 and T-08 are not ticked. T-08 already says in wave 107 that its two newest journeys needed the column fix; this sweep adds `t08-area-duplicates` and `t08-marker-duplicates`, the older half of its cited set, with the same cause. T-05's 2026-10-27 journey fails the same way; its newer packages (`2026-11-06-t05-t08-basis`: roof-sentence, basis-on-screen, markup-basis, roof-basis, design-export-basis) are a different set and are not part of this sweep (they ran after U-11 and T-14 on their own day; the T-05 analysis will run them again on the tip).

## What each derived copy changes (exact diffs kept in `<folder>/browser/diffs/`)

| Folder | Lines changed | Taken from |
|---|---|---|
| `2026-11-08-stale-sweep-t08-area-derived` | 1 (the summary CSV reader: two column names) | my edit |
| `2026-11-08-stale-sweep-t08-marker-derived` | 1 (the same two names) | my edit |
| `2026-11-08-stale-sweep-t05-area-basis-derived` | 1 (the CSV reader keeps reading the renamed column under its old key, instead of nine read sites) | my edit |
| `2026-11-08-stale-sweep-t03-derived` | 2 (`itemTotals`, `csvQty`) | the same lines of `2026-10-30-wave32-reprove-T-03`, character for character |
| `2026-11-08-stale-sweep-t04-derived` | 1 (net-area check) | the same line of `2026-11-07-reprove-T-04` |
| `2026-11-08-stale-sweep-t11-derived` | 5 (`rowIndex` and four CSV lines) | the same lines of `2026-11-07-reprove-T-11` |

Each derived file is the byte-identical copy of the original (`cmp`) with only those lines replaced and a marker comment on top. The T-03, T-04 and T-11 lines come from the earlier re-proof copies by a script that refuses to run unless each line is found exactly once in both files, so no edit of mine sits in those journeys. Every assertion and expected value of every journey is as the original wrote it.

## Results of the derived runs (tip `41eee06fb`)

- t08-area: "T-08 area-duplicate acceptance passed at desktop-1280x800 and tablet-834x1112."
- t08-marker: "T-08 marker-duplicate acceptance passed at desktop-1280x800 and tablet-834x1112."
- t05-area-basis: 20 checks passed at desktop, 20 at tablet, 0 browser errors, `T-05 GREEN RUN PASS` (the register says "20 checks each").
- t03: "T-03 acceptance passed at desktop-1280x800 and tablet-834x1112" (4 check groups a size), 0 browser errors.
- t04: "T-04 acceptance passed ..." (6 checks a size), 0 browser errors.
- t11: "T-11 acceptance passed ..." (4 check groups a size), 0 browser errors.
- e05 (original, unchanged): "E-05 PASS: dimensional basis, pack contents, round-up, reload and CSV at both viewports; 6 captures written for inspection", errors 0.

## What I opened and what I relied on

Opened (looked at): t03 derived `04-item-totals.png` at desktop and tablet (the item table with its Choose check boxes, and the totals 162.50 m + 100.00 m2 + 9 ea), t11 derived `01-purchase-lines.png`, t04 derived `05-item-total.png` (Floor 72.50 m2), t05 derived `01-roof-with-pitch-editor.png` (projected net area 19.50 m2, true roof surface 21.10 m2), t08-area derived `01-held-pair.png` (two slabs held, 14.99 m2 partial), t08-marker derived `01-held-pair.png` (two markers within about 2 mm, 2 ea partial), e05 `03-priced-line-pack.png` (13 ea / 5 per pack = 2.6, 3 packs rounded up); and the October original `2026-10-22-t03-sheet-set-totals/runs/desktop-1280x800/04-item-totals.png` for comparison. 9 of the 56 captures of the passing runs, and none of the partial captures the failing originals took before they stopped (3 for T-03, 4 for T-04, 3 for T-05; they are kept in `runs/` and copied to `runs-red/` so the library files them as red, and show nothing of the failing check).
Relied on, not re-proved here: the harnesses' own checks (I did not read every assertion of seven journeys, only the lines that failed and the ones I changed); the earlier re-proof copies as the source of the T-03, T-04 and T-11 lines; the arithmetic in the fixtures' `geometry.mjs`.
An observation, not new: the three journeys that launch installed Chrome with a persistent profile (T-03, T-04, T-11, and the two T-08 ones) draw the page into the top-left 880 x 630 pixels of the 1280 x 800 frame (the rest of the capture is empty). The October captures do the same (`2026-10-22-t03-sheet-set-totals/runs/desktop-1280x800/04-item-totals.png`), so it is the harness's browser launch, not something the app did since.

## Limits

The derived copies show that each journey's own logic still holds on the tip with today's column names and the Choose check box; they do not re-prove any row (no deliberate-break red run was made for the derived copies), and a ticked row's proof stays whatever its newest cited re-proof package says. Windows, installed Chrome and one dev server: nothing run on another machine. No phone-width look (nothing in the UI changed). Jev review is pending and nothing here claims it.

## Owner questions

None. One process suggestion for the chief, not a question to Daniel: when a ticked row's proof is a re-proof copy with lines changed, the row text could say "journey updated: <what>" so the register and the `steps` page agree with the journey that actually ran.

## Files

- `run-chain.sh` and `run-chain-derived.sh` (this folder): the order the runs were made in.
- Seven folders `2026-11-08-stale-sweep-<name>/` (t08-area, t08-marker, t05-area-basis, e05-units, t03, t04, t11): the byte-identical copy of the original journey (`browser/`), its fixtures where it has its own (`fixture/`), the run (`runs/`, `browser/<file>.json` evidence, `browser/<file>.mjs.out.txt` console), `README.md`.
- Six folders `2026-11-08-stale-sweep-<name>-derived/`: the derived journey, its exact diff (`browser/diffs/`), fixtures, the run, `README.md`.
- Screenshots are also filed in the library under C/C-13 style paths by row: T-03, T-04, T-05, T-08, T-11 and E-05 (labels `sweep-<name>`, the originals' partial captures as red).
