# X-11 Usage limits and cost reporting: four unchanged harnesses (two fail by drift), a node census, a journey on a provider that reports nothing, and one new gap (wk-b12, 2026-11-10)

Requirement: **X-11 Usage limits and cost reporting** - "Provider usage is capped and reported per operation."

Branch `feature/proof-x11-1109` in my own clone `C:\repos\xray-engine-w-reprove`, branched from integration `1a85fd352` (wave 124) and merged forward with the newest tip `68a9f81d9` (wave 147). Proof only: no source file is changed or committed (every expected-red break is a one-line edit in place, restored byte for byte, never committed). Not pushed. The register is not edited; notes and owner questions are at the end. Every key and price in this package is invented; the provider is a scripted stand-in behind the app's own `/api/minimax-ai` route (no live model, no live provider key). Headless Chromium 151.0.7922.34 at 1280x800 and 834x1112 with real pointer and keyboard events, each harness starting and stopping its own dev server on its own port (8133; the first run of `x11-usage-cost` used 8128). Node 24.19.0. No production, native or hardware claim. Jev review is pending: nothing here is an approval.

## Result in one paragraph

Two of the four older harnesses pass unchanged at both sizes (`x11-usage-cost`: tokens, split and rounded-up cost per operation; `x11-input-bound`: a cap below the request's byte bound sends nothing, a cap above it sends the first request and not the second). The other two (`x11-usage-split-cap`, cap 5,000; `x11-cap-bounds-request`, cap about 30,000) FAIL unchanged with 0 requests sent: I classify that as drift (review finding 10 made the cap bound the first request by its UTF-8 byte size, about 190,000 tokens for MiniMax, so a cap that small now refuses every request, as the row's own text says), not a regression; I did not patch or re-pin them. A node-level census of 248 checks (cost arithmetic against my own integer arithmetic, the cap arithmetic over a 160-case grid, hostile usage numbers through the real MiniMax route, the saved cap and rate read back from damaged storage) passes with one recorded gap. A new browser journey at both sizes (11 checks per size, all pass, 2 gaps) found the new gap: **the cap on reported tokens does not stop a task whose provider reports no usage or understates it.** With a cap of 249,000 and a provider that reports nothing (or 10 tokens a response) the app sent every request the scripted task needed (5) and the cap never fired, because the reported total stayed at 0 (or 50); each request is still bounded by its own size, but nothing bounds the number of requests except the execution budget (64 rounds), so the computed ceiling is about 64 times what one request may use. An honest provider is stopped as the row says. Four expected-red runs (three on the census, one on the journey) are `RED AS EXPECTED`; the journey's first prediction missed one check and is kept (the cap has two gates, not one). X-11 stays partial. I made no source change; the fix is a product choice (owner questions below).

## What the row's words demonstrate

| Words in the row | Demonstrated here | Not demonstrated here |
|---|---|---|
| "Provider usage is ... reported per operation" | tokens the provider reports are kept per task and shown per operation; the input and output split is used only when it adds up to the provider's total; with a rate entered the cost is shown rounded UP once (5,370 tokens at AUD 3.60 per million shows AUD 0.0194; 7,562 shows AUD 0.0273; both read off history captures at both sizes); tokens without a split are priced at the higher rate and the panel says so (800 input, 200 output, 2,000 unsplit: AUD 0.0354); with no rate only tokens are shown; with no usage reported the packet says "Usage not reported by the provider" (both sizes); the cost grid of 35 cases and 7 anchors agrees with an independent exact computation; bad rates (zero, exponent, negative, nine digits, seven decimals, lower-case currency, both kinds of price) are refused | a live provider's own usage numbers; any real price; usage for an operation the provider counts differently from its response (images, Gemini web search, which the row already lists as remaining) |
| "Provider usage is capped" | the cap arithmetic over 160 cases against an independent rule; every request of a task with a cap is bounded by its own UTF-8 size (the first included); a cap below the first request's byte bound sends nothing and the chat says why in numbers (both sizes); with an honest provider the second request of the task is not sent and the refusal is in the task record (both sizes); the setting is read back safely from damaged storage | the cap when the provider reports nothing or understates (GAP, new, section below); the real tokenizer bound (a byte-level tokenizer is assumed; MiniMax's is not published); image requests; the Gemini web count (unit tests only, not run here) |

