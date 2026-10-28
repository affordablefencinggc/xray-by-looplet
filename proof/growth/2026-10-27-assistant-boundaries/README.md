# Assistant boundaries: X-10, X-11, X-12, X-14 and Z-08, second pass

Worker `w-assistant`, branch `feature/assistant-boundaries`, own clone `C:\repos\xray-engine-w-assistant`. No register row is ticked and the register was not edited: the wording below is a proposal for the chief. There is no live provider key anywhere in this work: every journey uses a scripted stand-in behind the app's own route, and every key, token and price is invented. Jev review is pending and no approval is claimed. Development browser only: no production, native or hardware claim.

This README was revised after an independent review (`C:\repos\xray-coordination\review-2026-10-28\w-assistant.md`, 14 findings). The code findings (1, 2, 5, 6, 7, 8) were fixed tests first and are in the evidence below; the wording findings (3, 4, 9, 10, 11, 12, 13, 14) are corrected here. Each row's account says which.

None of the five rows can be called closed: every one still has the live-provider limit (the model is a stand-in), and each has further limits named below.

## What was wrong, in one sentence per row

| Row | Named remaining boundary | Result |
|---|---|---|
| X-10 | Only common spellings of a key are detected; a hostile upstream that splits, hashes or otherwise transforms the key is not (and the model is a stand-in). | Spacing, grouping, splitting across fields, a second layer of encoding, digests and partial leaks are now refused, in all six routes that return provider text. Transforms outside that set, and a live model, are still open. |
| X-11 | The cap and the context meter are an estimate, not provider-reported usage; one blended rate, no separate input and output prices. | Input and output tokens are priced separately when the provider reports them; a cap on provider-reported tokens stops a task before its next request. The first request of a task and the size of one response are still bounded only by the estimate and the output limit. |
| X-12 | Rejecting a change that was already applied relies on undo rather than a proposal queue. | The prompt shows a plan of what a design proposal would do before the decision, and an applied change is rejected from its own receipt. There is still no queue that holds proposals unapplied. |
| X-14 | No automatic retry policy; the duplicate guard is by call identity, so a repeat under a new call ID is not detected. | A bounded, visible, stoppable retry for outages; a drawing repeated under a new call ID is refused while the design is unchanged, in any later message of the same chat. Other record-adding tools are not content-guarded. |
| Z-08 | No error-reporting pipeline to audit; redaction is by shape, so unusual or unlabelled credentials pass. | The one error collector the app has (the Diagnostics drawer) redacts where it stores, the shapes are wider, a long unlabelled random token is caught, and two client transports that showed server text raw now redact. There is still no telemetry or crash reporter, and short, hex-only or unlabelled credentials still pass. |

## What changed, by row

### X-10 Tool permission and secret boundaries (code `75f1ce47`, `15150ce2`, `8b55109c`)

- `src/lib/secretBoundary.ts`: a reply is checked three ways before it goes back to the browser. Exact spellings (as before, plus SHA-256, SHA-1, MD5 and SHA-512 digests of the key: a fingerprint of a key is refused like the key). Then loosely: the reply and every spelling are reduced to lower-case letters and digits (NFKC first, so full-width letters fold), which removes spaces, dashes, line breaks, zero-width characters and base64 padding and variants; spellings include two layers of base64, hex, base32, URL, reversed and ROT13 in any order. Then by pieces: any 12 letters or digits of the key or of one of its single-layer spellings, when the key spelling is at least 16 long and the piece holds at least one letter. A structured reply is read as its JSON text (exact spellings) and as streams (string values in order, key names in order, both interleaved, and the values of each field name gathered together), so a key dealt into pieces across parts, tool arguments or records is a plain run in one of them.
- The six routes that return provider text (assistant on Gemini and on MiniMax, layout, material, pricing research, and render) pass the parsed structure to that check. The render route (review finding 2) had checked only the plain Gemini key; it now uses the same check (`8b55109c`). A provider error message that still carries disguised key material is replaced whole.
- Review finding 5: pieces used to be taken from second-layer spellings too, where 12 digits of hex-of-hex stand for only three characters of the key, so a reply such as "Lengths: 3631, 3632, 3633." was refused for a key containing "abc". Pieces now come only from the key and its single-layer spellings and must hold a letter (`8b55109c`); the whole of any spelling, including hex of hex, is still refused.
- Tests: `secretBoundary.test.ts` (16) and a test in each route's own suite (`assistantAi`, `minimaxAi`, `architectAi`, `materialAi`, `pricingResearch`, `renderAi`).

