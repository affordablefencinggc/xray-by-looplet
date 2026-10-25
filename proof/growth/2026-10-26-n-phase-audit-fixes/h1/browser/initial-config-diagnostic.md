# Initial browser-server configuration diagnostic

The first exploratory baseline run started Vite without the clone auth-off flag. Its electrical assertions completed, but the browser requested /api/auth/get-session and received HTTP 404 at both viewports, so that run was rejected as proof. I restarted the owned dev server with VITE_AUTH_ENABLED=false, matching .grok/app-env.json, then reran the baseline and H0 journeys. The accepted expected-red.json and green.json have zero console/page errors and zero HTTP error responses.

Both server attempts are recorded in dev-server-start.json, dev-server-stop.json, dev-server-start-h0env.json and dev-server-stop-h0env.json. The four canceled /api/pricing-research requests on page-context close are recorded separately as network diagnostics and are not console or page errors.
