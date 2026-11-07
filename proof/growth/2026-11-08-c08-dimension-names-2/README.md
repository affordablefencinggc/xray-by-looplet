# C-08 follow-ups: one convention for every name on a Transform card

The chief's two follow-ups of 2026-11-08 ("looseDimensionNotes" and "the element a refusal says the dimension follows"), widened by his "one convention for every name on these cards": the element in `looseDimensionNotes` too, test first for each. The first delivery (the two sentences that name a free dimension, `proof/growth/2026-11-08-c08-dimension-names/README.md`) is in wave 104.

Branch `feature/fix-dimension-names-2-1108` in the clone `C:\repos\xray-engine-w-editor`: made from my delivered tip db8e9eeb7 and brought to the wave 104 integration tip 610f2540f by fast-forward (no rebase; that tip changes no file under `src/`), then the code commit a8c7f4d89, then this proof, then the C-12 analysis as a commit of its own. Source files changed: **`src/studio/architect/transforms.ts` (10 insertions, 9 deletions) and `src/studio/architect/transforms.test.ts`**. Nothing else under `src/`.

## 1. What changed

Every `entityLabel` call in `transforms.ts` is now `placedLabel` (`affectedNames.ts`: the name an object has of its own, or its kind and where it is, never the kind alone) and the `entityLabel` import is gone. The words change only where an object carries just its kind:

| Sentence (`transforms.ts`) | The name | Before | After |
|---|---|---|---|
| `<dimension> is not attached to <element> and stays where it is.` (the note for a dimension picked on an element but attached to nothing, line 161) | the free dimension | Free dimension is not attached to Wall 1 and stays where it is. | Free dimension from 0, 0 to 9000, 0 is not attached to Wall 1 and stays where it is. |
| the same | the element it was picked on | ... is not attached to Reference circle and stays where it is. | ... is not attached to Reference circle at 2000, 4000, radius 500 and stays where it is. (a line: Reference line from 1000, 1000 to 3000, 1000) |
| `<dimension> follows <element>, which is not selected, so it stays where it is. ...` (the refusal, line 142) | the element it follows | ... follows Reference circle, which is not selected ... | ... follows Reference circle at 2000, 4000, radius 500, which is not selected ... |
| `<dimension> moves with its wall, <wall>, which is not selected ...` and `... is copied with its wall ... so it was not copied.` (line 126) | the hosted dimension | Dimension moves with its wall, Wall 1, which is not selected, so it stays where it is. | Dimension of Wall 1, offset -650 moves with its wall, Wall 1, which is not selected, so it stays where it is. |

Unchanged on purpose: a door or window (it has its own tag), a roof, a grid line and a wall keep the names they have of their own, and the free-dimension sentences of the first delivery stay as they were. Before, two free dimensions on one wall gave two identical "is not attached" sentences, and two hosted dimensions on one wall gave two identical "moves with its wall" sentences; now each is told apart. A comment above the import says the convention.

## 2. Test first (unit), `tests/`

