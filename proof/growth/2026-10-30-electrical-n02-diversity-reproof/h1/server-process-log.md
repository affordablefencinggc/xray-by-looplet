# N-02 local browser process record

- Owner: Codex B.
- Purpose: headed Playwright multi-view audit using synthetic N-02 inputs.
- Server launch: `npm.cmd run dev -- --host 127.0.0.1 --port 8130 --strictPort` in `C:\repos\xray-engine-codex-b-n13`.
- Wrapper: PID 24064, `node.exe`, created 2026-10-30 07:53:19 Australia/Brisbane. Command: `node scripts/with-app-env.mjs vite dev --host 0.0.0.0 --port 8080 --host 127.0.0.1 --port 8130 --strictPort`.
- Listener: PID 20876, `node.exe`, created 2026-10-30 07:53:19 Australia/Brisbane. Command: `C:\repos\xray-engine-codex-b-n13\node_modules\vite\bin\vite.js dev --host 0.0.0.0 --port 8080 --host 127.0.0.1 --port 8130 --strictPort`.
- Binding: 127.0.0.1:8130 only.
- Stop: sent SIGINT to the wrapper, then to the still-listening Vite PID after verifying its PID, creation time, executable and command. Port 8130 was verified closed afterward.
- Browser: visible Google Chrome launched by `playwright` from `h1/mva-real-browser/run.mjs` with a unique profile recorded in `audit.json`; closed by the script's `finally` block. The MVA overlay was removed by closing the isolated browser context.
- Browser errors: none. The dev server logged two Three.js shadow-map deprecation warnings; no test assertion or page error resulted.
- No package was installed.
