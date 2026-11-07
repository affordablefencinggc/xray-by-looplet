# C-08: two sentences of the Transform card name a free dimension by where it is

The chief's go of 2026-11-08 (recorded in ROAD as "not a question"): the two sentences of the Transform card that named a free dimension by its kind only ("Free dimension follows Wall 1 ...", "Free dimension was copied as fixed points ...") now name it by where it is, as the rows of the same card already do (the U-10 naming, `placedLabel` in `affectedNames.ts`). I found the two in the C-08 S1 to S4 delivery (`proof/growth/2026-11-07-c08-dimensions/README.md`, observations).

Branch `feature/fix-dimension-names-1108` in the clone `C:\repos\xray-engine-w-editor`, made from the integration tip fdddc307e (merged by fast-forward, no rebase), code commit 50fd2d468. Source files changed: **`src/studio/architect/transforms.ts` (3 insertions, 2 deletions) and `src/studio/architect/transforms.test.ts`**. Nothing else under `src/`.

## 1. What changed

| Sentence | Before | After |
|---|---|---|
| `sort()`: a free dimension selected without what it follows (`transforms.ts:141`) | Free dimension follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it. | Free dimension from 0, 0 to 9000, 0 follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it. |
| The copy of a free dimension whose element was not copied (`transforms.ts:332`) | Free dimension was copied as fixed points, because the element it follows was not copied. | Free dimension from 0, 0 to 9000, 0 was copied as fixed points, because the element it follows was not copied. |

The code: `import { placedLabel } from "./affectedNames.ts";` and `entityLabel(p, d.id)` -> `placedLabel(p, d.id)` in those two sentences, one call each. The copy notes are a `Set`, so before this change two free dimensions copied without their wall gave ONE sentence (the same words twice collapse) and the card could not say how many had lost their wall; now each gets its own.

**Left as it was (not ordered):** `looseDimensionNotes` (`transforms.ts:160`, "Free dimension is not attached to Wall 1 and stays where it is.") also names a free dimension by its kind only; `transforms.test.ts:49` asserts it exactly and no browser harness asserts it. And `entityLabel(p, stuck.id)` in the first sentence names the element the dimension follows: a wall has its own name, a circle or an arc would still read by its kind. Each is one more `placedLabel` call if the chief wants it.

## 2. Test first (unit), `tests/`

| Step | Output | Result |
|---|---|---|
| New expectations written, `transforms.ts` untouched | `red-1-old-strings.out.txt` | `transforms.test.ts`: 17 tests, 2 failed (the C-08 follow test, and the new test that tells two free dimensions apart), 15 passed. Each stops at its first failing assertion, the refusal sentence |
| Only the refusal sentence fixed | `red-2-sort-fixed-copy-not.out.txt` | 3 failed: the two copy assertions, and `transforms.test.ts:365` ("C-08 with C-12: a dimension that follows a wall is not moved on its own ...") which asserted the OLD refusal sentence and which my first search had missed |
| Line 365 updated to the new words | `red-3-sort-fixed-copy-not-line365-updated.out.txt` | 2 failed: only the copy sentences |
| Both fixed | `green-1-transforms.out.txt` | 17/17 |
| Neighbouring suites that use `transforms.ts` | `green-2-neighbouring-suites.out.txt` | 10 files, 89/89 (`transforms`, `transformsToLevel`, `transformsRich`, `transformCarriedRoofs`, `affectedNames`, `bulkPreviewMounts`, `wallRelations`, `copyLifecycleNote`, `transformPanelLabels`, `freeDimensions`) |

For `transforms.test.ts:365` the "red before the fix" is shown by the deliberate breaks below, not by a run before the code change (the assertion was found when the first fix turned it red); break 1 and 3 fail it.

**Deliberate breaks** (`tests/expect-red.mjs`, output `expect-red.out.txt`, `red-mutations.txt` and `.json`): eight, one at a time against the fixed `transforms.ts`, each restored byte for byte (SHA-256 compared), run against `transforms.test.ts`, `transformsToLevel.test.ts` and `transformsRich.test.ts`. All eight are caught:

| Break | Tests that fail |
|---|---|
| the refusal names the dimension by its kind only again | 3 (the C-08 follow test, the new test, the line 365 test) |
| the copy note names it by its kind only again | 2 (the C-08 follow test, the new test) |
| the refusal names the wall it follows instead of the dimension | 3 |
| the copy note names the element it followed instead of the dimension | 2 |
| the refusal names the first free dimension of the design whichever one it is about | 1 (only the new test: two dimensions) |
| the copy note names the first free dimension of the design whichever one it is about | 1 (only the new test) |
| the refusal loses its advice ("Select that too, or stop ...") | 2 |
| the copy note loses its reason | 3 |

## 3. Browser: the dimensions scenario of the C-08 delivery

The scenario asserts both sentences (S2 and S3 of `proof/growth/2026-11-07-c08-dimensions/browser/c08-dimensions.mjs`).

