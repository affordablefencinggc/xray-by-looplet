# Q-02 Smoke tests per delivered change: analysis first, then proof (wk-r14, 2026-11-06)

Acceptance sentence, read on its own: "Actual screen renders with no uncaught runtime failures."
Row title: "Smoke tests per delivered change".
Branch feature/proof-r14-q02-1106 at c763ebd29 (integration b16dee271 plus the R-14 code commit 9cb3cd86c and its proof commit). Port 8121 only: the expected-red runs used a dev server this worker started and stopped (identity-checked: PIDs, creation times and command lines);
the full gate used the wrapper's own server on the same port.
This is a PROOF-ONLY package: no script, source or workflow file was changed for Q-02 (the only source change on the branch is R-14's SiteImport.tsx).

## 1. Analysis (written before the full gate was re-run)

### What the shipped gate is (read from scripts/, not from the register)

- `scripts/smoke-all-screens.mjs` (the crawler), `scripts/smoke-screens-lib.mjs` (pure helpers), `scripts/smoke-screens-run.mjs` (wrapper: starts its own dev
  server on the given port, runs the crawler in every state with the dialogs, stops only the server it started), `npm run smoke:screens`.
- Reach: the main workflow tabs, the workspace tools under each, every sub-tab set that appears (depth 4), in five states (empty, drawing, design, priced,
  traced), plus six header and bottom dialogs with their own tabs (Project, MCP, Commands, Settings, Live assistant, Diagnostics), at 1280x800 and 834x1112.
  It presses only labelled navigation: a tab or tool whose label says delete, remove, reset, clear, erase, discard, sign out/in, restore, export, download, archive,
  undo or redo is never pressed.
- Failure classes it reports on each screen: uncaught page error, console error that is not one of three benign lines, a response of 500 or above, a screen with
  under 120 characters of text or an application-error message, horizontal overflow over 2 px, a screen that cannot be opened (a failed click), a dialog that cannot be
  closed, a state that cannot be set up. A run that visits no screen fails.
- Last full run in the repository: 2026-10-28 at 97fab00e, 610 screens, 0 problems (proof/growth/2026-10-27-quality-smoke/browser/smoke-green.json). That list has
  no "BCF issues" tab of the architectural workspace, which exists on the tip (ArchitectWorkspace.tsx lists six tabs): the committed run is older than the tab.

### What the sentence needs, and what I found missing

1. "Actual screen renders with no uncaught runtime failures": needs a CURRENT full run on the tip, and proof that each failure class the sentence names is detected
   (the earlier red runs broke only a card and the Commands dialog, both render errors; the helpers were "not broken one by one").
2. "Per delivered change": needs something that runs the gate for every change. The register says it is a step of the web audit job in ci.yml. Read-only look at the
   private GitHub copy (gh api, GET only): all 129 workflow runs ever made for that repository ended `startup_failure` in 0 seconds with no jobs, 0 succeeded, and
   the repository lists no workflow (see github/actions-readout.txt). ci.yml itself parses as YAML here and its push filter is `main` and `recovery/**`. So the step has
   NEVER run on GitHub, whatever the reason (I cannot see GitHub's message from the API; the run page says "likely failed because of a workflow file issue").
3. "Every actual screen": the gate cannot see a dialog opened by a plain button (it presses only tab and tool navigation and its six named openers). From the source
   (`audit/dialogs.txt`; the opener column is read from the source, not clicked): 15 WorkspaceDialog uses plus AlterationIssueModal and the assistant permission card. The gate
   opens 3 of the 15 (Project, External model connections behind the MCP button, Commands) and also the Settings drawer, the Live assistant bar and the Diagnostics bar, which
   are not WorkspaceDialogs. Not opened: AI tools (Render page), Start a new project, Keyboard shortcuts, Capabilities & live checklist, the Project library and Project backups
   dialogs, the two Walk-through starting point dialogs, Review design change, Inspection photo viewer, source preview, the component location maps, the alteration issue modal
   and the permission card. Some need data the five states do not create.

### Decision

The acceptance sentence is met for the walked reach once a current full run is green and each failure class is shown detected; it is NOT met for "per delivered change"
(no pipeline that runs) nor for the dialogs listed above. This is proof work plus one owner question about the pipeline; it needs no engine, install or account service.
I will not build a pipeline or decide whether a local gate of 17 to 25 minutes is acceptable as the per-change mechanism: that is an owner question (below).

### Plan

1. Full current run of the wrapper (`node scripts/smoke-screens-run.mjs --port 8121 --out ... --sheets`): every state, dialogs, both sizes; read the contact sheets.
2. Expected-red per failure class on the tip: uncaught page error, console error, HTTP 500, render error, horizontal overflow, each at both sizes, predicted first.
3. Break each helper of smoke-screens-lib.mjs on a copy (done first, `tests/lib-breaks.log`: 14 of 14 red, each exactly the predicted test).
4. Coverage inventory against the source (above) and a statement of what the green run does not cover.

## 2. Proof

### 2.1 The standing gate, run in full on the current tree

Command (the CI command with this worker's port): `node scripts/smoke-screens-run.mjs --port 8121 --out <temp>/xray-q02-gate-out --sheets`, at the branch tip c763ebd29 with a clean tree and no script or source change made for Q-02. The wrapper started its own dev server (pid 52704)
and stopped it; port 8121 had no listener afterwards (checked). Before the run this worker stopped the dev server it had used for R-14 after an identity check (PIDs 66932, 66656 and 71140; creation times 18:34:46, 18:34:46 and 18:34:45 matched what was recorded at launch; command lines carried `--port 8121`; the launcher's own
command line is relative, so the clone path was matched on the vite process and the parent chain instead).

- Result: **exit 0, 634 screens visited, 0 problems** (`gate/smoke-screens.json`, `tests/gate-run.log`). Per size and state (empty, drawing, design, priced, traced): 61, 67, 61, 61 and 67 screens, 317 per size; the screen with least text has 555 characters.
- Against the last committed full run (2026-10-28, 610 screens): 24 more, none fewer: the architectural workspace "BCF issues" tab in every state (the committed run predates the tab) and Diagnostics > Report a problem. `skippedGroups` has the same 6 entries as before (the architectural tab set seen on the Design tab before it is opened, walked on the path that shows it).
- **Duration: 16 minutes 53 seconds wall** (start 2026-11-07 07:19:38 local, end 07:36:31, from the shell's epoch seconds, `tests/gate-run-header.txt`), including the server start and the 84 contact sheets. The register and the 2026-10-28 note said about 25 minutes.
- **Machine load** (`tests/gate-load-samples.txt`, one sample a minute, 17 samples): 32 logical processors, 128 GB memory; CPU load averaged 43.9 percent (peak 96), free memory about 48 GB, and on average 75 node.exe and 75 chrome processes were running on the machine, most of them other workers' (this is a busy shared machine, so the figure is not a quiet-machine floor or ceiling).
- Contact sheets read (opened as images, 8 screens each): `runs/sheets/834x1112-design-sheet-03.png` (Drawing studio, Door & window schedule, Materials & cost, Drawing sheets, BCF issues, AI layout, Source annotations, Visualise, all with content), `runs/sheets/834x1112-design-sheet-08.png` (Checks > Evidence & exports with the Diagnostics tabs Logs 33, Console 5, Errors 0, Status and the new Report a problem),
  `runs/sheets/1280x800-traced-sheet-05.png` (the traced plan model, Source-linked components, Visualise > Renders, Estimate, Library, Import price sheet, Priced worksheet) and `runs/sheets/1280x800-priced-sheet-05.png` (the priced worksheet with 2 lines and a library of 1, Costs & pricing, Checks, Review issues). Not read: the other 80 sheets and the 634 individual captures (relied on the gate's own checks).
  The Console tab lists three.js "PCFSoftShadowMap has been deprecated" warnings (warnings, not errors; not a gate failure).
- Dates: the proof folder carries 2026-11-06, the day the work began; this run is 2026-11-07 local time.

### 2.2 Each failure class is detected: expected-red runs on the current app (both sizes)

One one-line injection per failure class the sentence names, the gate (`node scripts/smoke-all-screens.mjs --url ... --states empty --viewports <size>`, plus `--dialogs` for the 500) run against it at both sizes, the problems it reported compared with what I
predicted BEFORE the run (the break table in `tests/class-red-runs.mjs`), the file restored byte for byte. The earlier red runs (2026-10-28) broke a card and the Commands dialog, both render errors; these cover the other classes.

| Failure class (injection) | File | Predicted before the run | What the gate reported (1280x800, then 834x1112) | Exact | Restored byte for byte |
|---|---|---|---|---|---|
| uncaught-page-error: a timer on the Renders screen throws after it has mounted | `src/studio/RenderStudio.tsx` | Visualise > Renders: /uncaught page error: q02 injected uncaught error/; no other screen | exit 1, 41 screens, problems on Visualise > Renders; exit 1, 41 screens, problems on Visualise > Renders. First problem per screen at 1280x800: Visualise > Renders: uncaught page error: q02 injected uncaught error | yes | yes (blob a7be7e7b17, git status -- src empty: true) |
| console-error: the Renders screen writes a console error | `src/studio/RenderStudio.tsx` | Visualise > Renders: /console error: q02 injected console error/; no other screen | exit 1, 41 screens, problems on Visualise > Renders; exit 1, 41 screens, problems on Visualise > Renders. First problem per screen at 1280x800: Visualise > Renders: console error: q02 injected console error | yes | yes (blob a7be7e7b17, git status -- src empty: true) |
| http-500: the assistant status route answers 500 | `src/routes/api.minimax-ai.ts` | dialog > Live assistant: /response 500 \/api\/minimax-ai/; other screens may follow | exit 1, 61 screens, problems on dialog > Live assistant and dialog > Diagnostics; exit 1, 61 screens, problems on dialog > Live assistant and dialog > Diagnostics. First problem per screen at 1280x800: dialog > Live assistant: response 500 /api/minimax-ai; dialog > Diagnostics: response 500 /api/minimax-ai | yes | yes (blob 778f00b54a, git status -- src empty: true) |
| render-error: the Renders screen throws while rendering | `src/studio/RenderStudio.tsx` | Visualise > Renders: /q02 injected render failure/application error/something went wrong/i; other screens may follow | exit 1, 32 screens, problems on Visualise > Renders and Estimate and Checks; exit 1, 32 screens, problems on Visualise > Renders and Estimate and Checks. First problem per screen at 1280x800: Visualise > Renders: console error: %o %s %s Error: q02 injected render failure at RenderStudio (http; Estimate: could not be opened: locator.click: Timeout 15000ms exceeded.; Checks: could not be opened: locator.click: Timeout 15000ms exceeded. | yes | yes (blob a7be7e7b17, git status -- src empty: true) |
| horizontal-overflow: the Renders screen makes the page 3000 px wide | `src/studio/RenderStudio.tsx` | Visualise > Renders: /horizontal overflow of \d+px/; no other screen | exit 1, 41 screens, problems on Visualise > Renders; exit 1, 41 screens, problems on Visualise > Renders. First problem per screen at 1280x800: Visualise > Renders: horizontal overflow of 1720px | yes | yes (blob a7be7e7b17, git status -- src empty: true) |

All five classes were caught exactly as predicted at both sizes (`tests/class-red-runs.log`, `tests/class-red-<id>.json`, `tests/class-red-table.md`). Notes: (a) the 500 is also listed on `dialog > Diagnostics`, whose Console and Errors tabs show the same failure
(the prediction allowed other screens for this class); (b) the render error unmounts the app, so the screens after Renders (Estimate, Checks) are reported as "could not be opened", which is the gate's designed behaviour for an application that is gone;
(c) the injection for the 500 was in the assistant status route and was seen only because `--dialogs` opens the Live assistant: a 500 that happens at page load, before a state's set-up is finished, is cleared from the gate's pending list and is not seen
(the gate resets its list after set-up), which is a limit rather than a defect found.

### 2.3 The helpers, broken one at a time

`tests/lib-breaks.mjs` (log `tests/lib-breaks.log`) breaks each helper of `scripts/smoke-screens-lib.mjs` on a COPY of the library and its test in a temporary folder: 14 breaks (a delete word forgotten, every console line treated as harmless, a blank screen no longer flagged,
the error-boundary text no longer recognised, newGroups inverted, a run with no screens passing, slug case, an unknown state accepted, a dialog dropped from the list, the set-up failure sentence, per-state problem counts, the count-badge matcher, `--dialogs` dropped from the wrapper
arguments, the traced state dropped from the wrapper states). Unbroken copy: 12 of 12 pass. Every break turned exactly the one predicted unit test red; the real files' blob hashes are unchanged (lib b3385a849728, test 2b69880d74dd). One break I first tried (slug joined with a
different separator) survives because it is equivalent (the next replacement turns both separators into a hyphen); I replaced it with a break that is not. `tests/contract-and-lib-tests.log`: `desktop-build-contract.test.mjs` and `smoke-screens-lib.test.mjs`, 22 of 22 pass on the tip.

### 2.4 "Per delivered change": the CI step has never run on GitHub

The register says the gate "is a step of the web audit job in ci.yml" (with a contract test that fails if the step is removed). **That is not evidence of per-delivered-change gating, because the step has never run.** Read-only GETs (`gh api`, no write, no setting changed) on the private copy
`affordablefencinggc/xray-by-looplet-claude-work`, recorded in `github/actions-readout.txt`:

- 129 workflow runs in the repository's history; every one concluded `startup_failure` in 0 seconds, with no jobs; 0 succeeded; the repository lists 0 workflows (the one workflow object is a synthetic "BuildFailed", state deleted).
- Run number 1 was 2026-10-26 12:46 UTC, on the integration branch, two days before the smoke step was added to ci.yml (2026-10-28, af83f3ce6); ci.yml was last changed before that on 2026-10-12. So the smoke step did not cause it: nothing in the pipeline (typecheck, tests, build, the built-output smoke, the screen smoke)
  has ever run on this copy.
- ci.yml parses as YAML here and its push filter is `main` and `recovery/**`; the default branch of that copy is `claude/scene-render-3js-20261017` and it has ci.yml. The API does not say why; the run page says "this run likely failed because of a workflow file issue". I could not tell whether that is a file problem or an account or billing state, and I did not try to fix it.
- This is only the private copy. `origin` is a local mirror. If the real repository runs Actions I cannot see it.

So the per-change mechanism today is a person running `npm run smoke:screens` (about the cost recorded in 2.1), which the per-row steps and the chief's merge gates do not include.

## 3. What the gate covers and does not (read from the source and the run)

Covers: every main workflow tab, every workspace tool, every sub-tab set that appears to depth 4, in five states (empty, drawing, design, priced, traced) at 1280x800 and 834x1112, plus the Project, MCP, Commands, Settings (nine tabs), Live assistant and Diagnostics (four tabs) dialogs, with its failure classes
(2.2 shows five of them directly; 'could not be opened' appeared as the consequence of the render error; a state that cannot be set up is unit-tested only) on each screen, and it fails a run that visits nothing, cannot set a state up, cannot open a screen or cannot close a dialog. The current run also walks the architectural workspace "BCF issues" tab, which the committed run of 2026-10-28 predates.

Does not cover (so these are covered by their own row proofs or not at all):
- Dialogs opened by a plain button: 12 of the 15 WorkspaceDialog uses plus AlterationIssueModal and the permission card (`audit/dialogs.txt`).
- Wizards and forms that need data or a button that changes it: the quote form and export dialogs inside Estimate, a measured run (calibration and tracing by pointer), closed `<details>` sections, anything behind Delete, Remove, Reset, Clear, Restore, Export, Download, Archive, Undo or Redo.
  A tab whose label contains one of those words is never pressed and the run does not say so; I found no such tab in the screens it visited, but the gate would not report one.
- What a screen shows: it fails on no text, an error message, a runtime error, a 5xx, overflow or an unopenable screen, not on a screen that renders the wrong thing with enough text. 401, 403 and 404 console lines and the React DevTools line are ignored as benign.
- The built bundle: the priced state sets up through the dev server's module URLs, so the gate needs the dev server (`scripts/finish-line-smoke.mjs` smokes the built output separately, as another CI step that has also never run).
- Anything at other sizes (a plain phone size is not walked), another browser, or with a real provider, a real account or real files.
- A 5xx or console error raised before a state's set-up finishes: the gate clears its pending list after set-up.

## 4. Decision against the acceptance sentence

- "Actual screen renders with no uncaught runtime failures": MET for the walked reach, on the current tree (2.1), with each failure class shown to be detected (2.2) and the helpers shown to catch their own breaks (2.3). NOT shown for the unwalked reach listed in section 3.
- "Smoke tests per delivered change": NOT MET as a pipeline: the only pipeline step has never run (2.4). Q-02 therefore STAYS PARTIAL on "per delivered change" until the owner decides (see questions): fix Actions, or make the local gate one of the chief's merge gates.

## 5. OWNER-QUESTIONS (for the chief; none decided here)

1. (The chief's question 54.) The CI step never ran: 129 of 129 runs `startup_failure`. Who looks at the Actions run page on GitHub for the real message (a file problem or an account or billing state)? Until it runs, should `npm run smoke:screens` (cost in 2.1) join the merge gates in `NEXT-CHAT-HANDOVER.md`,
   or a faster subset (one class run, the empty state at both sizes in parallel, took about 70 seconds; every state at both sizes is the 17 minute run)?
2. Are the 12 unwalked dialogs and the data-dependent wizards acceptable as "covered by their own row proofs", or should the gate grow a second sweep that opens them (new code in `scripts/`, which no ticked row names)?
3. Does "per delivered change" mean per merge into the integration branch, per worker commit, or per release?

## 6. Limits

- Development browser only (headless Chromium, 1280x800 and 834x1112, real clicks); the dev server, not the built bundle. No production, native, hardware or Jev-reviewed claim.
- The injections are deliberate one-line breaks of this app's own files, restored; they show the gate sees those classes in these screens, not that it sees every possible fault.
- The coverage statements in section 3 come from reading the source and one run; the dialog opener column was read, not clicked.
- Contact sheets: the gate wrote one capture for every screen and 80 contact sheets; only the sheets listed in 2.1 were opened.

## 6b. Suites to register, rows that would expire

- New test suites to register: none (Q-02 added no test file; the proof scripts under `tests/` are not source suites).
- Rows that would expire: none, by either method. No file under `src/`, `scripts/` or `.github/` was changed for Q-02, so nothing a ticked row lists moved (`proof-expiry --register` on the same tree as R-14's final check: 24 verified rows current, 0 expired; 74 ticked rows outside the package current, 0 expired; R-14's `tests/proof-expiry-final.txt`).
  The gate scripts are named by no ticked row: `grep` of the register and of `rows.mjs` for `smoke-all-screens`, `smoke-screens-lib` and `smoke-screens-run` finds them only in Q-02's own row, which is partial; `.github/workflows/ci.yml` is likewise named only in Q-02's register text (checked 2026-11-07).

## 7. Pin

Pin: Code commit `f3ad23d8b12f734b4fe33f1caa9ea285c87e6683`. Code: `scripts/smoke-all-screens.mjs`; `scripts/smoke-screens-lib.mjs`; `scripts/smoke-screens-lib.test.mjs`; `scripts/smoke-screens-run.mjs`; `scripts/desktop-build-contract.test.mjs`; `.github/workflows/ci.yml`. Re-proof: proof/growth/2026-11-06-q02-smoke-gate/README.md.

The green run and the expected-red runs are of the whole app tree at c763ebd29 (the code under test), which the pin does not list: any later app change makes the full run stale by nature, and re-running the gate is the re-proof.
