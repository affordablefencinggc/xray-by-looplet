# Q-05 Information requirement checking - tip re-run (2026-11-11)

OpenCode, session OC-A, clone `C:/repos/xray-engine-oc-a`, branch `feature/oc-u01-q05`.
Proof only: no file in `src/`, `public/`, `scripts/`, `planning/` or the register was changed. The only source edits in this
package are the deliberate breaks the red harness itself applies and restores byte for byte (the hashes and the `git status`
are recorded in every red evidence file).

## The row

Acceptance sentence (the register): **Missing required properties fail the selected rule set.**

Owner answer it rests on (ROAD-TO-375-2026-11-04.md, "Update 2026-11-10 (chief): OWNER ANSWERS", questions 8 and 16):

> 8 and 16 (Q-05): the built-in checklists are enough, stated as the app's own.

**What that means, stated plainly: the four rule sets the app ships with - Design handover v1, Cost estimate v1, Alteration
record v1 and Structural mass v1 - are X-Ray's own built-in sets. They are not a published standard, not a buildingSMART IDS
set, not COBie and not LOIN, and the app says so on screen.** Every rule set's line on the screen ends "Source: X-Ray built-in
rule set (not a published standard), edition 2026-10", and every finding carries its rule set's id (IR-DH-01, IR-CE-01,
IR-AR-01, IR-SM-01). Nothing in the app claims to be a published standard.

## Why a re-run was needed

The row's pin (`7e1d0872b`) predates a change to one of its listed files, `src/studio/architect/modelCheck.ts`, at
`363355ca7` (the Q-04 wall-solids hook-in, 2026-11-09). Everything else was re-run unchanged as well, so the whole row is
current on the tip.

## What was run

Dev server of this clone on `http://127.0.0.1:8142/` (vite dev through `scripts/with-app-env.mjs`, so the app runs with the
repository's own `VITE_AUTH_ENABLED=false` and the sign-in feature is off, as the shipped template has it; Node 24.19.0,
headless Chromium through Playwright), real pointer and keyboard events, at desktop 1280x800 and tablet 834x1112. Synthetic
designs only.

**One environment note, because it changed the evidence.** The first runs of this package used the dev server started as
`node node_modules/vite/bin/vite.js dev` (the command the handover names). That bypasses `scripts/with-app-env.mjs`, so
`VITE_AUTH_ENABLED` was not `"false"`, the app asked for an auth session and the development server answered
`/api/auth/get-session` with a 404. The three journeys filter "Failed to load resource" console lines, so they were green
either way, but the green evidence was made on a server that differs from the one the chief's `npm run dev` starts. Every
green run in this package was therefore repeated on a dev server started through the app-env wrapper
(`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8142 --strictPort`), where a probe shows **no** 404.
The five red breaks were run on the first server: they change one line of a module in the browser and do not depend on the
sign-in feature, and the source was restored byte for byte after each.

The three journeys ran on commit `1e2f82194ab6a068b4b317f2a3c687ee046f130d` of this branch (the integration tip `464fdc6f3`
merged in, no rebase, and the U-01 gates commit on top of it). No file in `src/` changed on this branch, so the commit is
the code the run exercised.

1. `browser/q05-information-requirements.mjs` - the row's own journey, copied unchanged from
   `proof/growth/2026-11-05-q05-rerun/browser/` (sha256
   `af1a23059dd79842fc78a56e6732d3bbf35bc45d3782bc4ff16c2cbf270975d8`): **PASS, 18 checks (9 per size), 10 captures, 0 browser
   errors** (`browser/q05-information-requirements.json`).
