# I-10 combined merge and re-proof

Branch: feature/exchange-i10-referenced-files. Final code tested: d2e463d607242f4c9e797b65862ba396ebc6703a, including the chief-requested integration 8584a22a5. Executed step: [steps/I-10.md](steps/I-10.md). The earlier 54c6df062 run was stopped for that integration update and preserved separately in ../2026-10-31-exchange-i10-pre8584/; its partial adjacent pass is not the final proof.

The merge keeps both imports, the external-reference readiness await before any single-sheet PDF work, I-14's issued-drawing report and loss summary, and the issue-set readiness guard. Both the I-04 BCF and I-10 external-file chooser census entries remain. Conflict-resolution edits are in ArchitectSheets.tsx, with two new executable tests in the existing ArchitectSheets.scope.test.ts. Other I-10 modules are inherited from its original delivery; the chief's integration changes are inherited without direct edits to register, coverage or test manifest.

H0: the tests were written and committed first. On the old I-10 code the ready-issued-PDF case failed because its loss summary was undefined (7 pass, 1 fail); see ../2026-10-31-exchange-i10-pre8584/h0/combined-producer-red.log. After merging, the controlled actual producer returns PDF bytes, filename and loss summary in order: readiness, callouts, report, PDF, summary. An unresolved readiness promise prevents all PDF/report work; rejection propagates. On the final code, deliberately removing only the PDF readiness await makes the suite fail, then restoring the exact source bytes gives 8/8. Final mutation/restore evidence is in h0/. No new test suite file needs registration.

Browser: unchanged I-10 journey, 36/36 recorded checks: 33 direct-viewport checks (11 each at desktop, tablet and phone) plus three desktop multi-view audit checks. The direct journeys use real pointer and keyboard events. Direct desktop 1280x800, tablet 834x1112 and phone 390x844 each link the synthetic source, reload its saved revision, export a current PDF/issue, detect modified bytes as stale, refuse PDF/issue without a download/record, and repair by re-linking the exact bytes. Stored SHA-256 d50cb68021a81be30365d7f043e462d52703d5e81ee984a12fd877fa0b06ef6d identifies the 54-byte synthetic DXF. No unexpected browser errors or horizontal overflow in these checks. The browser expected-red deliberately makes invalid source bytes report Present: each of the three viewports fails changed-bytes-are-reported-stale, and the source is restored byte-identically. See browser/expected-red-restoration.json and both journey JSON files.

Desktop screenshots show Present, then Stale plus the blocking sentence, then Present after exact re-link. Direct phone shows stacked full-width actions and wrapped refusal/repair text. Direct tablet shows the same status progression. The simultaneous multi-view-audit phone and tablet frames show the project's single-writer read-only notice. This is a known audit limit; no feature acceptance inside the embedded frames is claimed, and no session takeover was performed while auditing.

All 17 final I-10 captures were individually opened and library-filed. All 152 adjacent captures were individually opened and library-filed. Per-row packages under ../2026-10-31-i10-reprove-<ROW>/ contain byte-identical harness hashes, assertions, capture inspection and a last-line full-SHA pin copied from the chief's register Code list. Rows: C-03 C-04 C-05 C-06 C-09 C-10 C-14 T-07 T-12 D-03 D-07 D-08 D-13 D-15. Adjacent summary: browser/adjacent-summary.json.

| Row | Result per viewport | Proof and exact pin |
| --- | --- | --- |
| C-03 | Four snap types, eight picks, four saved lines; unnumbered assertions | [C-03](../2026-10-31-i10-reprove-C-03/README.md) |
| C-04 | 6/6 | [C-04](../2026-10-31-i10-reprove-C-04/README.md) |
| C-05 | 46/46 | [C-05](../2026-10-31-i10-reprove-C-05/README.md) |
| C-06 | Layers 64/64, isolate/show-all 27/27 | [C-06](../2026-10-31-i10-reprove-C-06/README.md) |
| C-09 | Connected fixture persistence; unnumbered assertions | [C-09](../2026-10-31-i10-reprove-C-09/README.md) |
| C-10 | 43/43 | [C-10](../2026-10-31-i10-reprove-C-10/README.md) |
| C-14 | Draw/reload/undo/redo; unnumbered assertions | [C-14](../2026-10-31-i10-reprove-C-14/README.md) |
| T-07 | 3/3 | [T-07](../2026-10-31-i10-reprove-T-07/README.md) |
| T-12 | 5/5 | [T-12](../2026-10-31-i10-reprove-T-12/README.md) |
| D-03 | 4/4 | [D-03](../2026-10-31-i10-reprove-D-03/README.md) |
| D-07 | 6/6 | [D-07](../2026-10-31-i10-reprove-D-07/README.md) |
| D-08 | 4/4 | [D-08](../2026-10-31-i10-reprove-D-08/README.md) |
| D-13 | 6/6 | [D-13](../2026-10-31-i10-reprove-D-13/README.md) |
| D-15 | 6/6 | [D-15](../2026-10-31-i10-reprove-D-15/README.md) |

Gates on the final code: source tests 5855 pass, 1 skipped, 0 fail (5856 total); exact npx tsc --noEmit exit 0; build exit 0 with a verified Windows Job Object hard CPU cap of 20 percent; planning 34/34. DATABASE_URL was unset and migration skipped. Default expiry: 20 current, 0 expired, 0 unpinned. Register expiry: 56 ticked outside pricing rows, 42 current and 14 expired; all fourteen final re-proofs supplied for chief re-pinning. The register is deliberately not edited by this worker. Commands and exit receipts are in browser/gates-summary.json.

This delivery resolves the merge and preserves the existing I-10 boundary; it does not propose changing the register's partial state. References keep selected source bytes and revisions in browser project storage. This is not a filesystem watcher or an installed CAD application's native reference manager. The original scope and remaining limitations are in ../2026-10-31-exchange-i10/README.md.

Synthetic local development proof only. No package installed. No production, native, hardware or professional approval claim. Jev review pending in the register; model review receipts are separate evidence. Chief re-gates and decides register status. Process cleanup is recorded in browser/process-cleanup.json.
