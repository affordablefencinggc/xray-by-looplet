# Q-01 re-proof after the package.json test-list edit (2026-11-06, chief, wave 85)

Row: **Q-01 Requirement-to-evidence traceability**

Why: wave 85 added `scripts/build-identity-changes.test.mjs` to the `test` script in `package.json`, a file this row lists. `node scripts/proof-expiry.mjs --register` on the pushed tip 071af6a32 reported Q-01 expired ("changed since e73ecfd8: package.json"). The wave's own expiry check had run before the commit and did not see the edit; the chief re-ran it on the commit, found the row expired, and re-proved it here.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `071af6a32b127d3c330958da15f27511e3b966db` (integration tip, wave 85). Clone `C:\repos\xray-engine-b0`, branch `merge/wave-1106p`, no product code changed. Own vite dev server on 127.0.0.1:8130, started by the chief and stopped through its own task handle (port 8130 answers nothing afterwards). Installed Chrome 157.0.8103.38, headless, fresh context per size.
- Harness: `browser/q01-browser-audit.mjs`, copied unchanged from `proof/growth/2026-10-29-wave8-reprove-Q-01/browser` (`cmp` identical, SHA-256 fc7483f2c6253259ceab84d780b20c6ac33ae094c632e60e78306cb1d0b2965d).
- Command: `node proof/growth/2026-11-06-reprove-Q-01/browser/q01-browser-audit.mjs http://127.0.0.1:8130/industry-coverage/index.html`; exit 0; log `browser/q01-browser-audit.log`; evidence `browser/q01-browser-audit.json` (result PASS, 2 viewports, browserErrors 0, data-state verified and data-checked true at both sizes).
- Register tooling: `node --test planning/professional-coverage/assessment.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/evidence-paths.test.mjs planning/industry-work/coordination.test.mjs`: 34 of 34 (`tests/planning-suites.log`), including `evidence-paths.test.mjs`. The whole planning set (42 of 42 with the other planning suites) was green on the same tree before the re-proof.

## Results

Both sizes: the public coverage register (`public/industry-coverage/index.html`, served by the app) searched for Q-01 shows the row, data-state verified, checked, the title "Requirement-to-evidence traceability" and its pass condition. Opened and read: both captures (`runs/desktop-1280x800/q01-register-row.png`, `runs/tablet-834x1112/q01-register-row.png`): the row shows the verified badge, the pass condition and the full register text with its three Code commit lines. `package.json` still carries `evidence-paths.test.mjs` in its `test` script; the edit added one script test name.

Against the previous evidence: only the row's own text differs, because the register row has gained text.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.

Pin: Code commit `071af6a32b127d3c330958da15f27511e3b966db`. Code: `planning/professional-coverage/evidence-paths.mjs`; `planning/professional-coverage/evidence-paths.test.mjs`; `planning/professional-coverage/generate.mjs`; `planning/professional-coverage/assessment.mjs`; `package.json`. Re-proof: proof/growth/2026-11-06-reprove-Q-01/README.md.
