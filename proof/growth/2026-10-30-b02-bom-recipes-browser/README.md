# B-02: the bill of materials state and the fencing recipes, in the browser (w-field, 2026-10-30)

B-02's open item after `proof/growth/2026-10-29-b02-module-save-status`: "the BOM state and recipes are proved by unit tests, not a
browser run". This package runs both in the browser at desktop 1280x800 and tablet 834x1112, with the browser's storage filled for real.

Branch `feature/lifecycle-b02-bom-recipes-browser`, from integration `f39f5da1` (wave 21). No code change: every run below is on
`f39f5da1` with nothing in `src/` modified (the green JSON's `source.changes` is empty), apart from the deliberate red described below.

## How a person reaches a bill of materials state write in the web app

The web host has no Generate button (the panel says "Desktop quantity engine required"), so the first question was whether a person can
make the app write the bill of materials state at all. Probes (not kept) found:

- "Create project" does write a new project's bill of materials state, but it cannot be made to fail on its own: the project switch first
  needs room for the recovery journal's temporary copy of the record (about 1,100 characters), which is more than the bill of
  materials state needs afterwards (about 230). With less room the switch is refused before the bill of materials write is reached.
- The build panel's "Retry build" and "Check again" buttons run the same build request as Generate. In the web host the request is
  compiled, the pending build is recorded in the bill of materials state (a write), the desktop engine is found missing, and the failure
  "BOM generation requires the X-Ray desktop quantity engine." is recorded (a second write). Both are real `saveBomState` writes.
- A person reaches those buttons by pressing "Accept assumption" before entering a reviewer: the panel shows "Build interrupted ... Enter
  the reviewer responsible for accepting this project assumption." with "Retry build"; pressed, it lists the open issues with "Check
  again". Once the run is specified and approved and every assumption is accepted, "Check again" compiles and writes.

That is the route the run uses. It is a real person's path in the web host, though not an obvious one (see observations).

## Evidence

`browser/b02-bom-recipes-save-status.mjs <base url> [--expect-red] [--viewport=desktop|tablet]`, headless Chromium 151, fresh context
per size, real clicks and typing. Fixture: the synthetic SVG drawing of `proof/growth/2026-10-27-storage-proof/browser/lib.mjs`.

Set-up, storage free: open the drawing, trace one run (the storage-proof `traceRun`), set it to fencing, Colorbond, Good Neighbour, 1.8 m,
2.4 m bays, soil, level, clear access, no sleepers; Checks > Reviewer "Synthetic Reviewer" > Approve; Estimate. "Accept assumption"
without a reviewer, then "Retry build" (Check again appears); then the reviewer is typed and 3 of the 4 assumptions are accepted. The
header says "Saved on this device".

Filling: localStorage filler keys are written until the browser refuses even one more character (about 5.21 million characters in 13
to 15 keys each time). In every failing step below the project record (`xray:fencing-job:v2`) is byte-identical before and after.

At both sizes:

- **R, the fencing recipes.** Full: "Accept assumption" on the last assumption. The recipe notice says "Recipe decisions need attention:
  The recipe decision was not saved. This browser's storage is full ...". The stored recipes are byte-identical (15,127 characters,
  revision 4). The header chip is in the error state and says "Not saved: needs attention (the fencing recipes)"; on a real pointer hover
  its text is "The project record is saved, but the fencing recipes was not: The fencing recipes were not saved. This browser's storage is
  full, so nothing was saved. ...". Filler removed, the same decision accepted again: stored (revision 5, all 4 accepted by the
  reviewer), header "Saved on this device".
- **B, the bill of materials state.** Full: "Check again". The panel says "Build interrupted: BOM generation requires the X-Ray desktop
  quantity engine." The state in memory moved to revision 2; the stored state is byte-identical (the empty one, revision 0, 169
  characters); the store's own error says "The bill of materials state was not saved. This browser's storage is full ...". The header
  says "Not saved: needs attention (the bill of materials)"; hover: "The project record is saved, but the bill of materials was not: The
  bill of materials was not saved. This browser's storage is full ...".
- **Both, and one landing does not clear the other.** Still full: "Reopen" on one decision. Reopen makes the stored record shorter, and
  the browser accepts a write that needs no more room even when full, so it lands (revision 6). The header still says "Not saved: needs
  attention (the bill of materials)". The storage is filled again and the decision accepted again: refused. The header says "Not saved:
  needs attention (the bill of materials, the fencing recipes)" and the hover text gives both sentences. Stored recipes stay at revision
  6, the stored bill of materials state at revision 0, the project record unchanged.
