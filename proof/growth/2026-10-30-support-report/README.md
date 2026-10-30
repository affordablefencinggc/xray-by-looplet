# Support report and ticket on this device (U-14, Z-11, Z-08)

w-assistant for the chief (xray-engine-ad), 30 Oct 2026. Branch `feature/assistant-support-report` in `C:\repos\xray-engine-w-assistant`,
fast-forwarded to the integration branch at `7ffa125d3` (wave 28). Jev review is pending: nothing here is approved, and no row is claimed verified.

- Code commit `d37eed065` (H0: the report, the ticket list, the panel, the strip button, the suite).
- Test commit `f5c2271e0` (the Q-12 store contract on the ticket list; no code change).
- The browser runs below ran against `d37eed065` with a clean code tree (`browser/support-report.json`, `source.changes` empty).

## What was wrong (measured)

- U-14 (gap): there was no support export. The Diagnostics drawer at the bottom of the page (Logs, Console, Errors, Status) showed this
  session's log on screen only; nothing could be handed to support, and the app recommended no recovery steps anywhere in one place.
- Z-11 (gap): nothing recorded that a problem was reported, by which build, with which diagnostics and which recovery.
- Z-08 (partial): the audited outputs were the drawer, the chat failure line, the task record and the dialogs. A support export is a new
  output, and it must also keep out what the register's wording names besides keys: private prompts and documents.
- Found while building it, each measured before it was fixed:
  1. At desktop width the strip's own "Diagnostics" toggle sits under the closed Live assistant launcher (toggle x 1171 to 1268, launcher
     x 880 to 1280, at 1280x800). A right-aligned button would have been hidden the same way, so "Report a problem" sits at the left end.
  2. At tablet width the open drawer kept the closed-strip rule `padding-right: 50%` (U-13), so a fifth tab wrapped and covered "Status".
     `supportReport.css` drops that padding only while the drawer is open (the launcher is not on that row then); tabs keep one line.
  3. The provider's 502 body quotes the request JSON-escaped, so a chat sentence follows a literal `\n`; the first whole-word rule read
     that `n` as part of a word and let the sentence through. Red unit test first, then fixed (an escaped letter is an edge; each piece is
     also matched in its JSON-escaped spelling).
  4. The chat stores its failure line with the key already redacted, so the whole message no longer matched and "My key is [redacted]"
     was left behind. Red unit test first, then fixed (each private text is also matched as it reads after redaction).
  5. Cleaning a 400-message chat (8 sentences each) against 200 log lines took 5.0 s on the main thread; it now takes about 0.13 s
     (only the private pieces that occur in the text being cleaned are compiled), with a test that the result is identical.

## What changed

