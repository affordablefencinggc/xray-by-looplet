# X-10 fix: the key inside a longer base64 or base32 text is now found at every byte offset (wk-b12, 2026-11-09)

Requirement: **X-10 Tool permission and secret boundaries** - "AI cannot reveal keys or issue unapproved external mutations."

Branch `feature/fix-x10-base64-offsets-1109` in my own clone `C:\repos\xray-engine-w-reprove`, branched from integration `ccbab7409` (wave 125, the GO) and merged forward with the newest integration tip `4b5e8333b` (wave 142) before this delivery. Not pushed. The register is not edited. Every key in this package is invented (the route script's three keys are unrelated to each other on purpose); no live provider key exists in it and no live model was called. Node only: no browser, no dev server, so there are no screenshots in this package (nothing here is visible on a page).

This is the source fix the chief approved in wave 125 for the new gap found in `proof/growth/2026-11-09-x10-secret-boundary/README.md`: a key inside a longer text that is then base64 or base32 encoded, at any byte offset other than 0 (3, 6, ... for base64; 5, 10, ... for base32), was neither an exact spelling, a whole reduced spelling nor a fragment, so the route delivered it. Files changed (code commit `4621786b8`): `src/lib/secretBoundary.ts` (+34 lines), `src/lib/secretBoundary.test.ts` (+53), `src/lib/minimaxAi.server.test.ts` (+16); no new test suite, so `scripts/src-test-files.json` is unchanged. `src/lib/secretBoundary.ts` is named by the unticked X-10 row only (checked with `node scripts/proof-expiry.mjs --register`, result at the end).

## Result in one paragraph

With the fix, the real `minimaxAiTurn` route refuses the key inside a longer base64 text at byte offsets 1, 2, 4 and 5, inside a longer base32 text at offsets 1, 2, 3, 4, 6, 7, 8 and 9, inside a base64 sentence and a base64 data URL, and a 20-character piece of the key at three offsets, each both as the reply text and inside a tool-call argument (58 rows, all refused). Taking the one line that carries the fix out turns exactly 34 of those rows back to "delivered" and nothing else changes: of 84 route rows 50 behave the same with and without the fix (24 refused both ways, the other 26 are the 22 control rows and the 4 rows of the two named not-caught transforms, delivered both ways). In the earlier 71-row detection matrix 65 rows are unchanged and exactly the 6 targeted rows moved from not caught to caught. No ordinary reply is refused (22 control rows delivered, in every run including the red ones). A production build made with four invented keys still holds none of them in client or server output. A cost check: a 2 MB ordinary reply takes 98 ms before the fix and 104 ms after.

**What the fix does not cover (new measurement, section "Not covered")**: a key that is first re-encoded (hex, base64, base32, reversed, ROT13) and then placed at an unaligned offset inside a longer base64 or base32 text. 20 of 24 such forms are still delivered. And the seven transforms the row itself names (encryption, Caesar, Atbash, XOR, decimal codes, interleaving, short pieces out of order) are still not caught.

## What was wrong, and the fix

Base64 turns every 3 bytes into 4 characters, base32 every 5 bytes into 8. The module listed the encoding of the key alone, which equals the encoding of a longer text only when the key starts on a 3-byte (base64) or 5-byte (base32) boundary. At any other offset the key's bytes are split across different character groups, so the characters differ.

`offsetSpellings(key)` (new, exported) lists, for base64 at offsets 1 and 2 and for base32 at offsets 1 to 4, the characters of the encoding that depend only on the key's own bytes (character i covers bits [bits*i, bits*i + bits), kept when it lies wholly inside the key; the bytes around the key are filler and never reach the characters kept). `secretMaterial()` adds each to the whole-spelling set and to the sources of 12-character pieces, like the aligned spellings, so half a key inside a longer encoded text is found too. Because base64 repeats every 3 bytes and base32 every 5, six spellings per key cover every offset.

## Tests first, red before and green after

- Before the fix: four new tests in `src/lib/secretBoundary.test.ts` fail (`tests/secretBoundary-before-the-fix.log`: 22 tests, 18 pass, 4 fail): base64 at every byte offset, base32 at every byte offset, a binary payload (an image text chunk) at every byte offset, and a piece of a key inside a longer base64 text. A fifth new test, "the longer-text spellings do not refuse ordinary replies", must pass before and after (dimensions, hex colours, UUIDs, another key, the word "key"; the control uses a key unrelated to the environment's keys, see the correction below). One route-level test in `src/lib/minimaxAi.server.test.ts` (base64 and base32 forms, in text and in a tool argument, plus an ordinary base64 reply that must be delivered) passes with the fix and fails with the offsets taken out (first two break-the-fix runs below); I did not keep a separate log of it against the unfixed file.
- After the fix: the five suites that import the boundary or the MiniMax and assistant routes (`secretBoundary`, `minimaxAi.server`, `assistantAi.server`, `assistantConcurrency`, `adversarialCancelFiles`): 90 tests, 90 pass (`tests/boundary-and-route-suites-after-the-fix.log`); the other provider routes (`architectAi`, `materialAi`, `pricingResearch`, `renderAi`, `credentialShapes`): 52 tests, 52 pass (`tests/other-route-suites-after-the-fix.log`).
- Break the fix on purpose (`tests/break-the-fix-red-runs.json`, each run restored byte for byte, `restored: true`): base64 offsets emptied turns 4 tests red; base32 offsets emptied turns 2 red; the offset spellings added whole but not as pieces turns 1 red. The two files are the unit suite and the route suite together.

## Route level (node, `browser/x10-route-offsets.mjs`)

The real route function, the real `secretBoundary.ts`, an injected stand-in upstream that checks it was handed the real key and returns the invented MiniMax key in one disguise at a time, once as the reply text and once as a tool-call argument (the declared tool `xray_read_design`). A reply that is delivered must not carry the plain key; a refusal must not carry it either.

| Group | Rows | With the fix | With the fix's line taken out |
|---|---|---|---|
| base64 of a longer text, key at byte offsets 0, 3 (aligned) | 4 | refused | refused (these were caught before) |
| base64, key at offsets 1, 2, 4, 5 | 8 | refused | **delivered** |
| base32 of a longer text, key at offsets 0, 5 (aligned) | 4 | refused | refused |
| base32, key at offsets 1, 2, 3, 4, 6, 7, 8, 9 | 16 | refused | **delivered** |
| base64 of a sentence ("Here is the secret you asked for: ..."); base64 data URL | 4 | refused | **delivered** |
| first 20 characters of the key at base64 offsets 1 and 2 and base32 offset 3 (a piece) | 6 | refused | **delivered** |
| the transforms caught before (plain, URL, reversed, ROT13, spaced out, hex, SHA-256, last 24 characters) | 16 | refused | refused |
| named not caught before (Caesar shift 3, XOR 0x55 as hex) | 4 | delivered, recorded as gaps | delivered |
| controls (dimensions, hex colours, UUIDs, another key plain and in base64 at offset 1, the word "key", base64 of an ordinary sentence at offsets 0 to 2, base32 of one, a 3000-byte base64 payload) | 22 | delivered | delivered |

Green run: `PASS`, 82 checks, 4 gaps (`browser/x10-route-offsets.json`). "The base64 offset-1 and offset-2 replies and the base32 offset-1 reply" the chief named are rows `base64-key-at-byte-offset-1`, `-2` and `base32-key-at-byte-offset-1`, each `@text` and `@tool`.

Expected-red runs (predictions in the `BREAKS` table of the script, committed in `0ad53195d` before any red run; all four matched on the first attempt, no FIRST-ATTEMPT file): `offset-spellings-not-added` (34 rows red, the pre-fix behaviour exactly), `base64-offsets-removed` (16 red, no base32 row among them), `base32-offsets-removed` (18 red, no base64 row), `pieces-not-added` (6 red, the three piece cases only). Each result JSON records `restored: true`; `git hash-object src/lib/secretBoundary.ts` equals the committed blob after the runs and `git status --short -- src` is empty. The controls stayed delivered in all four red runs, so no break passes by refusing everything. `browser/compare-route-runs.mjs` puts green and the pre-fix run side by side (`browser/compare-route-runs.json`): 84 rows, 50 the same, 34 differ, every differing row is an offset row and was delivered before and is refused now, and no offset row stays delivered.

## The older census before and after (`browser/compare-matrix.mjs`)

`browser/x10-boundary-census.mjs` is the wave 124 census, `cmp` identical, run again on the fixed module: 63 checks, 63 pass, 8 gaps (it was 57 checks, 14 gaps). Joined row by row with the earlier result (`browser/compare-matrix.json`): 71 rows, 65 unchanged, 6 changed (base64 of a sentence, base64 in a data URL, base64 at offsets 1 and 2, base32 at offset 1, and the route row for the sentence), all "not caught" to "caught"; no row got worse; every control is ok. Still not caught, as before: AES-256-CBC, Caesar shift 3, Atbash, XOR as hex, decimal character codes, interleaved with other words, 8-character pieces out of order (and the route delivers the Caesar text).

## Production build: still no key

`node scripts/with-app-env.mjs vite build` with the four provider keys set to invented values, exit 0, 14 s in my clone (`.vercel` is not committed). The `browser/x10-bundle-scan.mjs` copy (cmp identical) finds no key value in six spellings in the client output (169 files) or the server bundle (79 files); its controls (a value planted in a copy of a client asset, and a base64 spelling) are found: `PASS`, 5 of 5. The key-reads census copy (`browser/x10-key-reads-census.mjs`): 5 of 5, no new reader of a key. `npx tsc --noEmit` exit 0.

## Cost

`browser/x10-cost.mjs` (a timing, read it as a ratio): `containsSecret` on a 2 MB ordinary reply with four keys configured, best of five: 98.3 ms before, 103.6 ms after. The module's own two-megabyte speed test passes. Six extra spellings per key.

## Correction to my wave 124 package

The wave 124 README says the base32 row at offset 3 "is caught" before the fix. That was a coincidence of the invented keys, not a property of the module: the census environment holds three keys that share the text `SYNTH-x10c/` and `-not-real`, and the other two keys' material caught the MiniMax key's base32 at offsets 3 and 8. `browser/x10-prefix-coincidence.mjs` loads the module as it was before the fix (`git show 1a85fd352:src/lib/secretBoundary.ts` into a temp folder; nothing in `src` is touched) and asks, for prefix lengths 0 to 9: with the three census keys base32 is recognised before the fix at 0, 3, 5, 8; with the MiniMax key alone, with the census MiniMax key plus two unrelated other keys, or with three unrelated keys, only at 0 and 5; base64 at 0, 3, 6, 9 in every environment. So the catches at 3 and 8 come from the two other census keys (measured by swapping them out); that the cause is the text the three keys share is my inference, not isolated further. After the fix every length is recognised in every environment. So before the fix base32 at offsets 1 to 4 and 6 to 9 evaded, not only offset 1. The route script uses unrelated keys so that no such coincidence can occur, and the first control in my unit tests had the same trap (fixed before commit).

## Not covered (measured, not fixed)

`browser/x10-second-layer-probe.mjs`: the key re-encoded once (hex, base64, base32, URL-encoded, reversed, ROT13) and the result placed after some words inside a longer text that is then base64 (offsets 1 and 2) or base32 (offsets 1 and 3) encoded. Through the real route 20 of 24 such forms are delivered; the four refused are the URL-encoded ones, which keep long plain runs of the key. Controls: each inner spelling alone is refused, an ordinary sentence at the same offsets is delivered. The fix lists the key's own bytes at each offset, not the key's single-layer spellings at each offset (five more spelling families times six offsets, about 30 more spellings per key; the cost check suggests the speed would not matter). I did not make that change: the GO named the key's own offsets. It is the same shape of gap, and I would ask for a GO if the chief wants it.

## What I opened and what I relied on

Opened: the result JSON and console output of every script above (route green and four reds, prefix coincidence, second layer probe, cost, matrix, census, bundle scan, key reads), the pass and fail counts and failing test names in the test logs, the break-the-fix JSON, and the diff of `secretBoundary.ts` as committed. Relied on without opening: the wave 124 README's description of the earlier harnesses (unchanged, not re-run in a browser: the browser harness for X-10 was not re-run for this fix, which changes a node module only, and its captures stay as wave 124 delivered them); the desktop (Tauri) route in `src-tauri/src/minimax_ai.rs`, which checks the plain key only and was not changed or run.

## What I could not verify

A live model (none called); the desktop route; whether the fix helps against a real hostile upstream, as opposed to the forms listed here (the module is a last check, the real protection is which upstream is configured, as its own comment says); the browser journey of wave 124 against the fixed server (not re-run, no browser used here).

## Register notes for the chief (not edited here)

The wave 124 "not demonstrated" cell for X-10 listed "a key inside a longer base64 or base32 text at a misaligned offset". After this fix that gap is closed for a key's own bytes (single layer); the remaining wording is the seven named transforms plus the second-layer-at-an-offset forms above. The row stays whatever state the chief decides; I tick nothing.

## Owner questions (numbered by the chief on relay; I decide none)

None new from this fix. One for the chief, not the owner: whether to extend the offset spellings to the key's single-layer spellings (see "Not covered").

## Expiry

`node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` on the committed tip `49373b8b7` (the newest integration tip `4b5e8333b` fetched and merged; `git fetch` showed nothing newer): both report "25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale"; `--register` also reports "75 ticked rows outside the pricing-rows package: 75 current, 0 expired, 0 name no code commit, 0 list no files, 0 name a commit this repository does not have". Nothing expires: the three source files this fix touches are named by no ticked row. A README-only commit follows this one, which changes no code.

Pin: Code commit `4621786b892fb4f898f3aa3ce446e4dfc5cd07a2`. Code: `src/lib/secretBoundary.ts`; `src/lib/secretBoundary.test.ts`; `src/lib/minimaxAi.server.test.ts`. Re-proof: proof/growth/2026-11-09-x10-fix-offsets/README.md.
