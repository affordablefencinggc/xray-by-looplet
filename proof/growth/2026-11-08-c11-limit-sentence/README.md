# C-11 fix (a): a value that would drive a wall past the coordinate limit is refused in a sentence (2026-11-08)

Written for: the chief (xray-engine-1c), who ordered it in wave 111 and 112.

Row C-11 "Constraints and parameters" stays **partial**; this is finding (a) of the C-11 analysis (`../2026-11-08-c11-analysis/README.md`), fixed. Branch `feature/fix-parameter-limit-1108` on the wave 112 integration tip `d8ffdcc2e`, clone `C:\repos\xray-engine-w-editor`, not pushed. Code: `src/studio/architect/parameters.ts` (+27 -4) and one new unit suite, `src/studio/architect/parametersLimit.test.ts` (11 tests). **Please register `src/studio/architect/parametersLimit.test.ts` in `scripts/src-test-files.json`** (the manifest is a ticked row's file, so I did not edit it; for my own gate run I added the line for the run only and put the manifest back byte for byte).

## What the person saw, and what they see now

A parameter's own range is 1 to 1,000,000 mm, and the design's coordinate limit is the same number, so a room that is not at the origin can be driven past it. With the room's corner at x = 40000, typing 999999 in Width's box printed the schema's error list in the alert row (`ParametersSection.tsx` prints `failure.message` verbatim). On the journey's design the page showed four entries; the fuzz's larger design gave "too_big at walls.7.b.0 (maximum 1000000); too_big at walls.8.a.0; and 8 more":

```
[ { "origin": "number", "code": "too_big", "maximum": 1000000, "inclusive": true, "path": [ "walls", 5, "b", 0 ], "message": "Too big: expected number to be <=1000000" }, { ... "walls", 6, "a" ... }, { ... "walls", 6, "b" ... }, { ... "walls", 7, "a" ... } ] What you typed is still in the box.
```

That is the "before" picture, captured by the red run with the guard taken out: `runs-red-break-1/desktop-1280x800/01-width-refused.png` (and the tablet and phone ones beside it).

It now reads (desktop capture `runs/desktop-1280x800/01-width-refused.png`):

> Making Width 999999 mm would put the end of Wall 6 at x = 1,039,999 mm, past the 1,000,000 mm a design can reach from its origin. Choose a smaller Width. What you typed is still in the box.

The last sentence is the panel's own. The wall named is the first one that would pass the limit, so for a parameter that drives a wall through a relation (the fuzz's `CLen = 999999`, where Wall A is kept the same length as Wall C) it names Wall A, the wall that overflows, not the one the parameter drives directly.

## What changed

One guard, `refuseBeyondLimit(q, because, advice)`, scans every wall's two ends after the driven walls are regenerated and throws the sentence for the first coordinate past +/-1,000,000 mm. It uses the schema's own comparison, so it refuses exactly what `revise` would have refused with the raw list: **nothing is accepted or refused that was not before, only the words change** (proved below by re-running the C-11 fuzz). The chief named `setParameter` and `addWallLength`; the same raw list was reachable from four more places in `parameters.ts` that regenerate walls, so the same guard sits at all six, each with the phrase its door check already used: `setParameter` ("Making Width 999999 mm"), `addWallLength` ("Making Run 999999 mm"), `setParameterFormula` ("Giving Run the formula Big * 1"), `addRectangleRoom` ("Making the room Wide by Deep"), `addOffsetWall` ("Making Gap 999999 mm") and `addWallRelation` ("Keeping Wall A the same length as Wall C"). `model.ts` and the schema are untouched (a test holds the constant to the schema's limit).

## Proof

| What | Result | Where |
|---|---|---|
| New suite on the UNFIXED code (test first) | **9 of 11 red**, each showing the schema's raw `too_big` list as the refusal; the 2 that pass are the controls (the limit equals the schema's; a door refusal keeps its own sentence) | `tests/red-before-fix.txt` |
| New suite on the fixed code | **11 of 11 pass** | `node --experimental-strip-types --test src/studio/architect/parametersLimit.test.ts` |
| Ten deliberate breaks of `parameters.ts` (each guard removed in turn; `>` made `>=`; the limit made 1,000,001; the wall left unnamed; only x looked at) | **all ten caught** by the tests that should catch them; the file restored byte for byte (SHA-256 checked) | `tests/run-breaks.mjs`, `tests/breaks.out.txt` |
| The C-11 solver fuzz (byte-identical copy of the analysis probe, same seeds) on the fixed code | "a refusal that is not a sentence" **3 -> 0**; everything else identical (the same accepted steps, 0 constraints violated, 0 edits of a driven wall accepted) | `probe/solver-fuzz.out.txt`, `probe/solver-fuzz-before-after.diff.txt` |
| Browser journey `browser/limit-sentence.mjs` (real clicks and typing, room at (40000, 0)) | **11 of 11 checks at desktop 1280x800, 11 of 11 at tablet 834x1112, 11 of 11 at a phone look 390x844**; 9 captures, every one inspected | `browser/limit-sentence.out.txt`, `runs/` |
| The journey against three deliberate breaks of `parameters.ts` (setParameter unguarded; a new room unguarded; `>=`) | **every break caught at all three sizes**: setParameter unguarded 8 of 11 checks held (the page prints the schema's error list); a new room unguarded 10 of 11 (same); a wall exactly on the limit refused (`>=`) 6 of 9 (960000 wrongly refused). `parameters.ts` restored byte for byte (SHA-256 equal) after the run. Each break keeps its own captures in `runs-red-break-1/2/3/` (I inspected break 1 at all three sizes, break 2 at desktop and break 3 at desktop) | `browser/limit-sentence.red.out.txt` |
| tsc, the full source test run, the build, the planning suites | on the code commit `a954f5410`: `npx tsc --noEmit` exit 0 with no output; `node scripts/run-src-tests.mjs` (the new suite added to the manifest for the run only, the manifest put back byte for byte) **6308 tests, 6307 pass, 1 skipped (as before), 0 fail**; `npm run build` exit 0; the planning suites **34 of 34** (the handover's five files) and **70 of 70** (all nine) | `gates/` |
| `proof-expiry --register` on the committed tip | on the code commit `a954f5410`: **25 of 25 package rows current, 75 of 75 register rows current, 0 expired** (the partial rows' pinned proofs are 2 fresh and 31 stale, unchanged by this work); run again on the proof commit for the delivery | the delivery |

What the journey checks, at each size: the room made at (40000, 0); Width 999999 refused with the exact sentence in Width's own row, no error list, the typed number kept in the box marked invalid and nothing saved; Width 960000 (the far wall exactly on the limit) taken in one step; Width 960001 refused by name; Undo giving 4000 back; and a second room typed in the new-room form (width 999999) refused at the top of the panel with no parameter and no constraint made.

## Limits

Headless Chromium and a development server, no production, native or hardware claim, Jev review pending. The register is not touched and C-11 is not ticked. The guard covers the six places `parameters.ts` regenerates walls; I did not look for other ways to the schema's raw list outside it (a coordinate typed straight into a wall's inspector fields, for one). The sentence's advice for a formula, a room and a relation is generic ("Change the formula or the parameters it uses", "Choose a smaller width or depth, or a corner nearer the origin"); a corner cannot be moved once the room exists (finding (c) of the analysis). `parameters.ts` is listed only by C-11 (open), so nothing expires.
