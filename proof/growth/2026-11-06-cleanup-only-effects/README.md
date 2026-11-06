# The eight cleanup-only effects: what a hide and show does to them, and how the app really hides a tree

Branch feature/fix-cleanup-only-effects-1106, from 094598cf5. Worker wk-effects for the chief xray-engine-1c, 6 Nov 2026. Commits: H0 8cb60e23b022a82e44fd9bc8d1ae9b04a814e55b (the four fixes, the suite and its model), then three test-only commits that make the suite independent of machine load and fast (f38ed419977bd1eb72a8924109e8bf1bb9ca4e73, a0c9e9fa996978e96028cc45bf02299f41cf3806, 89f1ead851dc07dabbb3f4787bb9b934d96b6c36), then this proof folder. No non-test source file differs between H0 and 89f1ead85; every run recorded below was made on 89f1ead85 except the four probes of Step 1 (they read the app and React, not these files; they were run on H0). Jev review is pending: nothing here is claimed as approved.

## Summary (read this first)

1. The app never hides a React tree. There is no Activity, Suspense or lazy() in src; a workspace or tab switch unmounts. A hook that listens to every React commit saw 327 commits at desktop and 4974 at tablet across every workspace tab, the Design workspace, the Before / proposed preview, Settings, the project menu, the commands palette, the Live assistant and its drawers and a rail resize: not one hidden subtree. The same listener, in the same page, reports the hidden subtree of a real <Activity> and of a Suspense boundary that suspends again (positive control), so it is not blind.
2. What the C-13 worker saw ("disconnectPassiveEffect", the cleanup run while the component stayed on screen) is not a hide. It is React's development-only StrictMode check: the web entry of the app (TanStack Start's default client entry, node_modules/@tanstack/react-start/dist/plugin/default-entry/client.tsx) renders the tree under <StrictMode>, and on every mount React 19.2.8 runs setup, cleanup, setup (doubleInvokeEffectsOnFiber, a function that exists only in react-dom-client.development.js). Recorded directly: the cleanup of AlterationIssueHistory, called while the component was on screen, has doubleInvokeEffectsOnFiber in its stack (browser/c13-cleanup-stack.json). A production bundle of the same probe does not double invoke (browser/mechanism-prod.json). src/desktop.tsx (the native shell) has no StrictMode either. So the C-13 button defect was a development-server defect, which still matters: every proof journey in this repository runs on the development server. The C-13 fix stays right; its README and the register wording ("React hides a tree and shows it again") should say StrictMode in development.
3. None of the eight fails under that mount-time check, because at mount nothing is in flight, no dialog is open and no preview exists (journey scenario "strict": all four components that could be exercised work under StrictMode, both sizes).
4. Under a real hide and show (React 19.2 Activity, the only way left to run a passive cleanup without unmounting), four of the eight are BROKEN and four are HARMLESS. None is reachable by a person today, because nothing hides. The four are fixed anyway, as the order said, in one small commit that the chief can drop: H0 8cb60e23b is the only commit that touches a source file other than the suite and its support file.
5. Suspense hides only layout effects in React 19.2.8 (measured, both builds), so it cannot trigger any of these (all eight are useEffect).

## How React hides and shows a tree (measured, React 19.2.8, development and production builds)

browser/mechanism-module.mjs mounts a probe component with a cleanup-only effect (guard cleared in the cleanup), a re-armed effect (guard set in the setup), and logging effects, in each situation. browser/mechanism.json is the development build in the app's own page (the same React the app runs); browser/mechanism-prod.json is a production bundle (browser/build-prod-mechanism.mjs, vite build mode production).

| Situation | Cleanups | Setups | Cleanup-only guard afterwards |
|---|---|---|---|
| Unmount | layout, then passive, declaration order | none | false |
| Activity hidden, then visible | layout, then passive (same order), DOM and state kept | on show: layout, then passive, only the setups | false for good; re-armed guard true again |
| Suspense that suspends again over content | layout only | layout only, on reveal | true: passive effects untouched |
| Suspense inside a transition | none | none | true (content is not hidden) |
| StrictMode mount, development | setup, cleanup, setup | | false for good; re-armed true |
| StrictMode mount, production | no double invoke | | true |

