---
name: reference-afgc-pricing
description: "Where Affordable Fencing Gold Coast's pricing lives and what was extracted (templates, Oxworks, Bunnings); what is NOT reachable (live CRM database)"
metadata:
  node_type: memory
  type: reference
  originSessionId: 736754ad-afa1-429b-95eb-cb1dd39d055c
  modified: 2026-10-17T06:49:03.399Z
---

**Extract (2026-10-17):** `docs/pricing/affordable-fencing/` in the X-Ray worktree (copy on Daniel's Desktop: `Affordable Fencing pricing extract`; earlier `Looplet CRM pricing cheat sheet`). Start with its `README.md`; X-Ray import file is `afgc-rates-for-xray-import.csv` (`Stock code,Description,Unit,Rate`, sell price ex GST). Rebuild with `build-afgc-pricing.py` / `build-bunnings-prices.py` (read-only against `C:\repos\Looplet-main`).

**Facts that are easy to get wrong:**
- AFGC's quoted prices live in the CRM's **196 quote templates** (`scripts/seed-fencing-quote-templates.mjs` `buildCatalogue()`), not the default price book (`industry_default_price_items`, 345 fencing codes). 54 template lines differ (butted-up timber on pine sleeper +$10/+$20 per m); 15 "conflicts" are `FEN-X-TREES` $0 placeholders.
- The "cost = 70% of sell" on installed runs/gates is **computed by the CRM seed script**, not a supplier cost. Real supplier cost = Oxworks list (`~/Documents/OCTOBER 2026 PRICELIST.pdf`, 320 lines, GST basis not stated).
- AFGC org rules (CRM skill `afgc-quoting`): GST exclusive, 30 days, 50% to book / 50% on completion, no discounts, labour lines rare, panel qty `ceil(m / 2.35)`, raked if slope > 2.5 deg (Colorbond/PVC only), one quote per side, sliding gates own quote. Saved quote QT-0564 matches the catalogue line for line (8 panels at $320, removal $40/m, delivery $220, +10% GST).
- Bunnings: CRM real catalogue = 48 retail items captured 2026-06-25 (item numbers, GST basis unstated); plus 4 gate-hardware SKUs from X-Ray (2026-09-23, incl GST). Retail is far above AFGC's trade cost (100x100x2.4 post $37.93 vs $18.50).
- **Not reachable without Daniel's say-so:** the live AFGC org data (about 152 templates and a 592-item price book on 2026-08-20) lives in the CRM production database; `C:\repos\Looplet-main\.env.local` holds the keys and was deliberately NOT read. Tradify quotes, AAA Timber and Glass Outlet lists are not on this PC.
- The CRM repo is shared with other sessions (`looplet-main-*`): never write there (AGENTS.project.md: X-Ray is standalone).
