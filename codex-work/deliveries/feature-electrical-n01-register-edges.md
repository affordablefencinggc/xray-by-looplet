# Delivery: N-01 register-edge correction

## Branch and row

Branch: feature/electrical-n01-register-edges.
Pinned H2 code and proof tip before this delivery note: 7f9f1d7815a1bbf6ce2081fd960c4b56726628b3.
Integration base for this follow-up: 1f948862e5ee06b1b0e17a29e8ddfbe50b8dfe11. Integration tip 6aebc29bb07ab8201cb5e33fba5276db8eaa4b11 was merged by 29f2899256921c24c25bb728a64b3b68b849ca7a; that merge added checker walk-34 evidence only.
N-01 remains partial and unchecked (partial -> partial). The verified count remains 56 of 375.

## Checkpoints

- Fresh review: f9968a2b47230fca912dcbfe7aecd86cccc6d620.
- H0 code and tests: cb3171a027fd14260e1c43fa8c584c75ff5821b1.
- H1 browser proof: 0ceb2ed31172dbe976882236bbea19ece0d05c1f.
- H2 verifier and gate record: 7f9f1d7815a1bbf6ce2081fd960c4b56726628b3.
- Browser red baseline: 53f10c61eda7ed338c01b1c332756dc4576b0aa2.

## Changes

A listed-circuit rename onto an id already used by another owned record remains refused before linked data changes. A blank registry row can adopt a schedule-only id; adoption changes the registry row and keeps the existing load, way, and other references intact. A saved duplicate registry row can recover a schedule-only id only when the target is absent from the registry and all found target references are on that row's board. Case-only recasing updates locally owned linked ids; imported CSV mentions remain unchanged.

Refusals remain visible beside the edited field. If a previous result remains after an Enter refusal, the UI says so. A later Calculate click shows and focuses a Not calculated: <reason> status. Voltage-drop errors use the visible row index. Diagram labels are shortened to fit their measured clip widths, show the ellipsis, preserve a fitting id suffix, and keep the full title.

## Proof and gates

- Review: proof/growth/2026-10-26-n01-register-edges/review/REVIEW-adoption.md.
- H1 step: proof/growth/2026-10-26-n01-register-edges/steps/N-01.md.
- Baseline and corrected Playwright evidence: proof/growth/2026-10-26-n01-register-edges/h3/N-01-red.json and proof/growth/2026-10-26-n01-register-edges/h3/N-01-green.json.
- Harness: proof/growth/2026-10-26-n01-register-edges/h3/n01-register-adoption.mjs.
- The baseline and H0 runs each passed 14 checks per viewport at desktop 1280x800 and tablet 834x1112. The eight captures were inspected. Both runs report zero browser errors and zero failed app resources.
- The pinned verifier proof/growth/2026-10-26-n01-register-edges/verify.mjs passes, including all eight image hashes and dimensions. Its record is proof/growth/2026-10-26-n01-register-edges/h2/verification.log.
- npx tsc --noEmit: pass.
- node scripts/run-src-tests.mjs: pass, all 12 batches.
- Required planning suites: 34 passed, 0 failed.
- Production Vite build through scripts/with-app-env.mjs: pass. The build reports the existing ineffective dynamic-import and large-chunk warnings.
- node scripts/proof-expiry.mjs: pass after the integration merge and H2 commit; 14 verified rows current, 0 expired, 0 unpinned; 44 partial proof records fresh.
- node scripts/build-countdown.mjs: 56 verified rows; N-01 is still partial and unchecked.
- The owned browser server was stopped after rechecking its PID, creation time, command, and listener. Port 8101 had no listener afterward.

## Shared files and decisions

The register row was already unchecked and partial and already named the same step path, so it was not edited or regenerated. No generated coverage files changed. LOOPLET_BRANCH_RELEASE_LEDGER.md records the H0/H1/H2 outcome. Other untracked work in the clone was preserved and not staged.

The conservative decision is to keep N-01 partial. This evidence covers synthetic manually entered and pasted CSV records only. It does not prove source drawing or CAD extraction, reconciliation to a physical installation, alias modeling, standards-based design, independent calculation verification, qualified electrical review, or fitness for construction. It makes no compliance, production, native, or hardware claim.

The branch is intended for publication as a feature ref only; it has not been merged into the shared working tree.