- **Room again.** Filler removed. The decision is accepted: stored (revision 7), and the header still says "Not saved: needs attention
  (the bill of materials)". Then "Retry build": the bill of materials state is stored (revision 4, 382 characters, recording the attempt
  and "BOM generation requires the X-Ray desktop quantity engine."), and the header says "Saved on this device".

Results:

- Green: `browser/b02-bom-recipes-save-status.json`, PASS, 2 sizes, 14 captures, 14 of 14 header checks, 0 browser errors.
- Red, with the header made to ignore module failures (`src/studio/Studio.tsx`: the chip given `moduleFailures: []` instead of the
  module failures; the JSON's `source.changes` names it; restored from integration afterwards and checked identical):
  `browser/b02-bom-recipes-save-status-red-desktop.json` and `-red-tablet.json`, each FAIL with 5 of 7 header checks wrong: R, B, the
  reopen step, both, and the recipes-back step all say "Saved on this device" (the two "Saved" checks pass, as they should).

Captures read (14 green, 4 red):

- 00: set-up done, one assumption left, Check again offered, header "Saved on this device".
- 01: the recipe notice with the header "Not saved: needs attention (the fencing recipes)" in red.
- 02: the decision stored, header "Saved on this device".
- 03: "BOM could not be generated / BOM generation requires the X-Ray desktop quantity engine" with the header "Not saved: needs attention
  (the bill of materials)".
- 04: both notices ("Recipe decisions need attention", "Quantity state needs attention") with the header naming both.
- 05: storage free, the decision stored, the header still naming the bill of materials.
- 06: Retry build stored, header "Saved on this device".
- Red (desktop 01 and 04, tablet 03 and 04): the same notices under a header that says "Saved on this device", which is the defect.

The hover text is read from the chip's title after a real pointer hover; headless captures do not draw the browser's native tooltip,
so the captures show the label and the JSON holds the hover text.

Look at phone and tablet widths (global multi-view rule): the app's one-window lock stops the device frame from showing a second copy of
the page, so the same journey was run once at 390x844 and 820x1180 as a look outside the repository evidence (captures in the session
scratchpad). Both passed every check; at 390 wide the two-module label wraps onto two lines and stays readable.

## Ticked rows expired

None. No file in `src/` changed. `node scripts/proof-expiry.mjs --register` (`gates/proof-expiry-register.log`): 18 of 18 verified rows
current, 50 of 50 ticked rows outside the pricing package current.

## Gates on `f39f5da1` (`gates/`)

- Planning suites: 34 pass, 0 fail.
- `node scripts/run-src-tests.mjs`: 14 batches, 5505 tests, 5504 pass, 0 fail, 1 skipped, exit 0.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.

## Observations for the chief (not changed here)

1. A missing reviewer name is shown as a failed build: "Accept assumption" with the reviewer box empty turns the panel to "Build
   interrupted / BOM could not be generated / Enter the reviewer ..." with a "Retry build" button (`Studio.tsx` puts the message in the
   build status). It is also the only way into Check again in the web host.
2. "Resolve before generating" keeps listing assumptions after they are all accepted, until Check again is pressed (capture 02).
3. The hover text says "the fencing recipes was not" (`projectIdentity.ts` uses "was not" for every module label).
4. At 834 wide (and 390), the two-module label pushes MCP, Commands and Settings onto a second header row (capture 04, tablet).

## Proposed register wording (for the chief)

In B-02, replace "Still open: the BOM state and recipes are proved by unit tests, not a browser run;" with: "In the browser
(2026-10-30, `proof/growth/2026-10-30-b02-bom-recipes-browser/README.md`, no code change, on `f39f5da1`), with storage filled for real at
desktop 1280x800 and tablet 834x1112, a fencing recipe decision and a bill of materials state write that fail each leave the header at
'Not saved: needs attention (...)' naming the module, with the module's sentence on hover, and both are named together when both fail; a
recipe write that lands does not clear the bill of materials; once storage is freed the next save of each lands and the header says
'Saved on this device'. A red with the header ignoring module failures fails at both sizes." B-02 stays partial for its other items:
the status is per window, and no production or native build was exercised.

## Limits

- The bill of materials write proved here is the web host's record of a build attempt (pending, then "requires the desktop engine"); a
  generated BOM needs the desktop engine and was not exercised. No production, native or hardware claim.
- A module failure is kept in memory for this window; after a reload the header starts clean.
- Storage was filled with localStorage filler: real browser refusal, not a full disk.
- Headless Chromium on a development server. Synthetic fixture only. Jev review pending.
