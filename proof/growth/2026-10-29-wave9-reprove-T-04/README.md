# T-04 re-proof on wave 9 (2026-10-29, w-plan)

Row: **T-04 Areas, holes and net deductions**

Why: the wave 9 tree changes files this row lists since its last pin `b8bb1d4e`: src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/t04-area-deductions.mjs`, copied from proof/growth/2026-10-29-reprove-T-04/browser. The harness is the latest copy with one change: the summary CSV quantity column is read by its current name, "Quantity (m or m2 or ea per Unit)". U-11 delivery 1 (e00609835) gave the CSV quantity headers their unit after this harness last ran (at b8bb1d4e), so the unchanged harness read an empty `Quantity` and failed, although the row in the CSV carried 72.5. The value and every other assertion are unchanged. The first attempt is kept in `attempts/attempt-1-unchanged-harness/`. The adjusted harness is committed in 2cdbacf1 and is the one that ran.
- Command: `node proof/growth/2026-10-29-wave9-reprove-T-04/browser/t04-area-deductions.mjs http://127.0.0.1:8139/`; exit 0; log `browser/t04-area-deductions.log`; evidence `browser/t04-area-deductions.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Hand check from the fixture (0.025 m per pt): outline 400 x 300 pt = 10 x 7.5 m = 75 m2; opening A 40 x 40 pt = 1 m2; opening B 60 x 40 pt = 1.5 m2; net 75 - 1 - 1.5 = 72.5 m2; perimeter 2 x (10 + 7.5) = 35 m. Both sizes: a self-crossing outline is refused; the room traces at 75; after A 74; after B 72.5 (2 holes, each deducted once); an overlapping, a crossing and an outside opening are each refused with a reason; the item total reads 72.50 and the summary CSV 72.5; removing A restores 73.5; after a reload the net is 72.5 with 2 holes; 0 browser errors.

Against the previous evidence (2026-10-29-reprove-T-04): no difference. Previous evidence: `proof/growth/2026-10-29-reprove-T-04`.

## Captures

12 captures in `runs/`; opened: desktop 03-both-openings (room with two openings, 72.50 m2, perimeter 35.00 m) and tablet 05-item-total (the area measurement 72.50 m2 assigned to Floor; as in the previous package, this framing leaves the item row itself under the sticky tool bar, and its 72.50 total is in the evidence file).

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/sourceAreaChanges.ts`; `src/studio/sourceAreaMeasurement.ts`; `src/studio/store.ts`; `src/studio/SourceAreaEditor.tsx`; `src/studio/sourceAreaChanges.test.ts`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-T-04/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
