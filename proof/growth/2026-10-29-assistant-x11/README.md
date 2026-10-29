# X-11 Usage limits and cost reporting

Worker `w-assistant`, branch `feature/assistant-verify` (from integration `558acd24`), own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the text at the end is for the chief to apply. **No live model**: a scripted stand-in behind the app's own `/api/minimax-ai` route (owner's default, 2026-10-29). Development browser only. Jev review is pending; nothing here is an approval.

## The named boundary and where it stands

Acceptance: "Provider usage is capped and reported per operation." After the 2026-10-27 work (merged in wave 4) each operation's tokens and cost are reported from the provider's own figures, with an input and output split and separate prices, and a cap on reported tokens stops the next request of a task. What was still open: "the cap counts reported tokens only, so the first request of a task and one large response are bounded by the working-context estimate and the output-token limit". **Closed here** (`d7b219ad`):

- `usageCost.ts`: `boundOutputToCap` works out how much of the cap a request's answer may use: the cap less the tokens the provider has already reported for the task, less the request's own estimated input. A request that would leave fewer than 1,024 tokens (the execution budget's minimum for an answer) is not sent.
- `workPacketRuntime.ts`: every provider request of a task, the first included, is bounded that way when a cap is set. The output limit sent with the request is lowered to what the cap leaves (the provider enforces it), the model is told the limit it is actually given, and the bound is saved in the task record (`usage-cap-bound`: cap, tokens reported so far, estimated input, output limit). A refusal is saved as `usage-cap-reached` with the estimate and `modelRequestSent: false`, and the chat says why in numbers.
- `useAssistantChat.ts`: the operator's cap is passed to the request's preparation. The earlier check (stop once the reported tokens reach the cap) is unchanged and still runs first.
- Tests: `src/studio/assistant/capBound.test.ts` (new, 5 tests; register it in `scripts/src-test-files.json`); `minimaxAi.server.test.ts` (the bounded limit reaches the provider as `max_tokens`); `workPacket.test.ts` follows the new `prepare` signature.

So the provider's usage for a task is held under the cap except for the error in one estimate: the input of the request that is sent (the app estimates about four characters a token, including the operating manual and the tool declarations; the provider's tokenizer may count differently). The output part is enforced by the provider.

## Evidence

Headless Chromium, fresh context per viewport, real pointer and keyboard events, at 1280x800 and 834x1112, on the app's own dev server (port 8133). Journey `browser/x11-cap-bounds-request.mjs`, evidence `browser/x11-cap-bounds-request.json`. The harness reads the requests the stand-in received and the exported task records; it makes its own estimate of a request's input from that request's text, calls, results and declarations plus the operating manual (14,640 characters), over four.

Green on `4263aa15` (code `d7b219ad`; the commit after it adds a server test only) with no uncommitted change to the source paths it exercises: **16 checks, 4 captures, PASS at both viewports**, zero unexpected browser errors.

At each viewport: a probe task with no cap is sent with the output limit 32,768 and the harness estimates its first request at about 25,940 input tokens; the cap is typed in Assistant settings as 30,000 (the probe's estimate plus about 4,000, rounded up); task A's first request reaches the stand-in with an output limit of 3,456 (desktop) and 3,460 (tablet), and the task record's `usage-cap-bound` reads estimated input 26,544 + output limit 3,456 = 30,000 exactly (the harness's own estimate of that request, 26,541 and 26,536, is within 0.1 percent); the stand-in reports 28,000 tokens for that response; the second request is not sent (the stand-in counts 1 request), the task record holds `usage-cap-reached` (reported 28,000, estimated input 26,584, `modelRequestSent: false`), and the chat reads "Stopped before the next provider request: this request is estimated at 26,584 input tokens; with the 28,000 tokens the provider has already reported for this task, that leaves 0 of your cap of 30,000 for the answer, fewer than the 1,024 an answer needs. Nothing was sent."

Captures (`runs/<viewport>/`), each opened and read: `01` the settings with the cap entered; `02` the refusal in the chat. The exported task record is kept as `task-a.json`.

The 2026-10-27 X-11 journey covers the rest of the row (the split, the input and output prices, AUD 0.0375 checked by hand, the history). Its cap scenario used a cap of 5,000; with this change a cap below one request's own input (about 26,000 tokens here) refuses the first request instead of the second, which is the intended behaviour, so that one scenario of the older journey is superseded by this one.

