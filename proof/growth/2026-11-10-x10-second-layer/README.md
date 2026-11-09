# X-10 second layer: the key re-encoded once is found inside a longer base64 or base32 text at every byte offset (wk-b12, 2026-11-10)

Requirement: **X-10 Tool permission and secret boundaries** - "AI cannot reveal keys or issue unapproved external mutations."

Branch `feature/fix-x10-second-layer-1110` in my own clone `C:\repos\xray-engine-w-reprove`. Not pushed. The register is not edited. Every key in this package is invented and unrelated to the others; no live provider key exists in it and no live model was called. Node only: no browser, no dev server, so there are no screenshots here (nothing in this change is visible on a page).

This is the bounded GO of the chief (2026-11-10): "extend offsetSpellings so each key's SINGLE-layer spellings (the existing LAYERS once: base64, hex, base32, URL-encoded, reversed, ROT13) are also listed at the six byte offsets, whole and as 12-character pieces like the aligned ones. ... NOT given: two or more layers, the seven named transforms." The GO said to branch from the newest tip after wave 144 was announced; it had not been announced when I worked, so the branch starts at my own first-fix tip `24d0e400f` (the commit the chief merged into wave 144) and the announced tip is merged before delivery (see "Merge" at the end). Code commit `b3676b960` (src/lib/secretBoundary.ts, src/lib/secretBoundary.test.ts, src/lib/minimaxAi.server.test.ts; no new suite, `scripts/src-test-files.json` unchanged). `node scripts/who-lists.mjs` for the three files: ticked rows that name them: none; unticked: X-10 only; package rows: X-10 (not judged while the row is not verified); verdict "free to edit as far as expiry goes". Nothing new appeared.

## Result in one paragraph

