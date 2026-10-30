# N-07 capture review

All 20 PNG files referenced by the green, expected-red, and initial MVA manifests were opened and read. The two initial MVA captures show only the workspace loader and are recorded as incomplete. The later MVA captures show the existing read-only workspace lease; the lease ID is masked, and no takeover was attempted.

## Expected-red phase-guidance run

| Capture | Visual review |
| --- | --- |
| h1/runs-red/desktop-1280x800/00-phase-unknown.png | The desktop result names C3, DB-1 way 1, 3-phase and not-stated way phase, but provides no arrangement guidance. |
| h1/runs-red/desktop-1280x800/01-after-reload.png | The same missing guidance remains after reload. |
| h1/runs-red/tablet-834x1112/00-phase-unknown.png | The tablet result shows the same uncheckable phase finding without next steps. |
| h1/runs-red/tablet-834x1112/01-after-reload.png | The tablet retains the same limited wording after reload. |

## Green phase-guidance run

| Capture | Visual review |
| --- | --- |
| h1/runs/desktop-1280x800/00-phase-unknown.png | Desktop text says to record three ways, one on each phase, or identify the 3-pole device; it says the current records cannot distinguish those arrangements. |
| h1/runs/desktop-1280x800/01-after-reload.png | The same guidance remains after reload. |
| h1/runs/tablet-834x1112/00-phase-unknown.png | Tablet text shows the full arrangement guidance and uncertainty sentence. |
| h1/runs/tablet-834x1112/01-after-reload.png | The same guidance remains after reload. |

## Green panel-schedule run

| Capture | Visual review |
| --- | --- |
| h1/runs-green/desktop-1280x800/01-phase-load-cards.png | Desktop cards show 19 kW connected, demand Unknown, L1 11 kW, L2 5 kW, L3 3 kW, imbalance 72.7%, threshold 20%, and Within threshold No. |
| h1/runs-green/desktop-1280x800/02-board-total-and-spares.png | The board card shows DB-1, 6 total ways, 4 used, 2 spare, spare way numbers 5 and 6. |
| h1/runs-green/desktop-1280x800/03-way-equipment-record.png | Way 1 shows C1, L1, device CB-SYN-1, 37 A, source marked synthetic and not a standard, revision SYNTH-REV-A, and CSV row source. |
| h1/runs-green/desktop-1280x800/04-phase-unknown-disclosed.png | The join names C3 at DB-1 way 3, notes 3-phase versus not stated, and supplies the three-way or 3-pole-device guidance. |
| h1/runs-green/desktop-1280x800/05-mva-phone.png | Initial phone-frame capture showed only the workspace loading and checking-saved-work text; incomplete and not counted as phone verification. |
| h1/runs-green/desktop-1280x800/06-mva-tablet.png | Initial tablet-frame capture showed only the workspace loading and checking-saved-work text; incomplete and not counted as tablet verification. |
| h1/runs-green/desktop-1280x800/07-mva-phone-read-only.png | Desktop result remains visible beside a 390x844 phone frame. The frame displays Read-Only Mode; its lease ID is masked. No takeover was attempted. |
| h1/runs-green/desktop-1280x800/08-mva-tablet-read-only.png | Desktop result remains visible beside an 820x1180 tablet frame. The frame displays Read-Only Mode; its lease ID is masked. No takeover was attempted. |
| h1/runs-green/tablet-834x1112/01-phase-load-cards.png | Direct 834x1112 tablet cards show 19 kW, Unknown demand, phase totals 11/5/3 kW, 72.7% imbalance against 20%, and No. |
| h1/runs-green/tablet-834x1112/02-board-total-and-spares.png | The tablet board card shows 6 ways, 4 used, 2 spare, numbered 5 and 6; way 1 equipment source is visibly marked synthetic. |
| h1/runs-green/tablet-834x1112/03-way-equipment-record.png | The tablet shows sourced equipment rows for ways 1 through 4, including C3 phase not stated and C4 on L3. |
| h1/runs-green/tablet-834x1112/04-phase-unknown-disclosed.png | The tablet join names C3 at DB-1 way 3 and displays the arrangement guidance and uncertainty sentence. |

## Manual number check

- Connected load: 9 + 3 + 6 + 1 = 19 kW.
- The stated phases contribute 9 kW to L1, 3 kW to L2, and 1 kW to L3. The entered 6 kW 3-phase load is split evenly by this estimate, adding 2 kW to each phase. Totals are L1 11, L2 5, L3 3 kW; 11 + 5 + 3 = 19 kW.
- Imbalance: (11 - 3) / 11 x 100 = 72.727...%, displayed as 72.7%. The entered limit is 20%, so the displayed result is No.
- DB-1 ways: 1, 2, 3 and 4 are assigned, so 6 total - 4 used = 2 spare, numbered 5 and 6.

## Audit boundary

The direct desktop 1280x800 and tablet 834x1112 green runs passed. The multi-view phone and tablet frames were inspected but the app kept them in Read-Only Mode because the desktop page held the workspace lease. The lease was not taken over, so those frames do not verify the electrical result at phone or MVA tablet size. The direct tablet run is separate evidence. All examples use synthetic board and CSV data.