Same sequence in development and production for Activity, Suspense and unmount.

## Step 1: the eight effects

Found by a scan of all 317 useEffect/useLayoutEffect/useInsertionEffect calls in src with an inline callback (TypeScript AST, repeated inside the suite as a tripwire): exactly the eight the C-13 worker named have a setup that does nothing; no other effect clears a guard it never sets, except ArchitectCadExchange's `pending` (the running conversion; clearing it is the reset to idle, and its `mounted` guard is armed in the setup). One effect is given a function by name (ModelFederationControls `useEffect(loadSaved, ...)`); loadSaved returns nothing, so it has no cleanup.

| # | Effect | What the cleanup does | What a hide then show leaves | Class | Reachable today |
|---|---|---|---|---|---|
| 1 | useDesignConfirmation.tsx (used by ArchitectWorkspace, AlterationStagePreview, SyncDesignMaterials) | answers an open design question "no" | the question's dialog stays open (state kept) and its resolver is spent: Confirm design change resolves nothing, the change is silently not made | BROKEN (latent) | no: needs a hide while a question is open |
| 2 | BackupRestoreReview.tsx | bumps a ticket, so a review being made is dropped | nothing stuck: the [backup] effect's setup runs on show and resets review, error and busy | HARMLESS | no |
| 3 | TakeoffTransferPanel.tsx | bumps the read ticket | a file read under way is dropped by its stale ticket: "Reading file..." stays and the parent stays busy (saving, exporting and the inventory tabs disabled) until the person finds Cancel import | BROKEN (latent, recoverable by Cancel import) | no |
| 4 | persistence/ProjectPortableArchive.tsx | cancels the archive scope | an export or import under way is cancelled and, being cancelled, never lowers the parent's busy flag it raised (releasePortableArchiveBusyInScope refuses a cancelled operation): Export and Import stay disabled until reload | BROKEN (latent) | no |
| 5 | assistant/AssistantFiles.tsx | cancels the file scope | reads and downloads under way are dropped; the listing effect sets up again on show; operations started later are current | HARMLESS | no |
| 6 | assistant/WorkPacketPanel.tsx | cancels the packet scope | same as 5 | HARMLESS | no |
| 7 | WorkspaceRails.tsx | cancels the pending resize animation frame | the frame id stays non-zero, so pointerMove schedules no frame until the pointer is released; pointerEnd resets it and applies the width: one drag without live feedback, then normal. A stale pending resize closure could also be applied by the next pointer release | HARMLESS (self-heals) | no; needs a hide inside one drag |
| 8 | assistant/NccLibraryPanel.tsx (NccLibrary) | releases the object URL of the uploaded page the preview link points at | the "Open <name> - PDF page N" link stays on screen pointing at a released URL: it opens nothing | BROKEN (latent) | no |

Classes 2, 5 and 6 are tested under the model (suite, below); 7 is read only (the component cannot be loaded without the whole app, and it is not worth a fix). The class of a BROKEN one is about a real hide and show; "latent" is because nothing hides today.

## What I changed (H0, 8cb60e23b)

Only src files that no ticked register row lists (C-13, partial, and U-03, partial, are the only rows that name any of them).

- src/studio/architect/useDesignConfirmation.tsx: `useEffect(() => () => { pending.current?.(false); setMessage(null); }, [])`. The question is answered no and its dialog closes with it.
- src/studio/TakeoffTransferPanel.tsx: the cleanup runs Cancel import's own reset (through a ref to the latest `cancel`): ends the read, clears the preview, tells the parent it is not busy.
- src/studio/persistence/ProjectPortableArchive.tsx: the cleanup also lowers the parent's busy flag when an operation was under way (`if (flight.current) busyChange.current(false)`, through a ref to the latest onBusyChange).
- src/studio/assistant/NccLibraryPanel.tsx: the effect's setup drops a preview link whose uploaded-page object URL the cleanup released (a library page's server URL is not an object URL and is kept). Side effect I did not change: NccLibrary's own `setTopic(initialTopic)` effect puts the search box back to empty when the tree is shown, so the person types the topic again (the journey does).
- New suite src/studio/hideShowEffects.test.ts (23 tests) and test support src/studio/hideShowModel.fixture.ts.

