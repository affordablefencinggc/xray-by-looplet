# R-05 re-proof on the Plan camera fix (wk-r14, 2026-11-07)

Row: **R-05 Source-linked 3D inspection** (verified; "Picked object opens matching source evidence and assumptions.").

Why: the chief asked for the row to be re-proved on the new fix commit, ordinary route (`proof/growth/2026-11-07-fix-plan-camera`). `node scripts/proof-expiry.mjs --register` on the fix commit lists R-05 as CURRENT: its last Code list is `SourceBuildingViewer.tsx`, `sourceBuilding.ts` and
`public/models/ruffles/source-building.json`, and the fix changes none of them (it changes `SourceModelViewer.tsx`, which only an older "Updated 2026-10-25" paragraph of the row names, for Show on the plan in the plan trace). So this is a currency run on the tip, not an expiry repair.

Result: **PASS** with the row's own harnesses, copied unchanged, at desktop 1280x800 and tablet 834x1112:
- `browser/r05-pick-kinds.mjs`: every kind the Ruffles reconstruction has is picked at both sizes (column, door, fence, fixture, roof, room, skylight, slab, solar, trim, wall, window; 12 picks per size, `missing` empty at both), `failures` empty, 0 browser errors (`browser/r05-kinds-green.json`, `browser/kinds-green.log`, captures `runs-kinds/`).
- `browser/r05-pick-evidence.mjs`: three roof picks per size (`roof-main-east`, `roof-front-cross-south`, `roof-east-south`), the evidence reference, the shown sheet and region, and the model's 8 assumptions word for word with the PDF SHA-256, `failures` empty, 0 browser errors (`browser/r05-green.json`, `browser/green.log`, captures `runs/`).
- What each pick asserts against the model file (not the page): the inspector names the picked part; the evidence list offers exactly that part's source references; the sheet shown is the first referenced page and the highlighted region equals that reference's region to 0.1 percent; the reference note is shown.

Compared with the last pinned run (`proof/growth/2026-11-06-reprove-R-05`, commit `7b90c6fbb`): the `runs` arrays of both evidence files are identical (same picks, same part ids, same options and shown regions), the fixtures are identical, and ALL 34 captures (26 in `runs-kinds`, 8 in `runs`) are byte-identical to that run's, at both sizes.
Only `source.commit` differs. (The earlier note about tablet text anti-aliasing differences against the 2026-10-30 pin does not recur against the 2026-11-06 pin.)

## What was run

- Code: branch `feature/fix-plan-camera-1107` at `4f0453729ae35839b059e3c7f99b882b815a6efe`, the fix commit `3e01764ae394fc724acb4e91879ae85a30fd92fe` plus two proof-only commits (`git diff 3e01764ae HEAD -- src public` is empty, recorded in `run-order.log`); both evidence files record `source.commit` `4f0453729` with `source.changes` empty.
- Setup: my own clone, my own dev server 127.0.0.1:8121 (started 13:32 local after the last source change), headless Chromium driven by Playwright, real pointer clicks on the 3D canvas (aim points projected from the canvas's published camera, the viewer's own raycast deciding the hit), nothing installed.
- Harness: `browser/r05-pick-kinds.mjs` `d33af0dd837cc346` and `browser/r05-pick-evidence.mjs` `d4117cc22cbeb310`, copied unchanged from `proof/growth/2026-10-30-r09-design-reprove-R-05/browser` (`cmp` identical; the same hashes as the earlier R-05 packages). Both import `walk-lib.mjs` from `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser`, unchanged.
- Commands (both exit 0, `run-order.log`): `node proof/growth/2026-11-07-plancam-reprove-R-05/browser/r05-pick-kinds.mjs http://127.0.0.1:8121/` (13:39:52 to 13:42:33) and `node .../r05-pick-evidence.mjs http://127.0.0.1:8121/` (13:42:33 to 13:43:15).
  The evidence JSON was rewritten with every non-ASCII character as a \u escape (lossless: `JSON.parse` of the result equals the original) to keep the proof text ASCII.

## What I read

Opened as images: `runs-kinds/desktop-1280x800/03-wall-south-main-solid-3.png` (a wall picked: "Page 13 Ground plan: full dwelling" with the sheet in the evidence panel), `runs-kinds/desktop-1280x800/11-room-room-bed.png` (a room picked from the Rear view: Page 13 with a box round the bedroom),
`runs-kinds/tablet-834x1112/02-roof-roof-main-south.png` (a roof picked: Page 15 "Roof plan: west" with the box round the roof area, reference "Page 15 - inferred" and the line about the source-bound roof mass extent), `runs-kinds/tablet-834x1112/04-door-garage-lift.png` (the garage door: Page 13 ground plan with the mark at the garage, reference "Page 13 - traced"),
`runs/tablet-834x1112/09-assumptions-open.png` (Source and assumptions open: PDF SHA-256 `7bc2b13848091c42...` and the model's assumptions as sentences). Not opened (relied on the assertions against the model file and on the byte equality with the last pinned run): the other 29 captures.

## Limits

As in the register row: the highlight is a box on the bundled page image, not a mark or zoom on the original PDF; Ruffles is the bundled sample in `public/models/ruffles`; headless Chromium on a development server; mouse-driven pointer events, no real finger; no qualified review. No production, native, hardware or customer-data claim.
Jev review is pending; this is not an approval. No expected-red run was made here: the row's earlier red (a panel showing another part's reference fails at both sizes) stands and the harness is unchanged.

Pin: Code commit `3e01764ae394fc724acb4e91879ae85a30fd92fe`. Code: `src/studio/SourceBuildingViewer.tsx`; `src/studio/sourceBuilding.ts`; `public/models/ruffles/source-building.json`. Re-proof: proof/growth/2026-11-07-plancam-reprove-R-05/README.md.
