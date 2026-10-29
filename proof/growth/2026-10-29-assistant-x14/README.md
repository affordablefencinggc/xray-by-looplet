# X-14 Integration health and retries (third pass)

Worker `w-assistant`, branch `feature/assistant-verify` (from integration `558acd24`), own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the text at the end is for the chief to apply. **No live model**: a scripted stand-in behind the app's own `/api/minimax-ai` route (owner's default, 2026-10-29). Synthetic price list and project only. Development browser only. Jev review is pending; nothing here is an approval.

## The named boundary and where it stands

Acceptance: "Unavailable service is visible and retry does not duplicate work." After the 2026-10-27 work (merged in wave 4) an outage is visible, retried by itself a bounded number of times with the wait shown and Stop honoured, a refusal is never retried, a replayed call ID is refused, and a drawing sent again under a NEW call ID is refused while the design is still at the revision that drawing left, in any later message of the same chat. What was still open in its own account: "the content guard covers drawing only (price import, trace and backup rely on the permission prompt)". **Closed here** (`4f4f2705`):

- `conversation.ts`: `REPLAY_GUARDS` names every tool whose repeat makes a second copy, and the state it changes: `draw_architect_elements` (the design), `trace_takeoff_run` (the project record: a second measured run), `capture_project_backup` (the project record: a second backup) and `import_price_book` (the project's price book library: a second book or revision). An action is recognised by what it does: its arguments less the project ID and the revision numbers of one attempt (for a drawing, also with its operation labels renamed by order, as before). While that state is still exactly at the revision the earlier action left (from its receipt; for a backup, which leaves the project revision as it was, the revision it was taken at), a repeat under a new call ID is refused before the permission prompt, with a sentence that names the revision. If the state has moved on, the same action is a legitimate new request and goes to the normal checks and the prompt.
- Tools not in the list set a value rather than add one (the design edits' `set-*` operations carry absolute values; a calibration; a rename), fail on a second run (a removal), are refused for the assistant (a takeoff review), or name no content (two undos are two requests); this is written beside the list.
- The chat's ledger (kept beside the shortened transcript since 2026-10-27) now keeps these changes as `changes` (tool, SHA-256 digest of the canonical action, revision), so a 2 MB price list costs the saved chat 71 characters. A chat saved by the 2026-10-27 code (`draws`, drawings only, unhashed) is still read and its drawings still refused; it is written back in the new form. `chatHistory.ts` checks both forms when a saved chat is restored.
- `useAssistantChat.ts`: the conversation is given the live revision of each state: the design and project revisions from the live project snapshot, and the price book library's revision; when the library cannot be read the revision is unknown and nothing is refused on a guess.
- Tests, written first and run before the change on `9b956b40` (`tests/red-before-the-change.log`): one test in `takeoffTools.test.ts` that drives the real trace tool through the conversation loop failed on behaviour (3 runs saved where 2 were expected: the repeat ran); `src/studio/assistant/replayGuard.test.ts` (new, 9 tests; register it in `scripts/src-test-files.json`) could not load, because the exports it tests did not exist yet. Its behavioural failures are the unit breaks below. `conversation.test.ts` follows the renamed exports; its 2026-10-27 drawing tests are unchanged in what they assert.

## Evidence

Headless Chromium, fresh context per viewport, real pointer and keyboard events, at 1280x800 and 834x1112, on the app's own dev server (port 8133, started and stopped by the harness). Both journeys ran on `4f4f2705` with no uncommitted change to the source paths they exercise.

### The new journey: `browser/x14-replay-other-tools.mjs`

Evidence `browser/x14-replay-other-tools.json`: **19 checks per viewport (38), 12 captures, PASS at both viewports**, zero unexpected browser errors.

At each viewport, on a synthetic project with an empty price book library (revision 0):

- P1. The stand-in imports a three-row synthetic price list; the person allows it at the one prompt ("The assistant wants to: Import a price book"). The next provider request fails (HTTP 503, retryable); the chat retries by itself; the stand-in reads the price books again and repeats the import under a new call ID (`import-first`, then `import-replay-<n>`). The repeat is refused before any prompt: "Same price book import already done; not executed. This exact list was saved at price book library revision 1 and the library has not changed since." The library holds one book, one revision, three rows.
- P2. A later message: the stand-in repeats the import under another new ID. Refused before it asks (no prompt), still one book; the exported task record of that message holds no import result.
- P3. Two messages later, after a plain exchange and after one refused repeat, so only the chat's ledger remembers the import: refused, still one book.
- P4. The same list with one rate changed (18.50 to 19.10) asks and imports (library revision 2; the stand-in names a new book, so the library holds two books of one revision each).
- B1 to B3. A workspace backup named "Before the roof" (allowed at its prompt), an outage, the retry, the repeat under a new call ID: refused before any prompt ("Same backup already stored; not executed. This exact backup was saved at project revision 2 and the project has not changed since. It is in Backups; a backup under another name is a new request."), one backup; a later message repeating it: refused with no prompt; a backup under another name ("After the roof") asks and runs.

Captures (`runs/<viewport>/`), each opened and read: `01` the import refusal after the retry, in red beside "Imported a price book"; `02` and `03` the refusal in the later message and two messages later; `04` the changed list imported; `05` the backup refusal; `06` the backup refusal in the later message. The exported task record of P2 is kept as `task-p2-later-message.json`.

The trace is not in this journey: a trace needs a calibrated sheet and the trace tool's own inputs, and the browser adds nothing to what the unit test shows with the real tool (the conversation loop, the real `traceRun`, the receipt's project revision). The trace guard is proven by that test and its deliberate breaks below. The two halves of the trace's in-app path are each exercised: the live project revision the chat reads (`liveRevision(..., 'project')` in `useAssistantChat.ts`) is the one the backup steps use in the browser, and the revision the trace's receipt reports (`projectRevision.after`) comes from the real `traceRun` in the unit test.

### The 2026-10-27 drawing journey, re-run

`browser/x14-retry-and-replay.mjs` is the 2026-10-27 journey (`proof/growth/2026-10-27-assistant-boundaries/browser/x14-retry-and-replay.mjs`) copied unchanged except for the path of its `lib.mjs` import, so its evidence lands here (`runs/x14/`) and the 2026-10-27 package is untouched. Evidence `browser/x14-retry-and-replay.json`: **28 checks per viewport (56), 14 captures, PASS at both viewports**: the retry notice and its wait, the bounded retries and the last failure, a refusal never retried, Stop, the setting at 0, and a drawing replayed under a new call ID refused in the same, the next and a later message with one new wall. All 14 captures opened and read; the exported task records are in `runs/x14/<viewport>/records/`.

### Red runs (each browser break fails at BOTH viewports)

`tests/breaks.mjs` applies each break to the working tree, runs its guard (a unit test file, or the new journey with `--expect-red --tag=<tag>`) and puts the file back with `git checkout`, checking the source tree is clean before and after. All run on `4f4f2705`; results in `tests/breaks.json` and `tests/breaks.log`. **11 of 11 red.**

| Tag | Break | What failed |
|---|---|---|
| `draw-only` | the content guard covers drawing only (the code before this row) | the repeat after the outage and retry asked a second time ("The assistant wants to: Import a price book" twice) and, allowed, imported again: the capture shows "Read the price books: 1 price book" followed by "Imported a price book ... saved" and "The list was imported." |
| `ledger-drawings-only` | the chat's ledger keeps drawings only | the repeat in the same message is still refused (capture `01`), but a later message imports it again: library revision 2, two books, and a prompt was shown |

Each keeps `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` and `browser/x14-replay-other-tools-red-<tag>.json`; all six red captures (including the two `01` captures of `ledger-drawings-only`) were opened and read.

Unit breaks, each red against the named suite: a price import not guarded, a backup not guarded (`replayGuard.test.ts`); a trace not guarded, a trace compared with the design revision instead of the project's (`takeoffTools.test.ts`, the real trace tool); an import's library revision kept in its fingerprint, the ledger keeping drawings only, a ledger saved by the 2026-10-27 code not read, the saved chat refusing the new ledger form (`replayGuard.test.ts`); drawing not guarded (`conversation.test.ts`, the 2026-10-27 drawing tests). 9 of 9; with the two browser reds, 11 of 11.

## Ticked rows this change expires, re-run here

This change touches `useAssistantChat.ts`, which the proposed register text of X-12 (X-12 package) and X-11 (X-11 package) lists, so once both are applied their proof would read as expired by `4f4f2705`. Their own harnesses, unchanged, were run on `4f4f2705` against one dev server (`tests/reprove.mjs`, log `tests/reprove.log`). Each harness writes into its own package; what it changed was copied into `proof/growth/2026-10-29-assistant-reprove-X-11-X-12/<package>/` and the package was put back, so no tracked evidence was overwritten (`reprove.json` lists every copied file).

| Row | Harness | Result on `4f4f2705` |
|---|---|---|
| X-12 | `proof/growth/2026-10-29-assistant-x12/browser/x12-rejection-recorded.mjs` | PASS at both viewports, 16 checks, 4 captures: Deny byte-identical, 5 to 7 to 5 walls, the receipt says "Recorded in the task record.", the exported journal re-verifies (24 events, chain to the head) |
| X-12 | `proof/growth/2026-10-27-assistant-boundaries/browser/x12-human-review.mjs` | PASS at both viewports, 84 checks, 14 captures |
| X-11 | `proof/growth/2026-10-29-assistant-x11/browser/x11-cap-bounds-request.mjs` | PASS at both viewports, 16 checks, 4 captures: first request output limit 3,456 with estimated input 26,544 (= 30,000), the second not sent, the chat says why in numbers |

Zero unexpected browser errors in each. The captures that differ from the tracked ones (16) were each opened and read; the rest were byte-identical. One of them does not show what its name says: the X-12 2026-10-27 journey's desktop `04-applied-change-offers-reject.png` is an element capture of the drawing's receipt, and in this run it shows the docked panel's header (the receipt had scrolled under it when the picture was taken). The check it illustrates passed ("the-receipt-offers-reject-this-change-once": 1), the tablet `04` is unchanged and shows the receipt with "Reject this change", and the desktop `05b` shows the same receipt after the rejection. The desktop element captures of that journey were already partly covered by the composer in the 2026-10-27 run (its `05b`); this is a capture weakness of that harness at desktop, not a change in the app (X-14 changes no layout). Re-pinning X-11 and X-12 is the chief's.

## Two things seen on the way (not changed here)

- A refused tool row keeps the past-tense title of a done action ("Imported a price book", "Saved a workspace backup") beside the red "not executed" sentence. Every failed tool row does this: the title comes from `toolReceipt.ts`, which this change did not touch. A small separate fix if wanted.
- A task whose repeated drawing was refused ends with "App preflight did not resolve the prerequisite" (the 2026-10-27 run ended the same way, so it is not a regression of this change). The refusal itself is correct; the task's ending words are not the clearest.

## Gates

Logs in `tests/`, each headed with the tip it ran on (`4f4f2705`).

| Gate | Result |
|---|---|
| Source tests | the repo runner logic with the manifest plus this branch's four unregistered files (`layoutDiff.test.ts`, `rejectionJournal.test.ts`, `capBound.test.ts`, `replayGuard.test.ts`): 522 files, 5,184 tests, 5,183 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,049 client modules transformed (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | X-13 expired by X-11's `d7b219ad` (re-run in the X-11 package on `4263aa15`); nothing newly expired by this change among the ticked rows; 45 of 45 other ticked rows current (`proof-expiry.log`) |

## Replacement register text (supersedes the X-14 block in the X-12 package)

> - [x] **X-14 Integration health and retries** - Unavailable service is visible and retry does not duplicate work. State: verified (no
> live model; re-assessed 2026-10-29, w-assistant; Jev review pending). The routes say whether trying again can help: only when the
> request never got an answer or the provider answered with a server error; a refusal, a rate limit, a blocked or unreadable answer, a
> timeout and a stop are not retried. The chat retries such an outage by itself up to a setting of 0 to 3 times (default 2, this worker's
> default pending the owner's decision), after waits of 1.5, 4 and 8 s shown in the chat with their reason, saved in the task record and
> ended at once by Stop; the last failure says how many times it tried and that the failed attempts changed nothing. A tool call ID the
> chat has already executed is refused. An action whose repeat would make a second copy (a drawing, a measured trace, a workspace
> backup, a price import) sent again under a new call ID is recognised by what it does and refused before any prompt while the state it
> changed (the design, the project record, the price book library) is still at the revision that action left, in the same or any later
> message of the same chat (a ledger of executed call IDs and of these actions, as digests, is kept beside the shortened transcript; a
> chat saved by the earlier drawings-only code is still read); once that state has moved on, the same action is a new request. Browser
> runs at 1280x800 and 834x1112 against a scripted stand-in provider: one outage, automatic retries, the last failure, a refusal not
> retried, Stop; a drawing, a price import and a backup each allowed once, then an outage, the retry and repeats under new call IDs in
> the same, the next and a later message, leaving one new wall, one price book and one backup with no second prompt, while a changed
> list and a backup under another name still ask and run; a trace repeated through the conversation loop with the real trace tool is
> refused (unit test). Red when the retry, the refusal rule, the replay guard, the ledger, or the guard of any one of the four tools is
> removed. Code: `eee0a802`, `40293b46`, `90069ccb`, `4f4f2705`; `src/studio/assistant/providerRetry.ts`;
> `src/studio/assistant/conversation.ts`; `src/studio/assistant/chatHistory.ts`; `src/studio/assistant/useAssistantChat.ts`. Proof:
> `proof/growth/2026-10-29-assistant-x14/README.md`; `proof/growth/2026-10-27-assistant-boundaries/README.md`. Limits: the trace guard
> is shown by a unit test with the real trace tool, not in the browser; a new or cleared chat starts with an empty ledger; the web
> search tool's own call is a single attempt; tokens a failed attempt may have cost are unknown; the desktop path does not mark an outage
> retryable and was not run. No production, native or customer-data claim. [section 03]

If the chief would rather not count the trace without a browser run, the same text with `- [ ]`, "State: partial" and the first limit moved to "Remaining:" is the alternative; nothing else changes.

## Commits

- `4f4f2705` code and tests.
- The proof commit that adds this package and `proof/growth/2026-10-29-assistant-reprove-X-11-X-12`.
