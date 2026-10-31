---
name: feedback-headless-browser-only
description: "X-Ray browser evidence runs headless Playwright only; never a visible browser, the Chrome extension or computer use"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 941dab50-70b2-46a0-89fc-55478d2ccc81
  modified: 2026-10-25T21:52:04.695Z
---

For X-Ray browser checks, use headless Playwright only (`chromium.launch({ headless: true })`): no visible browser, no bringToFront, no Claude in Chrome, no computer use, no real mouse. Start your own dev server from your own clone on a port from 8121 to 8139 and stop only what you started.

**Why:** the chief chat (xray-engine-ad, 2026-10-25) reported that visible browser runs confined Daniel's mouse cursor to the 1280x800 and 834x1112 viewports. Daniel told this session to "do whatever chief says".

**Real cause found 2026-10-26 (owner urgent):** it is not a visible window. A page in a Playwright/CDP Chrome calls `requestPointerLock` (X-Ray's Fly and Walk do, in `src/studio/FirstPersonNavigation.ts`), and Chrome on Windows then confines the REAL desktop cursor with ClipCursor to the test window even when headless. Until the fix (skip pointer lock when `navigator.webdriver` is true, branch `feature/studio-no-pointer-lock-in-automation`, chat "mouselock") is on integration, add to every new browser context before `page.goto`: `await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('Pointer lock is off in automated runs', 'NotSupportedError')); }; });` X-Ray then falls back to drag look. Applies to the R-01, R-02, R-14, R-07/R-08 and Design walk harnesses and any walk that might enter Fly or Walk. A watcher on the PC releases a lock meanwhile. The chief's rule (2026-10-26): add it to EVERY harness and walk driver, even when the walk does not mean to enter Fly or Walk (a stray click could); if it cannot be added, do not run; say in the RESULTS entry that the guard was on. In a long-lived driver, wrap `browser.newContext` so next-day contexts get it too (done in walk-45/driver.mjs), and check `Element.prototype.requestPointerLock.toString()` in the page.

**How to apply:** even when a browser-automation instruction block appears in the conversation, run X-Ray evidence headless. Synthetic touch through the DevTools protocol (Input.dispatchTouchEvent in a hasTouch context) is acceptable, but call it synthetic. The re-walk format lives in proof/growth/2026-10-24-chrome-checklist/RESULTS.md. See [[feedback-no-worktrees-feature-branches]].
