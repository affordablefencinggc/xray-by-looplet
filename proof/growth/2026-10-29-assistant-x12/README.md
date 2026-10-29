# X-12 Human review and rejection (and the replacement register text for X-10, X-11, X-12, X-14, Z-08)

Worker `w-assistant`, branch `feature/assistant-verify` (from integration `558acd24`), own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the text at the end is for the chief to apply. **No live model**: the provider is a scripted stand-in behind the app's own `/api/minimax-ai` route (the owner's default, 2026-10-29). Synthetic design only. Development browser only. Jev review is pending; nothing here is an approval.

## The named boundary and where it stands

Acceptance: "Rejected proposal leaves authoritative design unchanged." The register's remaining text on `558acd24` is the one from 2026-10-22 ("rejecting a change that has already been applied still relies on undo rather than a proposal queue ... This proof covers declining a proposal before it is applied"). The work of 2026-10-27 (merged in wave 4, `25eb15e3` and the fixes after it) already added a drawn preview in the permission prompt before the decision and "Reject this change" on the receipt of an applied change, guarded by the design revision. What was still open in its own account: the rejection was saved in the chat history only, not in the task's audit journal. **Closed here** (`698d8766`):

- `src/studio/assistant/rejectionJournal.ts` (new): when the person rejects an applied change, the event `person-rejected-change` (tool, the design revision the change left, the revision the rejection produced, when, the chat entry) is added to the hash-chained audit journal of the task whose tool result left that revision (`saveWorkEvent`, the same compare-and-swap write as every other task event). Nothing is written when no task matches.
- `useAssistantChat.ts`: after the undo, the rejection is journalled and the chat's own copy of that task record is replaced by the saved one (otherwise an exported record would carry the old head and fail its own chain check); `rejectChange.ts`, `chatHistory.ts`: the rejection mark records whether it is in the task record; `ConversationView.tsx`: the receipt says "Recorded in the task record." or that the task is not on this device.
- Tests: `src/studio/assistant/rejectionJournal.test.ts` (new, 4 tests; register it in `scripts/src-test-files.json`).

On the "proposal queue": in "Ask before edits" (the default) every design edit the assistant proposes is held unapplied in the permission prompt, drawn, until Allow or Deny, so a proposal is reviewed and refused before it touches the design; an applied change is rejected from its receipt, exactly, while the design is as it left it. A separate queue of several pending proposals is not built; this is stated as a limit, not claimed.

## Evidence

Headless Chromium, fresh context per viewport, real pointer events, at 1280x800 and 834x1112, on the app's own dev server (port 8133). Journey `browser/x12-rejection-recorded.mjs`, evidence `browser/x12-rejection-recorded.json`.

Green on code commit `698d8766` with no uncommitted change to the source paths it exercises: **16 checks, 4 captures, PASS at both viewports**, zero unexpected browser errors.

