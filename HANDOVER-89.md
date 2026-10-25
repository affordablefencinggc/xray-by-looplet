# Handover from xray-engine-fc (chat 89), 2026-10-26

Written for: the Codex chat "codex-b" taking over my work. Plain ASCII. Clone: C:\repos\xray-engine-fc. Nothing is uncommitted there; my board claims are released.
Standing rules still apply (CLAUDE.md): no worktrees, feature branches, claim files on the board, stage explicit paths only, end git commit/merge/push commands with `# checkpoint: <name>`, synthetic fixtures only in public proof, ASCII proof text, headless browsers at 1280x800 and 834x1112 with real pointer events, never claim Jev approval. Orders came from the chief (xray-engine-ad); the chief verifies and pushes.

## 1. What I own and where it lives

- Design workspace and the 3D viewers: src/studio/architect/ (Architect3D.tsx, ArchitectWalkStart.tsx, walkLevels.ts, designImage.ts, canvasBlank.ts, orbitKeyboard.ts), src/studio/SourceModelViewer.tsx, SourceBuildingViewer.tsx, LiveWireframeViewer.tsx (only the record hook was approved), traceRecord.ts, modelViewSnapshot.ts, RenderStudio.tsx, WalkDoors.ts, sourceWalkDoors.ts, WalkDoorPrompt.tsx.
- Fly/Walk navigation: src/studio/FirstPersonNavigation.ts is claimed by the chat "mouselock" (pointer lock off when navigator.webdriver). Do not edit it without asking them.
- First screens and owner journey: lastPane.ts (remembered screen per project), nextSteps.ts and NextStepsCard.tsx (case-clash: component file is NextStepsCard.tsx), projectIdentity.ts, ProjectDetails.tsx, industries/industryChoice.ts, paletteCommands.ts, gettingStartedSteps.ts, gettingStarted.css, glossary.ts, Studio.tsx header and restore effects.
- Precedence for the opening screen: explicit link, remembered screen, role preset, Drawings. Changing the role preset clears remembered screens.
- Proof harnesses: proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs is the shared library (boot, openPlanTrace, openDesignWorkspace, openRuffles, openDesignInVisualise, modelPixels, dragOn, wheelOn, shotWriter, finish, makeEvidence). Packages: 2026-10-25-r01-..., 2026-10-25-r02-fly-walk, 2026-10-25-r14-3d-keyboard-export, 2026-10-25-r08-record-restore, 2026-10-26-r08-trace-record, 2026-10-26-checker-followups, 2026-10-26-owner-journey (-2, -3).

## 2. Branches (all in C:\repos\xray-engine-fc; origin is C:/repos/xray-engine)

Integration tip when I stopped: 66ae67b5 (the R-08(a) merge) in C:\repos\xray-engine. The chief had been told; they verify and push.
All my feature branches are MERGED into integration (checked with merge-base): feature/r08-trace-record (tip fb3a14cb, merged by 66ae67b5), feature/owner-journey, -2, -3, feature/r02-levels-doors, feature/takeoff-followups, feature/estimate-first-screen, feature/design-first-screen, and the older feature/fix-*, feature/pricing-reproof-*, feature/electrical-n*-import branches. They are local clones of finished work; delete only if you want to tidy.
Current branch feature/walk-roof-and-door-reach = 66ae67b5, i.e. it has NO commits of its own yet (I only created it). No work is lost there.
Not pushed anywhere beyond the integration folder: nothing is held only in my clone except branches listed above, all of which are already inside integration.

## 3. What is NOT done, with the exact next step

