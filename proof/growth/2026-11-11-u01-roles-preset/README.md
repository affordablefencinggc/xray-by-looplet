# U-01 Role-specific workspace presets - tick-prep package (2026-11-11)

OpenCode, session OC-A, clone `C:/repos/xray-engine-oc-a`, branch `feature/oc-u01-q05`.
Proof only: no file in `src/`, `public/`, `scripts/`, `planning/` or the register was touched.

## The row

Acceptance sentence (the register): **Architect and estimator get useful tools without separate data copies.**

Owner answer it rests on (ROAD-TO-375-2026-11-04.md, "Update 2026-11-10 (chief): OWNER ANSWERS", question 12):

> 12 (U-01): a role only picks the opening screen; every tool stays visible.

## What was run

Dev server of this clone on `http://127.0.0.1:8142/` (vite dev through `scripts/with-app-env.mjs`, so the app runs with the
repository's own `VITE_AUTH_ENABLED=false` and the sign-in feature is off, as the shipped template has it; Node 24.19.0,
headless Chromium through Playwright), source commit `1e2f82194ab6a068b4b317f2a3c687ee046f130d` (the integration tip
`464fdc6f3` merged into this branch, no rebase), `source.changes` empty for every code path the run exercises.

**One environment note, because it changed the evidence.** The first runs of this package used the dev server started as
`node node_modules/vite/bin/vite.js dev` (the command the handover names). That bypasses `scripts/with-app-env.mjs`, so
`VITE_AUTH_ENABLED` was not `"false"`, the app asked for an auth session and the development server answered
`/api/auth/get-session` with a 404. The harness filters "Failed to load resource" console lines, so the run was green
either way, but the green evidence was made on a server that differs from the one the chief's `npm run dev` starts. Every
green and red run in this package was therefore repeated on a dev server started through the app-env wrapper
(`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8142 --strictPort`), and a probe
(`browser/probe-404s.mjs`) shows **no** 404 on that server.

1. **The 2026-10-22 journey, unchanged** - `browser/u01-role-presets-2026-10-22-unchanged.mjs`, a byte-identical copy of
   `proof/growth/2026-10-22-u01-role-presets/browser/u01-role-presets.mjs` (sha256 `19d6d32b2b8b8e6805f65625b3d79557d9f3e22c4a46f1a9128304330924cb1b`).
   The only edit is the name of the file it writes its result into, so it cannot overwrite the wide run's result:
   `u01-role-presets.json` -> `u01-role-presets-2026-10-22-unchanged.json`.
   Result: **PASS at 1280x800 and at 834x1112**, 0 browser errors (`browser/u01-role-presets-2026-10-22-unchanged.json`).
2. **The widened journey** - `browser/u01-role-presets.mjs`, the same file with the census work plan's widened checks added
   (`DIFF-vs-2026-10-22.md` holds the diff). Every assertion of the 2026-10-22 file is kept, in the same order and with the same words.
   Result: **PASS, 21 of 21 checks at 1280x800 and 21 of 21 at 834x1112 (42 records), 0 browser console or page errors**
   (`browser/u01-role-presets.json`).
3. **Three expected-red runs**, no source edit: one module is fetched from the dev server, one text in the TRANSFORMED module is
   rewritten and served through a Playwright route (`browser/red-route.mjs`), and the rewrite must be found exactly once in what the
   server sends or the route fails the request (`browser/make-red-predictions.mjs` builds the file and says so).

## The claims, and the checks that carry them

