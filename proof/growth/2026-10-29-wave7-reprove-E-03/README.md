# E-03 re-proof on wave 7 (2026-10-29, chief)

Why: wave 7 (w-services U-11 delivery 2, Estimate in imperial) changed src/studio/pricing/PriceBookPanel.tsx, which E-03 lists.
What ran: the E-03 harness (copied unchanged from proof/growth/2026-10-29-wave4-reprove-E-03) on the chief's server (port 8140) at the wave 7 merged tree ac8cb5d5, headless Chromium at desktop 1280x800 and tablet 834x1112, metric (the default).
Result: PASS at both sizes, errors=0 (browser/e03-chrome-audit.log): an estimate issued on price book revision 1 (3 x 18.50 = 55.50, tax 5.55, total 61.05) reproduced after revision 2 and a reload.
Note on the same wave's E-05 run: its first tablet run logged one net::ERR_NO_BUFFER_SPACE resource error (a transient Windows network-buffer error) with every figure correct; the re-run passed at both sizes with no errors. Both logs are kept outside the repo.
Limits: as in the original package; Jev review pending.
