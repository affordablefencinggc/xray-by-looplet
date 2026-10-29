# E-03 re-proof on wave 4 (2026-10-29, chief)

Why: wave 4 (w-quality P-04 procurement) changed src/studio/pricing/priceBooks.ts and PriceBookPanel.tsx, which E-03 lists.
What ran: the harness from proof/growth/2026-10-29-reprove-E-03 (the Chrome checker's E-03 audit), copied unchanged, on the chief's server (port 8140) at code commit 1bd755fa (wave 4 merged tree), headless Chromium at desktop 1280x800 and tablet 834x1112.
Result: PASS at both sizes, errors=0. An estimate issued as Q-E03-R1 on price book revision 1 (3 x 18.50 = 55.50, tax 10% = 5.55, total 61.05) still reproduces against revision 1 after revision 2 was added and the page reloaded.
Captures read by the chief: runs/desktop-1280x800/03-issued-quote.png (subtotal 55.50, tax 5.55, total 61.05, frozen on revision 1, seal verified). Log: browser/e03-chrome-audit.log.
Limits: as in the original package; Jev review pending.