| Step | Output | Result |
|---|---|---|
| New expectations written, `transforms.ts` as merged | `red-1-old-code.out.txt` | `transforms.test.ts`: 21 tests, **6 failed**: the "not attached" expectation at line 49 (the dimension), the hosted-dimension expectation at line 110, and the four new tests (the loose note's dimension and element; the element a refusal follows; the hosted dimension; the convention guard) |
| Code changed | `green-1-transforms.out.txt` | 21/21 |
| Every suite that uses `transforms.ts` (17 files: `affectedNames`, `blocksIntegration`, `copyLifecycleNote`, `draftingCurves`, `drawingLayers`, `notesIntegration`, `parameters`, `parametersLength`, `parametersOutlines`, `transformCarriedRoofs`, `transforms`, `transformsRich`, `transformsToLevel`, `wallRelations`, `bulkPreviewMounts`, `transformPanelLabels`, `freeDimensions`) | `green-2-neighbouring-suites.out.txt` | 164/164 |

The four new tests: (1) two free dimensions on one wall are told apart in the "not attached" note, and a circle and a line the dimension was picked on are named by where they are; (2) a dimension that follows a circle's centre and an arc's centre, or a line's end, is refused alone with the element named by where it is, and with the elements selected as well nothing is said; (3) two hosted dimensions on one wall, selected without it, are told apart in a move and in a copy; (4) a guard: `transforms.ts` contains no `entityLabel` call and does not import it, so a new sentence cannot name an object by its kind only by mistake.

**Deliberate breaks** (`tests/expect-red.mjs`, `expect-red.out.txt`, `red-mutations.txt` and `.json`): twelve, one at a time against the changed `transforms.ts` (one is two edits), each restored byte for byte (SHA-256 compared), run against `transforms.test.ts`, `transformsToLevel.test.ts`, `transformsRich.test.ts` and `transformCarriedRoofs.test.ts` (51 tests). "Named by its kind only again" is simulated by cutting everything from the first " at ", " from " or " of " off the label. All twelve are caught:

| Break | Tests that fail |
|---|---|
| the hosted dimension in "moves with its wall" is named by its kind only again | 2 (the line 110 test, the new hosted test) |
| the loose note names the dimension by its kind only again | 2 (the line 49 test, the new loose test) |
| the loose note names the element by its kind only again | 1 (the new loose test) |
| the refusal names the element the dimension follows by its kind only again | 1 (the new followed-element test) |
| the refusal names the dimension by its kind only again | 4 |
| the copy note names the dimension by its kind only again | 2 |
| the loose note names the element where the dimension should be | 2 |
| the loose note names the first free dimension of the design whichever one it is about | 1 (the new loose test) |
| the refusal names the dimension where the element it follows should be | 4 |
| the hosted note names the first hosted dimension of the design whichever one it is about | 1 (the new hosted test) |
| the loose note loses its last words ("and stays where it is") | 2 |
| a card sentence names a grid line with the plain kind-only function again (the output is unchanged) | 1: **only the convention guard** |

## 3. Browser: richer and dimensions, re-run

The chief asked for `richer` and `dimensions` to be re-run and the derived harness diff kept. `browser/c08-dimensions.mjs` is a **byte-identical copy** of the derived harness of the first delivery (`proof/growth/2026-11-08-c08-dimension-names/browser/c08-dimensions.mjs`, SHA-256 starts 645d2309dbbe); it is a derived copy of the merged original scenario, not the original, and `browser/diffs/c08-dimensions.mjs.diff` is the exact `diff -u` against that original (9 lines added, 3 removed: the same hunks as the first delivery). It runs from a folder of its own so that the merged package's evidence is not overwritten.

Result (`browser/c08-dimensions.out.txt`, `.json`): `richer` 32/32 and `dimensions` 40/40 at desktop 1280x800 and at tablet 834x1112; "PASS: all checks held", exit 0. Headless Chromium, real pointer and keyboard events, one browser job on my dev server (port 8127, restarted after the merge, stopped afterwards by an identity check); `git status -- src` clean afterwards.

**What this does and does not show.** The harness was not changed because nothing it asserts changed: S2 and S3 assert the sentences about a dimension that follows a WALL, and a wall has the same name under both functions. The new words (the loose note, a circle, an arc or a line a dimension follows, the hosted dimension) are **not reached by this scenario or by any browser journey the C-08 row cites**; they are proved by the unit tests of section 2 only. The break runs of the harness (eight against `transforms.ts`) were not repeated: none of its checks changed. A scenario that drives those cards in a browser (a loose dimension, a dimension that follows a circle, two hosted dimensions on one wall) would be new proof-only work; say the word.

## 4. Gates (`gates/`) and expiry

On the code commit a8c7f4d89 (a clean tree apart from untracked proof files), one after another in this clone:

| Gate | Result | File |
|---|---|---|
| `npx tsc --noEmit` | exit 0, no output | `gates/tsc.out.txt` |
| `node scripts/run-src-tests.mjs` | 6297 tests, 6296 pass, 1 skipped, 0 fail, exit 0 (no suite added; the four new tests are in `transforms.test.ts`, already in the manifest) | `gates/run-src-tests.summary.txt` |
| `npm run build` | exit 0; the `.vercel` it wrote did not exist before and was removed | `gates/build.tail.txt` |
| planning suites | the handover's five files 34/34; all nine files under `planning/` 70/70 | `gates/planning.summary.txt` |

**Expiry.** `node scripts/proof-expiry.mjs --register` on the committed code: 25 verified rows, 25 current, 0 expired, 0 unpinned; 75 other ticked rows, 75 current, 0 expired (`gates/proof-expiry.out.txt`). The files are the same as the first delivery's: `transforms.ts` is listed by C-08 and PH-01 and `transforms.test.ts` by PH-01 (all unticked, so the check shows them stale: expected); the package code lists in `rows.mjs` name neither.

## 5. What I opened and what I relied on

- Opened: the green run's captures `07-free-dimension-alone-refused.png` (desktop) and `09-free-dimensions-only-copy.png` (tablet): both cards read as in the first delivery. The rest of the browser captures I rely on the harness checks for.
- Not opened because they do not exist: no capture shows the new words; section 3 says so.
- Read: every line of `transforms.ts` that names an object (all eight former `entityLabel` calls), the tests that assert these sentences (unit, `transformCarriedRoofs.test.ts`) and every browser harness under `proof/growth` that asserts one (none asserts a changed sentence; `transforms.mjs` asserts `D02 moves with its wall`, a door, which keeps its own tag).

## 6. For the chief

- **Register.** The C-08 row (register line 133) says "NOT done, two more placedLabel calls, GO given in wave 104: looseDimensionNotes ..."; this delivery does both and one more (the hosted dimension, from "one convention for every name"), so that clause is superseded. `public/industry-coverage/` is generated from it. I touched no shared file.
- **Suites to register:** none.
- **Expiry on the committed tip:** 0 expired (above); I re-ran it on the final tip before delivering (the message says the result).
- **Owner questions:** none from this piece.
- **Not pushed.** Fetch from the clone `C:\repos\xray-engine-w-editor`, branch `feature/fix-dimension-names-2-1108`; the C-12 analysis is the commit after this one.
