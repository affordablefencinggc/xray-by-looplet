# Delivery: N-01 document-scoped circuit aliases

Current status: the initial wave 22 delivery is historical; the current integration reproof is in the Wave 38 section below.

Branch: `feature/electrical-n01-alias-model`.

## Row and change

N-01 remains partial and unchecked. This change adds a user-entered alias for one circuit id in one listed drawing or schedule. The alias points to a listed circuit, requires a source note, and appears with its document and source in the result. The original drawing or schedule mention remains as entered. Duplicate aliases, unknown documents, unknown targets and collisions with listed circuit ids are reported. Renaming a listed circuit updates its alias targets, and an alias id cannot be reused as a listed circuit id.

The N-01 code fix is `00bb53ac65667738f2f238d311d05e4722540506`. The final browser proof and all final gates ran on N-01 merge tip `9bd24dc80bac49862f9f5d6ca1adb990c3437b15`, which includes wave 22 integration `d39b1ab417829f0332b68ac2ad2c8b7823e1dca2`, wave 21 integration `f39f5da13`, and ancestor integration `c3f7cbc17`. Browser output also pins the source file SHA-256.

## Evidence

- Tests-first H0 assertions recorded expected red failures for unsupported aliases, missing alias findings, schema rejection, rename behavior and document scoping. H1's table fit and scrolling-hint assertions failed before their targeted fixes; logs are under `proof/growth/2026-10-30-electrical-n01-alias-model/h0/` and `h1/browser/`.
- The headless Playwright harness uses real click, fill, Tab and reload events with synthetic records only: listed circuits C1 and C2, drawing E-101, schedule S-01, and user-entered alias OLD-C1 -> C1. On merged tip `9bd24dc80bac49862f9f5d6ca1adb990c3437b15`, green runs pass 9/9 checks at 1280x800 and 834x1112. Expected-red runs pass their 9/9 assertions after deliberately disabling the resolver and visibly report OLD-C1 as unknown and C1 as absent from the drawing. Browser errors and HTTP failures are zero.
- All 16 final green and expected-red screenshots were opened and inspected. The Multi-View Audit phone (390x844) and tablet (820x1180) frames both show all four alias columns fitting. The phone frame records a 10 px excess in surrounding workspace header/navigation width; the alias result itself has no horizontal overflow. Storage writes were blocked inside the audit frame and the parent storage snapshot stayed unchanged.
- Hand check: after the entered alias, E-101 and S-01 each contain C1 and C2, so there are two unique listed circuits and no disagreement among the supplied records. This does not validate a drawing file or an electrical design.

## Original wave 22 gates at merged N-01 tip `9bd24dc80bac49862f9f5d6ca1adb990c3437b15`

- `node scripts/run-src-tests.mjs`: 5,510 passed, 1 skipped, 0 failed across 14 batches.
- Exact `npx tsc --noEmit`: exit 0; committed log at `proof/growth/2026-10-30-electrical-n01-alias-model/h1/gates/tsc-noEmit.log`.
- `npm run build`: exit 0; database migration skipped because `DATABASE_URL` is unset.
- Planning and governance tests: 78/78 passed.
- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired or unpinned; 2 of 40 pinned partial rows fresh and 38 stale.
- `node scripts/proof-expiry.mjs --register`: 50 ticked rows outside the pricing-rows package current, 0 expired, 0 missing code commits, 0 missing file lists and 0 unknown code commits. No ticked row in that checked set expired.

Full logs and browser results are under `proof/growth/2026-10-30-electrical-n01-alias-model/h1/`, including the final rerun logs `browser/expected-red-run-wave22.log` and `browser/green-run-wave22.log`. The task-owned Vite server was stopped and port 8121 verified free. No package was installed. N-01 made no direct edit to the chief-owned register, coverage output or test manifest; wave 22 integration changes to register and coverage are inherited. No source drawing was read; no standards, safety, compliance, production, native or hardware behavior is claimed. The chief re-gates and merges.

Original wave 22 Jev content review receipt r2: approve, lowest confidence 0.19 (accuracy), request SHA-256 `721ca1fde9d3777ae3337bebc1b88011c014249e04f22a8b52d35c33fdac8f40`. Request and response are in `proof/growth/2026-10-30-electrical-n01-alias-model/review/jev-review-request-r2.json` and `proof/growth/2026-10-30-electrical-n01-alias-model/review/jev-review-receipt-r2.json`. The earlier r1 receipt used proof tip `28ec9f495024c6afe785a342fc13a22c3091ad32` and is retained only as history. The exact final DELIVERED line will receive its own review before posting. Jev receipts are content reviews, not owner approval. The register remains `Jev review pending` unless Daniel says a model receipt counts.

## Wave 38 current-integration reproof (proof only)

N-01 remains partial and unchecked. Integration `229803f96b7d321bab62c35e58cc744b872773e9` was merged at `5e5be58b449645ceb9cb6488c67109bf4679e9b6`. The N-01 implementation pin remains `00bb53ac65667738f2f238d311d05e4722540506`; no N-01 source or test path changed from the prior delivered tip `b1ef2bb23b312c6ce665dff4cf820625b2360c8f` to the merge tip. The complete current reproof record is `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/README.md`.

Focused N-01 suites: 98/98. Full source tests: 5,792 pass, 1 skipped, 0 fail across 15 batches. Exact `npx tsc --noEmit`: exit 0. `npm run build`: exit 0; database migration skipped because `DATABASE_URL` is unset. Planning/governance: 78/78. Green and expected-red headless browser runs: 9/9 checks per run at 1280x800 and 834x1112; all 16 captures were opened. Browser errors and HTTP failures: 0. MVA phone 390x844 and tablet 820x1180 frames show the alias table with 0 table overflow; the surrounding phone workspace header has 10 px overflow. Manual count: registry, resolved drawing and schedule each contain two unique circuits.

Expiry: `node scripts/proof-expiry.mjs` reports 20 verified current, 0 expired or unpinned; among 38 pinned partial rows, 2 are fresh and 36 stale. `node scripts/proof-expiry.mjs --register` reports 56 ticked rows outside `pricing-rows` current and 0 expired; no ticked row expired. No package or chief-owned register, coverage or test-manifest change was made. The register remains Jev review pending. Fresh content receipt: `proof/growth/2026-10-31-electrical-n01-wave38-reproof/review/jev-n01-wave38-content-receipt-r2.json`.

No drawing files are read or reconciled, aliases are user-entered, and no qualified electrical review is supplied. No safety, compliance, production, native or hardware claim is made. The chief re-gates and merges.