How the tests were red then green. The suite runs each real component from its own .tsx (TypeScript transpile, its imports stubbed, `react` replaced by hideShowModel.fixture.ts, a small model of the hide and show). The model is itself held to the real React: three tests check its order of cleanups and setups against what React 19.2.8 did in the browser probe. Against the four source files as they were at 094598cf5 (tests/red-before-fix.mjs puts them in, runs the final suite, puts the fixed files back byte for byte; evidence/h0-red-before-fix.txt): 17 pass, 6 fail. Five of the six are the behaviours, each for the intended reason: the confirm dialog still on screen; "Reading file..." still shown and busy flag true; the parent busy flag still true after the cancelled export, and a new export refused (two tests); the NCC link on screen pointing at a released URL. The sixth is the classification table, which finds NccLibraryPanel's cleanup-only effect unclassified. The 17 that pass are the model checks, the controls (answer yes, no, unmount; a CSV read and cancelled; an uninterrupted export; closing and replacing a preview; a library link) and the harmless three. After the fixes: 23 of 23.

Break on purpose (tests/expect-red.mjs, tests/red-mutations.txt and .json): 11 deliberate breaks, one at a time, each must fail exactly the tests named and the file is restored byte for byte (SHA-256) - all 11 caught, 23 of 23 again after restoring. The breaks: the original cleanup of each of the four; the takeoff cleanup not wired to Cancel import; Cancel import not lowering the parent's flag; the archive cleanup lowering busy when nothing was under way; the NCC setup not dropping the link; the NCC library link dropped as if released; BackupRestoreReview's [backup] effect no longer resetting busy (this is what keeps its cleanup harmless); AlterationIssueHistory's re-arm removed (the C-13 defect: the scan names it); a classified effect changing shape (the classification table notices).

The suite also holds the class: every cleanup-only effect in src, and every guard cleared in a cleanup without being set in the setup, must be named in the suite's table with its reason, or the suite fails.

Gates on 89f1ead85: `npx tsc --noEmit` clean; the whole src suite with the new file added in memory (the manifest file is shared and was not edited): 15 batches, 6071 tests, 6070 pass, 1 skipped, 0 fail (evidence/all-src-tests-green.log); the new suite alone runs in 1.5 s; `npm run build` ran to the end with no error on H0 (the client, the server and the nitro output all built; the later commits changed only the test file).

A mistake of mine, found by the rerun and fixed in the three test-only commits: the first full expected-red rerun failed one break (the NCC one) because the archive tests waited a fixed 20 ms for an export to finish and a loaded machine (other chats running browsers) stalled longer; run on its own the same break failed exactly the two tests named, three times in three. The tests now poll for the observable end by turns of the event loop under a 5 s cap, and unref the export's 30 s release timer, which had kept the test process alive for 31 s after the last test.

## Rows that expire

None. `node scripts/proof-expiry.mjs` and `node scripts/proof-expiry.mjs --register` after the commit: 24 verified rows current, 0 expired; 72 other ticked rows current, 0 expired; the 34 partial rows with a pinned proof are 2 fresh and 32 stale, the same as before this commit. None of the four edited files is listed by a ticked row (the register names them only in C-13 and U-03, both partial). The four files I read and did not edit are listed by ticked rows (BackupRestoreReview by B-10, R-07, R-08; WorkPacketPanel by X-13): that is why they stay untouched.

## Browser journey (headless Chromium, desktop 1280x800 and tablet 834x1112, real pointer events)

