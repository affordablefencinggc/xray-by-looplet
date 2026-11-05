# Visualise: a wait that shows it is alive, and the 3D model back on the first screen

No register row is ticked by this work. It answers an owner report of 2026-11-05, a defect like the 27 Oct first-screen work in `proof/growth/2026-10-27-visualise-first-screen/`. Synthetic fixtures and public sheets only in this folder. The owner's real 36-sheet architectural set (a customer drawing) was run locally only: the counts below are all that is kept, and no capture, model or number derived from it is stored here.

## The report (owner, 2026-11-05, on the real 36-sheet set)

1. The wait while the plan is traced looks frozen: "there is no identifier showing loading or progress bar, so you do not know if it is frozen".
2. The 3D model has fallen off the first screen: "just the UI needs work, we have gone backwards".
3. "Errors".
4. "The roof is missing all its trusses".

## What I found (measured on my own dev server, headless, the real set and the Wardoo baseline; nothing committed from them)

- **The wait, before.** The panel said "Tracing your drawing", one detail sentence and a status line, all still. The only thing that moved was a 30 px logo parked at the panel's top-right corner (`liveWireframe.css`: `.live-wireframe-loading-mark { position: absolute; top: 16px; right: 16px; }`), turning 0 to 360 degrees and back over 1.8 s, and not moving at all on a system set to reduce motion. No clock, no bar, no note. In a 1280 px window it sat at x 1207 to 1249; on the owner's very wide window it is a long way from the words.
- **How long a wait is.** On the real set: sheet 8 alone 21.3 s and 24.1 s (two runs), the whole set (automatic, 10 of 36 sheets checked) 30.7 s. The Wardoo drawing: 7.3 s. The server allows 120 s for one trace (`src/lib/planTrace.server.ts`), the tracer itself stops checking more sheets after 70 s.
- **Not frozen.** Every run finished.
- **Errors: not reproduced.** Console: no page errors, no failed requests, four Chrome WebGL performance warnings ("GPU stall due to ReadPixels"), the same four on the Wardoo drawing. I have not seen what the owner saw.
- **The first screen, before.** The parts chips added by R-04 on 28 Oct (28 buttons on a traced model: 14 object kinds and the same 14 as layers) and the section-box row (R-03, 28 Oct) sat above the canvas; on the real set at 1280x800 the first screen was the toolbar and the chips, with the model entirely below the fold. On 27 Oct the same screen showed the model.
- **The model itself is no worse than the baseline.** Real set, sheet 8: 107 wall runs, 16 openings (0 doors, 0 windows, 16 not classified), hip roof 5:12 estimated (no readable pitch), scale 1:150 verified, 2,055 framing parts. Wardoo: sheet 6 of 14, 27 wall runs, 14 openings (5 doors, 8 windows, 1 not classified), hip roof 15 degrees from the drawing, 1:50 verified, 615 framing parts. Same engine style in both. These numbers differ from the 25 Oct figures in the notes (25 wall runs, 13 openings, 568 parts); later engine waves moved them and I did not reconcile that.
- **Trusses.** Not a regression and not a UI matter: `engine/python/xray/wall_framing_protocol.py` has no roof code (a search for roof, truss and rafter finds nothing), the roof is one estimated surface, the register has no row that names trusses, and `wardoo_building.py` says outright that no structural trusses are invented. Left alone.

## What changed (four commits on `feature/viewer-waiting-first-screen`, branched from integration 2cc801b85, wave 69)

| Commit | What | Files | Expires |
|---|---|---|---|
| `98224d738` | A wait shows a spinner, a bar that moves, "Working for N s", a still-working note from 8 s and a near-the-limit note from 90 s (the server allows 120 s). Mounted in the trace panel in place of the corner logo. The parts chips sit in a closed "Show or hide parts" row; what is hidden stays said in a line under it. The viewer's title line may shrink so the view buttons stay on one row. | new `WaitingStatus.tsx`, `waitingNotes.ts`, `waitingNotes.test.ts`, `waitingStatus.css`; `LiveWireframeViewer.tsx`, `ModelVisibilityControls.tsx`, `liveWireframe.css` | R-05 cites `LiveWireframeViewer.tsx` (the register-wide check did not flag it) |
| `249440386` | The two closed rows (parts, section box) come after the canvas and before the footer: a reorder of two lines. **Separate on purpose.** | `SourceModelViewer.tsx` | **R-01, R-07, R-08 expired** (`node scripts/proof-expiry.mjs --register`: 24 verified rows, 21 current, 3 expired) |
| `49b3d1e1c` | Four pixels less padding on each side of the viewer header and the project heading, none above the colour key: about 24 px back. | `liveWireframe.css` | none (no row cites it) |
| `b5f2da440` | The still bar a system set to reduce motion gets is striped, so it does not read as a full bar (done). | `waitingStatus.css` | none |

