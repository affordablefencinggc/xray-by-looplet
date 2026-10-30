# T-04 re-proof on the wave 32 tree (2026-10-30, chief)

Row: **T-04 Areas, holes and net deductions**. Result: **PASS** at desktop 1280x800 and tablet 834x1112 with the unchanged harness, on the third attempt, run on a quiet machine.

Why the row was re-run: wave 32 changed `src/studio/SourceAreaEditor.tsx` (the area editor's error paragraph now goes through `safeErrorText`; nothing else in the file changed).

- Code commit `f18496c0` (HEAD of C:/repos/xray-engine-b0, branch `merge/wave-1030s`); the chief's dev server on 127.0.0.1:8140; headless Chrome, real pointer events.
- Harness: `browser/t04-area-deductions.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-t02-t06-reprove-T-04/browser`.
- Command: `node proof/growth/2026-10-30-wave32-reprove-T-04/browser/t04-area-deductions.mjs http://127.0.0.1:8140/`; exit 0; log `retry-quiet/run.log`; evidence `browser/t04-area-deductions.json`.

What happened first: two earlier attempts failed at the first opening at desktop while other runs shared the machine (`FAILED-ATTEMPTS.md`, `failed-attempt-1/`, `failed-attempt-2-run.log`). The re-proof worker traced that to a race between pointer move and press under load: the harness presses straight after the move, and the snap reuses its previous candidate, so two taps landed on the first corner again; a 150 ms pause between move and press fixes it (`diagnosis/`). The same unchanged harness passes on a quiet machine, so this is a harness sensitivity to CPU load, not a change in the app; a person's mouse always sends moves before the press.

Result figures (hand-checked): gross 75 m2, opening A 1 m2, opening B 1.5 m2, net 72.5 m2 (75 - 1 - 1.5), perimeter 35 m; the item total reads 72.50 m2 at both sizes.

Captures opened and read: tablet `runs/tablet-834x1112/05-item-total.png` (Floor item 72.50 m2, trade and package rows add up, one counted measurement) and desktop `runs/desktop-1280x800/03-both-openings.png` (the room with both openings cut out, status 72.50 m2, perimeter 35.00 m).

Code commit `f18496c0`. Code: `src/studio/sourceAreaChanges.ts`; `src/studio/sourceAreaMeasurement.ts`; `src/studio/store.ts`; `src/studio/SourceAreaEditor.tsx`; `src/studio/sourceAreaChanges.test.ts`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-T-04/README.md`.
