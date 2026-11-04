# N-01 current-integration reproof, wave 38

## Scope and status

This is a proof-only refresh on `feature/electrical-n01-alias-model`. N-01 remains partial and unchecked. No register, coverage, test-manifest or N-01 source/test file changed in this reproof.

The branch merged integration `229803f96b7d321bab62c35e58cc744b872773e9` at `5e5be58b449645ceb9cb6488c67109bf4679e9b6`. The N-01 implementation pin remains `00bb53ac65667738f2f238d311d05e4722540506`. The N-01 source and test paths are unchanged from the prior delivery tip `b1ef2bb23b312c6ce665dff4cf820625b2360c8f` through the wave 38 merge. The browser result pins `src/studio/industries/electrical/circuitRegistry.ts` SHA-256 after restoration: `495e365a0b67d5bfe3d8b61f8d994392829157bf46433ea7fcc70dafdbe6d8a9`.

## Tests

The original tests-first and deliberate-fix-break red evidence remains in `proof/growth/2026-10-30-electrical-n01-alias-model/h0/`. In particular, `alias-tests-red.log` shows the unsupported alias behavior before implementation and `alias-fix-break-red.log` shows the alias assertion fail when the fix is removed. Current focused suites pass 98/98 on the merged tree; log: `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h0/n01-focused-tests.log`.

The full source runner passes 5,792 of 5,793 tests across 15 batches; one test is skipped and none fail. The test manifest was not changed.

## Browser proof

The copied Playwright harness is `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/n01-alias-proof.mjs`. It is pinned to the merged tip above and writes outputs only under this proof package. It uses real clicks, text entry, keyboard focus, save/reload and a synthetic worksheet. The expected-red run temporarily replaced the resolver with direct id matching, then restored the source file byte-for-byte before the green run.

| Direct view | Green | Expected red |
|---|---:|---:|
| Desktop 1280x800 | 9/9 checks | 9/9 checks |
| Tablet 834x1112 | 9/9 checks | 9/9 checks |

There were zero browser errors and zero failed HTTP requests. All 16 captures in `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/expected-red/` and `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/green/` were opened and inspected.

The injected Multi-View Audit frames show the same worksheet alongside the desktop page:

- Phone 390x844: the alias table and all four columns are visible, with zero table overflow. The surrounding workspace header has a 10 px horizontal excess (`bodyWidth` 400, viewport 390); this is outside the alias table.
- Tablet 820x1180: the alias table fits with zero table overflow and the document has zero horizontal overflow.

The MVA frames were look-only. They show the feature UI and the synthetic result; no save or other write action was used inside either frame. Direct desktop/tablet journeys performed the worksheet save and reload.

Expected-red and green outputs are in `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/expected-red/results.json` and `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/green/results.json`; command logs are `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/expected-red-run-wave38.log` and `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/green-run-wave38.log`.

## Hand check

Registry: `{C1, C2}`. Drawing E-101: `{OLD-C1, C2}`, with the supplied document alias `OLD-C1 -> C1`. Schedule S-01: `{C1, C2}`. Applying the entered alias gives E-101 `{C1, C2}`; both supplied documents contain two unique listed circuits and agree. With resolution deliberately disabled, E-101 retains unknown `OLD-C1` and reports canonical `C1` missing from that drawing. These are synthetic records; no drawing file was opened.

## Gates and expiry

- `node scripts/run-src-tests.mjs`: 5,792 pass, 1 skipped, 0 fail, across 15 batches.
- Focused N-01 suites: 98/98 pass.
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0; database migration skipped because `DATABASE_URL` is unset.
- Planning and governance suites: 78/78 pass.
- `node scripts/proof-expiry.mjs`: 20 verified rows current, 0 expired, 0 unpinned. Of 38 partial rows with a pinned proof, 2 are fresh and 36 are stale; these are not ticked verified rows.
- `node scripts/proof-expiry.mjs --register`: 56 ticked rows outside the `pricing-rows` package are current, 0 expired, 0 missing code commits, 0 missing file lists and 0 unknown code commits. The pricing-rows package is outside this command's reported scope. No ticked row expired.

The command logs are in `proof/growth/2026-10-31-electrical-n01-wave38-reproof/gates/`. No packages were installed. The local Vite server on port 8121 was stopped after proof; the independent main-repo listener on port 8080 was left untouched. Process identity and cleanup details are in `proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/server-process.json`.

## Limits and review

Aliases and source notes are user-entered. This does not read or reconcile drawing files, verify installed wiring, apply a standard, or provide electrical engineering sign-off. No safety, compliance, production, native or hardware claim is made. The chief owns the register and re-gates and merges the delivery. Jev is a content reviewer only; the register remains `Jev review pending` unless Daniel says a model review receipt counts. Jev request and receipt files are retained under `proof/growth/2026-10-31-electrical-n01-wave38-reproof/review/`.