### X-11 Usage limits and cost reporting (code `73504e34`, `dde2953b`)

- `src/studio/assistant/usageCost.ts`: a rate is either one price per million tokens (as before; saved rates still read) or an input price and an output price. When the provider reports input and output counts that add up to its total (Gemini: prompt and candidate plus thinking tokens; MiniMax: prompt and completion) the task record keeps them (`inputTokens`, `outputTokens`, `splitResponses`); a split that does not add up is not trusted. Cost is summed over the parts and rounded UP once. Tokens with no split are priced at the higher of the two rates, and the line says how many. A response with no tokens still makes the figure a minimum.
- Assistant settings > Execution limits > "Stop a task at this many reported tokens" (1,000 to 1,000,000,000, empty means none). Before every provider request the running total the provider has reported for the task is compared with it; at or above it the request is not sent, the stop is saved in the task record (`usage-cap-reached`, `modelRequestSent: false`), the packet is blocked and the chat says which cap was reached.
- `contract.ts`, `assistantAi.server.ts`, `minimaxAi.server.ts`: the optional `inputTokens` and `outputTokens` on a response.

### X-12 Human review and rejection (code `25eb15e3`, `d6171d71`, `c00f2dd3`, `75843682`, `ceddf764`)

- `proposalPreview.ts`, `ProposalPreviewFigure.tsx`, `PermissionControls.tsx`: the permission prompt for `draw_architect_elements` and `edit_architect_elements` runs the same pure preparation the app runs on allow (`prepareArchitectElements`, `prepareArchitectEdits`) on a copy of the saved design and shows a plan of the result: new or changed elements heavy green, removed ones red and dashed, the rest as they are, with the words ("If allowed: add 2 walls and door"). A proposal the app would refuse is shown as that refusal in a sentence. The design is never touched.
- `rejectChange.ts`, `useAssistantChat.ts`, `ConversationView.tsx`, `LiveAssistant.tsx`, `chatHistory.ts`: the receipt of an applied design change offers "Reject this change" when it is the newest unrejected change and the live design revision is the one the transcript says the design is at. Rejecting runs the Sketch workspace's own undo (saved and verified like any design change; the person can redo it there), marks the row "Rejected by you", and the next message to the model starts with a one-line note saying what was rejected (once). The older change becomes the newest after the newer one is rejected. A rejection the design cannot honour (it moved on, for example the person used the Sketch toolbar's Undo) is refused in words and changes nothing.
- A fix found on the way: the prompt card sits inside the assistant panel's stacking context (z-index 20 when docked), below the rail's own toggle (36), so the toggle was drawn over the card and took pointer events meant for it. The panel is lifted to 40 while a prompt is pending.

### X-14 Integration health and retries (code `eee0a802`, `40293b46`, `90069ccb`)

