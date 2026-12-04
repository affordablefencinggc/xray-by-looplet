# Z-11 predictions - support and incident handling (stage 7, wave 0)

OC-A, 2026-11-11. Proof-only re-run of Z-11 on the integration tip. No source edit is planned; the register's own
wording names two remainders whose closing decision belongs to the chief and the owner (see "Register outcome" below).

## Tip state

- Branch `feature/oc-z11-support`, cut from integration tip `464fdc6f3` (wave 152: T-14 and Z-01 TICKED, 102 of 375
  verified). The row's stale wording - "the build is named by the release build id until Z-01's source commit and
  changes hash are merged" - is now doubly out of date: Z-01 merged in `2649bca4..6e08fe0b9` and is TICKED, so the
  identity pipeline (scripts/source-identity.mjs injected through scripts/with-app-env.mjs) is live for dev, build and
  preview alike. What Z-11 still lacks is an observed browser run: no ticket has ever been seen on screen, in storage
  or in a downloaded report carrying the commit and the changes hash.

## Code facts (read, not run)

- `src/studio/supportReport.ts:157-164` readBuildIdentity: releaseId = VITE_XRAY_BUILD_ID (12 hex); commit =
  VITE_XRAY_SOURCE_COMMIT (40 hex); changedFiles = VITE_XRAY_SOURCE_CHANGED_FILES (1-6 digits, believed only when a
  commit was believed); changesSha256 = VITE_XRAY_SOURCE_DIFF_SHA256 (64 hex, again only behind a commit);
  development = DEV === true. A value of the wrong shape is not believed (null), not guessed at.
- `src/studio/supportReport.ts:229-236` supportTicketFor: the ticket's `build` field IS `report.build` (no copy, no
  drift), plus reportFile = sealed.fileName, reportSha256 = sealed.sha256, reportBytes = sealed.bytes.
- `src/studio/SupportReportPanel.tsx:97` addSupportTicket(localStorage, supportTicketFor(report, sealed)) - one
  download, one ticket write to key `xray:support-tickets:v1` (src/studio/supportTickets.ts:3-4; strict schema,
  commit nullable 40-hex at :8-11; newest 50; unreadable bytes left as found).
- The prior harness `proof/growth/2026-10-30-support-report/browser/support-report.mjs` imports only node:assert,
  node:crypto, node:fs, node:path, playwright and walk-lib.mjs of proof/growth/2026-10-25-r01-orbit-pan-zoom-fit
  (checked by import scan; NO /src/ page import) - so a derived copy is a candidate for the production preview run
  unchanged in structure. Pre-run step: grep walk-lib.mjs for /src/ imports too before trusting that (predicted: none).
- who-lists (this tip): src/studio/supportReport.ts is named by TICKED U-14 - DO NOT EDIT; src/studio/supportTickets.ts
  is named only by unticked Z-11 - free of expiry, but no edit planned. So the red run is a route-served mutant, never
  a source edit.

## Predictions (checked when the run wave is allowed)

Run context, when the install freeze ends: same tree, `npm ci` done, port 8141 for the dev wrapper, PREVIEW_PORT 8142 for
the preview, headless Chromium, real pointer and keyboard events, 1280x800 and 834x1112, captures at C:\repos\
xray-engine-oc-a\proof\growth\2026-11-11-z11-support-incidents\shots\.

1. Dev identity wrapper green (both sizes): base url = the npm run dev wrapper server (identity injected). Plant the
   project name "Quokka Ridge Residence" into the header's rename field, refuse a bad synthetic plan PDF, fail a
   routed stand-in chat provider (page.route /api/minimax-ai returning 502 echoing a bearer JWT and an api key), open Diagnostics > Report
   a problem, type into both boxes, download. PREDICT: PASS list same as 2026-10-30's 40 checks (20 per size) MINUS
   the four checks that pinned the identity to a harness-set value, PLUS the new identity checks 2-4 below.
2. THE NEW GAP, dev server: the ticket on screen, in localStorage (`xray:support-tickets:v1`) and in the downloaded
   report all carry build.commit reading EXACTLY `git rev-parse HEAD` of the tree under test, changedFiles the count
   the record names (0 for the clean tree run), changesSha256 null-on-clean == the record's null, development true,
   label naming the development server. Red check within it: badge "the source commit was not recorded" must NOT be
   shown when the wrapper injects the identity.
3. Production parity (both sizes): `npm run build` through the identity wrapper on this tree, record
   proof/growth/2026-11-11-z11-support-incidents/build-identity.json in the shape of proof/growth/2026-11-11-z01-tick/
   record/clean/build-identity.json, serve .vercel/output with scripts/preview-built.mjs on PREVIEW_PORT 8142. Run the
   derived harness. PREDICT: PASS, same checks as green 1; the ticket's commit == record.source.commit; changedFiles
   == record.source.changedFiles; changesSha256 == record.source.diffSha256 (null == null); development false.
4. Reload + resolve still hold (both sizes): ticket survives a reload with the same sha-256 and build; Mark resolved
   survives another reload. These are re-demonstrations on the tip, since the row's demonstrated claims should survive
   the identity change.
5. Red, route-served only (dev wrapper): serve a mutated copy of src/studio/supportReport.ts at its own route through
   the dev-server mutant loader (mechanism of proof/growth/2026-11-11-z01-tick/tools/z01-mutant-loader.mjs /
   z01-mutant-register.mjs; the file ON DISK stays byte-identical), the mutation returning commit null from
   readBuildIdentity. PREDICT: RED at both sizes on the identity checks - ticket/report show no commit while the
   record and git HEAD still name one; every green-only check that named the commit must fail. After the red byte
   restore, the same route-served mutant mechanism re-serves the TRUE module and the identity checks pass again
   (this is the route-served mutant's own control).
6. Gates once allowed: npx tsc --noEmit (exit 0), node scripts/run-src-tests.mjs (5607+ tests as of wave 152+;
   predict 0 unexpected fail except the known adversarial-stores `xray:support-tickets` covered-set line IF it was
   never added - check the tip first; Z-01's tick wave may have registered it), npm run build, and
   node scripts/proof-expiry.mjs and --register on the committed tree (predict 0 expired: no source edit happened).

## Register outcome (the chief decides; no register line is written by me)

- If the identity run above is green and the route-served red is shown: the "build named by release id only" remainder
  is closed by observation (not by edit); propose to the chief H1 wording with the tick and, since U-14 was ticked off
  the same 2026-10-30 package, note that U-14's proof is unaffected by the identity arrival (U-14 never asserted a
  commit; its red runs do not touch identity).
- Two owner remainders stay OPEN tickets for the chief (the 30-10 README OWNER-QUESTIONs, still not given a ROAD
  number): (a) may Z-11 tick with tickets on one device until an account service exists - default applied: yes,
  device only; (b) is there a support address to show - default applied: none shown, the outcome line says "Send that
  file to support and quote ticket ...". An address would be one line in src/studio/SupportReportPanel.tsx (new small
  module for the value preferred) which expires U-14 - a re-proof of U-14's own journey would follow in the same wave.
- If a shared incident queue is ever ordered: the row stays partial and joins the account build (XL, with the A rows).

## Install gate

Everything above beyond this file needs `npm ci` (locked packages only) in C:\repos\xray-engine-oc-a. No
INSTALL-APPROVALS entry names oc-a yet, so this wave 0 stays read-only; the run wave follows the approval.