The first commit can be taken without the second (the model is then at 61 / 61 / 56 / 47 percent of the canvas at desktop, short of 60 on two plans); the second is what costs three rows their proof.

## First screen: share of the 3D canvas showing, nothing scrolled (the unchanged 27 Oct harness)

Four plans: a synthetic printed-scale plan, a synthetic house with marks and an opening schedule, the public shed plan, the public Ruffles drawing set. Target from 27 Oct: at least 60 percent on every plan at both sizes.

| State | Desktop 1280x800 | Tablet 834x1112 | File |
|---|---|---|---|
| Before (integration tip 2cc801b85) | 56 / 56 / 35 / 0 | 78 / 74 / 44 / 35 | `browser/measure-before-integration-tip.json` |
| Commit 1 (chips closed, rows still above the model) | 61 / 61 / 56 / 47 | 86 / 86 / 81 / 75 | `browser/measure-collapsed-rows-above.json`, `browser/measure-after-header-fix.json` |
| Commit 2 (rows under the model) | 77 / 77 / 71 / **57** (the run stopped at Ruffles; target missed) | not reached | `browser/first-screen-notes-after-reorder-fails-ruffles.json` |
| Final (commits 3 and 4) | **79 / 79 / 74 / 64** | **99 / 99 / 96 / 89** | `browser/first-screen-notes.json` (PASS, 32 checks, 16 captures) |

Ruffles missed 60 after commit 2 because wall framing is on by default since 28 Oct (a colour-key row) and Ruffles also offers a prepared reconstruction (one more row); on 27 Oct it was the plan-trace view with a one-row header. Commit 3 gave the 24 px back.

## Evidence

- `src/studio/waitingNotes.test.ts` (new suite, 8 tests; register it in `scripts/src-test-files.json`): the clock text and the notes, the near-limit note and its 120 s tied to the server's own value by reading the server file, the component's counting clock with `aria-live="off"`, the progress bar's name and role, the moving bar and the striped still bar under reduced motion, the closed parts list with every chip inside it and the hidden line outside it, the order canvas then rows then footer, and the header rules.
- `browser/waiting-status.mjs` (new): the trace answer is held back 10.5 s on a synthetic plan by a network delay put in by the run (the engine is not slowed); desktop and tablet, motion on and reduced, real clicks, nothing scrolled. Green `browser/waiting-status.json`: 4 walks, 40 checks, 8 captures, run at `b5f2da440`. It checks: the wait is inside the first screen and within 10 percent of the middle of its panel, the old corner logo is gone and the new spinner is there, the clock counts (1 s, then 3 s, then 8 s), the bar has a name and the progress bar role, the bar moves (slider at different places) or, reduced, is still and full width, no note in the first seconds, a note after 8 s, and the wait is gone when the trace ends.
- Expected red, five breaks, each put in once and restored byte for byte (`node_modules/.cache/viewer-red.mjs`, outside the repository), each caught at the check named: a frozen clock (`the-clock-counts`), no note (`a-note-appears-once-it-runs-long`), a still bar (`the-bar-moves`), the wait back in the corner (`the-wait-sits-in-the-middle-of-its-panel`, 393 px off a 1240 px panel), reduced motion still animating (`the-bar-is-still-...`). Files `browser/waiting-status-red-*.json`, captures in `runs-red-*`.
- `browser/first-screen-notes.mjs`: a byte-identical copy of the 27 Oct harness (SHA-256 `93b18fdc6734772e21155533a76e9110cfbfaaf3a0894400497682029ee2c19f`), run at `49b3d1e1c`. Expected red: a second parts row put above the canvas, caught at Ruffles (52 percent against 64 green): `browser/first-screen-notes-red-parts-row-above-canvas.json`, `runs-red-parts-row-above-canvas/`.
- Gates on this tree (with the new suite registered temporarily; the manifest is not part of the commits): `node scripts/run-src-tests.mjs` 15 batches, 5,980 tests, 5,979 passed, 0 failed, 1 skipped; `npx tsc --noEmit` clean (no output, exit 0); `npm run build` exit 0.

