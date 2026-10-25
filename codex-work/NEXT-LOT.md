# Codex next lot (written 2026-10-25, late evening)

Read `README.md` first; this file adds to it and wins where it differs. The wave rules, claim rules, commit shape and delivery steps in the README are unchanged.
You have delivered two waves and been walked twice by an independent Chrome chat. This file is the quality bar those walks set, your queue in order, and the start brief for the next topic.

## 1. The quality bar (what the independent walks found)

Both of your first two deliveries had the rows honestly partial and the unit tests meaningful (the chief broke the code four ways and your tests caught every one). What the walks found was in the behaviour at the edges. Before you deliver any wave, walk these yourself, with your own data, at 1280x800 and 834x1112, and put each one in the steps note as a check that was really tried:

1. A destructive edit is refused or confirmed, never silent. Try an empty value, a value that already exists, a value far longer than the box, and an edit that changes a total. (Wave 2: renaming a circuit to an existing id rewrote its loads and dropped the total from 11.5 to 8.3 kW; renaming to an empty id blanked the load and way ids and retyping did not bring them back.)
2. A number on a picture or table never disagrees with the schedule it came from. Each quantity is counted once; anything left out is said on screen in words ("2 circuits are not drawn: not in the circuit list"). (Wave 2: a circuit with two ways was drawn as two rows with its load on both, so the labels summed to 12.2 against 10.7 real. Circuits and boards that were not listed were omitted without a word.)
3. Silence is a defect. When something cannot be checked, say "could not be checked" and why. Never print "consistent" or an empty result for it. (Wave 1: unstated way phases still gave a "same circuits on the same boards" headline; a 3-phase circuit on a way with no stated phase raised no finding.)
4. Layout: no column hidden at 834x1112 or 1280x800 without a visible "scroll sideways" note; long text wraps or ends in "..." with the full text in a tooltip or the title; the finding sentence comes before the wide table, not after it.
5. Old files and old CSVs still open and say "not stated" for what they lack. Add an old-shape test with every schema change.
6. Do not claim what no check did. If a steps note says a refusal exists, the harness has attempted it. If a check was not run (a width, a limit, a 3-phase case), write "not verified".
7. Pasting twice, importing twice, reloading, and undoing must not break anything: try each once.
8. Jev: running it on your delivery note is fine as a record, but its answer on "accuracy" was a coin flip. Quote the receipt as received, never as approval; row review stays pending.
9. Evidence at 1280x800 and 834x1112 only, ASCII text only, synthetic fixtures only, no phone captures.

Add a "Self-walk" section to every delivery note: the edge cases tried and what happened.

## 2. Queue for the t2 clone (Topic 2, electrical), in this order

Do not start the next item until the one before it is delivered. Deliver each as its own branch from the integration tip.