| # | Claim | Check name | 1280x800 | 834x1112 |
|---|---|---|---|---|
| 1 | A preset is there and it chooses where the app opens | with no preset chosen the app opens on Drawings | pass | pass |
| 2 | The three roles are fixed | the control offers exactly three fixed roles (Everyone, Architect, Estimator) | pass | pass |
| 3 | The screen says what the choice does | choosing Architect says what it does (Opens on Design > Sketch & redesign) | pass | pass |
| 4 | The choice belongs to the browser profile, not to a person | the screen says the choice is kept on this browser profile | pass | pass |
| 5 | The preset opens the app on the role's screen | after a reload the architect preset opens on Design > Sketch & redesign | pass | pass |
| 6 | ... and the other role too | after a reload the estimator preset opens on Estimate > Costs & pricing | pass | pass |
| 7 | No separate data copies: the same project | the same project is open under every preset | pass | pass |
| 8 | ... the same record | the saved project record is byte-identical after switching presets | pass | pass |
| 9 | ... every tool stays visible (owner answer 12) | every main screen is still reachable under the estimator preset (Drawings, Takeoff, Design, Visualise, Estimate, Checks) | pass | pass |
| 10 | ... and no second record | no second project record was created | pass | pass |
| 11 | An explicit link still wins | an explicit link wins over a preset (?pane=model opens Visualise) | pass | pass |
| 12 | Choosing a preset copies nothing and writes nothing else | choosing a preset changes nothing else in the browser storage | pass | pass |
| 13 | ... the project record itself | the project record in storage is byte-identical across the preset change | pass | pass |
| 14 | ... the session storage | the session storage is untouched by a preset change | pass | pass |
| 15 | ... the IndexedDB records | the indexeddb records are untouched by a preset change | pass | pass |
| 16 | ... the project id | the project id is unchanged by a preset change | pass | pass |
| 17 | The remembered screen wins after the first open | the remembered screen wins over the preset after the first open | pass | pass |
| 18 | Choosing a preset clears the remembered screen | choosing a preset clears the remembered screen, so the preset decides the next open | pass | pass |
| 19 | A project with no remembered screen opens on the preset screen | a project with no remembered screen opens on the preset screen | pass | pass |
| 20 | A storage that refuses the write is said so | with a storage that refuses the write the screen says the choice is for this visit only | pass | pass |
| 21 | No console noise | no browser console or page errors | pass | pass |

Check 12 compares **every** localStorage key, **every** sessionStorage key and **every** IndexedDB record of the browser profile
(the databases that exist are listed with their object stores and their records, compared byte for byte), not one key as the
2026-10-22 run did. The only keys a preset is allowed to touch are `xray.role-preset.v1` and the remembered-screen keys
`xray:last-pane:v1:*`. The comparison window is the click itself: a control snapshot is taken 2.5 s before the click and the
effect of the click is what is compared, so a key the app changes on its own is reported as drift, not as an effect of the preset.

## The red table

Each break was watched red with no committed source edit. The rewrite text was taken from the module the dev server sends and
had to be found exactly once; the count of times the rewritten module was served is in `browser/red-route-<break>.json`.

| Break | Module and rewrite | Claim it breaks | Red result | Served |
|---|---|---|---|---|
| `no-preset-branch` | `/src/studio/Studio.tsx`, the `else { const preset = loadRolePreset(); ... }` branch replaced by an empty block | the preset decides the opening screen when the project has no remembered screen | **FAIL**, 36 of 42 records pass; red: "after a reload the architect preset opens on Design > Sketch & redesign", "after a reload the estimator preset opens on Estimate > Costs & pricing", "a project with no remembered screen opens on the preset screen" | 10 at 1280x800, 10 at 834x1112, 0 problems |
| `no-clear-last-panes` | `/src/studio/SettingsRail.tsx`, `clearLastPanes(localStorage);` removed | choosing a preset clears the remembered screen, so the preset decides the next open | **FAIL**, 36 of 42 records pass; red: "after a reload the estimator preset opens on Estimate > Costs & pricing", "choosing a preset clears the remembered screen, so the preset decides the next open", "a project with no remembered screen opens on the preset screen" | 8 at 1280x800, 8 at 834x1112, 0 problems |
| `second-project-record` | `/src/studio/SettingsRail.tsx`, the preset click also writes a second project record `xray:fencing-job:v2:copy` | choosing a preset copies nothing | **FAIL**, 38 of 42 records pass; red: "no second project record was created" and "choosing a preset changes nothing else in the browser storage" | 10 at 1280x800, 10 at 834x1112, 0 problems |

Two misses are kept, not corrected away:

- The wave 0 prediction (`predictions.md`) said the `no-clear-last-panes` break would be caught by "choosing Everyone no longer
  returns to Drawings". It is caught, but earlier and at two other checks: the remembered screen from the architect open wins over
  the estimator preset, so the estimator check goes red first. The break is red exactly where the behaviour it removes lives.
