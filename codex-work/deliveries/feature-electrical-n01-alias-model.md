# Delivery: N-01 document-scoped circuit aliases

Branch: `feature/electrical-n01-alias-model`.

## Row and change

N-01 remains partial and unchecked. This change adds a user-entered alias for one circuit id in one listed drawing or schedule. The alias points to a listed circuit, requires a source note, and appears with its document and source in the result. The original drawing or schedule mention remains as entered. Duplicate aliases, unknown documents, unknown targets and collisions with listed circuit ids are reported. Renaming a listed circuit updates its alias targets, and an alias id cannot be reused as a listed circuit id.

The N-01 code fix is `00bb53ac65667738f2f238d311d05e4722540506`. The final browser proof and all final gates ran against merged integration tip `28ec9f495024c6afe785a342fc13a22c3091ad32`, which includes integration `f39f5da13`. Integration `c3f7cbc17` remains an ancestor. Browser output also pins the source file SHA-256.

## Evidence

- Tests-first H0 assertions recorded expected red failures for unsupported aliases, missing alias findings, schema rejection, rename behavior and document scoping. H1's table fit and scrolling-hint assertions failed before their targeted fixes; logs are under `proof/growth/2026-10-30-electrical-n01-alias-model/h0/` and `h1/browser/`.
- The headless Playwright harness uses real click, fill, Tab and reload events with synthetic records only: listed circuits C1 and C2, drawing E-101, schedule S-01, and user-entered alias OLD-C1 -> C1. Green runs pass 9/9 checks at 1280x800 and 834x1112. Expected-red runs pass their 9/9 assertions after deliberately disabling the resolver and visibly report OLD-C1 as unknown and C1 as absent from the drawing. Browser errors and HTTP failures are zero.
- All 16 final green and expected-red screenshots were opened and inspected. The Multi-View Audit phone (390x844) and tablet (820x1180) frames both show all four alias columns fitting. The phone frame records a 10 px excess in surrounding workspace header/navigation width; the alias result itself has no horizontal overflow. Storage writes were blocked inside the audit frame and the parent storage snapshot stayed unchanged.
- Hand check: after the entered alias, E-101 and S-01 each contain C1 and C2, so there are two unique listed circuits and no disagreement among the supplied records. This does not validate a drawing file or an electrical design.

## Gates at merged integration tip `28ec9f495024c6afe785a342fc13a22c3091ad32`

- `node scripts/run-src-tests.mjs`: 5,510 passed, 1 skipped, 0 failed across 14 batches.
- Exact `npx tsc --noEmit`: exit 0; committed log at `proof/growth/2026-10-30-electrical-n01-alias-model/h1/gates/tsc-noEmit.log`.
- `npm run build`: exit 0; database migration skipped because `DATABASE_URL` is unset.
- Planning and governance tests: 78/78 passed.
- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired or unpinned; 2 of 40 pinned partial rows fresh and 38 stale.
- `node scripts/proof-expiry.mjs --register`: 50 ticked rows current, 0 expired, 0 missing code commits, 0 missing file lists and 0 unknown code commits. No ticked row expired.

Full logs and browser results are under `proof/growth/2026-10-30-electrical-n01-alias-model/h1/`. The task-owned Vite server was stopped and port 8121 verified free. No package was installed. The register, coverage output and test manifest were not edited. No source drawing was read; no standards, safety, compliance, production, native or hardware behavior is claimed. The chief re-gates and merges.

Jev content review receipt r1: approve, lowest confidence 0.23 (accuracy), request SHA-256 `26b27b8580f2aabca294600ea3c0f9b7fc5730377be21e4d53b89901d141654c`. Request and response are in `proof/growth/2026-10-30-electrical-n01-alias-model/review/jev-review-request-r1.json` and `proof/growth/2026-10-30-electrical-n01-alias-model/review/jev-review-receipt-r1.json`. This is a content review, not owner approval. The exact final DELIVERED line will receive its own review before posting. The register remains `Jev review pending` unless Daniel says a model receipt counts.