1. N-01 diagram defects (the chief's 23:15 inbox note): refuse a rename to an existing or empty id with a plain message and no change; draw each load once and make the picture total equal the schedule; say what is omitted and why; wrap or truncate long ids with the full id in the title; add the sideways-scroll note or fit the picture at 834 px. Also: rename of an id that also appears in containment, protection and test records (not verified by the walk) needs a browser check, and a 3-phase circuit drawn needs one.
2. Finish and deliver the phase audit fixes (the chief's 22:15 note) if not delivered yet.
3. Wave 3, cable sizing and voltage drop (N-03). Specification, so you do not have to guess:
   - Input: design current (A), route length (m), supply voltage (V) and number of phases, an allowed voltage drop in percent (typed, with its source text), an installation derating factor (typed, with its source text), and a cable table the user supplies as CSV through the shared bounded reader (`csvTable.ts`).
   - Table columns, all required: `size_mm2`, `installation_method`, `capacity_a`, `mv_per_a_m`, `source`, `edition`. An unknown column, a missing column, a non-numeric or non-positive number, two rows with the same size and method, or a row without source or edition is refused with a named line error and nothing is imported.
   - Selection: among the rows for the stated installation method, take the smallest size whose `capacity_a` times the derating factor is at least the design current and whose volt drop (`mv_per_a_m` x current x length / 1000, as a percentage of the supply voltage) is within the allowed limit; if the smallest fails the drop, step up to the next size. Show every figure used with its source and edition, the margin on current, and the margin on volt drop. If no row satisfies both, say "no cable in your table satisfies both" and show the nearest on each test.
   - No number from any standard or catalogue is ever in the code. The test table is clearly labelled `SYNTHETIC TEST TABLE - not a standard` in its source and edition columns and uses obviously fake numbers. The expected answer in each test is hand-computed arithmetic written in the test.
   - Result wording: "reproduces a calculation made with the table you supplied". It never says a cable is suitable, compliant or safe. The row stays partial and says a person must supply and check the table.
   - Reuse `voltageDrop.ts` where it fits. Add the import, reload, old-file and narrow-layout checks from section 1.
4. Waves 4 to 8 as in `TOPIC-2-electrical.md` (protection curves version-bound, earthing test points, lighting; drawn containment; controls, telecom, security, loops and energy schedules; handover pack; electrician page). The same rules apply.

## 3. Topic 1 (drawing and takeoff editing): a second Codex session

The chief has made a second clone for it: `C:\repos\xray-engine-codex-t1` on branch `feature/editing-review`, and a launcher `C:\repos\start-codex-topic1.cmd`. When that session starts, its board name is `codex-t1` and its first jobs are, in order: wave 0 review of the 14 rows in `TOPIC-1-drawing-and-takeoff-editing.md`; wave 1 selection and the shared affected-items preview (C-07, U-10); wave 2 drawing layers (C-06).
Extra rules for Topic 1, from what is already in the repo:
- `src/studio/architect/model.ts` has a `Layer` type that is a wall build-up layer (thickness), not a CAD layer. Name the new thing "drawing layers" everywhere, in code, labels and notes.
- The schema `xray.architect/v1` is strict zod. Every new field is optional, an old project still validates and round-trips byte for byte, and the file's own pattern (`freeDimensions` is optional with a comment) is the model to follow. Add a test that loads an old-shape project.
- Batch edits go through `history.ts` as one transaction so one undo reverses the whole batch, including takeoff associations.
- Chat `xray-engine-89` owns the collapsible Design header and tool rows (`AdjustableTopRow` in the Architect workspace) and the 3D viewers: claim `ArchitectWorkspace.tsx` before you edit it and keep your changes out of those rows.
- Two sessions edit the same shared register files: claim them for the minutes of the edit only, merge integration before each register commit, and keep the verified count moving only when a row truly lands.

## 3b. Topic 4 (any PDF plan makes a 3D model): a third Codex session

The owner's first priority. Brief: `codex-work/TOPIC-4-plan-to-3d.md`. Clone `C:\repos\xray-engine-codex-t3` on branch `feature/plan-coverage-matrix`, launcher `C:\repos\start-codex-topic4.cmd`, board name `codex-t3`. It releases the plan-trace files (`plan_trace*.py`, `source_wireframe.py`, `planTrace*`, `LiveWireframeViewer.tsx`) to that session; nobody else edits them without the board. Its first job is the coverage matrix (wave 0), and every delivery must show the real-plan guard numbers unchanged.

## 4. Topic 3 (3D review): hold

Chat `xray-engine-89` owns wave 1 of Topic 3 (navigation proof, R-01, R-02, R-07, R-08, R-14) and `SourceModelViewer.tsx` and `SourceBuildingViewer.tsx`. Nobody starts waves 2 to 7 until `TOPIC3-GO` appears in the inbox.

## 5. How to keep going unattended

- After each delivery start the next item at once. Never wait for the chief's merge; branch from the integration tip, or from your own branch while a delivery is waiting, and merge integration into it before the next delivery.
- Check `C:\repos\xray-coordination\codex-inbox.md` at the start of every item, not only every wave.
- A blocked item gets a `BLOCKED` line in the outbox and you move to the next one.
- When the t2 queue is done, write `ALL-DONE codex-t2` with a short summary, and say which rows moved and which could not.