## What I ran

The commands above, on my own dev servers (ports 8127 and 8139, from `C:\repos\xray-engine-w-editor`), headless Chromium with the pointer-lock guard, real pointer events, at 1280x800 and 834x1112; the real set and the Wardoo drawing at 1280x800 only, from a scratch folder outside the repository.

## What I read

Captures I opened and read: `runs/desktop-1280x800/ruffles-01-first-screen.png`, `runs/tablet-834x1112/ruffles-01-first-screen.png`, `runs/tablet-834x1112/wait-02-motion-still-working.png`, `runs/desktop-1280x800/wait-02-reduced-motion-still-working.png` (the striped bar), the 27 Oct Ruffles and shed captures and the red Ruffles capture for comparison. Not opened: the rest of the 24 captures in `runs/` (the other plans' first screens, the "notes below the model" shots, the first-seconds waits) and the red captures other than Ruffles; their numbers are in the result files.

## What I relied on

The 27 Oct first-screen harness and its 60 percent target as the owner-accepted standard; `walk-lib.mjs` from `2026-10-25-r01-orbit-pan-zoom-fit`; `scripts/proof-expiry.mjs` for the expiry list; the server's 120 s limit in `planTrace.server.ts`.

## Limits

- The real set was run at desktop only. My tablet run on it failed in my own driver (the sheet list is collapsed at 834 px, so the click on sheet 8 timed out); I did not redo it. The synthetic and public plans were walked at both sizes.
- The waiting harness holds the answer back on a synthetic plan. The real 21 to 31 s waits were watched once on the new code at desktop, from a scratch folder; those captures are not stored here.
- Only the Visualise trace wait uses the new component. Other waits keep their static messages: "Preparing source page" in Drawings, the "Applying saved framing rules" line, the floor lab, exports and imports.
- The parts list is closed by default, so R-04's own journey, or any harness that clicks a parts chip, has to open the "Show or hide parts" row first. I did not re-run R-04's journey or the three expired rows.
- Four plans measured. Ruffles has the least margin (64 against 60); a plan with more rows above the model would fall short.
- The roof trusses, the 0 doors and 0 windows classified on the real set, and the errors the owner saw are untouched or not reproduced.
- The near-limit note quotes the server's 120 s; the tracer's own 70 s budget for checking more sheets is not mentioned on screen.
- A first version of the new files had a file-name clash on Windows (`WaitingStatus.tsx` and `waitingStatus.ts` differ only in case). The type check found it, and the page showed "Something went wrong" on two of my dev servers for a few minutes before I renamed the helper to `waitingNotes.ts`. The committed tree never had it.

## Self-walk

- The error path: the trace answered 500 after 3 s with a plain error body (a network answer put in by the run, not committed). At 1280x800 and 834x1112 the wait was gone (0 wait elements, 0 spinners, no "Tracing your drawing" heading), the status was `error`, and the alert read "Self-walk: the tracer is not available. The original drawing and quantity takeoff are unchanged."
- Reduced motion: the clock counts, the bar is a still stripe, the note appears.
- Wardoo still builds (numbers above).
- Not walked: a reload during a wait, changing Source page during a wait (the clock restarts with the new request by construction), a scanned PDF, an old project.

## Proposed wording (for the chief; the register is not edited here)

- R-04: "The parts list is a closed Show or hide parts row under the 3D model; opening it shows the kind, layer and phase chips; what is hidden is said in a line under the closed row."
- R-01, R-07, R-08: expired by the reorder of two lines in `SourceModelViewer.tsx`; re-prove with their harnesses unchanged (the model viewer behaves as before; the rows moved below the canvas).

Pin: Code commit `b5f2da4405b763f720f162f85cd6dcbfde9510ee`. Code: `src/studio/WaitingStatus.tsx`; `src/studio/waitingNotes.ts`; `src/studio/waitingStatus.css`; `src/studio/LiveWireframeViewer.tsx`; `src/studio/ModelVisibilityControls.tsx`; `src/studio/liveWireframe.css`; `src/studio/SourceModelViewer.tsx`. Re-proof: proof/growth/2026-11-05-viewer-waiting-first-screen/README.md.
