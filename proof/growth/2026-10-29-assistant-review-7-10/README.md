# Review findings 10 (X-11) and 7 (X-12)

Worker `w-assistant`, branch `feature/assistant-review-7-10` (from integration `bdf0a98c`), own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the texts at the end are for the chief. **No live model**: a scripted stand-in behind the app's own `/api/minimax-ai` route. Development browser only. Jev review is pending; nothing here is an approval.

Source of both findings: Codex A's independent review, `C:\repos\xray-coordination\review-2026-10-29\codex-t2.md`.

## Finding 10 (X-11): the cap can be exceeded by an input estimate error

"The request output limit subtracts the app's ceil(characters/4) input estimate, not provider-counted input ... If the provider counts 26,545 input tokens for that same request and it emits all 3,456 permitted output tokens, reported usage is 30,001, over the configured cap."

### What changed (code `56f4f984`)

- `src/studio/assistant/usageCost.ts`: `utf8InputBound` is an upper bound on what a provider can count as a request's input without its tokenizer: the UTF-8 bytes of the request's contents and declarations, the declarations a second time (a provider may render them again, for example indented), the operating manual the route adds, and a 1,024-token framing allowance for the template around messages and tools. A byte-level tokenizer never makes more tokens than bytes. Images: their base64 bytes are in the count, but an image's token cost is the provider's and is not documented, so a request carrying images is marked not guaranteed. `boundOutputToCap` takes the input bound and its basis and says the basis in its refusal.
- `src/studio/assistant/workPacketRuntime.ts`: a capped request is bounded by the byte bound; the bound, its basis and whether it is guaranteed are saved in the task record (`usage-cap-bound`, also when it did not lower the limit), and a refusal as `usage-cap-reached` with the same fields. On the web Gemini route (`providerCountsInput`) the request is instead handed over with the tokens the cap still allows (`usageCap`), and the route's own bound or refusal is saved in the task record when it arrives.
- `src/lib/assistantAi.server.ts`, `src/routes/api.assistant-ai.ts`: under a cap the Gemini route asks Gemini to count the request first (`countTokens`, the provider's own count: the basis `provider-count`), lowers the output limit to what the cap leaves, tells the model in a part of the system instruction of its own (counted by its bytes at the largest value it can take), refuses with the numbers (HTTP 409, not retried) when fewer than 1,024 are left, and falls back to the byte bound if Gemini cannot count. Grounded web search adds input Gemini does not count beforehand, so that bound is marked not guaranteed.
- `src/studio/assistant/contract.ts` (`usageCap` on the request, `capBound` on the response), `transport.ts` and `providerRetry.ts` (a route's refusal carried to the browser), `useAssistantChat.ts` (the refusal saved in the task record before the chat shows it).

### Does a bound truly hold?

- **Text requests, every path:** yes, on two assumptions that MiniMax does not publish: its tokenizer is byte-level (every token covers at least one byte of what is sent) and its chat template adds no more than the framing allowance. Under those, what the provider counts plus the output limit is within the cap.
- **Web Gemini:** the input is Gemini's own count, so the finding's case cannot happen. The output limit is enforced by Gemini; community reports, not Google's documentation, say thinking tokens count against it.
- **Requests carrying images** (the default model reads them; a drawing open in the app attaches its image): **no documented bound.** The base64 bytes are counted, and they are usually far more than an image's token cost, but MiniMax does not document that cost, so the task record marks these requests `guaranteed: false`. **Gemini web search:** likewise not guaranteed.
- **Cost of the bound:** for this app the byte bound is about 7 times the old estimate (the tool declarations are about 80 KB and are counted twice), so with MiniMax a cap below about 200,000 tokens refuses every request. That is the honest cost of a bound without the provider's tokenizer.

Hence the proposed X-11 wording below is **partial**, with the image case named. A verified alternative is given if the chief accepts text requests and Gemini counts as the scope.

### Tests (written first; `tests/red-before-finding-10.log`: 10 of 31 failed on the code before)

`src/studio/assistant/capBound.test.ts` (8 tests): the review's input (estimated 26,544, counted 26,545: the old bound gives 30,001; the byte bound refuses), for any request that is sent the most a byte-level tokenizer can count plus the output limit fits the cap, the declarations counted twice and the framing allowance, images not guaranteed, the refusal sentence with its basis, and the runtime saving the basis. `src/lib/assistantAi.server.test.ts` (4 new): Gemini counts first and the output limit is what the cap leaves after the count and the limit sentence; a count that leaves too little sends nothing and refuses with the numbers; no count falls back to bytes; web search not guaranteed.

### Browser: `browser/x11-input-bound.mjs`

At each viewport the stand-in writes the whole answer it is allowed and, under a cap, counts one input token more than the app allowed for (the review's 26,545 against 26,544), but never more than every byte it reads. Evidence `browser/x11-input-bound.json`: **12 checks per viewport (24), 6 captures, PASS at both viewports** on `56f4f984`.

| | Desktop 1280x800 | Tablet 834x1112 |
|---|---|---|
| Probe (no cap): old estimate / byte bound / every byte | 25,941 / 188,605 / 104,205 | 25,938 / 188,596 / 104,196 |
| Task A, cap 30,000: sent | 0 requests; refused with basis utf8-bytes, input at most 191,238 | 0; 191,220 |
| Task B, cap 202,000: first request | output limit 8,982; every byte 108,617 + 8,982 = 117,599 | 9,009; 108,590 + 9,009 = 117,599 |
| Task B: task record usage-cap-bound | utf8-bytes, guaranteed, input 193,018, not below and within 16 of the harness's own byte count of the request as sent (the output limit the model is told has fewer digits than the one counted) | 192,991, the same |
| Task B: reported by the stand-in | 117,599 of 202,000; the second request not sent | the same |

Captures (`runs/<viewport>/`), each opened and read: `01-cap-a-not-sent` (the chat: "this request's input is at most 191,238 tokens (its size in bytes, which a byte-level tokenizer never exceeds) ... Nothing was sent."), `02-cap-b-set` (the cap 202,000), `03-cap-b-second-not-sent` (the second request refused with 117,599 already reported). Task records `task-a.json`, `task-b.json`.

**Red** (`--tag=estimate-bound`, the byte bound replaced by the old estimate, i.e. the code before the fix): at both viewports task A sends its request with the old limit and the stand-in reports **30,001 against the cap of 30,000**, the finding's own number; the capture shows the chat saying 30,001 reached the cap. Unit breaks: the bound as the estimate, the declarations once, no framing allowance, Gemini's count not asked for, the limit sentence not counted: 5 of 5 red.

## Finding 7 (X-12): the rejection can be left out of the journal after a compare-and-swap conflict

"recordRejectionInJournal reads the matching packet and events, then attempts one save ... useAssistantChat catches every journal error as null ... and reports that the task is not in this device's records even when it found the matching task and the save failed."

### What changed (code `47d2ea84`)

- `src/studio/assistant/rejectionJournal.ts`: when the save is refused (the task moved on in another action or window), the task is read again and the save retried from its new sequence and head, up to `JOURNAL_ATTEMPTS = 3`; a rejection another window already recorded (same chat entry) is not recorded twice. The result says `recorded`, `no-task`, `not-recorded` (found, every save refused) or `unreadable` (the task records could not be read), and `rejectionRecordNote` gives the sentence for each: "The task that made it was found, but the rejection could not be recorded in its task record (it kept changing in another action or window); the rejection is recorded in this chat." "Not in this device's task records" is said only for `no-task`.
- `useAssistantChat.ts`, `ConversationView.tsx`, `chatHistory.ts`, `rejectChange.ts`: the chat and the receipt take that sentence; the saved chat keeps the outcome (`journal`), and chats saved before still open.

### Tests (written first; `tests/red-before-finding-7.log`: 8 of 8 failed on `bdf0a98c`)

`rejectionJournal.test.ts` (8 tests) with an in-memory journal that has the store's compare-and-swap: the finding's input (task at 12, another window appends 13: the save from 12 is refused, the retry from 13 records it), a conflict on every try (three tries, the found-but-not-recorded sentence, never "not in this device"), no double recording, unreadable records not reported as no task, and the chat and receipt wiring.

### Browser: `browser/x12-journal-conflict.mjs`

The other window is a fixture: just before the app opens its compare-and-swap transaction on the task store, the harness opens its own write transaction on the same stores (so it runs first) and appends a well-formed event made with the app's own `hashEvent`. Evidence `browser/x12-journal-conflict.json`: **7 checks per viewport (14), 4 captures, PASS at both viewports** on `56f4f984`.

- A, one other-window write: the design content is back exactly; the receipt reads "... (design revision 4). Recorded in the task record."; the stored journal holds the other window's event at sequence 24 and the rejection at 25; the exported task record (the panel's own button) verifies: 25 events, chain to the head.
- B, an other-window write before each of three tries: the receipt reads "... (design revision 6). The task that made it was found, but the rejection could not be recorded in its task record (it kept changing in another action or window); the rejection is recorded in this chat."; the stored journal holds the three writes (24, 25, 26), no rejection, and verifies.

Captures, each opened and read: `01-recorded-after-one-conflict`, `02-found-but-not-recorded` (at desktop the docked panel shows the start of B's sentence, cut by the composer; the tablet capture shows all of it, and the check asserts the whole sentence). The exported record of A is `task-record-a.json`.

**Red** (`--tag=one-save`, `JOURNAL_ATTEMPTS = 1`, the code before the fix with its new wording): at both viewports scenario A's receipt says the task was found but the rejection could not be recorded instead of "Recorded in the task record." (with the old wording it said the task was not on this device). The red captures show the chat's end; the failing text is in `browser/x12-journal-conflict-red-one-save.json`. Unit breaks: the retry keeping the stale task, double recording, unreadable reported as no task, the old wording: 4 of 4 red.

All breaks: `tests/breaks.mjs`, `tests/breaks.json`, `tests/breaks.log`: **11 of 11 red** (2 browser, 9 unit).

## Rows re-run in the pricing package (refresh-proof)

The change expires X-11, X-12, X-13 (`workPacketRuntime.ts`) and X-14 (`useAssistantChat.ts`, `chatHistory.ts`, `providerRetry.ts`). In `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` X-11 now points at `x11-input-bound` and X-12 at `x12-journal-conflict` (copied into their packages); X-13 and X-14 keep their harnesses.

`refresh-proof --h0 56f4f984 --rows X-11,X-12,X-13,X-14` at `1f4d9ed6`: typecheck exit 0, build exit 0, the standing source suite 14 batches with 5,375 tests and 0 failures, the four focused suites pass, and `x11-input-bound` (6 captures) and `x12-journal-conflict` (4 captures) PASS at both viewports. `x13-automation-provenance` needs a running server (it takes the URL as its argument and starts none), so its first attempt timed out against the default URL; it was run again with `--rows X-13 --skip-gates --url` against this clone's dev server on 8134, PASS (4 captures). `x14-replay-other-tools` was run with `--rows X-14 --skip-gates`, PASS (12 captures). Each journey's source commit is `1f4d9ed6` with no source change, and the gate logs in each package are from the first run at `1f4d9ed6`. Every capture that changed was opened and read (17; the rest were byte-identical). `pin-verify` and the register edit are the chief's.

## Gates

| Gate | Result |
|---|---|
| `npx tsc --noEmit`, `vite build` | exit 0 and exit 0 at `1f4d9ed6` (`proof/growth/2026-10-22-x11-usage-cost/tests/typecheck-and-build.log`, the same in the other three packages) |
| Source tests (`node scripts/run-src-tests.mjs`) | 14 batches, 5,375 tests, 0 failures at `1f4d9ed6` (`.../tests/src-tests.log` in each package) |
| Focused suites | usage-cost, permission, provenance and conversation suites pass (`.../tests/*-suite.log`) |
| Planning suites (five files) | 34 of 34 (`tests/planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | X-12, X-13 and X-14 expired by this branch until the chief re-pins them; X-11 is partial in rows.mjs and reads stale; nothing else expired; 45 of 45 other ticked rows current (`tests/proof-expiry.log`) |

## Proposed register text

X-11 (partial; it replaces the whole row):

> - [ ] **X-11 Usage limits and cost reporting** - Provider usage is capped and reported per operation. State: partial (no live model;
> re-assessed 2026-10-29 after review finding 10, w-assistant; Jev review pending). Each task records the tokens the provider reports,
> with their input and output split when the provider gives one that adds up to its total, per operation; with an input and an output
> price entered (and where they come from) each operation's cost is shown, rounded up once; with no rate only tokens are shown. A cap on
> the tokens the provider reports for one task bounds every provider request of the task, the first included: the answer may use only
> what the cap leaves after the tokens already reported and the request's own input, the provider enforces that output limit and the
> model is told it, and a request that would leave fewer than 1,024 tokens is not sent. The input is never the app's estimate (review
> finding 10: estimated 26,544, counted 26,545, reported 30,001 against 30,000): on the web Gemini route it is Gemini's own count of the
> request, asked before sending; on every other path it is the request's size in UTF-8 bytes, which a byte-level tokenizer never
> exceeds, plus the tool declarations again and a 1,024-token framing allowance; the task record names the basis and whether the bound
> is guaranteed. Browser runs at 1280x800 and 834x1112 against a scripted stand-in that counts one token more than the app allowed for
> (never more than every byte) and writes the whole answer: with a cap of 30,000 nothing is sent (the byte bound is about 191,000) and
> the chat says why; with a cap of 202,000 the first request is sent and every byte counted plus the answer stays within the cap, and
> the second is not sent; red when the bound is the old estimate (30,001 reported). Gemini's count by unit tests. Code: `73504e34`,
> `dde2953b`, `d7b219ad`, `56f4f984`; `src/studio/assistant/usageCost.ts`; `src/studio/assistant/workPacketRuntime.ts`;
> `src/lib/assistantAi.server.ts`. Proof: `proof/growth/2026-10-29-assistant-review-7-10/README.md`;
> `proof/growth/2026-10-22-x11-usage-cost/steps/X-11.md`. Remaining: a request carrying images is bounded by its bytes, which is not a
> documented bound on an image's token cost (the task record marks it not guaranteed), and Gemini web search adds input not counted
> beforehand; the byte bound rests on a byte-level tokenizer and a template within the allowance, neither published by MiniMax; it is
> about 7 times the real input for this app, so with MiniMax a cap below about 200,000 tokens refuses every request; the Gemini route and
> the desktop app were not run in the browser. What would close it: a provider's own count of the input before sending on every path
> (MiniMax offers none today), or, when a cap is set, refusing a request whose input cannot be counted or guaranteed (images, Gemini web
> search). No production, native or customer-data claim. [section 03]

The chief decided X-11 stays partial (2026-10-29): a cap that cannot be guaranteed for image requests, or for MiniMax with no published tokenizer, does not meet "Provider usage is capped". The honest bound stays as built, with guaranteed true or false in the task record.

X-12 (verified; it replaces the whole row):

> - [x] **X-12 Human review and rejection** - Rejected proposal leaves authoritative design unchanged. State: verified (no live model;
> re-assessed 2026-10-29 after review finding 7, w-assistant; Jev review pending). In "Ask before edits" every design edit the
> assistant proposes waits unapplied in the permission prompt, which draws the result on a copy of the design and says when the app
> would refuse it; Deny leaves the saved design record byte-identical. A change that was allowed and applied is rejected from its own
> receipt: the app runs the Sketch workspace's own undo of exactly that change, only while the design is still at the revision that
> change left (newest first), the design content returns exactly, the model is told once, and the rejection is recorded as
> person-rejected-change in the hash-chained audit journal of the task that made the change. A compare-and-swap conflict with another
> action or window is retried after reading the task again (up to three tries), a rejection already recorded is not recorded twice, and
> if every try is refused the receipt says the task was found but the rejection could not be recorded ("not in this device's task
> records" only when no task holds the change). Browser runs at 1280x800 and 834x1112 with real input against a scripted stand-in: with
> another window's write before the save the rejection is recorded on top of it and the exported journal verifies (SHA-256 chain to the
> head); with a write before every try nothing is recorded, the receipt says so, and the journal still verifies; red with one save, and
> earlier when the preview, the Reject button, the revision guard or the journal entry is removed. Code: `25eb15e3`, `698d8766`,
> `47d2ea84`; `src/studio/assistant/rejectionJournal.ts`; `src/studio/assistant/rejectChange.ts`;
> `src/studio/assistant/proposalPreview.ts`; `src/studio/assistant/useAssistantChat.ts`; `src/studio/assistant/ConversationView.tsx`.
> Proof: `proof/growth/2026-10-29-assistant-review-7-10/README.md`; `proof/growth/2026-10-22-x12-permission-reachability/steps/X-12.md`.
> Limits: the other window is a fixture write in the same page, not a second window; after three refused saves the rejection is in the
> chat only, not queued; the preview covers the two design tools that add or change elements, and in "Allow for this chat" or "Edit
> freely" there is no prompt and so no preview, though each applied change still offers Reject; there is no queue of several pending
> proposals; what a live model proposes is not shown. No production, native or customer-data claim. [section 03]

X-13 and X-14 keep their wording; only their pins move (the chief's pin-verify).

## Commits

- `47d2ea84` finding 7 code and tests; `56f4f984` finding 10 code and tests (the H0 for the refresh).
- `1f4d9ed6` the X-11 and X-12 row records and journey copies.
- The refresh-proof evidence commit and the proof commit that adds this package.