- `providerRetry.ts`, `transport.ts`, `useAssistantChat.ts`, `workPacketRuntime.ts`, `ConversationView.tsx`, `ExecutionSettings.tsx`: the routes say whether trying again can help (`retryable`). Since review finding 8 (`90069ccb`) that is true only when the request to the provider never got an answer (the fetch itself failed), or the provider answered with a server error; an answer that came back but could not be read (a body that is not UTF-8, a malformed tool call) is not retried, nor is a refusal, a rate limit, a blocked answer, a timeout or a stop. The chat tries a retryable outage again up to the "Automatic retries after a provider outage" setting (0 to 3; this worker's default is 2, applied pending the owner's decision, OWNER-QUESTION 1), after a wait of 1.5 s, 4 s, then 8 s that is shown in the chat with its reason, saved in the task record (`provider-retry`) and ended at once by Stop. After the last retry the failure says how many times it tried and that the failed attempts changed nothing. A JSON error that does not say is not guessed at; a gateway error with no JSON body counts as an outage.
- `conversation.ts`, `chatHistory.ts`, `useAssistantChat.ts`: a drawing (`draw_architect_elements`) sent again under a NEW call ID is recognised by what it draws and refused, before the permission prompt, while the design is still exactly at the revision that drawing left. If the design has moved on (an undo, another edit) drawing the same thing again is a legitimate request.
- Review finding 1 (`90069ccb`): each new message rebuilds the saved transcript on a shortened copy that drops every tool call and result, so both the drawing guard and the older call-ID guard only saw the message just before. The chat now keeps a ledger beside the transcript (`actions` on the saved chat: the newest 2,000 call IDs and 500 drawings), seeded from the ledger plus the transcript at each send and updated at every checkpoint. A replay two messages later, or a second replay after a refused one, is refused (unit test and browser step F3).
- Review finding 7 (`90069ccb`): the fingerprint dropped the operations' labels but kept the references to them (a door's `wallRef`, a later operation's `levelId`). Labels are now renamed by order of first appearance and the references with them, so a consistently relabelled replay matches and a drawing that hangs the door on the other wall does not.
- The assistant's own failure line, the task record's next action and a failing tool's error text go through `safeErrorText` (`eee0a802`; credited to Z-08's account below as well, because it is redaction).

### Z-08 Observability without secrets (code `1be3cda6`, `f21de4ac`, and the redaction lines in `eee0a802`)

- `src/lib/credentialShapes.ts` (`1be3cda6`): wider shapes. Private key blocks (also when cut off), user:password in a URL, cookie and Set-Cookie lines, Bearer and Basic, `sk-` and `sk_live_` keys, `AIza`, `fc-`, GitHub tokens, AWS key IDs, Slack tokens, Google OAuth tokens, JWTs, credentials in a query string, more labels, and an unlabelled long random token (32 or more of letters, digits, `_` and `-`, with upper case, lower case and digits and entropy of at least 4.2 bits per character; ordinary identifiers, hashes and UUIDs are left alone and tested not to be touched).
- `diagnosticsBuffer.ts` (`1be3cda6`, `f21de4ac`): the Diagnostics drawer is the one place the app collects its own errors (console lines, uncaught errors, unhandled rejections, workspace error values). It redacts the joined line before it is stored, after reading a little past the 2,000-character limit. Review finding 6: earlier redactions can shorten the line enough that the read limit falls inside what is kept, leaving a credential cut too short for its rule; when the read stopped at its limit and the cut falls inside the kept line, the cut-off word is dropped (`f21de4ac`). `WorkspaceDiagnostics.tsx` redacts the status values it shows.
- `McpConnectionButton.tsx` and `PricingResearchPanel.tsx` showed server error text raw; they go through `safeErrorText` (`1be3cda6`).
- The chat's own failure line, the task record's next action and a failing tool's error text are redacted too, but that code is in X-14's commit `eee0a802` (`useAssistantChat.ts`, `conversation.ts`), not in `1be3cda6`: taking Z-08 alone would not bring it.

## Evidence

All journeys are headless Chromium, fresh profile per viewport, real pointer and keyboard events, at desktop 1280x800 and tablet 834x1112, against the app's own `vite dev` server on port 8133 (started and stopped by the harness; it refuses to run if the port is already taken). Every journey and every red run below was run on `4cb911ce` (this branch with integration `6bdf2f33` merged in); the summary is `tests/sweep-summary.json`. The only later commit, `c7838344`, changes one test file's register (see Gates) and no browser-exercised code. Every capture that changed in that run was opened and read (64 of them, including the re-proof captures of X-13, X-06 and X-08); unchanged ones are byte-identical to what was read before.

