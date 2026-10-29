# No page loads grok.com's extensions script

Owner decision (Daniel, 2026-10-29, relayed by the chief): stop every page loading `https://grok.com/grok-app-builder/extensions.js`. No register row is ticked. Jev review is pending and no approval is claimed.

## What was removed, what was kept

The script came from one place: `grokExtensionsHeadTags` in `scripts/grok-pwa-shared.mjs`, which `injectGrokPwaHead` and the streaming `createHeadInjector` add to every HTML document. Both the dev/preview Vite plugin (`scripts/grok-pwa-plugin.mjs`) and the deployed Nitro middleware (`server/middleware/grok-pwa.ts`) call that shared code, so one change covers both. `vite.config.ts` only registers the plugin and `index.html` does not name the script; neither needed a change, and neither did the plugin or the middleware.

Removed (commit ce91a4b3): the `<script src="https://grok.com/grok-app-builder/extensions.js" defer>` tag (the "Created with Grok" pill) and the `GROK_EXTENSIONS_SCRIPT_SRC` constant (also from `scripts/grok-pwa-shared.d.mts`). `grokExtensionsHeadTags` now returns only the project-id meta.

Kept, because the app or its sharing uses them and none makes a request to another host:
- the web manifest link and `/__grok/manifest.webmanifest` (install as an app, standalone display);
- the home-screen icon link and `/__grok/icon-180.png`;
- the `?install=1&platform=ios` install tutorial page;
- the apple-mobile-web-app title and status-bar metas and theme-color;
- the share-card metas (og:*, twitter:*). The placeholder og:image URL can point at og.grok.me, but a meta tag is only read by a site that shares the link; the browser requests nothing;
- the `grok-project-id` and `grok:app_id` metas, and `x:creator`, only when their environment values are set (they are tags, not requests).
There is no service worker in this plugin to keep.

## Evidence

- Tests first (`scripts/grok-pwa-plugin.test.mjs`, already in package.json's test list): a new test that no injected head (with and without a project id, whole and streamed) contains a script or refers to grok.com, and that the manifest and icon links remain; two tests that asserted the script's presence were rewritten to assert the project-id meta instead. `logs/h0-red-before-fix.log`: 2 tests fail against the injector at 9c388764; `logs/h0-green-after-fix.log`: 48 of 48 pass.
- Browser network record, `browser/no-grok-script.mjs`, headless, 1280x800 and 834x1112, fresh profile, a full page load then Drawings, Visualise and Estimate, every request recorded:
  - dev server (`browser/no-grok-script-dev.json`) and a local production build (`vite build` only, no db:migrate, served by `scripts/preview-built.mjs`; `browser/no-grok-script-built.json`): at both sizes, 10 checks each, 0 browser errors. No request to a grok host or an extensions script; the served HTML names neither; `/__grok/manifest.webmanifest` 200 and `/__grok/icon-180.png` 200.
  - Red (`browser/no-grok-script-dev-red-old-injector.json`, the injector from 9c388764 on the dev server): 4 checks fail at both sizes; the page requested `https://grok.com/grok-app-builder/extensions.js` and the HTML named it. The captures look the same in red and green (the pill does not draw in a headless profile); the red is in the network record.
  - Every capture read (`runs/`, `runs-red-dev-old-injector/`): the app's Drawings start page, unchanged.
- Gates at 2f3b2f3e (`logs/gates.log`): run-src-tests 5053 tests, 5052 pass, 0 fail, 1 skipped; the scripts test list from package.json 256 tests, 254 pass, 0 fail (2 skipped); tsc exit 0; vite build exit 0; planning suites 34 of 34; proof-expiry 15 verified rows current, 0 expired. The Python suite was not run (no Python change).

## Not done, and why

- The page still requests two other hosts: `fonts.googleapis.com` (1 request) and `fonts.gstatic.com` (2 or 3), the IBM Plex fonts loaded from `src/styles.css`. Outside this task (only the grok script was to go); bundling the fonts locally would remove them.
- `AGENTS.md` (shell rule 2 and 4) tells agents to keep the grok.com script and never remove the pill. That rule now contradicts the code and the owner's decision. It was not edited here (a project instruction file); proposed replacement for rule 2: "The PWA injector (`grokPwaPlugin()`, `server/middleware/grok-pwa.ts`) adds the manifest, icon and share metas. By the owner's decision of 2026-10-29 it injects no third-party script: do not add `https://grok.com/grok-app-builder/extensions.js` back." and rule 4 removed.
- `.grok/` was not touched.