browser/hide-show-journey.mjs mounts the REAL components in the running page, on the app's own React, drawn on a white overlay over the app: under <Activity> with real "Hide ... panel" and "Show ... panel" buttons, and (scenario strict) under <StrictMode> with nothing hidden. The app never hides a tree, so this mount is the harness's own; it shows what a hide would do to these components, not a path a person can take. The confirmation is a modal dialog (the page behind it cannot be clicked), so its hide and show are called from the page (`window.__harnessSet`), as a router or tab layer would call them; every other hide and show is a click. Two test controls, named in the file: File.text() that waits to be released (so a read is still under way at the hide), and SubtleCrypto.digest that waits (so an export is). Both pass straight through when not holding. The file chooser is answered with setFiles.

- Green (hide-show-journey.json, hide-show-journey.out.txt): on 89f1ead85 with an empty source diff (the evidence records source.commit and an empty source.changes), 50 checks held, 25 per size, 0 browser errors: confirm 5, takeoff 7, archive 6, ncc 3, strict 4. "ctl:" checks hold with or without the defect (the question opens and Confirm answers yes; a CSV is read and previewed and Cancel import lowers the flag; Export downloads a .xray file; an export held under way raises the flag; the hide cancels it and delivers nothing; the NCC page link opens a live object URL; all four work under StrictMode). "fix:" checks are what the repair is for (no dialog left open; nothing says Reading file...; parent busy false; Import enabled; a CSV picked afterwards is previewed; Export and Import enabled; a new export downloads a .xray file; no link on screen points at a released object URL).
- Red (hide-show-journey.red.json, hide-show-journey.red.out.txt): one deliberate break of each fix (the original code), restored byte for byte, at both sizes: 8 runs, 42 checks, 20 failed, every named "fix:" check failed in every run, no "ctl:" check failed, 0 browser errors. Confirm 3 of 5 held (the two "fix:" checks failed), takeoff 3 of 7 (four failed), archive 3 of 6 (three failed), ncc 2 of 3 (one failed).
- The captures are the harness over the real components; both sizes show the same states.

## What I ran

