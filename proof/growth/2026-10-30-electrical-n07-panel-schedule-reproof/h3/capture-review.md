# N-07 H3 capture review

All captures below were opened and read. The first four are retained setup-attempt images and are excluded from accepted proof counts. H3 accepted proof has 18 images: four expected-red, four wording-green and ten panel-schedule-green.

| H3-relative capture | Review |
| --- | --- |
| `attempt-1/runs-red/desktop-1280x800/00-phase-unknown.png` | Opened. Baseline phase-unknown state is visible. Retained from the raw Vite setup attempt; the auth endpoint 404 makes this run ineligible as proof. |
| `attempt-1/runs-red/desktop-1280x800/01-after-reload.png` | Opened. Reloaded baseline remains visible. Same raw Vite setup failure; excluded from accepted proof. |
| `attempt-1/runs-red/tablet-834x1112/00-phase-unknown.png` | Opened. Tablet baseline state is visible at 834x1112. Same raw Vite setup failure; excluded from accepted proof. |
| `attempt-1/runs-red/tablet-834x1112/01-after-reload.png` | Opened. Reloaded tablet baseline remains visible. Same raw Vite setup failure; excluded from accepted proof. |
| `runs-red/desktop-1280x800/00-phase-unknown.png` | Opened. Expected-red baseline names C3 and the unstated way phase without arrangement guidance. |
| `runs-red/desktop-1280x800/01-after-reload.png` | Opened. The same missing arrangement guidance persists after reload. |
| `runs-red/tablet-834x1112/00-phase-unknown.png` | Opened. Expected-red tablet baseline shows the missing arrangement guidance without page-width overflow. |
| `runs-red/tablet-834x1112/01-after-reload.png` | Opened. The same expected-red state persists after reload at tablet size. |
| `runs/desktop-1280x800/00-phase-unknown.png` | Opened. Green wording names three ways for L1/L2/L3 or the 3-pole device record, and says the supplied records cannot distinguish them. |
| `runs/desktop-1280x800/01-after-reload.png` | Opened. The green uncertainty guidance persists after reload. |
| `runs/tablet-834x1112/00-phase-unknown.png` | Opened. Tablet green wording wraps and remains readable at 834x1112. |
| `runs/tablet-834x1112/01-after-reload.png` | Opened. Guidance remains visible after reload at tablet size. |
| `runs-green/desktop-1280x800/01-phase-load-cards.png` | Opened. Connected load is 19 kW; L1/L2/L3 show 11/5/3 kW; imbalance is 72.7%; supplied threshold is 20%, and the result says no. Cards fit without horizontal overflow. |
| `runs-green/desktop-1280x800/02-board-total-and-spares.png` | Opened. DB-1 shows six total ways, four used, two spare, numbered 5 and 6. |
| `runs-green/desktop-1280x800/03-way-equipment-record.png` | Opened. Way 1 includes the synthetic device, 37 A rating, explicit synthetic source, revision and CSV line source. |
| `runs-green/desktop-1280x800/04-phase-unknown-disclosed.png` | Opened. The join names C3, DB-1 way 3 and both phase states, and states that comparison could not be checked. |
| `runs-green/desktop-1280x800/07-mva-phone-read-only.png` | Opened. Desktop is paired with a phone frame showing the existing Read-Only Mode lease. This frame does not verify phone feature behavior. |
| `runs-green/desktop-1280x800/08-mva-tablet-read-only.png` | Opened. Desktop is paired with a tablet frame showing the same lease. This frame does not verify overlay feature behavior. |
| `runs-green/tablet-834x1112/01-phase-load-cards.png` | Opened. Tablet phase and load cards remain within the viewport and show the checked synthetic totals. |
| `runs-green/tablet-834x1112/02-board-total-and-spares.png` | Opened. Tablet board card shows six ways, four used and spare ways 5 and 6. |
| `runs-green/tablet-834x1112/03-way-equipment-record.png` | Opened. Tablet way record shows device and its synthetic rating source and revision. |
| `runs-green/tablet-834x1112/04-phase-unknown-disclosed.png` | Opened. Tablet join names the unknown C3 phase comparison and keeps the warning readable. |

The green feature checks were direct desktop 1280x800 and tablet 834x1112 journeys. The two multi-view device frames are reported separately because the lease blocked feature interaction; takeover was not attempted.
