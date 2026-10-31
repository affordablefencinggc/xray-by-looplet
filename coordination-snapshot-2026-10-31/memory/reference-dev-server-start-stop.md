---
name: reference-dev-server-start-stop
description: How to start, restart and identity-check-stop the vite dev server for browser proof runs in a clone (PATH gotcha, cold-start failure, PID chain, creation-second comparison)
metadata:
  node_type: memory
  type: reference
  originSessionId: 6a8836eb-d065-4e60-a679-b68dca5b7e81
  modified: 2026-10-29T13:47:04.872Z
---

Start (background Bash command, from the clone, e.g. C:\repos\xray-engine-w-editor): `export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`. Without the PATH line it dies at once with "'vite' is not recognized" (exit 1). Ready when `curl http://127.0.0.1:8127/` answers 200 (about 6 s). The first browser run after a cold start can fail with "Execution context was destroyed" while the dependency optimizer runs: warm it with a dev run or rerun once.

Restart after EVERY branch switch or merge before a proof run (chief's rule 2026-10-29; w-services lost two R-10 runs to a stale server).

Process chain: node `scripts/with-app-env.mjs ...` -> `cmd.exe /d /s /c "vite dev ..."` -> node `...\node_modules\vite\bin\vite.js dev --host 127.0.0.1 --port 8127` (the one that listens). Record owner, PIDs, creation times and commands when launching (AGENTS.project.md: stop unused processes within 10 minutes of last use).

Stop only through an identity check: Get-CimInstance Win32_Process by PID; require the name, a command line containing the clone path and `--port 8127`, and the creation time; stop vite, cmd and launcher; confirm the port is free. Compare the creation time at SECOND resolution against the invariant-culture string PowerShell prints (MM/dd/yyyy HH:mm:ss); comparing ticks always refuses. A script that does this lives only in a session scratchpad, so rewrite it when needed. The Bash task that started the server then reports "failed, exit 127" after a deliberate stop: expected.

Related: [[project-w-editor-lane]], [[feedback-headless-browser-only]].