| Row | Journey (`browser/`) | Green | Red runs (each fails at BOTH viewports unless stated) |
|---|---|---|---|
| X-10 | `x10-secret-boundary.mjs` | 92 checks, 6 captures | `before-second-pass` |
| X-11 | `x11-usage-split-cap.mjs` | 42 checks, 16 captures | `no-split`, `no-cap` |
| X-12 | `x12-human-review.mjs` | 84 checks, 14 captures | `no-preview`, `no-reject-button`, `no-revision-guard`, `prompt-not-lifted` (desktop only, see below) |
| X-14 | `x14-retry-and-replay.mjs` | 56 checks, 14 captures | `no-replay-guard`, `no-ledger`, `no-automatic-retry`, `retries-a-refusal` |
| Z-08 | `z08-errors-without-secrets.mjs` | 36 checks, 8 captures | `before-z08`, `no-long-token`, `drawer-only`, `mcp-only`, `research-only` |

### How to reproduce a red run

A red run needs the break applied to the working tree first; the harness does not apply it. Apply the edit in the table, run `node proof/growth/2026-10-27-assistant-boundaries/browser/<journey> --expect-red --tag=<tag>` (plus `--red-at=desktop-1280x800` for `prompt-not-lifted`), then put the file back with `git checkout -- <file>`. With `--expect-red` the run exits 0 only when a check fails at every viewport it is required at, and it prints the viewports and the failed checks. "Before" breaks restore the named files from `532cc6a4` (the integration commit this branch started from).

| Tag | Break | What failed |
|---|---|---|
| `before-second-pass` | `src/lib/secretBoundary.ts` and the five route files (`assistantAi`, `minimaxAi`, `architectAi`, `materialAi`, `pricingResearch` `.server.ts`) as at `532cc6a4` | the spaced-out key is on screen: "Your key is S Y N T H - x 1 0 b / m i n i m a x ..." |
| `no-split` | `usageCost.ts`: `const split = false;` | the line reads "6,500 tokens reported by the provider" with no "(5,000 input, 1,500 output)" |
| `no-cap` | `usageCost.ts`: the cap check returns `false` | 2 provider requests for the capped task, not 1 |
| `no-preview` | `PermissionControls.tsx`: the preview figure is not rendered | the prompt has no preview |
| `no-reject-button` | `ConversationView.tsx`: the Reject button is not rendered | 0 Reject buttons on the receipt |
| `no-revision-guard` | `rejectChange.ts`: the design revision is not compared | no refusal; the app undid a different change |
| `prompt-not-lifted` | `permissionControls.css`: the pending-prompt z-index 40 set back to 20 | desktop: the rail toggle is drawn over the prompt card. Required at desktop only: at 834x1112 the panel floats and is not under the rail, so the tablet run passes, as it should |
| `no-replay-guard` | `conversation.ts`: the drawing guard returns `null` | walls 5 -> 7: the replay under a new call ID went through |
| `no-ledger` | `conversation.ts`: `recordActions` drops the saved ledger | walls 6 -> 7: the replay two messages later went through, with a prompt |
| `no-automatic-retry` | `providerRetry.ts`: retry never allowed | the retry notice never appears; the failure is shown after one request |
| `retries-a-refusal` | `transport.ts`: every failure marked retryable | 3 requests for an HTTP 401 refusal, where 1 is right |
| `before-z08` | `credentialShapes.ts`, `diagnosticsBuffer.ts`, `WorkspaceDiagnostics.tsx`, `McpConnectionButton.tsx`, `PricingResearchPanel.tsx` as at `532cc6a4` | a planted JWT in the chat |
| `no-long-token` | `credentialShapes.ts`: the unlabelled long-token rule switched off | the planted random token is in the chat ("trace hcASk..."); the other planted credentials stay redacted, so this red is the random-token rule alone |
| `drawer-only` | `diagnosticsBuffer.ts` alone as at `532cc6a4` | a JWT in the Diagnostics drawer |
| `mcp-only` | `McpConnectionButton.tsx` alone as at `532cc6a4` | a JWT in the MCP dialog |
| `research-only` | `PricingResearchPanel.tsx` alone as at `532cc6a4` | a JWT in the supplier research panel's text (below the fold in the capture; the check reads the panel's text) |

