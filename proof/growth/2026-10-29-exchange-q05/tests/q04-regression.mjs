import { spawnSync } from "node:child_process";
// Q-04 regression: the Design model check harness (2026-10-27-quality-model-check) re-run unchanged on this branch, because ModelCheckPanel.tsx changed.
import { startApp } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
import { chromium } from "playwright";
const root = new URL("../../../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const app = await startApp({ repoRoot: root });
try {
  const b = await chromium.launch({ headless: true }); const p = await b.newPage(); await p.goto(app.baseUrl, { timeout: 240000 }); await p.waitForSelector('[data-hydration-status="ready"]', { timeout: 240000 }); await b.close();
  const r = spawnSync(process.execPath, ["proof/growth/2026-10-27-quality-model-check/browser/model-check.mjs", app.baseUrl], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1500000 });
  console.log("exit", r.status, ((r.stdout ?? "") + (r.stderr ?? "")).trim().split("\n").slice(-3).join(" | "));
} finally { app.stop(); }
