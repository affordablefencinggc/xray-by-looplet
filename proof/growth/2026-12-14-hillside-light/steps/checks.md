# Web proof, comparison and process record

Source revision 8e22e6655 and the comparison files in this proof commit. The local diff `test-results/Hillside-Light/revision.patch` passed git apply --reverse --check. The final npx tsc --noEmit with VITE_AUTH_ENABLED unset exited 0. Both the banned dependency and bootstrap integrity checks passed. [19 batches](../test-summary.txt) of npm run test:src with PYTHONUTF8=1 and XRAY_SOURCE_ENGINE_TESTS=1 recorded 7,243 passes, zero failures and zero skips. [The auth-disabled web build](../build.json) exited 0 with warnings including Node deprecation, externalised modules and chunk sizes.

[Playwright audit](../audit.mjs) used the shared draggable multi-view device script over CDP. [The comparison check](../check-compare.mjs) supplied the local HTML from memory, exercised dragging on desktop, arrow keys on phone and the Home key on tablet, then checked images and viewport bounds. Desktop divider 50%, phone 33%, tablet 0%. Both recorded zero console errors, page errors and horizontal overflow. The [WebGL audit](../after-study.json) recorded one cancelled frame navigation. No save, publication or download action was executed. The garden study was the model used for these views.

| Screen | X-Ray | Comparison |
| --- | --- | --- |
| Desktop 1440 × 900 | [Viewer](../after-study-desktop.png) | [Divider](../compare-desktop.png) |
| Tablet 820 × 1180 | [Viewer](../after-study-tablet.png) | [Dusk](../compare-tablet.png) |
| Phone 390 × 844 | [Viewer](../after-study-phone.png) | [Golden](../compare-phone.png) |

The ZIP was read back with Python zipfile.testzip and all four JSON hashes checked against the manifest. Nine entries, 24,290,745 bytes, SHA-256 5c40f8153c7718971a1312afa53f1fe887c34347b04e8c1bf2974e50ae034c79.

Owner codex-studio-light on DANIELS. Node launcher 62148 at 20:37:23 Brisbane ran scripts/with-app-env.mjs node .studio-local/preview.mjs for Vite 28836 on 127.0.0.1:8146. After development captures the stop signal was sent at 20:46 and both processes and the listener exited. npm run build PID 52588 at 10:46:57 UTC was capped at 20% before resuming, with zero final child processes. Browsers closed in finally. Raw logs and the isolated shader debugging captures are in `.codex/studio-dec14/light-build`. Existing preview process 59292 remains on 8080. The prior [local entry generator](../../2026-12-14-studio-ui/preview-entry.mjs) refreshed /studio.html using index-sNYoW2OU.js. Use [that entry](http://127.0.0.1:8080/studio.html?pane=model) because the bare root remains on a stale bundle.
