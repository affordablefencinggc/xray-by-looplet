# N-12 capture review

Every PNG in this proof package was opened and read.

| Capture | View | What I checked |
|---|---|---|
| `runs-red-r1/desktop-1280x800/battery-and-unknown-load.png` | Expected-red desktop | Battery shows 8 kWh; blank simultaneity is Unknown; prior calculation reports no issues. |
| `runs-red-r1/desktop-1280x800/energy-system-result.png` | Expected-red desktop | Prior result still rounds the array to 6 kW and omits fractional-limit findings. |
| `runs-red-r1/tablet-834x1112/battery-and-unknown-load.png` | Expected-red tablet | The 8 kWh battery and Unknown charger state are readable; fractional findings are absent. |
| `runs-red-r1/tablet-834x1112/energy-system-result.png` | Expected-red tablet | Same prior false pass at 834x1112. |
| `runs-green-g1/desktop-1280x800/battery-and-unknown-load.png` | Green desktop | 6.000012 kW array and 600.0012 V string findings remain visible; battery is 8 kWh; blank charger load is Unknown. |
| `runs-green-g1/desktop-1280x800/energy-system-result.png` | Green desktop | All three fractional findings appear, including 7.4001 kW against 7.4 kW. |
| `runs-green-g1/tablet-834x1112/battery-and-unknown-load.png` | Green tablet | The 8 kWh battery, Unknown load and voltage/power findings are readable without horizontal overflow. |
| `runs-green-g1/tablet-834x1112/energy-system-result.png` | Green tablet | All three fractional findings are visible at the required tablet viewport. |
| `mva-real-browser/desktop-with-phone.png` | Desktop 1280x800 with phone 390x844 | Desktop result is visible; phone frame shows the read-only session message. No takeover. |
| `mva-real-browser/desktop-with-tablet.png` | Desktop 1280x800 with tablet 820x1180 | Desktop result is visible; tablet frame shows the read-only session message. No takeover. |
| `mva-loading-diagnostic/desktop-with-phone.png` | Superseded MVA diagnostic | Opened and read; frame was still loading, so this is not accepted evidence. |
| `mva-loading-diagnostic/desktop-with-tablet.png` | Superseded MVA diagnostic | Opened and read; frame was still loading, so this is not accepted evidence. |

The browser JSON records dimensions and SHA-256 for the 8 direct captures. `mva-real-browser/audit.json` records the 2 settled MVA captures and zero browser errors. The initial loading screenshots remain labeled diagnostics.