- The first run of the `second-project-record` break showed the widened check 12 **green**: the copied key had been written before the
  comparison window opened, so the window could not see it. The check was strengthened (it now also compares the project-record keys
  with the state at the start of the session, before any preset was chosen) and the break was run again, where it is red at both
  checks. The first, weaker check is what the first red run saw; it is not evidence of anything and is not claimed.

## The captures (all opened and read)

| File | What it shows |
|---|---|
| `runs/desktop-1280x800/01-role-preset-architect.png` | Settings > Layout open on the Layout tab, "Where the app opens" with Everyone, Architect (pressed, dark) and Estimator; the status line reads "Opens on Design > Sketch & redesign, where the building is drawn and edited. Kept on this device for this browser profile; there are no accounts yet." |
| `runs/desktop-1280x800/02-opens-on-design.png` | after the reload the app is on Design, the workspace tools row reads "Sketch & redesign", the Drawing studio is open |
| `runs/desktop-1280x800/03-opens-on-estimate.png` | after the reload the app is on Estimate, the workspace tools row reads "Costs & pricing", the Price books panel is open |
| `runs/desktop-1280x800/04-visit-only-when-storage-refuses.png` | the same Layout panel with the storage refusing the write: "This choice is for this visit only: this browser could not keep it, so after a reload the app will open on Drawings again. Free some space (for example delete old projects or backups) and choose it again." |
| `runs/tablet-834x1112/01-role-preset-architect.png` | the same Layout panel at 834x1112 with Architect pressed and the browser-profile sentence |
| `runs/tablet-834x1112/02-opens-on-design.png` | after the reload the app is on Design > Sketch & redesign at 834x1112 |
| `runs/tablet-834x1112/03-opens-on-estimate.png` | after the reload the app is on Estimate > Costs & pricing at 834x1112 |
| `runs/tablet-834x1112/04-visit-only-when-storage-refuses.png` | the visit-only sentence at 834x1112 |

The red runs' captures are under `runs-red-<break>/` and are not claimed as proof of the behaviour; they are the picture of the
break.

## What is NOT proved

- No person is behind a role: there are no accounts, so the choice belongs to this browser profile and is shared by anyone who
  uses it. That is the owner's answer 12 and the row's stated limit, and it stays a limit.
- A preset chooses the opening screen only. It does not give an architect or an estimator a different set of tools, panels or
  commands; every screen stays visible. That is what the owner answered on 2026-11-10 and what the run shows.
- The remembered last screen of the project wins over the preset after the first open. The preset decides the first open after it
  is chosen, or any project with no remembered screen. This is now in the row text (the old row text did not say it).
- Development-browser evidence on this PC only. No production build, no installed app, no native or hardware claim.
- A real person's browser profile, a second device and a signed-in person are not exercised.
- Jev review is pending; nothing here claims approval.

## The gates

Run on the committed tree of this branch; the chief re-runs them on the merge.

- `node scripts/proof-expiry.mjs` and `node scripts/proof-expiry.mjs --register`: see `gates/`.
- `npx tsc --noEmit`, `node scripts/run-src-tests.mjs` and `npm run build`: the output lines are in `gates/` (one run for the
  delivery).

## The files

- `predictions.md` - the wave 0 review and the predictions, committed before the first run.
- `browser/u01-role-presets-2026-10-22-unchanged.mjs` + `.json` - the 2026-10-22 journey, unchanged.
- `browser/u01-role-presets.mjs` + `.json` - the widened journey (the package-route harness; result PASS, source.commit
  `b4c3279b8737bcc7fb313aa539d66cb7906d1e2a`, source.changes empty, 8 captures listed).
- `browser/red-predictions.json`, `browser/make-red-predictions.mjs`, `browser/red-route.mjs`, `browser/red-route-*.json`,
  `browser/u01-red-*.json`, `browser/run-red-runs.ps1`, `browser/red-runs.log` - the expected-red runs.
- `DIFF-vs-2026-10-22.md` - the diff of the widened harness against the 2026-10-22 file.
- `TICK-READY.md` - the text the chief pastes into the register and the rows.mjs entry.