**The ORIGINAL, run once against the changed code** (`proof/growth/2026-11-08-c08-dimension-names-original/browser/`: a byte-identical copy, SHA-256 starts c33ed4103983, in a folder of its own so that running it could not overwrite the merged package's evidence): `richer` 32/32 at both sizes; `dimensions` **39/40 at both sizes**, the one failing check being S2 "the attached free dimension alone cannot be moved: the card says it follows Wall 1 ..." (its old regular expression no longer matches). The recorded card text is the new sentence ("Free dimension from 0, 0 to 9000, 0 follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it. Nothing selected can be changed on its own ...") at desktop and at tablet. The other string, S3, checks only the tail of its sentence by regular expression ("was copied as fixed points, because the element it follows was not copied"), so it still passed: it did not notice the naming at all. Output `c08-dimensions.out.txt`, evidence `c08-dimensions.json`.

**The DERIVED copy** (`browser/c08-dimensions.mjs`, this folder; it is a derived copy, not the original; `browser/diffs/c08-dimensions.mjs.diff` is the exact `diff -u`, 9 lines added, 3 removed): two checks changed and two breaks added, nothing else.
- S2 now expects "Free dimension from <a> to <b> follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it." where `<a>` and `<b>` are read from the stored record of the dimension (`attached.a`, `attached.b`), not from the app.
- S3 now expects the whole sentence, with the same place, "Free dimension from <a> to <b> was copied as fixed points, because the element it follows was not copied." (it was tail-only before).
- Two breaks added to the break table: the naming goes back to the kind only in the refusal, and in the copy note. The six breaks of the dimensions scenario and the scenario `richer` are as they were.

**The derived copy, green** (`browser/c08-dimensions.out.txt` and `.json`): `richer` 32/32 and `dimensions` 40/40 at desktop 1280x800 and at tablet 834x1112; "PASS: all checks held", exit 0. Headless Chromium, real pointer and keyboard events, one browser job at a time on my dev server (port 8127, restarted after the merge, stopped afterwards by an identity check).

**The derived copy against its breaks** (`browser/c08-dimensions.red.out.txt` and `.red.json`, run with `--expect-red --scenario=dimensions`): eight breaks (the scenario's six and the two naming breaks), each written into `src/`, run at both sizes and restored (`git status -- src` is clean afterwards). **16 of 16 runs red**, "every break was caught", exit 0. The same checks fail at both sizes:

| Break | Checks that fail |
|---|---|
| a transform moves only the first point of a free dimension | S1 move, rotate and scale readings, S2 Apply of the fixed one (36/40) |
| a scale also scales the offset of a free dimension | S4 (39/40) |
| the copy of an attached free dimension keeps following the ORIGINAL wall | S3 copy follows the copy of its wall (39/40) |
| a copy whose wall was not copied keeps its anchors | S3 Apply, S3 plan prints (38/40) |
| a free dimension selected without its wall is no longer refused | S2 alone-refused (39/40) |
| a free dimension no longer follows its wall | S2 Wall 1 card, S2 Apply (38/40) |
| **the refusal names a free dimension by its kind only again** | **S2 alone-refused, and only that** (39/40) |
| **the copy note names a free dimension by its kind only again** | **S3 card, and only that** (39/40) |

The captures of the green run are in `runs/`; the captures of the break runs are in `runs-red/` and each break overwrites the last, so they show the last break to reach each step. The failing ORIGINAL run's captures are in `proof/growth/2026-11-08-c08-dimension-names-original/runs/`; its failing step (07) is also copied to `runs-red/` there so that the screenshot library files it as red.

## 4. Gates (`gates/`) and expiry

On the code commit 50fd2d468 (a clean tree apart from untracked proof files), run one after another in this clone:

| Gate | Result | File |
|---|---|---|
| `npx tsc --noEmit` | exit 0, no output | `gates/tsc.out.txt` |
| `node scripts/run-src-tests.mjs` | 6293 tests, 6292 pass, 1 skipped, 0 fail, exit 0 (no suite added: `transforms.test.ts` was already in `scripts/src-test-files.json`) | `gates/run-src-tests.summary.txt` |
| `npm run build` | exit 0; the 317 MB `.vercel` it wrote did not exist before my build and was removed afterwards | `gates/build.tail.txt` |
| the planning suites of `NEXT-CHAT-HANDOVER.md` | 34/34 | `gates/planning.summary.txt` |

**Expiry.** `node scripts/proof-expiry.mjs --register` on the committed tip: 25 verified rows, 25 current, 0 expired, 0 unpinned; 75 other ticked rows, 75 current, 0 expired (`gates/proof-expiry.out.txt`). `transforms.ts` is listed by C-08 and PH-01 and `transforms.test.ts` by PH-01 (all three unticked, so the check shows them stale: expected); the package code lists in `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` name neither file.

## 5. What I opened and what I relied on

- Opened: the derived green run's captures `07-free-dimension-alone-refused.png` and `09-free-dimensions-only-copy.png` at desktop 1280x800 and at tablet 834x1112 (the two cards that carry the new sentences; they read in full and wrap cleanly at 834 px). Everything else in the browser runs (the other captures, the failing original run's captures, the break runs' captures) I rely on the harness checks for, not on having looked.
- Read: `transforms.ts` (`sort`, `looseDimensionNotes`, the copy), `affectedNames.ts`, the scenario's two checks, the register's C-08 row and where it quotes the old sentences.
- The red runs' captures (`runs-red/`) are overwritten by each break, so they show the last break to reach each step, not every break.

## 6. For the chief

- **Register and catalogue.** The C-08 row (register line 133) and `public/industry-coverage/catalogue.json` and `index.html` (generated from it) quote the two old sentences as an observation ("name a dimension by kind only"); they now describe the previous behaviour. I touched no shared file.
- **Suites to register:** none.
- **Not done, one `placedLabel` call each, say the word:** `looseDimensionNotes` and the element a refusal says the dimension follows (section 1).
- **Owner questions:** none from this piece.
- **Not pushed.** Fetch from the clone `C:\repos\xray-engine-w-editor`, branch `feature/fix-dimension-names-1108`.