### Red runs (each fails at BOTH viewports)

Reproduce by applying the edit by hand, running the journey with `--expect-red --tag=<tag>`, then `git checkout` the file. `tests/breaks.mjs` applies each break, runs the guard and restores the file (`tests/breaks.json`).

| Tag | Break | What failed |
|---|---|---|
| `no-bound` | the request is not bounded (the code before this row) | the capped task makes 2 provider requests, and the first went out with 32,768 |
| `limit-not-sent` | the bound is worked out but not sent with the request | the first request reaches the provider with an output limit of 32,768 |

Each keeps `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` (all four opened) and `browser/x11-cap-bounds-request-red-<tag>.json`.

Unit breaks: the reported tokens not subtracted, the estimate not subtracted, a request that leaves too little sent anyway, the runtime not bounding, the bound not saved in the task record, and the MiniMax route ignoring the request's output limit: 6 of 6 red. With the two browser reds, 8 of 8.

## Ticked row this change expired, re-run here

X-13 lists `workPacketRuntime.ts`. Its own harness (`proof/growth/2026-10-22-x13-automation-provenance/browser/x13-automation-provenance.mjs`), unchanged, run on `4263aa15` (`tests/reprove-x13.mjs`): **PASS at both viewports** ("the instructions in force are recorded with the task and every tool intent and result, and the exported journal verifies"). What it changed is kept in `proof/growth/2026-10-29-assistant-reprove-X-13/` (its evidence JSON, the two task records and the two desktop captures that differ, both read; the tablet captures were byte-identical); X-13's own package is untouched. Re-pinning is the chief's.

## Gates

Logs in `tests/`, each headed with the tip it ran on (`4263aa15`).

| Gate | Result |
|---|---|
| Source tests | the repo runner logic with the manifest plus this branch's three unregistered files (`layoutDiff.test.ts`, `rejectionJournal.test.ts`, `capBound.test.ts`): 521 files, 5,174 tests, 5,173 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,049 client modules transformed (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | X-13 expired (re-run above); 45 of 45 other ticked rows current (`proof-expiry.log`) |

## Replacement register text (supersedes the X-11 block in the X-12 package)

> - [x] **X-11 Usage limits and cost reporting** - Provider usage is capped and reported per operation. State: verified (no live model;
> re-assessed 2026-10-29, w-assistant; Jev review pending). Each task records the tokens the provider reports, with their input and
> output split when the provider gives one that adds up to its total, and the task record and history show them per operation. With an
> input price and an output price entered (and where they come from), each operation's cost is input times the one plus output times
> the other, summed and rounded up once; tokens without a split are priced at the higher rate and the line says how many; a single
> blended price still works; with no rate only tokens are shown. A cap on the tokens the provider reports for one task bounds every
> provider request of the task, the first included: the answer may use only what the cap leaves after the tokens already reported and
> the request's own estimated input (the provider enforces that output limit, and the model is told it), a request that would leave
> fewer than 1,024 tokens is not sent, and the bound and any refusal are saved in the task record. Browser runs at 1280x800 and
> 834x1112 against a scripted stand-in provider: AUD 0.0375 for 5,000 input and 1,500 output tokens at AUD 3.00 and 15.00 per million,
> checked independently; with a cap of 30,000 the first request goes out with the output limit 30,000 less its estimated input
> (3,456), the stand-in reports 28,000, and the second request is not sent and the chat says why in numbers; red when the split, the
> bound or the limit sent with the request is removed. Code: `73504e34`, `dde2953b`, `d7b219ad`; `src/studio/assistant/usageCost.ts`;
> `src/studio/assistant/workPacketRuntime.ts`; `src/studio/assistant/useAssistantChat.ts`. Proof:
> `proof/growth/2026-10-29-assistant-x11/README.md`; `proof/growth/2026-10-27-assistant-boundaries/README.md`. Limits: the input of
> the request that is sent is the app's estimate (about four characters a token), so a task can pass the cap by that estimate's error
> on one request; the cost is the operator's own typed price; the web search tool's own provider call is not in a task's usage; the
> desktop path reports no split and was not run. No production, native or customer-data claim. [section 03]

## Commits

- `d7b219ad` code and tests; `4263aa15` the MiniMax route test.
- The proof commit that adds this package and `proof/growth/2026-10-29-assistant-reprove-X-13`.