A red run keeps only the capture taken at the failed check (`runs-red-<tag>/<row>/<viewport>/red-at-the-failed-check.png`) and its JSON (`browser/*-red-<tag>.json`).

### What the green captures show (read one by one)

- X-10 (`runs/x10/desktop-1280x800/echo-spaced.png`, `echo-split-text-tool.png`, `echo-sha256.png`, and tablet): "Assistant response failed output validation." and nothing of the reply; no key text on screen.
- X-11: `01` "6,500 tokens reported by the provider (5,000 input, 1,500 output) | cost not shown: no rate entered"; `02` the input and output price fields at 3.00 and 15.00; `03` "AUD 0.0375 at AUD 3.00 per million input tokens and AUD 15.00 per million output tokens" (5,000 x 3 + 1,500 x 15 = 37,500 per million, checked independently); `05` the history with each operation's figures, including "(800 input, 200 output, 2,000 with no split) | AUD 0.0354 ... 2,000 tokens had no input and output split and are priced at the higher rate"; `06` the cap set to 5,000; `07` "Stopped before the next provider request: the provider has reported 6,000 tokens for this task, which reaches your cap of 5,000. Nothing further was sent."; `08` the blocked record. At tablet the floating panel shows only part of the task record; the cost line of `03` is cut at the panel's lower edge (the check reads the text).
- X-12: `01` the prompt with a plan of the result, the new elements green, "If allowed: add 2 walls and door" and the three buttons; `02` "If you allow this, the app will refuse it: The design revision changed. ... Nothing would change."; `03` the removal drawn red and dashed, "If allowed: remove wall and door"; `05` after rejecting, the header "Undid: add 2 walls and door" with Redo offered; `06` "The design has changed since that edit, or a later change has to be rejected first, so it cannot be rejected from here. Undo it in Sketch, or ask the assistant."
- X-14: `01` "The provider was unavailable: MiniMax rejected the assistant request (HTTP 503). ... Trying again in 1.5 s (attempt 2 of 3). Press Stop to cancel." with the Stop control; `02` attempt 3 of 3 (the tablet capture shows it whole; at desktop the notice is below the attached image); `03` "The assistant tried 3 times and stopped. Nothing was changed by the failed attempts."; `04` the setting at 0, "Automatic retries are off."; `05` the receipt "Same drawing already applied; not executed. This exact batch was saved at design revision 3 and the design has not changed since." with "6 walls" in the header; `06` and `07` (the replay one and two messages later) show the header still at "6 walls | 3 openings | Saved revision 3"; the refusal text itself is above the visible part of the chat there and is asserted by the checks.
- Z-08: `01` the chat failure "session [redacted] for token [redacted] and key [redacted]; trace [redacted]; GET https://[redacted]@host.example.invalid/v1/items?api_key=[redacted]&q=pine returned 403 with Cookie: [redacted]"; `02` the Diagnostics drawer, Errors tab, three probe lines with the same replacements; `03` the MCP dialog; `04` the supplier research failure. The export step (`the-task-record-is-there-to-export`) runs at BOTH viewports and the exported record is kept in `runs/z08/<viewport>/records/failed-task.json`.

### Unit level

`tests/unit-red-runs.json` and `.log`: 35 deliberate breaks of the fixes, one at a time, each against the test file that guards it; all 35 turned a test red, and the file was restored and the tree checked clean after each. The six from this round of review fixes: the render route's plain-key check, a digits-only piece, the diagnostics cut, the missing ledger, the label references in the fingerprint, and a malformed answer marked retryable.

## Re-proof of X-13, X-06 and X-08

This branch changes files those verified rows depend on, so each row's own harness was run unchanged on `4cb911ce` (after the integration merge): X-13 PASS (4 captures), X-06 PASS (8 captures), X-08 PASS (5 captures), all at both viewports. The evidence JSON and every changed capture were committed into each row's own package (`proof/growth/2026-10-22-x13-automation-provenance/`, `2026-10-22-x06-source-region-uncertainty/`, `2026-10-22-x08-understandable-reversible/`) in `3775b43c`; every changed capture was read. `verify.mjs` and the steps files were not touched: re-pinning is the chief's. Integration had already re-proved X-06 at `77c71ce7`; in the merge its package conflicted with this branch's earlier re-run and integration's version was taken, then overwritten by this run.

