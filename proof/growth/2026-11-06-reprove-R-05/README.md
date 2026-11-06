# R-05 re-run on the integration tip c4e1208fc (wk-repin-a, 2026-11-06)

Row: **R-05 Source-linked 3D inspection**

Why: `node scripts/proof-expiry.mjs --register` lists R-05 as expired ("changed since 68470444: src/studio/SourceBuildingViewer.tsx"). The only commit that touched the row's files since that pin is `85b005cbb` (R-04: a recorded view of an authored design keeps its layer and phase filters), an intended and merged change. I changed no application source: this is the row's two newest harnesses, copied unchanged and run once at both sizes against the tip.

Result: PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors, 0 failures. Kinds journey: 12 pointer picks per size (one of every kind the model has), 26 captures. Evidence journey: 3 roof picks per size and the assumptions panel, 8 captures. Counts, picks, click counts and capture names are identical to the last pinned run.

## What I ran

- Code: integration tip `c4e1208fc8ff3950f859fdafef98958d4e5fd400`. The run was made on my branch `feature/reprove-batch-a` at `7b90c6fbb9ee19fb8fc76f752d6ff04c752a7718` (the tip plus the R-01 re-proof commits); `git diff c4e1208fc HEAD -- src public/models` is empty, and both evidence files record that commit with `srcChanges` empty. Every file the row names is therefore byte for byte the tip's.
- Harness: `browser/r05-pick-kinds.mjs` and `browser/r05-pick-evidence.mjs`, copied unchanged from `proof/growth/2026-10-30-r09-design-reprove-R-05/browser` (`cmp` clean against the working copy and against `git show d5c0a6e48:...`; SHA-256 `d33af0dd837cc346...` and `d4117cc22cbeb310...`, the same as the five earlier R-05 packages). Both import `../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs`, which this branch did not change.
- Setup: my own clone `C:/repos/xray-engine-w-plan`, my own dev server 127.0.0.1:8124, headless Playwright Chromium, real pointer clicks on the 3D canvas (aim points projected from the canvas's published camera, the viewer's own raycast deciding the hit), `TEMP` and `TMP` inside the clone, nothing installed.
- Commands (both exit 0):
  - `node proof/growth/2026-11-06-reprove-R-05/browser/r05-pick-kinds.mjs http://127.0.0.1:8124/` (log `browser/kinds-green.log`, evidence `browser/r05-kinds-green.json`, captures `runs-kinds/`)
  - `node proof/growth/2026-11-06-reprove-R-05/browser/r05-pick-evidence.mjs http://127.0.0.1:8124/` (log `browser/green.log`, evidence `browser/r05-green.json`, captures `runs/`)
- What each pick asserts against the model file (not the page): the inspector names the picked part; the evidence list offers exactly that part's source references; the sheet shown is the first referenced page and the highlighted region equals that reference's region to 0.1 %; the reference note is shown; "Source and assumptions" lists the model's 8 assumptions word for word with the PDF SHA-256. Every kind in the model must be picked at both sizes (`missing` is empty at both).
- The kinds picked at desktop: column, roof, wall, door, fence, skylight, slab, solar, trim, window (opening view), room (Rear), fixture (Front). At tablet the same 12 kinds (the skylight and solar parts are the north and 0-0 ones there, as at the previous pin).

## What I read

I opened these captures and checked what they show:

- `runs-kinds/desktop-1280x800/03-wall-south-main-solid-3.png`: Ruffles Prepared reconstruction, a wall picked; the right-hand evidence panel shows "Page 13, Ground plan: full dwelling" with the sheet and an evidence reference below; the key hint over the canvas is present.
- `runs-kinds/desktop-1280x800/11-room-room-bed.png`: a room picked from the Rear view; Page 13 with a small orange box round the bedroom on the plan.
- `runs-kinds/tablet-834x1112/02-roof-roof-main-south.png`: a roof picked; "Page 15, Roof plan: west" with an orange box round the roof area, reference "Page 15 - inferred" and the line about the source-bound roof mass extent. I also opened the same capture from the previous pin and compared them (below).
- `runs-kinds/tablet-834x1112/04-door-garage-lift.png`: the garage door picked; Page 13 ground plan with the orange box at the garage on the left of the plan, reference "Page 13 - traced".
- `runs/tablet-834x1112/09-assumptions-open.png`: "Source and assumptions" open: the PDF SHA-256 `7bc2b13848091c42d8601d9acc8d8b8888cff193c32b416c9d61478887864a33`, and the model's assumptions listed as sentences.

The other captures were not each opened; the harness's assertions read the page text and the model file for every pick.

## What I relied on

- The harness assertions (page text and DOM read against `public/models/ruffles/source-building.json`), not the screenshots alone.
- The evidence JSON: `result` PASS, `failures` empty, `browserErrors` empty, `source.commit` the branch head above, `source.srcChanges` empty, fixture hashes equal to the previous pin's.
- The register row's own scope (Ruffles bundled sample, desktop 1280x800 and tablet 834x1112).

## Limits

As in the register row: the highlight is a box on the bundled page image, not a mark or zoom on the original PDF; Ruffles is the bundled sample in `public/models/ruffles`; headless Chromium on a development server; mouse-driven pointer events, no real finger; no qualified review. No production, native, hardware or customer-data claim. Jev review is pending; this is not an approval. No expected-red run was made here: the row's earlier red (a panel showing another part's reference fails at both sizes) is the standing one, and this re-proof changes no source.

## Differences from the last pinned run

Compared with `proof/growth/2026-10-30-r09-design-reprove-R-05` (pinned at `68470444e`, evidence recorded at `a532465fe`):

- Structure and numbers: the `runs` arrays of both evidence files are identical (12 picks per size with the same part ids; views opening view, Rear, Roof off, Front with 272, 272, 230 and 230 visible parts; 104 and 105 clicks in the opening view at desktop and tablet, 47, 40 and 30 in the later views; 3 roof picks per size, 8 assumptions, 1371 shown characters). The capture lists (26 and 8) and the fixture hashes are identical. Only `source.commit` differs.
- Pixels: all 17 desktop captures are byte-identical to the previous pin's. All 17 tablet captures differ in bytes. I decoded six of them and compared pixel by pixel: the differences are confined to a few horizontal bands of text under the sheet and in the footer bar (for the roof pick, rows 891-899, 926-932, 960-969, 1007-1016, 1066 and 1086-1094 of 1112), with a largest channel difference of about 90 (text anti-aliasing weight; the sheet image and every box and label are in the same place). No layout shift, no changed wording. I did not investigate the cause (R-05's own files are unchanged; the integration tip carries other viewer and style changes since the last pin) and I do not treat it as a failure.
- Code since the last pin: the only change to the row's files is `85b005cbb` to `src/studio/SourceBuildingViewer.tsx` (R-04's recorded-view layer and phase filters). The harness, picks and evidence show no effect on source-linked inspection.

Pin: Code commit `c4e1208fc8ff3950f859fdafef98958d4e5fd400`. Code: `src/studio/SourceBuildingViewer.tsx`; `src/studio/sourceBuilding.ts`; `public/models/ruffles/source-building.json`. Re-proof: proof/growth/2026-11-06-reprove-R-05/README.md.