- `src/studio/supportReport.ts` (new): builds the report from a snapshot; `privatePatterns`/`cleanText` (credential shapes, then every
  private text removed in any case, spacing, URL-encoded or JSON-escaped spelling, whole or sentence by sentence); `collectPrivateTexts`
  (project name, site address, estimator and notes, drawing, photo, attachment, takeoff-item and component names and notes, the names of
  every project on this device, every chat thread's messages, replies, tool results and task objectives); `recoveryGuidance`;
  `readBuildIdentity` and `buildIdentityLabel`; `sealSupportReport` (the exact bytes and their SHA-256); `supportTicketFor`.
- `src/studio/supportTickets.ts` (new): the ticket list in this browser's storage (`xray:support-tickets:v1`, newest 50), strict schema;
  unreadable bytes are reported and never overwritten; a refused write changes nothing.
- `src/studio/SupportReportPanel.tsx` and `src/studio/supportReport.css` (new): the one short form, the download, the ticket list.
- `src/studio/WorkspaceDiagnostics.tsx`: a fifth tab "Report a problem"; while the strip is closed, one "Report a problem" button at its
  left end opens the drawer on that tab, tall enough for the form; tab ids no longer contain spaces.
- `src/studio/supportReport.test.ts` (new suite, 15 tests). NOT registered in `scripts/src-test-files.json` (the chief registers it).

## How a person uses it

One button, one short form, one download. "Report a problem" is always on the strip at the bottom of the page. It opens two boxes
("What went wrong", "What you were doing just before (optional)"), a closed list "What the report leaves out", and "Download support
report". The file `xray-support-XR-YYYYMMDD-XXXXXX.json` downloads; the line under the button names it and the ticket number to quote,
and the new ticket below shows the build, the file, its size and SHA-256, what failed, and the recovery steps the app recommends now.
"Mark resolved" closes a ticket. Nothing is sent from the page.

The report holds: the ticket number and time; the build (below); the browser, platform, language, time zone, window size, pixel ratio
and online state; the workspace (project id, revision, pane, sheet, saved-work state, recovery block, source integrity, drawings by id,
kind, page count and SHA-256 only, photo count, and every error the workspace shows); the assistant's provider, connection, tool count,
permission mode, execution limits, last failure and task state; this session's diagnostic log in order with ISO times; the person's own
words; the recovery steps; and the list of what it leaves out. Every string in it is cleaned. If this project's chat history cannot be
read, the lines that could quote a chat (console and window lines, the assistant's failure and next action) are withheld, not guessed at.

## Build identity

Z-01 (w-lifecycle) is not merged into this branch. The report names what this copy exposes today: `VITE_XRAY_BUILD_ID` (the 12-digit id
the release build worker sets, the same value the strip shows) and whether it is a development server. It also reads Z-01's
`VITE_XRAY_SOURCE_COMMIT`, `VITE_XRAY_SOURCE_CHANGED_FILES` and `VITE_XRAY_SOURCE_DIFF_SHA256` when they are present and of the right shape
(unit-tested only), so the commit, changed-file count and changes SHA-256 appear in reports and tickets once Z-01 is merged, with no
change here. A plain development server with neither says "Development server; the source commit was not recorded". For the browser
runs the dev server was started with `VITE_XRAY_BUILD_ID` set to the first 12 digits of the code commit (`d37eed065ec0`); the harness
checks that the report, the strip and the commit under test agree.

## Evidence

- Unit: `src/studio/supportReport.test.ts`, 15 of 15 pass in about 0.9 s. Test first: red on the missing exports (`collectPrivateTexts`,
  then `WITHHELD_UNCHECKED`), red on the escaped echo, red on the pre-redacted chat line; then green.
- `tests/break-fixes.mjs` and `tests/break-fixes.json`: 14 fixes broken on purpose at `f5c2271e0`, one at a time; every one turns the suite
  red (person's words not cleaned; escape-blind word edge; no JSON-escaped, redacted or URL-encoded spelling; case-sensitive matching;
  unreadable chat not withheld; the seal hashing other bytes; the prefilter dropping a present piece; no credential redaction; other
  projects' names not private; tickets written over unreadable bytes; a read that throws; tickets not validated on read). Each file was
  restored from git after its break (`restored: true`).
- Browser, `browser/support-report.mjs`, headless, a fresh profile per size, real pointer clicks and keyboard typing, desktop 1280x800 and
  tablet 834x1112. Planted, all invented: the project name "Quokka Ridge Residence" (typed into the header's rename field); a refused import
  through Open drawing of a file named with the project name and `api_key=PlantedFileKey...` whose bytes are not a whole PDF; a chat
  message carrying the project name, two sentences and an `sk-live-` key, sent to a stand-in provider (page.route on `/api/minimax-ai`, the
  only stand-in) that fails with 502 and echoes the request with a bearer JWT and an api key; and another `sk-live-` key typed into the
  form with the project name. The downloaded file is read in node.
  - `browser/support-report.json`: PASS, 40 checks (20 per size), 12 captures, 2 reports read, 0 browser errors. Per size: the build in
    the file is the strip's and the commit's; none of 13 planted texts (the name in any case and URL-encoded, the file name, the four keys,
    the bearer token and its signature, the chat sentences) is anywhere in the 6308-byte file; the refused import is in it with the names
    removed; the assistant failure is in it; the session log holds the import error with its time, in order (17 lines); the person's words
    are there, cleaned; the recovery steps name the refused drawing, the assistant and a backup; 0 requests left the page while the report
    was made; the ticket on screen and in storage names the file, its byte count and its SHA-256, the build and the same recovery steps,
    and records "Import error, Assistant"; it is still there after a reload; "Mark resolved" survives another reload.
  - `browser/support-report-red-no-redaction.json`: the report's cleaning switched off (`cleanText` returns its input). Red at both sizes
    on the leak check, which lists 8 planted texts in the file (the name and its lower-case form, the file name, the file key, both chat
    sentences and a part of one, the form key). The chat key
    and the echoed tokens were not among them because the chat transport had already redacted them (X-10, Z-08).
  - `browser/support-report-red-ticket-other-bytes.json`: the seal hashing other bytes than it writes. Red at both sizes on
    `the-ticket-names-the-files-sha-256-and-size` (ticket `46e6aeb2...` against file `a2971323...` at desktop).
  - `runs/<size>/support-report.ascii.json`: the downloaded report, with its few non-ASCII characters escaped as `\u` sequences (the
    SHA-256 in `browser/support-report.json` is of the downloaded bytes).
- Every capture was opened and looked at (12 green, 12 red):
  - `01-import-refused.png`: "Quokka Ridge Residence" in the header and the "Plan source needs attention" banner with the refusal.
  - `02-assistant-failed.png`: the assistant's failure line, its bearer token and key shown as `[redacted]` (desktop: docked panel;
    tablet: floating panel).
  - `03-report-form-filled.png`: the open drawer on "Report a problem" with both boxes typed into; at tablet the tab row is one line.
  - `04-report-downloaded-ticket.png`: the outcome line naming the file and ticket, and the ticket with build "Development server, build
    d37eed065ec0", the file, 6.2 KB, the full SHA-256, "Import error, Assistant" and the three recovery steps open.
  - `05-ticket-after-reload.png`: after a reload, the same ticket, Open, same SHA-256 and build.
  - `06-ticket-resolved-after-reload.png`: after Mark resolved and another reload, Resolved with its time.
  - The red runs' 01 to 03 show the same screens as the green run: both breaks are in the file and the ticket, which the harness reads.

## Gates (branch tip `f5c2271e0`)

- `node scripts/run-src-tests.mjs` with `src/studio/supportReport.test.ts` added to a local copy of the manifest, restored byte for byte
  afterwards (SHA-256 `9a0cda8065fa43e4...` before and after): 5607 tests, 5605 pass, 1 fail, 1 skipped, 14 batches. The one failure is
  `persistence/adversarialStores.test.ts` "every persisted data store has an adversarial adapter": the new key family
  `xray:support-tickets` is not in its `covered` set. That file is claimed by w-services, so it was not edited. The same contract is applied
  to the ticket list in `supportReport.test.ts` ("Q-12 contract on the ticket list"). Proposed one-line change for the chief: add
  `"xray:support-tickets"` to `covered`, with a comment pointing to that test.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0 (the existing chunk-size and deprecation warnings only).
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, coordination): 34 of 34.
- `node scripts/proof-expiry.mjs`: 20 verified rows, 20 current, 0 expired. `--register`: 53 ticked rows, 53 current, 0 expired. No row
  expires, so nothing needed re-running. As a sanity check the U-13 first-screen harness (`proof/growth/2026-10-29-ux-first-screen`,
  copied unchanged into a temporary folder, since deleted) passed at both sizes, `bottom-row-shared` included.

## Limits

- Redaction is by shape and by known text. A credential with an unusual shape passes (as for Z-08 and X-10). A name the app does not hold
  as private text (a client named only inside a drawing, screen text a provider echoes that is not in the chat transcript) stays if it
  reaches an error line. A refused file is not part of the project, so its name is not known: in the run the import error kept
  "plans api_key=[redacted]" after the project-name part was removed.
- Private texts shorter than 3 characters are not removed; texts are matched as whole words at a letter or digit edge. Matching is
  Unicode case-insensitive; the prefilter compares compatibility-folded lower case, so a character whose regex case folding differs from
  that could be missed.
- The session log is this page's (the newest 200 lines; a reload starts it again): a failure before a reload shows only through the state
  it left.
- Tickets live in this browser's storage only: not shared between devices or people, and clearing the site's data removes them (the
  downloaded files remain). A shared incident queue needs an account service (the A rows are dependency-blocked).
- The chat-unreadable path (lines withheld) is unit-tested only.
- Nothing is sent: the person sends the file. No support address or channel is shown (OWNER-QUESTION below).
- No production, native (Tauri) or customer-data claim.

## PROPOSED register wording (the chief decides; Jev review pending)

**U-14** (gap -> verified candidate; the named boundary, export without secrets with reproducible failure context, is closed in the
browser at both sizes): "Diagnostics > Report a problem (one button at the left of the strip at the bottom of the page) downloads a
support report: the build, browser and window, the workspace state and every error it shows, the assistant's state and last failure,
this session's diagnostic log with times, the person's own words and the recovery steps the app recommends for that state. Every string
is cleaned: credential shapes are redacted and the names of the project, its site, files and takeoff items, every project on this device
and every chat text are removed in any case, spacing, URL-encoded or JSON-escaped spelling; drawings appear by kind, page count and
SHA-256 only; nothing is sent. Browser run at 1280x800 and 834x1112 with a refused import and a failed assistant reply: the file holds
the failure context and none of 13 planted keys, names and chat sentences; red with the cleaning switched off. Code: `d37eed065`,
`f5c2271e0`; `src/studio/supportReport.ts`, `src/studio/SupportReportPanel.tsx`, `src/studio/WorkspaceDiagnostics.tsx`. Proof:
`proof/growth/2026-10-30-support-report/README.md`. Remaining: redaction is by shape and known text; the session log is the page's own.
No production, native or customer-data claim."

**Z-11** (gap -> partial): "Each support report records a ticket on this device (XR-date-number) naming the downloaded file, its size and
SHA-256, the build, what failed and the recovery steps; it survives reloads and can be marked resolved, which also survives a reload.
Browser run at both sizes: the ticket's SHA-256 equals the downloaded bytes', on screen and in storage; red when the seal hashes other
bytes. Code: `d37eed065`; `src/studio/supportTickets.ts`, `src/studio/supportReport.ts`. Proof: as U-14. Remaining: tickets are on one
device only (no shared incident queue without an account service); the build is named by the release build id until Z-01's source commit
and changes hash are merged (read already when present, unit-tested); no support address is configured."

**Z-08** (stays partial; add): "The support report is a new error output under the same rule: credential shapes redacted and private
texts (prompts, replies, project, site and file names) removed; browser run at both sizes finds none of 13 planted texts in the file,
red with its cleaning off (`d37eed065`, `proof/growth/2026-10-30-support-report/README.md`). Remaining as before (no telemetry or crash
reporter; shape-based redaction; auth route server logs not audited), plus: free text the app does not hold as private stays if an error
quotes it."

## For the chief

- New suite to register: `src/studio/supportReport.test.ts` (runs with `node --experimental-strip-types --test src/studio/supportReport.test.ts`).
- One line in `src/studio/persistence/adversarialStores.test.ts` (held by w-services): `"xray:support-tickets"` into `covered`. Until it
  lands the full suite shows exactly that one failure.
- OWNER-QUESTION: where should a person send a support report (an address or channel to show beside the download)? Default applied: none
  shown; the outcome line says "Send that file to support and quote ticket ...".
- OWNER-QUESTION: should tickets stay on the device until there is an account service? Default applied: yes, device only.
- Outside this slice, not fixed: (1) the strip's "Diagnostics" toggle is under the closed Live assistant launcher at desktop widths (see
  above); (2) the "Plan source needs attention" banner prints a refused file's name as given, including a credential-shaped piece
  (`api_key=...` in this run), where the Diagnostics Status tab passes the same error through `safeErrorText`.
