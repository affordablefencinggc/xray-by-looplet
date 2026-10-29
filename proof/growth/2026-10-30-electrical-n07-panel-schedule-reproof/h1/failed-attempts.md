# N-07 proof setup attempts

These setup and harness failures were kept separate from the final green and expected-red results. No application source edit or package install was made to correct them.

1. The first Vite launch bypassed `scripts/with-app-env.mjs`, so `/api/auth/get-session` returned 404. The server was stopped. The corrected server used the repo wrapper and `VITE_AUTH_ENABLED=false` from the local app-env file.
2. A wrapper launch with bare `vite` could not resolve the local binary because `node_modules/.bin` was not on PATH. No listener was created.
3. A second wrapper launch passed `node_modules/.bin/vite.cmd` as the executable; the launcher split the path and reported that `node_modules` was not recognized. The original stderr file was later reused by the successful launch, so `dev-server-auth-off-attempt-2.json` records the retention gap.
4. The first schedule green run used old expected wording (`Circuits C1...` and `Connected load 19 kW`). Current integration renders `Circuits on this board...` and `Connected load including fed boards 19 kW`. Only the proof assertion was updated, then the browser run passed.
5. The first revised MVA wait expected a hydrated workbench and timed out. A read-only diagnostic showed the app had placed the iframe in `Project is currently open in another window (Read-Only Mode)`. The harness was changed to record and capture that state, mask the lease identifier, and not take over the session.

The final dev server was the owned wrapper PID 84104 and Vite listener PID 48268 on port 8117. Both were stopped after proof; port 8117 was confirmed clear. Final server metadata is in `dev-server-owner.json`.