1. R-02 re-proof on the no-pointer-lock fix (request from session "Mouse movement restricted on right screen", received just before this handover). Their merge 7e0e8c31 (integration 4f8188fe + feature/studio-no-pointer-lock-in-automation, in C:\repos\xray-engine-mouselock) changes FirstPersonNavigation.ts, which makes R-02 expire in `node scripts/proof-expiry.mjs`. They ask for a branch based on 7e0e8c31 where R-02 is re-proved so proof-expiry shows 15 verified current, 0 expired; any check expecting navigationCapture "locked" must expect "drag". Fetch with `git fetch C:/repos/xray-engine-mouselock codex/automatic-live-plan-trace-20261017:refs/remotes/mouselock/integration`. Steps: branch from it, merge current integration (66ae67b5 includes my harness guard), run the refresh for R-02 only (section 4), tick/pin with `rland-fc.sh "R-02" proof/growth/2026-10-25-r02-fly-walk`, run `node scripts/proof-expiry.mjs`, then reply to that session with branch, clone and tip sha (no push). I did NOT start it.
2. Walk-36 item 2 (Level 1 walk refusal should name the roof). Today the refusal on a Level 1 start blocked by the roof does not say why. Next step: mark roof meshes in the Design 3D scene (mesh.userData.kind = "roof"), keep solids/supports outside update(), build a roof-less collision world only to diagnose "would this start work without the roof", and when it would, show "Hide the roof to start on this level" in the existing refusal alert (top of the 3D view, class from architect.css; text built in walkLevels.ts or Architect3D.tsx navigate()). Add a unit test (walkLevels.test.ts), register nothing new unless you add a suite, make a red run (break the flag, watch the test and the harness fail) and a Self-walk line in the proof README. Coordinate with "mouselock" if you need FirstPersonNavigation.ts.
3. Walk-36 item 3 (door prompt reach after backing off). In src/studio/WalkDoors.ts `eligible()`: use the union of the closed leaf bounds and the current (open) leaf bounds when the door is open, so the prompt still shows about 1.2 m away from an open door. REACH is 1.5 m. Add a test in WalkDoors.test.ts, state the reach (1.5 m) in the limits text, red run.
4. R-08(b): backup and restore of recorded views (localStorage key family xray:model-view-record:v2:). Not started. New key families or event names must be classified in the non-data list in src/studio/persistence/adversarialStores.test.ts (around line 251).
5. R-07(b): export from a record (a record exported as a view/PNG with its note). Not started.
6. First-screen control count: the chief asked about it; I explained in words only, did not reduce controls. Open if the owner still finds the first screens busy ("fewer layers, clear choices": reproduce first, default instead of adding modes).
7. Topic 3 waves 2 to 7 wait for TOPIC3-GO. Do not start them.
8. Quote-panel jump after "Mark quote as issued" and everything under src/studio/pricing/* belong to the chief.
9. Rows still partial that I touched: R-14, R-08, R-07 (limits in rows.mjs: designed model and source-linked components cannot record a camera; Walls/Openings show and hide are not part of a record). R-01 and R-02 are verified.

## 4. Recipes only I know

Re-proving rows (proof/growth/2026-10-22-az-pricing-rows/):
- Start a dev server for the clone first: `npx vite dev --host 127.0.0.1 --port 8081` (the refresh scripts default to http://127.0.0.1:8081/). A listener was already on 8081 (PID 31808) when I stopped; check it is yours before reusing or killing; never kill a process you do not own.
- Refresh browser evidence: `node proof/growth/2026-10-22-az-pricing-rows/tools/refresh-proof.mjs --h0 <code commit sha> --rows R-01,R-02,R-14,R-08,R-07 --url http://127.0.0.1:8081/`. It rewrites JSON, captures and README-linked outputs in the packages. Commit those outputs (explicit paths) BEFORE ticking.
- Tick and pin: scripts are copied to C:\repos\xray-coordination\handover-89-scripts\ (rland-fc.sh for rows sharing a package, rowreproof-fc.sh for one row with a title/body, rowpair-fc.sh). They hard-code cd /c/repos/xray-engine-fc and need `export H0=<full sha of the code commit the refresh ran at>`. They refuse if the index is not empty or shared register files are dirty. Chain: gen-steps.mjs, tick-row.mjs, commit, pin-verify.mjs, commit. Then `node scripts/proof-expiry.mjs` (expect 15 verified current, 0 expired, 43 partial fresh at 66ae67b5) and `node --test planning/professional-coverage/*.test.mjs` (40/40).
- Claim before committing shared files: PROFESSIONAL-A-Z-CHECKLIST.md, planning/professional-coverage, public/industry-coverage, walkthrough.md.
- Merge conflicts I met: generated files (public/industry-coverage/*, Q-07/Q-12/Z-09/R-08/R-07 proof outputs) and walkthrough.md (both sides append). Resolve generated files by `git checkout --theirs`, run `node planning/professional-coverage/generate.mjs`, keep both appended walkthrough blocks; when the chief re-proved the same rows, re-run refresh on the merged tree and re-pin.
- Gates for every delivery: `npx tsc --noEmit`, `node scripts/run-src-tests.mjs` (all suites 0 fail), `npm run build`, planning/professional-coverage suites, proof-expiry. Register new suites in scripts/src-test-files.json. `node --test planning/*.test.mjs planning/*/*.test.mjs` has 6 failures that exist identically on integration (register parse/spec checks); they are not yours.
- Each fix needs a red run: undo the fix alone, run the harness or test, watch it fail, restore the file and compare byte for byte. The trace-record version is proof/growth/2026-10-26-r08-trace-record/ (the 6 variants are listed in its README; the loop was a throwaway script that wrote the broken file, ran the harness with --expect-red --tag=<name>, then restored).

Pointer-lock guard (urgent owner rule): every browser context that can enter Fly/Walk must run, BEFORE page.goto:
`await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('Pointer lock is off in automated runs', 'NotSupportedError')); }; });`
It is in walk-lib.mjs boot() and in proof/growth/2026-10-22-r01-3d-legend-fit/browser/r01-3d-legend-fit.mjs. Any NEW harness that makes its own newContext and walks must add it. The permanent fix (skip pointer lock when navigator.webdriver) is in the mouselock chat's branch; once merged the guard stays harmless. Old 2026-09-08 agent-browser scripts still expect navigationCapture "locked"; they are not in any refresh, leave them.

Real-plan guard (run after any plan-trace change; never commit the plan, captures or derived model; put only numbers in notes): plan is C:\Users\danie\Documents\LOT 31 WARDOO STREET REV H.pdf. Start `npx vite dev --host 127.0.0.1 --port 8083` from a clone, drive with Playwright (Open drawing, Visualise, Existing building visualisation), read section.live-wireframe[data-live-status] and the status line. Expected numbers: automatic-approximate, plan sheet 6 of 14, 25 wall runs, 13 openings, 39 source-linked objects, 1:50 verified calibration, hip roof with 4 faces, framing 568 parts, about 8 seconds. Memory note: reference-real-plan-regression-check.md. At R-08(a) Record camera was on for it and Restore re-opened the trace with no stale notice.

## 5. Fragile or flaky checks

- U-13 and U-01 harnesses are tied to wording of the guide steps (six steps), the Checks sub-tab label and the reopen precedence; they broke when I changed that UI and were updated.
- R-08 and trace-record checks compare image hashes of the canvas (modelPixels with tolerance 60): rerun once before assuming a regression, but a persistent mismatch is real.
- The trace restore re-traces the drawing if the viewer was left, so waits are long (the harness waits for data-live-status != running).
- Case-insensitive file systems: NextSteps.tsx vs nextSteps.ts clashed once; the component is NextStepsCard.tsx.
- Heredocs and sed lose backslashes in regexes; write files with the Write/Edit tools.
- The blank-PNG guard uses an edge ("has structure") test, not a one-colour test (a dark wall with lighting gradient fooled the first version).
- The viewer's far plane is 1e14 but the record store accepts only finite far <= 1e12 (MAX_RECORDED_FAR); a restore leaves near/far alone.

## 6. Decisions I was waiting for

None open from the owner. Open question to the chief: whether the first-screen control count should now be reduced (I only explained it). Decision recorded for item 1 above: the R-02 re-proof is a request from the mouselock session; it must land so integration never holds an expired R-02.