Probes: browser/probe-app-hides-nothing.mjs (desktop and tablet), browser/probe-mechanism.mjs and probe-mechanism-prod.mjs (with build-prod-mechanism.mjs), browser/probe-c13-stack.mjs (one line added to AlterationIssueHistory's cleanup to record its own stack, the file restored byte for byte), the suite, tests/red-before-fix.mjs, tests/expect-red.mjs, the whole src runner, tsc, the build, browser/hide-show-journey.mjs green and --expect-red, proof-expiry.mjs twice, shot-filer.

## What I read myself

Source: the eight files and what hosts them (LiveAssistant.tsx, ProjectLibrary.tsx, SourceTakeoffPanel.tsx, the callers of useDesignConfirmation), WorkspaceDialog.tsx, projectActivity.ts, TanStack Router's Match.js (a Suspense boundary only when a route has a pending component; none here), desktop.tsx, routes/__root.tsx and index.tsx, TanStack Start's default client entry, React DOM's development and production builds (doubleInvokeEffectsOnFiber and commitDoubleInvokeEffectsInDEV exist only in the development one), the C-13 README section "The button that did nothing" and commit f3ef23c8b.
Captures (all opened): all 18 of runs/ (9 at each size, the green journey: the question open and after hide and show; the reading panel before and after; the export under way before and after; the NCC link before and after; the four components under StrictMode), and the 8 "after hide and show" captures of runs-red/ (four at each size). I did not open the other 8 of runs-red/ ("before" states, identical by SHA-256 to the green ones: the filer skipped them as duplicates). What they show: green - after the hide and show the dialog is gone and the question reads "answered no"; "Reading file..." is gone, the flag is false and the buttons are enabled; the export panel shows the flag false and both buttons enabled; the NCC panel shows no page link (and an empty search box). Red - the same four steps leave the dialog open over "answered no"; "Reading file..." with the flag true and every button disabled; the flag true with Export and Import disabled; the "Open synthetic-ncc.pdf - PDF page 1" link still on screen.
The final run on 89f1ead85 made the captures again: all but two (the tablet green 02 and 06) are byte-identical by SHA-256 to the ones I opened (the filer skipped them as duplicates), and I opened those two again; they show the same states. Evidence JSON: the probes' output files named above.

## What I relied on

React 19.2.8 (react-dom client, development in the app's page, production in the probe bundle); TanStack Start's default client entry as shipped in node_modules; pdf-lib (already installed) to make the one-page synthetic PDF (a section number and one sentence, no real standard text); the app's own materialCsvTemplate plus one synthetic line; the existing journey helpers (walk-lib.mjs, editor-lib.mjs). Nothing was installed.

## Limits

- Nothing in the app hides a tree today, so none of these four failures is reachable by a person. The fixes close a latent defect (and make any future use of Activity, for example keeping an inactive workspace mounted, safe for these four). If the chief prefers to touch no source until a hide exists, drop commit 8cb60e23b: the analysis and the proof stand without it, and the suite then needs the five failing tests marked as the known defect.
- The production claim rests on a production bundle of the probe, not on the app's own production build with the pre-fix AlterationIssueHistory: that pre-fix run on a production build was not made.
- The model of hide and show is checked against React in the browser probe (order of cleanups and setups, guards) and nothing more: reconciliation, the DOM and events are not modelled. The browser journey is the check against real React and the real components.
- WorkspaceRails is read, not tested. BackupRestoreReview, AssistantFiles and WorkPacketPanel are tested for the cases named (a review under way; a list read again and an operation started after the show); a download in flight at the hide was not exercised for AssistantFiles or WorkPacketPanel.
- Effects whose cleanup undoes something real but whose setup is not empty (e.g. an effect that builds a viewer in its setup) were not walked: the order was the cleanup-only ones. Their setup re-runs on show, which is the safe shape.
- Hide and show were exercised once per case at each size; a second hide and show in a row was run in the unit suite only for the idle panels.
- No production, native or hardware claim. Jev review is pending.

## Self-walk (empty, duplicate, huge, reload)

- Empty: a hide and show with nothing in flight tells the parent nothing and leaves each panel as it was (unit controls for the takeoff and archive panels, the harmless three; the idle NCC library and confirmation are covered by the controls that follow the show).
- Duplicate: a second question after the show is answered yes; a second CSV after the show is read and previewed; a second export after the show downloads; the page is viewed again after the show and gives a live link; a second Ask while a question is open is the original code path (pending resolved no first) and was not changed.
- Huge: not walked. The CSV is one synthetic line, the archive is the empty project, the PDF is one page; the 5 MB, 25 MB and 200 MB limits are untouched by this change.
- Reload: not walked. The harness mounts are not persistent; the NCC library keeps its one document in the browser context's storage only for the run.

## Observations not fixed

- NccLibrary's `setTopic(initialTopic)` effect (setup, not cleanup) resets the search box on show.
- BackupRestoreReview's [backup] effect also clears a finished review on show.
- WorkspaceRails keeps a stale frame id and a stale pending resize closure after a hide in the middle of a drag (self-heals at pointer release).
- The C-13 README (section "The button that did nothing") and the register line for C-13 say React hid and showed the tree; the measured cause is StrictMode's development-only double invoke. The register note "eight other cleanup-only effects to walk" is answered by this package.
- The harness's confirmation scenario works only because the harness hides from the page, not from a click: a modal dialog makes the page behind it inert, which is also why a stuck dialog would trap a person.

## Servers and claims

Dev server on port 8128 started by this worker (chain 67884 nohup, 68480 with-app-env, 67128 cmd, 18872 vite) and stopped by identity at the end; board claim wk-effects released at the end. Captures filed in the library under C/C-13/2026-11-06 with shot-filer.mjs (24 copied at the first filing, 2 more after the final rerun made two tablet captures differ; every other capture was skipped by SHA-256 as a duplicate).

Pin: Code commit `89f1ead851dc07dabbb3f4787bb9b934d96b6c36`. Code: `src/studio/architect/useDesignConfirmation.tsx`; `src/studio/TakeoffTransferPanel.tsx`; `src/studio/persistence/ProjectPortableArchive.tsx`; `src/studio/assistant/NccLibraryPanel.tsx`; `src/studio/hideShowEffects.test.ts`; `src/studio/hideShowModel.fixture.ts`. Re-proof: proof/growth/2026-11-06-cleanup-only-effects/README.md.
