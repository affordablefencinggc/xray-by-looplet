# Browser attempt note

The first post-merge red attempt started `vite` directly, bypassing the repository app-env wrapper. Its single captured desktop screenshot was opened and read, but the run exited 1 because `/api/auth/get-session` returned HTTP 404 and logged a console error. A separate Playwright diagnostic identified the URL. The baseline screen itself showed the expected old 384-lux result without N-05 import/reference fields.

The direct Vite process owned by this task was stopped, and port 8135 was confirmed closed. The corrected server was started with `npm run dev -- --host 127.0.0.1 --port 8135 --strictPort`; `/__app-env` confirmed `VITE_AUTH_ENABLED` was false and a diagnostic page load reported no HTTP errors or console errors. The corrected expected-red run is `browser-expected-red-r5.json`, and the corrected green run is `browser-green-r6.json`. Those two are the counted browser runs.

The excluded screenshot is `runs-red-r4/desktop-1280x800/01-baseline-without-import-or-reference.png`. The stopped direct-Vite process and corrected server lifecycle records are in `server-r4/` and `server-r5/`.