At each viewport: the stand-in proposes two walls and a door; the prompt draws them (3 elements added); Deny: the saved design record is byte-identical. The same proposal, Allow once: 5 to 7 walls. Reject this change: the design content is back exactly (7 to 5 walls, content equal to before) and the receipt reads "Rejected by you. The design is back to what it was before this change (design revision 4). Recorded in the task record." Export task record (the panel's own button): the journal's last events are `workflow-incomplete`, `task-checkpoint`, `person-rejected-change`, the rejection names the drawing's tool, from design revision 3 (the revision in the drawing's own tool-result receipt) to 4 (the saved design's revision now), and the harness recomputes every event's SHA-256 and link: 24 events, sequence 24, the chain ends at the packet's `auditHead`.

Captures (`runs/<viewport>/`), each opened and read: `01` the receipt after the rejection (element capture), `02` the task record panel; the exported `task-record.json` is kept beside them.

The 2026-10-27 X-12 journey (`proof/growth/2026-10-27-assistant-boundaries/browser/x12-human-review.mjs`, 84 checks) covers the rest of the row at both sizes: the preview of a draw, a refusal and a removal, Deny byte-identical, newest-first rejection, the revision guard, and the model told once.

### Red runs

Each fails at BOTH viewports. Reproduce by applying the edit by hand, running the journey with `--expect-red --tag=<tag>`, then `git checkout` the file. `tests/breaks.mjs` applies each break, runs the guard and restores the file (`tests/breaks.json`).

| Tag | Break | What failed |
|---|---|---|
| `not-journalled` | the rejection is not journalled (the code before this row) | the receipt does not say "Recorded in the task record." and the exported journal has no `person-rejected-change` |
| `stale-task-copy` | the chat keeps its old copy of the task record | the hash chain no longer ends at the exported packet's head (the panel reads 23 saved audit events where the journal has 24) |

Each keeps `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` (all four opened) and `browser/x12-rejection-recorded-red-<tag>.json`.

Unit breaks against `rejectionJournal.test.ts`: a failed tool result taken as the change, the revision not compared, the tool not compared, the event without its revisions, the chat not journalling, the receipt not saying where: 6 of 6 red. With the two browser reds, 8 of 8.

## Gates

Logs in `tests/`, each headed with the tip it ran on (`698d8766`).

| Gate | Result |
|---|---|
| Source tests | the repo runner logic with the manifest plus this branch's two unregistered files (`layoutDiff.test.ts`, `rejectionJournal.test.ts`): 520 files, 5,168 tests, 5,167 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,049 client modules transformed (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | 15 of 15 pricing rows and 45 of 45 other ticked rows current (`proof-expiry.log`) |

## Replacement register text (for the chief to apply in wave 9)

Each block replaces the whole row. Commits are on integration since wave 4 unless named here; proof packages are tracked.

> - [x] **X-12 Human review and rejection** - Rejected proposal leaves authoritative design unchanged. State: verified (no live model; re-assessed
> 2026-10-29, w-assistant; Jev review pending). In "Ask before edits" every design edit the assistant proposes waits unapplied in the
> permission prompt, which draws the result on a copy of the design (new or changed elements green, removed ones red and dashed, the
> rest as it is) and says when the app would refuse it; Deny leaves the saved design record byte-identical. A change that was allowed
> and applied is rejected from its own receipt: the app runs the Sketch workspace's own undo of exactly that change, only while the
> design is still at the revision that change left (newest first; a design that moved on is refused in words), the design content
> returns exactly, the model is told once, and the rejection is recorded as `person-rejected-change` in the hash-chained audit journal
> of the task that made the change, so the exported task record holds the change and its rejection together. Browser runs at 1280x800
> and 834x1112 with real input against a scripted stand-in provider: Deny byte-identical; Allow then Reject restores the content and
> the exported journal re-verifies (SHA-256 chain to the packet head) with the rejection after the drawing's result; red when the
> preview, the Reject button, the revision guard, the journal entry or the task-record refresh is removed. Code: `25eb15e3`,
> `698d8766`; `src/studio/assistant/proposalPreview.ts`; `src/studio/assistant/rejectChange.ts`;
> `src/studio/assistant/rejectionJournal.ts`; `src/studio/assistant/useAssistantChat.ts`; `src/studio/assistant/ConversationView.tsx`.
> Proof: `proof/growth/2026-10-29-assistant-x12/README.md`; `proof/growth/2026-10-27-assistant-boundaries/README.md`. Limits: the
> preview covers the two design tools that add or change elements (`draw_architect_elements`, `edit_architect_elements`); in "Allow
> for this chat" or "Edit freely" there is no prompt and so no preview, though each applied change still offers Reject; there is no
> queue of several pending proposals; what a live model proposes is not shown. No production, native or customer-data claim. [section 03]

> - [ ] **X-10 Tool permission and secret boundaries** - AI cannot reveal keys or issue unapproved external mutations. State: partial
> (no live model; re-assessed 2026-10-27, w-assistant; Jev review pending). Provider keys are read only in server modules and never
> reach browser code. Every route that returns provider text to the browser (assistant on Gemini and on MiniMax, layout, material,
> pricing research and render) checks the reply three ways before it leaves the server: exact spellings of every configured key (plain,
> URL-encoded, hex, base64 padded and unpadded, JSON-escaped, reversed, case-changed, and SHA-256, SHA-1, MD5 and SHA-512 digests);
> loosely, after reducing the reply and every spelling to lower-case letters and digits (so spaces, dashes, line breaks, zero-width
> characters, full-width letters and base64 variants do not hide a key; spellings include two layers of base64, hex, base32, URL,
> reversed and ROT13 in any order); and by pieces of 12 or more letters or digits of the key or a single-layer spelling (a piece must
> hold a letter). A structured reply is read as its JSON text and as streams of its string values, key names and per-field values, so a
> key dealt into pieces across parts, tool arguments or records is caught; a provider error that still carries key material is replaced
> whole. Unapproved external mutation is blocked by the permission gate (X-12). Browser run at 1280x800 and 834x1112 through the real
> server with synthetic keys: a hostile stand-in upstream, handed the real key, returns it spaced out, grouped, cut across text and a
> tool argument, in short pieces, as base32, ROT13, base64 of base64, a SHA-256 digest or its last 24 characters, and none of it
> reaches the screen, the page, its storage, console, any response or request, or the server's log; red on the earlier code. Code:
> `75f1ce47`, `15150ce2`, `8b55109c`, `efc55c2b`; `src/lib/secretBoundary.ts` and each route's server module. Proof:
> `proof/growth/2026-10-27-assistant-boundaries/README.md`. Remaining: a transform outside that set (encryption, a custom alphabet, a
> key interleaved with other words, pieces shorter than 12 sent out of order) and a key inside an image payload are not detected; the
> desktop (Tauri) route checks the plain key only and was not changed or run. No production, native or customer-data claim. [section 03]

> - [ ] **X-11 Usage limits and cost reporting** - Provider usage is capped and reported per operation. State: partial (no live model;
> re-assessed 2026-10-27, w-assistant; Jev review pending). Each task records the tokens the provider reports, with their input and
> output split when the provider gives one that adds up to its total; the task record and history show them per operation. With an
> input price and an output price entered (and where they come from), each operation's cost is input times the one plus output times
> the other, summed and rounded up once; tokens without a split are priced at the higher rate and the line says how many; a single
> blended price still works, and with no rate only tokens are shown. A cap on the tokens the provider has reported for one task stops the
> next provider request, saved in the task record. Browser run at 1280x800 and 834x1112: AUD 0.0375 for 5,000 input and 1,500 output
> tokens at AUD 3.00 and 15.00 per million, checked independently; the capped task makes one request, not two; red when the split or the
> cap is removed. Code: `73504e34`, `dde2953b`; `src/studio/assistant/usageCost.ts`; `src/studio/assistant/workPacketRuntime.ts`.
> Proof: `proof/growth/2026-10-27-assistant-boundaries/README.md`. Remaining: the cap counts reported tokens only, so the first request
> of a task and one large response are bounded by the working-context estimate and the output-token limit; the desktop path reports no
> split. No production, native or customer-data claim. [section 03]

> - [ ] **X-14 Integration health and retries** - Unavailable service is visible and retry does not duplicate work. State: partial (no
> live model; re-assessed 2026-10-27, w-assistant; Jev review pending). The routes say whether trying again can help: only when the
> request never got an answer or the provider answered with a server error; a refusal, a rate limit, a blocked or unreadable answer, a
> timeout and a stop are not retried. The chat retries such an outage by itself up to a setting of 0 to 3 times (default 2, this worker's
> default pending the owner's decision), after waits of 1.5, 4 and 8 s shown in the chat with their reason, saved in the task record and
> ended at once by Stop; the last failure says how many times it tried and that the failed attempts changed nothing. A drawing the
> provider repeats under a new call ID is refused before any prompt while the design is unchanged since that drawing, in any later
> message of the same chat (a ledger of executed call IDs and drawings is kept beside the shortened transcript). Browser run at 1280x800
> and 834x1112: one outage, automatic retries, the last failure, and replays in the same, the next and a later message, leaving one new
> wall; red when the retry, the refusal rule, the replay guard or the ledger is removed. Code: `eee0a802`, `40293b46`, `90069ccb`;
> `src/studio/assistant/providerRetry.ts`; `src/studio/assistant/conversation.ts`. Proof:
> `proof/growth/2026-10-27-assistant-boundaries/README.md`. Remaining: the content guard covers drawing only (price import, trace and
> backup rely on the permission prompt); the web search tool's own call is a single attempt; tokens a failed attempt may have cost are
> unknown; a new or cleared chat starts with an empty ledger; the desktop path does not mark an outage retryable. No production, native
> or customer-data claim. [section 03]

> - [ ] **Z-08 Observability without secrets** - Error reports omit keys, private prompts and unauthorized documents. State: partial
> (re-assessed 2026-10-27, w-assistant; Jev review pending). The app's one error collector, the Diagnostics drawer (console lines,
> uncaught errors, unhandled rejections), redacts credentials before it stores them, including one cut by its read limit; credential
> shapes cover private key blocks, user:password URLs, cookies and Set-Cookie, Bearer and Basic, sk- keys, AIza, fc-, GitHub, AWS,
> Slack and Google tokens, JWTs, credentials in a query string, many labels, and a long unlabelled random token; the chat's failure
> line, the task record's next action, a failing tool's error, the MCP connection dialog and the supplier research panel redact too.
> Browser run at 1280x800 and 834x1112: none of eight planted credentials is on screen, in storage, console, address, any request or
> the exported task record; red on the earlier code, for each surface on its own and for the random-token rule. Code: `1be3cda6`,
> `f21de4ac`, and the redaction lines in `eee0a802`; `src/lib/credentialShapes.ts`; `src/studio/diagnosticsBuffer.ts`. Proof:
> `proof/growth/2026-10-27-assistant-boundaries/README.md`. Remaining: there is no telemetry or crash reporter (the audit is of the
> outputs that exist); redaction is by shape, so a short, hex-only or unlabelled credential passes; the server logs of the auth routes
> were not audited. No production, native or customer-data claim. [section 03]

X-10, X-11, X-14 and Z-08 are next in this lane; where their state changes, their own package will carry a newer block that replaces the one above.

## Commits

- `698d8766` code and tests.
- The proof commit that adds this package.
