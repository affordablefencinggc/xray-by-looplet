# SC-03f — Project register post-commit visual recheck

**Status:** verified visual recheck; no new product acceptance claim
**Checkpoint:** `project-register-postcommit-proof`, committed as `b479b123371a828129a4af875911295158cce9b3`.

## Scope

Recheck the previously committed Project source-register palette and radio layout with an isolated, synthetic-only browser run. This is a proof and source-binding update; it makes no application-code change and does not newly complete an A–Z requirement.

## Evidence

- The browser run started at `2026-10-18T19:32:33Z` and completed at `2026-10-18T19:32:38Z`, after source commit `3142feb64fa75098c3798b4f5e2f74aba0b127f3` (`project-register-theme-radio-fix`). A separate source binding recorded shortly before capture at descendant commit `48ffd279` and the current checkout at `74505d4a` both contain the same four source-file hashes as the styling fix.
- The run used only the inline synthetic fixture `Synthetic-A101-P1.svg`. The exact scenario SHA recorded by the browser report and run binding is `2558cc3c895552ec56cef78a41ec4e61638809e9213265b0ca95515d4abb1188`; the launcher records the same parent scenario path and run ID.
- The browser report passes 16/16 operations, with zero browser errors and zero cleanup errors. At 1280×800 the light theme shows compact aligned 18×18px radios in 44px option rows with a 10px gap; the panel and dialog have matching client and scroll widths. The dark theme uses the alternate charcoal/light palette. At 1024×768 the dialog and panel also have matching client and scroll widths.
- I visually inspected the light desktop, light tablet and dark desktop captures. Their SHA-256 digests and byte counts are recorded in `proof/growth/2026-10-19-project-register-current/source-binding-recheck.json`.
- Evidence files: `proof/growth/2026-10-19-project-register-current/cdp-proof-r2/browser-results.redacted.json`, `launcher-summary.json`, `run-binding-summary.json`, `synthetic-register.scenario.json`, `source-binding-cdp-r2.json`, `source-binding-recheck.json`, and the three `cdp-proof-r2/register-*.png` captures. The committed summaries retain hashes of their raw reports while omitting local checkout and preview addresses and other machine-specific details. The pre-existing raw runner artifacts are not newly added by this checkpoint.

## Evidence-binding correction and limits

The browser report and run binding identify the parent `synthetic-register.scenario.json` as the executed input and record its exact SHA. The launcher records that parent scenario path and run ID. A duplicate scenario file inside `cdp-proof-r2/` has equivalent parsed operations but a different byte hash; it was not the recorded run input. The source-binding record points to the exact hashed scenario and preserves both hashes to make that distinction clear.

The browser/launcher reports do not embed Git HEAD or application source hashes, so the separate source bindings corroborate the source state but do not cryptographically bind the screenshots to source. The temporary preview stderr contains three aborted-request HTTP 500 / `ECONNRESET` traces and one Node `EPIPE`; the log does not establish when or why they occurred. The browser report records no browser errors, and the launcher reports exit code 0 with cleanup complete. This caveat is retained rather than treated as a clean preview log.

This run used an isolated local loopback preview. It does not establish which checkout or cached page produced the user's earlier screenshot, and does not prove the user's active tab changed. The earlier SC-03d mobile evidence remains the mobile layout proof; this recheck itself covers desktop and tablet only. No customer plan, user screenshot, customer name, customer source-document hash or customer-derived geometry was used. No A–Z checkbox changed.

## Review and commit

This proof record is already present in the branch at commit `b479b123371a828129a4af875911295158cce9b3`; the earlier “pending local commit” wording was stale. Its current status and the correction are recorded in [the 2026-10-19 audit reconciliation](../../2026-10-19-audit-record-reconciliation/reconciliation.md). No push, merge, deployment, production build or native build is claimed.
