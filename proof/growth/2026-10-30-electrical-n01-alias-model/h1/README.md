# N-01 document-scoped circuit aliases: H1 proof

## Result

N-01 remains partial and unchecked. This H1 adds a bounded, user-entered alias model: one alternate circuit id in one listed drawing or schedule can point to one listed circuit id. The original mention remains visible. The alias and its source reference are shown with the result. Alias targets follow a listed-circuit rename; an alias cannot be reused as a listed circuit id.

This does not read or extract source drawings or CAD, independently reconcile drawing files, verify an alias, apply an electrical standard, or provide qualified electrical review. It makes no compliance, production, native or hardware claim. N-01 made no direct edit to the chief-owned register, coverage output or source-test manifest; wave 22's register and coverage updates are inherited from integration.

## Code and test checkpoints

- Integration base: `5edefd5629fecab7d56932142d31f73d3058c1f6`; integration commit `c3f7cbc17` is an ancestor.
- H0 alias implementation: `dd2aac77d6136c7315c9a7183ed4e6e6f19b7951`.
- H1 tests-first browser assertions and red logs: `591db44d9`.
- H1 narrow-table and provenance-hint fix: `00bb53ac65667738f2f238d311d05e4722540506`.
- Latest integration wave 22: `d39b1ab417829f0332b68ac2ad2c8b7823e1dca2`.
- N-01 merge of wave 22: `9bd24dc80bac49862f9f5d6ca1adb990c3437b15`.
- The browser result JSON pins H1 code tip `00bb53ac65667738f2f238d311d05e4722540506` and latest integration proof tip `9bd24dc80bac49862f9f5d6ca1adb990c3437b15`, and records the source-file SHA-256.

## Browser proof

The headless Playwright harness uses real clicks, fills and Tab events to enter two listed circuits, one drawing, one schedule, one document-specific alias and four mentions. It saves and reloads the worksheet. It then checks the supplied records, the unchanged source mention, all four visible alias columns, and page fit at 1280x800 and 834x1112. The MVA frame checks the same page at phone 390x844 and tablet 820x1180, with storage writes blocked inside the frame and the workspace lock namespaced.

| View | Green | Expected red |
|---|---|---|
| Desktop 1280x800 | 9/9 checks, 4 captures, zero browser errors or HTTP failures | 9/9 checks, 4 captures, zero browser errors or HTTP failures |
| Tablet 834x1112 | 9/9 checks, 4 captures, zero browser errors or HTTP failures | 9/9 checks, 4 captures, zero browser errors or HTTP failures |
| MVA phone 390x844 | Alias columns fit and remain readable | Alias columns fit; broken alias resolution is visible |
| MVA tablet 820x1180 | Alias columns fit and remain readable | Alias columns fit; broken alias resolution is visible |

Every final red and green capture in `browser/expected-red/` and `browser/green/` was opened and inspected. On the phone frame, the circuit alias table fits. The MVA phone run also records a 10 px body-width excess in the surrounding workspace header/navigation (`bodyWidth` 400, document width 390); the alias result itself has no horizontal overflow. This is outside the N-01 table change.

The expected-red run temporarily removed the document-scoped lookup. It then reported `E-101 mentions circuit OLD-C1, which is not in the circuit list` and that `C1 does not appear on any drawing`. The committed resolver was restored before the green run. Final browser output pins H1 code tip `00bb53ac65667738f2f238d311d05e4722540506` and proof tip `9bd24dc80bac49862f9f5d6ca1adb990c3437b15`. Wave 22's register and coverage updates are inherited from integration; N-01 made no direct edit to those chief-owned files or the test manifest.

## Hand check

| Record | Supplied ids | After the user-entered E-101 alias |
|---|---|---|
| Circuit list | C1, C2 | C1, C2 |
| Drawing E-101 | OLD-C1, C2 | C1, C2 |
| Schedule S-01 | C1, C2 | C1, C2 |

Each listed circuit appears once in both supplied documents, so the reported circuit count is 2 and no identity disagreement is reported. With the resolver deliberately disabled, the drawing retains OLD-C1 as unknown and C1 is missing from that drawing. This is a comparison of the synthetic records entered in the browser; no drawing file was opened.

## Gates

- `node scripts/run-src-tests.mjs`: 5,510 pass, 1 skipped, 0 failed across 14 batches.
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0; migration skipped because `DATABASE_URL` is not set.
- Planning and governance test command: 78 pass, 0 failed.
- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired or unpinned; among 40 pinned partial rows, 2 fresh and 38 stale.
- `node scripts/proof-expiry.mjs --register`: 50 ticked rows outside the pricing-rows package current, 0 expired; 0 missing code commits, 0 missing file lists and 0 unknown code commits. No ticked row in that checked set expired.
- N-01 made no direct register-state changes; wave 22's chief-owned register and coverage updates are inherited from integration.

The full command logs are in `gates/`. The script assertion that the alias table fits failed before the CSS correction (`browser/alias-table-fit-red.log`); the missing scrolling hint failed before the result copy and accessibility description were added (`browser/alias-table-scroll-red.log`).

## Process and review

The task-owned Vite runs used port 8121 and were stopped after the browser captures. Listener command lines, parent processes, PIDs and the closed-port checks are recorded in `browser/server-process.json`. The final rerun commands are recorded in `browser/expected-red-run-wave22.log` and `browser/green-run-wave22.log`.

Fresh content receipt r2 approves the updated N-01 handoff on proof tip `9bd24dc80bac49862f9f5d6ca1adb990c3437b15`, with lowest confidence 0.19 (accuracy). Request SHA-256: `721ca1fde9d3777ae3337bebc1b88011c014249e04f22a8b52d35c33fdac8f40`; request and response are in `../review/jev-review-request-r2.json` and `../review/jev-review-receipt-r2.json`. Receipt r1 on the earlier proof tip `28ec9f495024c6afe785a342fc13a22c3091ad32` remains in the review folder for history and is not the final review. The exact final DELIVERED line will receive its own review before posting. Jev receipts are content reviews, not owner approval. The chief-owned register remains `Jev review pending` unless Daniel says a model receipt counts.
