# N-04 H1 plan

- Source baseline: integration commit 31af890bbd2d5ec7b4044c973af7a7e3bcefb4d0 before N-04 H0.
- Changed code: N-04 H0 commit bffa7f84ee5eeb68477e02c00a4d41885030e1a6.
- Current tested branch tip: integration merge 12e63c997b361bcf4a2a7cf182756f978a300bd7.
- The expected-red pass serves only the four N-04 source files from the integration baseline; switch-source.mjs restores them from HEAD before the green pass.
- Fixture: one synthetic circuit and device in a newly named local project, plus an obviously synthetic table with revision A. The green pass changes that revision to B after reload and checks the stale notice until recalculation.
- Viewports: desktop 1280x800 and tablet 834x1112. No phone viewport.
- Browser automation installs the pointer-lock guard before each page navigation.
- No standard values, manufacturer data, customer plans or private project data are used.
- N-04 remains partial and unchecked: no curve coordination, discrimination, back-up proof, earth fault loop impedance, device selection or qualified review.
- Self-walk: the first fixture omitted required empty worksheet arrays and the baseline refused it; the fixture was corrected before the successful red and green runs. The first server-start attempt ran the wrapper outside npm and could not resolve Vite; the successful server used npm run dev and was stopped after proof. Neither attempt changed product source.