# Task-owned development server

- Owner: Codex B T7
- PID: 53196
- Created UTC: 2026-10-27T10:51:49Z
- Command: "C:\Program Files\nodejs\node.exe" .\node_modules\vite\bin\vite.js dev --host 127.0.0.1 --port 8123
- Purpose: headless Playwright proof for T7 backup/restore and recorded-view PNG
- Last task activity: 2026-10-27T12:07:01Z, original R-08/R-07 integrated replay completed (48 checks, 14 screenshots, zero browser errors); screenshots and exports were opened and inspected.
- Bind: 127.0.0.1:8123
- Stopped: 2026-10-27T12:20:20Z after rechecking PID, creation time and exact Vite command; the owned process exited. Foreign servers on ports 8121 and 8122 were not touched.

## Reproof server (stopped)

- Owner: Codex B T7
- PID: 114520
- Created UTC: 2026-10-27T12:29:14.692Z
- Command: "C:\Program Files\nodejs\node.exe" .\node_modules\vite\bin\vite.js dev --host 127.0.0.1 --port 8123
- Purpose: headless dual-viewport browser reproof for X-07, U-05, U-06, Z-09, C-12 and T-05; synthetic-only screenshots. Z-12 is browserless.
- Last browser task activity: 2026-10-27T12:37:18.362Z, final T-05 harness run completed.
- Stopped UTC: 2026-10-27T12:58:13Z after the session interrupt no longer had a live session but its detached child still listened; rechecked PID, exact creation timestamp and Vite command before stopping. Port 8123 was confirmed free.
- Bind: 127.0.0.1:8123