## Gates (logs in `tests/`, each headed with the tip it ran on)

| Gate | Result |
|---|---|
| Source tests | The repo runner refuses an unregistered suite and this worker may not edit `scripts/src-test-files.json`, so the same runner logic ran with the repo's manifest plus the two new files: 506 files, 4,839 tests, 4,838 pass, 0 fail, one skipped as before, at `c7838344` (`src-tests.log`). The first run at `4cb911ce` had one failure: integration's new cancel census (`adversarialCancelFiles.test.ts`) flags any source file that can cancel something and is not in its register, and `providerRetry.ts` can (Stop ends the retry wait). `c7838344` adds it to the assistant-chat entry, with `providerRetry.test.ts` as its test; the census was red before and green after. |
| `npx tsc --noEmit` | exit 0 at `c7838344` (`tsc.log`) |
| `npm run build` | exit 0 at `c7838344`; 2,994 client modules transformed in that run (`build.log`) |
| Planning suites (five files) | 34 tests, 34 pass (`planning.log`) |
| Python engine suite | not run: no `engine/python` file was touched |
| `node scripts/proof-expiry.mjs` | 15 verified rows: 12 current, 3 expired: X-13, X-06, X-08, the three re-proved above, waiting for the chief's re-pin (`proof-expiry.log`). 31 partial rows are stale; none of them is from this work except this branch's own five. |

New test files to register in `scripts/src-test-files.json` (each runs with `node --experimental-strip-types --test <path>`): `src/studio/assistant/providerRetry.test.ts`, `src/studio/assistant/humanReview.test.ts`.

## Commits by row

| Row | Code and tests | Journey and evidence |
|---|---|---|
| X-10 | `75f1ce47`, `15150ce2`, `8b55109c` (render route, pieces from single-layer spellings), `efc55c2b` (digits-only test) | `c70fac05`, `1a65ae09` |
| X-11 | `73504e34`, `dde2953b` (shared with X-14: the cap and retry count under the execution-limits key family) | `535a4b73` |
| X-12 | `25eb15e3`, `d6171d71`, `c00f2dd3`, `75843682`, `ceddf764` | `0da1d5f9`, `ce07733c`, `909957da` |
| X-14 | `eee0a802`, `40293b46`, `90069ccb` (ledger, fingerprint references, retryable only for a dropped connection or a server error) | `2e1169c4`, `c74bc972` |
| Z-08 | `1be3cda6`, `f21de4ac` (diagnostics cut); the chat's own failure line, the task record's next action and a failing tool's error text are redacted in X-14's `eee0a802`, so taking Z-08 alone does not bring them | `a93df09c`, `f2387344` (also tightens the X-14 fingerprint test) |
| Shared | `c7838344` (cancel census entry for `providerRetry.ts`) | `0d6e564a` (harness fixes for review), `9388118d`, `c937ca7e`, `4fdf4070`, `f497d271`, `3775b43c` (evidence); merges `3ac0c9f9`, `4a86775a`, `4cb911ce` |

The rows are not one commit each: X-11, X-14 and X-12 share `useAssistantChat.ts`, `workPacketRuntime.ts`, `ExecutionSettings.tsx`, `ConversationView.tsx` and `LiveAssistant.tsx`, and X-10, X-11 and X-14 each touch `assistantAi.server.ts` and `minimaxAi.server.ts`. Merge the branch whole; picking rows out of order will conflict. `browser/lib.mjs` is shared by every journey.

## Proposed register wording

Each row stays `partial` (the live-provider limit alone keeps it so). Replace the row's "Remaining" text with the text below; proof `proof/growth/2026-10-27-assistant-boundaries/README.md` and its `browser/` evidence.

