# Z-11 Support and incident handling - tip re-run with the build identity (2026-11-11)

OpenCode, session OC-A, clone `C:/repos/xray-engine-oc-a`, branch `feature/oc-u01-q05`.
Proof only: no file in `src/`, `public/`, `scripts/`, `planning/` or the register was changed. The only source-level change in
this stage is the one the red run serves through a Playwright route; the file on disk is byte-identical after it (`git status --
src` is empty).

## The row

Acceptance sentence (the register): **Reproducible ticket links diagnostics, affected build and recovery.**

The row's own remaining boundary, now closed by observation: *"the build is named by the release build id until Z-01's source
commit and changes hash are merged"*. Z-01 is merged and ticked (wave 152), so the identity pipeline is live for the
development server, the build and the preview alike. This stage shows a ticket naming the commit under test, in the report, on
the screen and in this device's storage.

## What was run

1. **The development server** (`http://127.0.0.1:8142/`, started through `scripts/with-app-env.mjs`, so the identity is
   injected): `browser/support-report-identity.mjs`, a derived copy of the 2026-10-30 harness
   (`proof/growth/2026-10-30-support-report/browser/support-report.mjs`, sha256
   `28636b1f99b0b9383f26a94605c5828d604ef6f685a9ae3c6a18a9db73116724`). **PASS: 40 checks (20 per size), 12 captures, 2
   reports read, 0 browser errors** (`browser/support-report-identity-dev.json`). The dev server was started on the clean tree
   of commit `fc5a7bf2d60fa473c3f5ceca3c57c068a337731b`, and the report names that commit.
2. **The production build of the commit before it**, served by `scripts/preview-built.mjs` on `http://127.0.0.1:8143/`
   (`build-identity.json` in this folder: 250 files, the artifacts SHA-256, source commit `492fa37df975c514532b12fd3f13eb0d77d1f031`,
   0 changed files, no changes hash): the same harness against the built site. **PASS: 40 checks (20 per size), 12 captures, 2
   reports read, 0 browser errors** (`browser/support-report-identity-prod.json`). The build and the development server differ by
   one proof-only commit, which is why the two runs name different commits; each names the build it was made against.
3. **The expected-red run**, no source edit: the module `src/studio/supportReport.ts` is fetched from the dev server, one text
   in the TRANSFORMED module is rewritten (`const commit = matching(env.VITE_XRAY_SOURCE_COMMIT, ...)` -> `const commit = null`)
   and served through a Playwright route. **Red at both sizes, exactly at the identity check**
   (`browser/support-report-red-commit-not-recorded.json`, `browser/red-route-commit-not-recorded.json`).

## The harness and its one change

The copy is byte-identical to the 2026-10-30 harness apart from three lines, all of which are in this package's diff:

1. the result file it writes (`XRAY_RESULT_FILE`), so the development and the production runs cannot overwrite each other;
2. the identity check itself. The 2026-10-30 check compared the report's **release id** with the strip's build id and with the
   commit under test - which only ever passed because that run started its dev server with `VITE_XRAY_BUILD_ID` set by hand.
   Z-01's identity pipeline makes that unnecessary and the check is now the one the row's sentence needs: the report's
   `build.commit` is the commit under test, `changedFiles` is the count the identity record names, `changesSha256` is its hash
   (null on a clean tree), `development` says which server it is, and the strip agrees;
3. the expectations for the production run come from the build record (`XRAY_BUILD_EXPECT`), so the same harness can be run
   against the built site and asked for that build's identity.

No assertion about the report's contents, the redaction, the ticket, the reload or the resolve was changed.

## The claims of the row and what carries them

| Claim | Check | Development | Production |
|---|---|---|---|
| the ticket names the report file, its size and its SHA-256 | the-ticket-names-the-files-sha-256-and-size | pass | pass |
| the ticket names the affected build | the-build-is-the-one-the-strip-shows-and-the-commit-under-test | pass: commit `492fa37df975c514532b12fd3f13eb0d77d1f031`, changedFiles 0, changesSha256 null, development true | pass: the same commit, the same counts, development false, releaseId null (a local build has no release id) |
| the ticket names the recovery steps | the-ticket-names-the-build-and-the-recovery-steps | pass | pass |
| the ticket records what failed | the-ticket-records-what-failed | pass | pass |
| it survives a reload | the-ticket-survives-a-reload | pass | pass |
| it can be marked resolved, and that survives a reload too | marked-resolved-survives-a-reload | pass | pass |
| nothing private leaves the device | nothing-was-sent-while-the-report-was-made, and the redaction checks | pass | pass |

## The captures that were opened and read

- `runs-prod/desktop-1280x800/04-report-downloaded-ticket.png` - the production build's ticket: "Build: Built from commit
  492fa37df975 with no uncommitted changes", "Report: xray-support-XR-2026111-9036B1.json - 5.3 KB", the file's SHA-256,
  "Recorded: Import error, Assistant" and the three recovery steps. The strip beside it reads "Build not identified" - a local
  build has no release id, but the report names the commit.
- `runs-red-commit-not-recorded/desktop-1280x800/03-report-form-filled.png` - the red run's form, with the strip reading
  "Development"; the run went red at the identity check with "report commit null 'Development server; the source commit was not
  recorded'".

The other captures (the refused import, the failed assistant, the reload, the resolve, at both sizes and on both targets) are
in the package with their sha256 in the two result files.

## What is NOT proved

- Tickets live on one device: there is no shared incident queue without an account service (owner question for the chief).
- No support address is configured; the outcome line says "Send that file to support and quote ticket XR-...".
- The release build id is null in a local build: only the native build worker sets `VITE_XRAY_BUILD_ID`, so the strip says
  "Build not identified" while the report names the commit. The native build was not run here.
- A local production preview, not a deployed host.
- Development and production browser evidence on this PC only; Jev review is pending.

## The gates

See `gates.md`: no file in `src/` changed on this branch, so the one gate run in
`proof/growth/2026-11-11-q05-iq-checking/gates/` covers this package. The chief re-runs them on the merge.