2. `browser/model-check.mjs` - the Q-04 shared-panel journey, copied unchanged from the same package (sha256
   `e4a5617f26c26305722b07831b2d6ca432afac87b1d9ce0c5cd6ea6f58525f44`): **PASS, 24 checks (12 per size), 6 captures, 0 browser
   errors** (`browser/model-check.json`). The sound demonstration design is still quiet about the geometry ("No problems found
   in 5 walls and 2 rooms"), so the new overlapping-wall-solids finding does not fire on it - the watch the census named.
3. `browser/q05-independent-requirements.mjs` - the independent harness, copied unchanged from the same package (sha256
   `d30792e42f039a5a253c1600c7121d5c6e3d469bf910cdec3ef65754256d1dc2`): **PASS, 124 of 124 checks at desktop 1280x800 and 124 of
   124 at tablet 834x1112 (248), 22 captures, 0 browser errors** (`browser/q05-independent-requirements.json`). It writes its
   own designs and its own list of what each rule set requires, typed by hand; it never reads an expected value back from the
   app. `source.changes` empty at the start and `sourceAtEnd` empty at the end.
4. `browser/q05-breaks.mjs` - the 13 deliberate breaks, each applied by the harness, run at both sizes and restored byte for
   byte. See the red table below.
5. The Q-04 wall-solids journey from `proof/growth/2026-11-09-fix-wall-footprint-overlap`, unchanged (sha256
   `cb7a462db07f3563a817cbf32ced24de92fa62bc8f069a3a6976dbc57587ea46`), with its four fixture files copied beside it so the
   old package is not written to: **PASS, 36 of 36 checks (18 per size), 2 observations, no browser errors**
   (`browser-new/q04-design-faults-q04-regression.json`). The shared panel still finds the five problems of the damaged design
   and the two overlapping wall solids of the offset design, and still goes quiet after the repair and a reload.

## The claims of the row and what carries them

1. *A rule set can be selected.* The chooser is in Checks > Review issues > Information requirements; the four built-in sets
   are chosen with the keyboard, and the selection is read back from `xray:information-requirements:v1:<project>` after every
   choice and after every reload. An unreadable, foreign or unknown selection reads as no selection and never throws.
2. *Missing required properties fail the selected rule set.* Design F, written into the project's stored design, fails each
   rule set with its own count and its own named objects: Design handover v1 3 missing in 3 elements, Cost estimate v1 10 in 6,
   Alteration record v1 7 in 7, Structural mass v1 4 in 4. The harness compares the screen's sentence, every finding's
   requirement id, element id and text, and the order of the findings. The four results are pairwise different, so switching
   rule set changes the result.
3. *The result is the design's, not the harness's.* One defect at a time on the complete design (Phase D, seven defects against
   all four rule sets, 28 cells, two checks each) and the complete design passes all four with the counts the harness computed
   by hand. A person typing the drawing revision changes exactly one finding (Phase B).
4. *It survives a reload.* The chooser, the sentence and the named element ids are the same after a reload, for three
   different rule sets.
5. *It holds at size.* Phase H, 400 walls and 300 slabs with nothing filled in, still completes: "Fails Cost estimate v1: 1500
   required properties are missing in 700 elements." The wall-solids hook-in did not make the read time or the harness timing
   fail - the watch the census named.

## The captures that were opened and read

- `runs/desktop-1280x800/01-design-handover-fails.png` - Checks > Review issues. The Design model check says "No problems found
  in 5 walls and 2 rooms. Also checked: 1 slab and 1 roof." The Information requirements section reads "Rule set: Design
  handover v1", "What a design needs before it is handed to the next consultant or the builder. Source: X-Ray built-in rule set
  (not a published standard), edition 2026-10", "Fails Design handover v1: 1 required property is missing in 1 element." and
  "Project: project address is missing (IR-DH-01, Design handover v1)."
- `runs/desktop-1280x800/03-design-handover-passes.png` - the same section after the address is typed: "Passes Design handover
  v1: all 3 required properties are present in 2 elements."
- `runs/desktop-1280x800/05-cost-estimate-findings.png` - "Fails Cost estimate v1: 15 required properties are missing in 5
  elements." with the per-finding lines ("Wall 1, layer Brickwork: rate per m2 is missing (IR-CE-01, Cost estimate v1).").
- `runs/tablet-834x1112/05-cost-estimate-findings.png` - the same at 834x1112; the list shows more of the 15 findings.
- `runs/desktop-1280x800/01-sound-design-no-problems.png` - the Q-04 journey: the sound design is quiet ("No problems found in 5
  walls and 2 rooms") and the rule set reads "None selected" with "Choose the rule set this project must meet to check that the
  saved design carries every property it requires."
- `runs/desktop-1280x800/02-five-problems-explained.png` - the damaged design: "5 problems found in 7 walls and 2 rooms",
  each problem explained in words.
- `runs/desktop-1280x800/01-F-design-handover.png` - design F: "Fails Design handover v1: 3 required properties are missing in 3
  elements." with Project: drawing revision (IR-DH-02), Slab B: slab material (IR-DH-03), Slab C: slab material (IR-DH-03).
- `runs/desktop-1280x800/03-F-alteration-record.png` - the same design under Alteration record v1: "Fails Alteration record v1: 7
  required properties are missing in 7 elements." with the seven named objects (South wall, West wall, Window W01, Door D02,
  Slab C, Slab D, Main roof).
- `runs/desktop-1280x800/10-D-two-slabs-same-name.png` - two slabs named Slab X: "Fails Design handover v1: 2 required properties
  are missing in 2 elements." and two identical "Slab X: slab material is missing (IR-DH-03, Design handover v1)." lines.
- `runs/desktop-1280x800/11-H-huge-cost-estimate.png` - Phase H: "Fails Cost estimate v1: 1500 required properties are missing in
  700 elements." with the huge wall list.
- `runs/tablet-834x1112/06-B-typed-revision-design-handover.png` - after the drawing revision is typed, Design handover v1
  drops exactly that finding: "Fails Design handover v1: 2 required properties are missing in 2 elements." with Slab B and Slab C.
- `runs/tablet-834x1112/07-C-complete-cost-estimate-passes.png` - the complete design: "Passes Cost estimate v1: all 22 required
  properties are present in 10 elements."

The other captures of the three green journeys (the reload captures, Cost estimate and Structural mass under design F, the
typed revision, the complete design, the one-defect-at-a-time captures and their tablet twins) are in the package with their
sha256 in each JSON. The red runs' captures are under `runs-red-*/`.

## The red table

Each break is applied by the harness itself to one source line, run at both sizes and restored byte for byte; the sha256 of
every touched file and the `git status` are recorded in every red evidence file, and `git diff -- src` is empty after each
break. The set of checks each break must break is computed by the harness from each check's own metadata, before the run.

| Break | Layer | Red result at 1280x800 | Red result at 834x1112 | The unit suite caught it |
|---|---|---|---|---|
| `missing-never` (the missing-property rule finds nothing missing) | rule | 47 failed, 47 expected, 0 missing, 0 unexpected | 47 failed, 47 expected, 0 missing, 0 unexpected | yes |
| `blank-string-present` (an empty or blank string counts as present) | rule | 31 failed, 31 expected, 0 missing, 0 unexpected | 31 failed, 31 expected, 0 missing, 0 unexpected | yes |
| `choose-first` (choosing any rule set selects the first one) | selection | 62 failed, 62 expected, 0 missing, 0 unexpected | 62 failed, 62 expected, 0 missing, 0 unexpected | no (the browser catches it) |
| `selection-stored-wrong` (the first rule set is stored whichever was chosen) | selection | 9 failed, 9 expected, 0 missing, 0 unexpected | 9 failed, 9 expected, 0 missing, 0 unexpected | no (the browser catches it) |
| `panel-hides-findings` (the count is shown, the findings are not listed) | panel | 25 failed, 25 expected, 0 missing, 0 unexpected | 25 failed, 25 expected, 0 missing, 0 unexpected | no (the browser catches it) |

One break in the first driver run was stopped by hand and is NOT evidence: `null-present` was killed while its browser journey
was still running (the time the session had was better spent on the selection and panel layers, one red run per claim). The
driver noticed that the source was still changed, put the files back from the bytes it had read at the start and stopped; the
record of that is `browser/q05-breaks-run.log`. `git diff -- src` is empty now, and the `null-present` break is listed here as
NOT RUN at this tip. The other six breaks (the four rule breaks above, `undefined-present` and `void-layers-checked`) were
red at both sizes in the 2026-11-05 package on the same harness bytes
(`d30792e42f039a5a253c1600c7121d5c6e3d469bf910cdec3ef65754256d1dc2`); they were not re-run here because each of them takes
about eighteen minutes of browser time at both sizes, and the tip change since that package
(`src/studio/architect/modelCheck.ts`, the Q-04 wall-solids hook-in) touches none of the four files the breaks change.

## What is NOT proved

- The categories cover the authored architectural design only: not drawings, not takeoff items, not imported models.
- Presence only: a property is missing or present; a rate of zero is present. No value range and no unit check.
- The selection is a browser preference, is not in the backup and is not per person.
- An empty design passes the checked sets with the wording "all 0 required properties are present in 0 elements" (a wording
  observation the owner has not asked to change; not a defect against the acceptance sentence).
- At 834 px the Readiness card button overlaps the ENTITY DECISIONS label (cosmetic, pre-existing, outside this row).
- The unit tests do not catch four of the thirteen breaks (choose-first, selection-stored-wrong, panel-says-pass,
  panel-hides-findings); the browser journey catches all four. A panel unit suite would be a new file the chief registers.
- Development-browser evidence on this PC only. No production build, no native or hardware claim. Jev review is pending.

## The gates

See `gates/`. The chief re-runs them on the merge.