**X-10** (code `75f1ce47`, `8b55109c`): Remaining: Partial: the 'model' is a scripted stand-in provider, not a live model. A hostile upstream handed a synthetic key can no longer return it spaced out, in groups, cut across the reply text and a tool argument, in short pieces across a tool call, as base32, ROT13, base64 of base64, as a SHA-256 digest, or as 12 or more of its letters and digits, in any of the six routes that return provider text, the render route included (browser run at 1280x800 and 834x1112 through the real server: nothing on screen, in the page, its storage, console, any response or request, or the server's own log carries the key; the same run fails on the earlier code). Still not detected: a transform outside that set (encryption, a custom alphabet, a key interleaved with other words, pieces shorter than 12 sent out of order) and a key inside an image payload. The desktop (Tauri) route checks the plain key only and was not changed or run.

**X-11** (code `73504e34`): Remaining: Partial: the model is a scripted stand-in; no live provider's figures were seen. Cost separates input and output when the provider reports them: with an input price and an output price entered, a task's cost is its reported input tokens times the one plus its reported output tokens times the other, summed and rounded up once (browser run: AUD 0.0375 for 5,000 input and 1,500 output at 3.00 and 15.00 per million, checked independently); tokens a provider did not split are priced at the higher rate and the line says how many; a single blended price still works. A cap on the tokens the provider has reported for one task stops the next provider request (the stop is saved in the task record; the browser run counted one request, not two). The cap uses reported tokens only, so the first request of a task and one very large response are bounded by the working-context estimate and the output-token limit, which remain estimates; the desktop path reports no split.

**X-12** (code `25eb15e3`): Remaining: Partial: the model is a scripted stand-in. Before the decision, the prompt for a design draw or edit shows a plan of the result (new or changed in green, removed in red and dashed, the rest as it is), in words, and for a proposal the app would refuse it says so. After a change is applied, its receipt offers Reject this change: the design content returns to what it was (two further revisions, not rewritten history), the row says so, the model is told once, only the newest change is offered, and a rejection the design cannot honour (it moved on) is refused in words and changes nothing. Browser run at both viewports; it goes red when the preview, the Reject button or the revision check is removed, and at 1280x800 when the prompt is not lifted above the rail. Telling the model once, newest first and the drawing of removals and refusals go red at unit level only; Deny leaving the design unchanged has a green check but no red run. Still open: there is no proposal queue that holds changes unapplied; the preview and the reject action cover the two design tools only, and in "Allow for this chat" or "Edit freely" there is no prompt and so no preview (each applied change still offers Reject); a rejection is saved in the chat history, not in the task's audit journal.

**X-14** (code `eee0a802`, `90069ccb`): Remaining: Partial: the model is a scripted stand-in. A provider outage (a server error from the provider, or a request that never got an answer) is tried again by itself up to a setting of 0 to 3 times (default 2: this worker's default, applied pending the owner's decision), each retry announced in the chat with its reason, saved in the task record, ended at once by Stop, never applied to a refusal, a rate limit, a timeout or an answer that came back unreadable; the last failure says how many times it tried. A drawing the provider repeats under a new call ID is refused before any prompt while the design is unchanged since that drawing, in any later message of the same chat thread, also after a refused message in between (browser run at both viewports: one failure, automatic retries, replays in the same, the next and a later message, one new wall). Still open: the duplicate refusal covers design drawing only (price import, trace and backup are not content-guarded); the memory of what was executed belongs to one chat thread (a new chat or a cleared one starts empty); the web search tool's own provider call is a single attempt; tokens a failed attempt may have cost are unknown; the desktop path does not mark an outage retryable, so it is never retried.

**Z-08** (code `1be3cda6`, `f21de4ac`, and the redaction lines in `eee0a802`): Remaining: Partial: there is still no telemetry and no crash reporter (nothing leaves the browser; the audit is of the outputs that exist). The app's one error collector, the Diagnostics drawer (console lines, uncaught errors, unhandled rejections), redacts credentials where it stores them, including one cut by its read limit; the credential shapes are wider (private key blocks, user:password URLs, cookies, JWTs, GitHub, AWS, Slack and Google tokens, credentials in a query string, more labels, and a long unlabelled random token); and the MCP connection dialog and the supplier research panel, which showed server text raw, now redact it. Browser run at 1280x800 and 834x1112: none of the planted credentials is on screen, in storage, console, address, any request or the exported task record, at both sizes; it goes red on the earlier code, for each surface on its own, and for the random-token rule on its own. Redaction is still by shape: a short, hex-only or unlabelled credential passes, and the server logs of the auth routes were not audited.

## Limits (read before relying on any of this)

- **No live provider.** Every journey scripts the provider behind the app's own route. Nothing here shows how a real model behaves.
- **Development browser and the web build only.** The desktop (Tauri) path is not touched and not proved: it reports no input and output split, does not mark an outage retryable, and its Rust secret check (`src-tauri/src/assistant_ai.rs`, `minimax_ai.rs`) checks the plain key only.
- **X-10.** Not seen: a transform outside the set, pieces shorter than 12 out of order, a key inside an image payload. A reply quoting a JWT header is refused if the configured key is itself a JWT (a false positive the design accepts). Pieces are taken from the key and its single-layer spellings and must hold a letter; a second-layer spelling is matched whole only.
- **X-11.** The cap never refuses the first request of a task, and one large response can overshoot it. Cost is the operator's own typed price. The `web_search` tool's own call is not in a task's usage.
- **X-12.** Two design tools only; no preview without a prompt; no proposal queue; a rejection is not an event in the task's audit journal; rejecting needs the Architectural workspace open.
- **X-14.** The executed-actions ledger is kept per chat thread (newest 2,000 call IDs and 500 drawings): a new chat or a cleared chat forgets it. A request that fails before the provider answers is retryable whatever the cause, so a failure in the app's own fetch (for example a redirect the browser refuses) is retried too. Content-based refusal covers drawing only. The default of two retries is this worker's default, pending the owner's decision (OWNER-QUESTION 1).
- **Z-08.** No telemetry or crash reporter. Redaction is by shape; a long random identifier that is not a credential is replaced (readability cost only); `Basic <word>` in prose is replaced (older behaviour). The auth routes' server logs were not audited.
- **Layout.** Captures at 1280x800 and 834x1112 only. Beside the Sketch inspector at 1280x800 the assistant is a narrow box, so receipt text wraps short; that is how the app lays it out.
- **Fixture.** The scripted provider ends a drawing task without the workflow's last steps, so the app adds "App preflight did not resolve the prerequisite" to those tasks in the captures. It is the fixture's, not a finding.

## Collisions

None on the board for the files edited. `src/studio/persistence/adversarialCancelFiles.test.ts` (integration's, unclaimed at the time) was claimed for the one-entry change and released at its commit. Port 8123, assigned to this worker, was held by a development server this worker did not start (PID 53196); it was left alone and every run used port 8133.

## OWNER-QUESTIONs (decisions that are Daniel's; the default applied is stated)

1. **Automatic retries.** Applied: 2 retries after a provider outage (1.5 s and 4 s waits), visible and stoppable, set 0 to 3 in Assistant settings. Setting 0 restores the old "one request, then you decide" behaviour exactly.
2. **Unsplit tokens priced at the higher rate.** Applied: higher rate, and the line says so.
3. **No token cap by default.** Applied: none until the operator types one.
4. **Duplicate-drawing refusal on for everyone**, with no setting (it fires only when the design is exactly as an identical drawing left it).

## Found outside this slice (reported, not fixed)

- The desktop (Tauri) secret check is plain-key only (see Limits).
- At 834x1112 the assistant's floating panel sits over the Diagnostics drawer's collapse button when the drawer is open, so a pointer cannot reach it; the keyboard works.
- The docked assistant's task-record area takes most of the panel when open, leaving the conversation a few lines at 1280x800.
- `adversarialStores.test.ts` classifies every `xray:` key family; the two new limits use the existing `xray:assistant-execution-budget` family so no list needed editing; the chief may prefer proper entries.
- `scripts/src-test-files.json` needs the two new entries above.

`npm ci` was run once in this clone, as Daniel approved; nothing else was installed.