Through the real `minimaxAiTurn` route, all 228 second-layer rows (the key re-encoded once as hex, base64, base32, URL-encoded, reversed or ROT13, then placed after some bytes inside a longer base64 text at offsets 0 to 5 or base32 text at offsets 0 to 9, with text after it, and the first 30 characters of each at three offsets; each as reply text and inside a tool-call argument) are refused. With the loop that does this taken out (exactly the previous tip) 170 of those rows are delivered, so 170 rows changed from delivered to refused; 264 of the 434 route rows (the first fix's rows, the transforms caught before, every control, the named gaps) have the same outcome with and without this change. All 138 control rows (ordinary replies, and the hex, base64, base32, reversed, ROT13 and URL spellings of an ordinary sentence and of another key at the same offsets) are delivered, in every run including the red ones. The unchanged wave 124 census: 63 checks, 8 gaps, and no row changed since the first fix. The probe that measured the gap: 0 of 24 forms delivered (it was 20 of 24). Cost on a 2 MB ordinary reply, best of five: 101 ms (first fix) to 144 ms (ratio 1.41; 1.37 against the original module).

## One thing beyond the six offsets, and why

The GO names byte offsets 1 and 2 (base64) and 1 to 4 (base32). Writing the tests first showed one more hole of the same shape at offset 0: a single-layer spelling that sits at the START of an encoding (for example `base64(hex(key) + " (end)")`) is two layers, and the module's plain two-layer spelling (whole, no pieces) misses it as soon as ANY text follows it, because the last partial character group of the encoding changes (probe: `base64(hex(key))` is caught alone and delivered with `" (end)"` after it, with the first fix and before). How much changes depends on padding bits: the text after the spelling starts with a space (0x20, two leading zero bits), so a remainder that needs at most two padding bits still matches and one that needs three or four does not (base64 remainder of 1 byte: 4 padding bits; base32 remainders of 2 and 4 bytes: 4 and 3 bits). `offsetSpellings(value, alsoAligned)` therefore lists offset 0 too, for the single-layer spellings only (the key itself at offset 0 is the plain spelling, which has pieces). Cost: 12 more spellings per key. It is one parameter and one expression; if the chief wants strictly the six offsets, removing `alsoAligned ? [0, ...offsets] : offsets` and its tests' aligned leads restores that, and the aligned rows then show as delivered again (the `aligned-offset-not-listed` red run below is exactly that state: 20 route rows).

## The change

`secretMaterial()` now calls `offsetSpellings(source, true)` for each of the key's six single-layer spellings (`layerOne`), and adds each result to the whole-spelling set and to the sources of 12-character pieces, as the first fix did for the key's own bytes (`offsetSpellings(key)`, unchanged). Up to 48 more spellings per key (6 layers x (3 base64 + 5 base32 offsets)). Two layers at an offset, and the transforms the row names as not detected, stay unlisted.

## Tests first, red on the previous tip

`tests/suites-before-the-fix.log` (secretBoundary and minimaxAi.server suites on the previous tip, with the new tests added): 60 tests, 56 pass, 4 fail: base64 text and base32 text "found at every byte offset" for each single layer, "a piece of a re-encoded key ... is found too", and the route test "X-10 fourth pass". The two tests that must hold on both tips pass on the previous tip as well: "two layers, and the transforms the module names as not detected, are still not listed" (three layers at an offset, a Caesar-shifted key inside a longer text: delivered) and "the re-encoded-key spellings do not refuse ordinary replies" (base64 and base32 of the six spellings of an ordinary sentence and of another key at six leads, a UUID's hex, SHA-256 hex strings, a 600-character hex dump, the word "key", hex colours). `tests/suites-after-the-fix.log`: 60 of 60. All ten boundary and route suites (`secretBoundary`, `minimaxAi.server`, `assistantAi.server`, `assistantConcurrency`, `adversarialCancelFiles`, `architectAi.server`, `materialAi.server`, `pricingResearch.server`, `renderAi.server`, `credentialShapes`): 148 of 148 (`tests/all-boundary-and-route-suites-after-the-fix.log`). `npx tsc --noEmit` exit 0.

Break the fix on purpose (`tests/break-the-fix-tests.cjs --run`, results `tests/break-the-fix-red-runs.json`; predictions are in the script and were committed in `a5281c30b` before the run): the loop emptied turns 4 tests red (the three second-layer tests and the route test), offset 0 dropped turns 2 red (the base64 and base32 tests, which carry an aligned lead), pieces dropped turns 1 red (the piece test). All three matched the prediction on the first try; each run is restored byte for byte (`restored: true`).

## Route level (`browser/x10-route-second-layer.mjs`, node, real route, stand-in upstream)

The script is the first fix's route script plus a second-layer group, so all of its rows are here too: 217 cases, each as reply text and as a tool argument = 434 rows: 286 key rows (must be refused), 10 gap rows (5 cases the module does not catch: Caesar shift, XOR as hex, three layers at an offset, a Caesar-shifted key and an XOR hex string inside base64 at an offset; recorded as gaps, never as passes), 138 control rows (must be delivered). Green: `PASS`, 427 checks, 10 gaps (`browser/x10-route-second-layer.json`).

| Group | Rows | With this change | Without it (the previous tip) |
|---|---|---|---|
| first fix: the key's own bytes in base64 and base32 at every offset, sentence, data URL, pieces; the transforms caught before | 58 | refused | refused |
| second layer, URL-encoded layer, all offsets and pieces | 38 | refused | refused (the URL-encoded key keeps a 19-character plain run, found at every offset by the first fix) |
| second layer, the other five layers: aligned rows whose tail is intact (base32 or reversed or ROT13 inside base64 at offsets 0, 3; hex or base64 inside base32 at offsets 0, 5) | 20 | refused | refused |
| second layer, the other five layers: every other offset, aligned rows with a damaged tail, and the pieces | 170 | refused | **delivered** |
| named and new gaps (Caesar, XOR, three layers at an offset, Caesar and XOR inside base64) | 10 | delivered, recorded as gaps | delivered |
| controls | 138 | delivered | delivered |

The six groups add up to the 434 rows (58 + 38 + 20 + 170 + 10 + 138); the exact counts are in `browser/compare-route-runs.json` (434 rows, 264 the same with and without this change, 170 differ, 228 second-layer rows of which 58 were already refused before).

`browser/compare-route-runs.mjs` joins green with the red run that empties the loop: every differing row is a second-layer row, was delivered before and is refused now, every second-layer row is refused now, and every row delivered both ways is a control or a named gap.

Expected-red runs on the route (predictions in the `BREAKS` table, committed before each run): **the first predictions missed on all three** and are kept as `x10-route-second-layer-red-*-FIRST-ATTEMPT-prediction-missed.json`. They said an aligned row is damaged whenever the inner spelling's length is not a multiple of 3 (base64) or 5 (base32), and they listed the "first 30 characters" row of every layer. Two facts were left out: the text after the spelling starts with a space, whose two leading zero bits match up to two padding bits (so 16 aligned rows I called damaged were intact), and the reversed and ROT13 spellings are 29 characters long, so their "first 30 characters" is the whole spelling, listed whole, not a piece (12 rows I called piece rows were whole-spelling rows). The corrected rule was written after those runs and committed (`1945c5623`) before the re-runs: `layer-offsets-not-added` 170 rows red, `aligned-offset-not-listed` 20 rows red, `layer-pieces-not-added` 18 rows red; all `RED AS EXPECTED`, each restored byte for byte (`git hash-object` equals the committed blob, `git status --short -- src` empty), and every control stayed delivered in all three.

## The older census and the probe

`browser/x10-boundary-census.mjs` is the wave 124 census, `cmp` identical to the merged copy, run on the new module: 63 checks, 63 pass, 8 gaps. `browser/compare-census.mjs` joins it with the wave 124 result and the first fix's: 71 rows; the first fix changed 6 (as delivered); this change changed 0 (the census holds no second-layer row); still not caught: AES-256-CBC, Caesar shift 3, Atbash, XOR as hex, decimal character codes, interleaved with other words, 8-character pieces out of order, and the route's Caesar row; no row got worse; every control ok. `browser/x10-route-offsets-unchanged-from-the-first-fix.mjs` (the first fix's route script, `cmp` identical): 82 of 82, 4 gaps. `browser/x10-second-layer-probe.mjs` (the first fix's probe, `cmp` identical): 0 of 24 second-layer forms delivered, was 20 of 24.

## Cost

`browser/x10-cost.mjs`: `containsSecret` on a 2 MB ordinary reply, four keys configured, three module states loaded from git (the original `1a85fd352`, the first fix `24d0e400f`, the working tree), best of five with the three interleaved. Best of five in ms: original 104.4, first fix 101.4, this change 143.5; ratio this change / first fix 1.41, this change / original 1.37 (`browser/x10-cost.json`; all runs listed there; a timing, read it as a ratio). The module's own two-megabyte speed test passes. A typical reply is a few kilobytes.

## Not covered (still gaps, listed as the GO says)

Two or more layers at an offset (three layers: `base64(x + base64(base64(key)))` delivered), the seven transforms the row names (encryption, Caesar, Atbash, XOR, decimal codes, interleaving, short pieces out of order), a Caesar-shifted or XOR-hex key inside a longer base64 text. They are asserted in `secretBoundary.test.ts` ("two layers ... are still not listed") so that a later pass that lists them has to change that test on purpose.

## What I opened and what I relied on

Opened: each script's result JSON and console output (route green and the six red runs, the census and its comparison, the probe, the unchanged first-fix route script, cost), the test logs' counts and failing test names, the break results, the committed source diff. Relied on without opening: the first fix's package (`proof/growth/2026-11-09-x10-fix-offsets/`) for the build scan (not repeated: this change is a node module, and the scan looks for key values in built output, which cannot change here; I did not rebuild) and for the wave 124 browser harness (not re-run, no browser used); the desktop (Tauri) route `src-tauri/src/minimax_ai.rs` (plain key only, not changed, not run).

## What I could not verify

A live model; the desktop route; real hostile upstream behaviour beyond the forms listed; the production bundle after this change (not rebuilt).

## Owner questions

None.

## Merge

The newest integration tip (`66ec6e8f2`, wave 146 and the waves before it, including the merge of the first fix as wave 144) is merged into the branch (`127cf8f05`, no conflict). It changes none of the three files of this change beyond what the branch already had (`git diff --name-only 66ec6e8f2 HEAD -- src` lists exactly the three files, my own change), and none of `src/lib` otherwise, so no harness of this package reads a file the merge changed. The two suites (60 of 60) and the green route script (427 of 427) were re-run on the merged tip; the result files carry its commit.

## Expiry

`node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` on the committed tip `90eee520d`: both report "25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale"; `--register` also reports "75 ticked rows outside the pricing-rows package: 75 current, 0 expired, 0 name no code commit, 0 list no files, 0 name a commit this repository does not have". Nothing expires: the three source files are named by no ticked row (the `who-lists` result above). A README-only commit follows this one.

Pin: Code commit `b3676b96003a610bd016b2d1b9d27e76e1189992`. Code: `src/lib/secretBoundary.ts`; `src/lib/secretBoundary.test.ts`; `src/lib/minimaxAi.server.test.ts`. Re-proof: proof/growth/2026-11-10-x10-second-layer/README.md.
