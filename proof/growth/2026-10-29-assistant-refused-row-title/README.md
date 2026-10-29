# A refused or running tool row says what was attempted, not that it was done

Worker `w-assistant`, branch `feature/assistant-refused-row-title` (from integration `07a71cc8`), own clone `C:\repos\xray-engine-w-assistant`. Asked for by the chief on 2026-10-29 after the X-14 delivery ("a refused tool row keeps the past-tense title"), including the running row, which had the same fault. No register row is changed by this; X-08 is re-run because it lists `toolReceipt.ts`. **No live model**: a scripted stand-in behind the app's own `/api/minimax-ai` route. Development browser only. Jev review is pending; nothing here is an approval.

## The fault

`describeToolReceipt` gave every row the done title from its `TITLES` map, whatever the row's status. A repeat the app refused read "Imported a price book" beside its red "Same price book import already done; not executed.", and a row waiting at the permission prompt read "Imported a price book ... Working...". Both say the action was done when it was not.

## What changed (code `f748ab8c`)

- `src/studio/assistant/toolReceipt.ts`: an `ATTEMPTS` map gives each tool what it attempts ("Import a price book", "Save a workspace backup", "Draw design elements", "Calculate draft roof areas" ...). A row that is running or failed takes that title; a completed row keeps the done title. Every tool the permission prompt names uses the prompt's own words (`permissions.ts` `TOOL_TITLES`), so the prompt, the waiting row and a refused row say the same thing.
- `src/studio/assistant/toolReceipt.test.ts`: two new tests (a refused row, a completed row and a failed preflight row; every done title has an attempt title and the prompt's words are used), and the running-row expectation updated from "Saved the project" to "Save the project". Red before the change: 3 of 19 failed on `07a71cc8` (`tests/red-before-the-fix.log`); after it, 19 of 19.

## Evidence

Headless Chromium, fresh context per viewport, real pointer events, at 1280x800 and 834x1112, on the app's own dev server (port 8133). Journey `browser/refused-row-title.mjs`, evidence `browser/refused-row-title.json`: **6 checks per viewport (12), 4 captures, PASS at both viewports** on `f748ab8c`, zero unexpected browser errors.

At each viewport the stand-in asks to import a synthetic price list. While the permission prompt ("The assistant wants to: Import a price book") waits, the row reads **"Import a price book" Working...**. Allow once: that row reads **"Imported a price book"**. The stand-in then repeats the import under a new call ID, which the app refuses before any prompt (X-14's guard); that row reads **"Import a price book"** beside "Same price book import already done; not executed. This exact list was saved at price book library revision 1 ...". One prompt only, one book.

Captures (`runs/<viewport>/`), each opened and read: `01-waiting-row-says-import` (the prompt and the waiting row), `02-refused-row-says-import` (at desktop the done row "Imported a price book ... saved" above the refused "Import a price book"; at tablet the refused row, the done row having scrolled above it, which the check asserts).

### Red runs

`tests/breaks.mjs` (`tests/breaks.json`, `tests/breaks.log`): **5 of 5 red.** Browser `done-title` (rows that have not completed keep the done title: the code before this change): at both viewports the waiting row reads "Imported a price book Working..." (`runs-red-done-title/<viewport>/red-at-the-failed-check.png`, both opened). Unit: a refused row keeps the done title; a running row keeps it; a tool with no attempt title; attempt words that differ from the prompt's.

## Ticked row this change expires, re-run here

X-08 (Voice and natural-language actions) lists `toolReceipt.ts` and `toolReceipt.test.ts`. Its own harness (`proof/growth/2026-10-22-x08-understandable-reversible/browser/x08-understandable-reversible.mjs`), unchanged, run on `f748ab8c` against one dev server (`tests/reprove.mjs`, `tests/reprove.json`): **PASS at both viewports** ("a natural-language edit is stated in plain words, receipted in plain words and reversible two ways"). Its completed receipt still reads "Drew design elements" (a done row keeps the done title). What it changed is kept in `reprove-X-08/` and its package is untouched; the four captures that differ were opened and read, the rest were byte-identical. X-08 is in the pricing-rows package, so re-pinning is the chief's (refresh-proof and pin-verify).

## Gates

Logs in `tests/`, each headed with the tip it ran on (`f748ab8c`).

| Gate | Result |
|---|---|
| Source tests (`node scripts/run-src-tests.mjs`) | 14 batches, 5,332 tests, 0 failures, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,067 client modules transformed (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | X-08 expired by this change (re-run above); nothing else; 45 of 45 other ticked rows current (`proof-expiry.log`) |

## Limits

- Only the title changes; the summary line of a failed row (the refusal or error sentence) is as before.
- A tool the app does not know falls back to its humanised name for both titles, as before.

## Commits

- `f748ab8c` code and tests (cherry-picked from `0a5e196f`, written on `0c23bdb0`, onto integration `07a71cc8`).
- The proof commit that adds this package.