## Unchanged older harnesses first (copies `cmp` identical to the originals, nothing patched)

| Harness (original) | Result | Reading |
|---|---|---|
| `x11-usage-cost.mjs` (`2026-10-22-x11-usage-cost`) | PASS at both sizes | tokens, rate, cost per operation, history, and the context cap stopping a task |
| `x11-input-bound.mjs` (`2026-10-29-assistant-review-7-10`) | PASS at both sizes | cap 30,000: nothing sent (the chat says the request's input is at most 191,276 tokens and 0 of the cap is left); cap 202,000: first request sent, second not sent |
| `x11-usage-split-cap.mjs` (`2026-10-27-assistant-boundaries`) | FAIL at desktop: "under-the-cap-the-task-finishes: 0 requests, state blocked" | **drift.** It sets a cap of 5,000 and expects the task to finish under it |
| `x11-cap-bounds-request.mjs` (`2026-10-29-assistant-x11`) | FAIL at desktop: "only-the-first-request-is-sent: 0 provider request(s)" | **drift.** It sets a cap of about 30,000 and expects the first request to go out |

Why I call the two failures drift and not a regression: since review finding 10 the first request of a capped task is bounded by its UTF-8 byte size (188,615 to 193,309 tokens in the runs here), so any cap below that sends nothing, and the row's own text says "with a cap of 30,000 nothing is sent (the byte bound is about 191,000)"; `x11-input-bound`, which superseded the two, shows exactly that refusal and passes. This is my classification from the row text and that harness; I did not run the two with a larger cap (that would be a derived copy). Both stop at their first failed assertion on desktop, so neither ran at tablet size. Their desktop captures up to the failure are in `runs/x11/` (filed, not cited as evidence of the row's words). (`browser/x11-usage-cost.mjs` keeps the original's few non-ASCII characters inside a regular expression: it is an unchanged copy, so I left them.)

## The census (node only; `browser/x11-usage-census.mjs`, 248 checks, 1 gap)

Imports the app's own modules (`usageCost.ts`, `assistantAi.server.ts`, `minimaxAi.server.ts`, `executionBudget.ts`). Groups: 15 checks on what the real MiniMax route and `addResponseUsage` do with provider usage numbers (a normal split, a split that does not add up, and hostile values: negative, fractional, string, null, unsafe, infinite, a negative input beside a positive total, usage not an object, a zero total, the largest safe total, none at all: a value that is not a whole non-negative safe integer is ignored and the reply is delivered with no usage); 35 cost-grid cases plus 7 anchors against my own BigInt arithmetic written from the row's words; 160 cap-grid cases (5 caps x 4 reported totals x 4 inputs x 2 output limits) for `boundOutputToCap` against the rule room = cap - reported - input, refused below 1,024, bounded when less than the output limit; 6 `reportedCapReached` checks; 11 reads of the saved cap (a whole number, the smallest, below it, the largest, above it, fractional, a string, negative, damaged JSON, nothing stored, exponent form); 14 reads of the saved rate. Re-run on the final tip: the same 248 of 248 (the second-layer secret fix, wave 147, changed `secretBoundary.ts` on the route's path after the journey ran; the census, which calls the same route function, still passes).

**The gap it records** (`cap-does-not-stop-a-task-whose-provider-reports-no-usage`): iterating the app's own functions for as many rounds as the default execution budget allows (64) with the reported total never advancing, nothing stops the task: for the census's cap of 30,000 the 64 requests may use up to 1,920,000 tokens, 64 times the cap. That figure is a computed ceiling, not a measured spend.

## The journey (`browser/x11-unreported-usage.mjs`, both sizes, 11 checks each, 2 gaps each)

At 1280x800 and 834x1112, in Assistant settings > Execution limits: (1) a probe task with no cap, to work out the first request's byte bound independently of the app from the body the stand-in received (188,624 tokens at desktop, 188,615 at tablet); (2) a cap typed as that bound plus about 60,000: 249,000; (3) task C, the provider reports NO usage in any of its five responses (four tool rounds and an answer); (4) task D, it reports 10 tokens a response; (5) task E, the control, it reports honestly (149,400 tokens, more than the cap leaves).

| Task | Requests sent under a cap of 249,000 | Reported total | Result |
|---|---|---|---|
| C, no usage | 5 (all of them) | 0 | each request bounded by its own size; the record says the provider reported nothing; the packet says "Usage not reported by the provider"; **the task is not stopped by the cap (GAP)** |
| D, 10 tokens a response | 5 | 50 | each request bounded; the record keeps what the provider said; **the task is not stopped (GAP)** |
| E, honest | 1 (the second is not sent) | 149,400 | "Stopped before the next provider request: this request's input is at most 192,518 tokens ... with the 149,400 tokens the provider has already reported ... leaves 0 of your cap of 249,000 for the answer, fewer than the 1,024 an answer needs. Nothing was sent." in the chat and in the task record |

`x11-unreported-usage-run1-FAIL-probe-request-count.json` is my first run: it asserted exactly one probe request and saw three, so the check became "at least one" (kept, not hidden).

## Expected-red runs

Each break is a one-line edit of a source file in place, restored byte for byte (each result JSON records `restored`; `git hash-object` equals the committed blob and `git status --short -- src` was empty after every run). Predictions are in the `BREAKS` tables of the scripts and were committed before the runs (`c0772121d`).

| Break | File | Checks red | Result |
|---|---|---|---|
| `minimum-output-removed` (a request is refused only when no room is left, not when under 1,024 are) | `usageCost.ts` | 16 of 248: every cap-grid case with 1 to 1,023 left | RED AS EXPECTED |
| `round-down` (a cost is rounded down) | `usageCost.ts` | 33 of 248: every cost-grid case that is not exact, and two anchors | RED AS EXPECTED |
| `usage-accepts-fractions` (the route passes any finite number as usage) | `assistantAi.server.ts` | 4 of 248: the hostile cases whose number is finite but not a whole non-negative safe integer | RED AS EXPECTED |
| `cap-ignores-reported-tokens` (the room no longer subtracts the tokens already reported) | `usageCost.ts` | 2 of 11 per size: the honest task's second request IS sent (2 requests) and the refusal in its record is not the one expected | RED AS EXPECTED on the corrected prediction |

**The journey's first prediction missed** (kept as `x11-unreported-usage-red-cap-ignores-reported-tokens-FIRST-ATTEMPT-prediction-missed.json`): I listed three checks red and the third, "the chat says why in numbers", passed. I had assumed one gate. There are two (`workPacketRuntime.ts`): before a request, by the room left (`boundOutputToCap`); and after a response, when the reported total reaches the cap (`assertReportedCap`), which stops the next request with a message that begins with the same words and names the cap ("the provider has reported 298,800 tokens for this task, which reaches your cap of 249,000. Nothing further was sent."). With the first gate broken, the second request goes out and its response reports 298,800, and the second gate stops the third; the chat check matched that message, and the record check failed because it carries 298,800, not the 60 per cent of the cap the first gate writes. Corrected list, committed (`1304c8f38`) before the re-run. The two gates are the whole cap: with omitted or understated usage neither fires.

## Captures (21 filed in the library plus 6 from the failing older harness; desktop and tablet; the harnesses' own)

Opened and cited: `runs/{desktop-1280x800,tablet-834x1112}/01-no-usage-reported.png` ("Usage not reported by the provider"), `02-honest-usage-stops-the-task.png` (the numbers message, 149,400 of 249,000), `01-tokens-without-a-rate.png` ("5,370 tokens reported by the provider | cost not shown: no rate entered"), `02-cost-rate-entered.png` (AUD 0.0194 at AUD 3.60 per million tokens), `04-context-cap-stops-the-task.png` (blocked, "Usage not reported by the provider"), `01-cap-a-not-sent.png` and `03-cap-b-second-not-sent.png` (cap 30,000 and cap 202,000 messages), `02-cap-b-set.png` (the setting reads "Stop a task at this many reported tokens ... Checked before each further request, using the tokens the provider has already reported for the task. Empty means no cap. 1,000 to 1,000,000,000."), and at desktop `01-cap-set.png`, `03a-` and `03b-history-cost-operation-*.png` (7,562 tokens AUD 0.0273; 5,370 tokens AUD 0.0194), at tablet `03b-history-cost-operation-b.png`; from the failing older harness `runs/x11/desktop-1280x800/04-operation-b-unsplit-note.png` (the unsplit note and AUD 0.0354) and `06-reported-token-cap-set.png` (cap 5,000). Filed but not individually opened: `runs/tablet-834x1112/03a-history-cost-operation-a.png` and `runs/x11/desktop-1280x800/{01,02,03,05}-*.png`. The older passing harnesses' captures were taken at `1a85fd352`; the journey's at `e9c0070fd`, after a global CSS change merged in between, which moved the "Diagnostics" toggle in the bottom bar; no X-11 assertion reads it. The tablet floating panel shows less of the packet than the desktop panel (the panel scrolls), which is why some lines are cut at the top. The multi-view-audit device frame cannot host this app headless, so there is no frame view; the tablet captures are plain 834x1112 viewports.

## What I relied on without opening

The Gemini web route's own token count (unit tests only; the web route was not run); image requests (bounded by their bytes, which the row says is not a documented bound; not run); MiniMax's tokenizer (assumed byte-level, unpublished); `Export task record` (not downloaded).

## What I could not verify

A live model or a live provider key; whether MiniMax ever omits `usage` or reports less than it used (the gap is stated for a provider or proxy that does, which is what the cap's setting text says it trusts); the real token count of any request; the Gemini route; images.

## Register notes for the chief (not edited here)

X-11 stays partial. The row's "Remaining" could add: a provider that omits or understates usage defeats the cumulative cap (5 requests of 5 under a cap of 249,000 with 0 or 50 reported; each request is still bounded; the count is bounded only by `maxRounds`, default 64). The row's Proof list names `2026-10-29-assistant-review-7-10` and `2026-10-22-x11-usage-cost`; two harnesses the older folders also hold (`x11-usage-split-cap`, `x11-cap-bounds-request`) now fail by drift and should not be cited as current evidence. The row's Code list names `usageCost.ts`, `workPacketRuntime.ts` and `assistantAi.server.ts`; the row is not ticked, so an edit would not expire it.

## Source fix I would ask a GO for (none made)

None until the owner answers the questions below; each answer changes what the fix is. Whichever is chosen, it would live in `usageCost.ts` and `workPacketRuntime.ts` (named by the unticked X-11 row only: `node scripts/who-lists.mjs` would confirm before a claim) with the journey's task C and D turned from gaps into checks.

## Owner questions (numbered by the chief on relay; I decide none)

1. When the provider reports no usage, or less than it used, should a cap still stop the task? Today the setting says it uses "the tokens the provider has already reported", so it does not; the work packet says "Usage not reported by the provider" and the task runs to the round limit (64). Options: leave it and say so next to the setting; count the bytes sent and received as a stand-in when usage is missing; or refuse to start a capped task on a provider that reports no usage.
2. The setting accepts 1,000 to 1,000,000,000, but with MiniMax any cap below about 190,000 (the first request's byte bound, 188,615 to 193,309 tokens here) sends nothing and says why after the fact. Should the setting warn when a value is typed that cannot send a request, raise the minimum, or stay as it is?

## Expiry

`node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` on the committed tip: see the line the delivery message quotes; both report no verified row expired. (A README-only commit follows this one.)

Pin: Code commit `56f4f98422cc9de7a623c183be69e806744f1833`. Code: `src/studio/assistant/usageCost.ts`; `src/studio/assistant/workPacketRuntime.ts`; `src/lib/assistantAi.server.ts`; `src/lib/minimaxAi.server.ts`; `src/studio/assistant/useAssistantChat.ts`; `src/studio/assistant/ExecutionSettings.tsx`. Re-proof: proof/growth/2026-11-09-x11-usage-cost/README.md.
