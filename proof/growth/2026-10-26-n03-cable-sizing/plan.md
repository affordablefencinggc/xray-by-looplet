# Plan: N-03 user-supplied cable sizing

- [x] Fresh review of N-03 and current code on integration `a81ada242d0f06030fa503e99de0c780b5c300ff`.
- [x] H0 red-first CSV validation, cable selection helper, optional saved form state, and hand-computed tests (H0 logs and code commits are recorded in this package).
- [x] H1 expected-red baseline and green browser walk at 1280x800 and 834x1112; inspect every capture.
- [x] H1 test invalid import preserves the old table, valid re-import does not duplicate rows, reload persistence, old saved form, smallest passing size, phase display, and independent nearest rows.
- [ ] Undo after a cable-table edit was not exercised; it is not claimed by the N-03 evidence.
- [x] Assess the D desktop-fit suggestion on the populated synthetic project: the table fits at desktop and remains reachable with a scroll note on tablet.
- [ ] Supplemental raw-CDP fit check on a fresh empty draft failed at the table-fit assertion and remains unresolved; see the H1 evidence archive.
- [x] Merged-tip source tests, typecheck, and planning tests passed; gate logs are under `h1/gates/`.
- [x] H2 production Vite build passed under the authorized local 20 percent CPU cap after the DANS1 SSH check was denied; proof-expiry found 0 stale rows; commit-pinned verifier passed. No native acceptance claim.
- [x] Keep N-03 partial and unchecked; no standards values or real cable-table values are included.
