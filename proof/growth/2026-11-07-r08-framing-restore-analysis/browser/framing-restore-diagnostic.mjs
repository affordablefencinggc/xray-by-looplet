// Diagnostic, not a pass/fail proof: why does the app refuse a saved view of the generated wall framing as "taken of an earlier trace" in the SAME session?
// Real clicks on the real page (headless Chromium, desktop 1280x800). The only change to the app is a Playwright route override of the dev server's copy of
// src/studio/traceRecord.ts that adds one console.log line at the top of traceRestoreAction and of traceSceneDigest; nothing in the repository is edited.
//   node framing-restore-diagnostic.mjs [<base url>] [--mode=framing|plan-trace] [--tag=<name>]
// The log shows, in order, every digest the viewer asks for (revision, mode) and every restore decision (the pending record's scene, the viewer's mode, the digest it holds).
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { repoRootOf } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const modeId = args.find((a) => a.startsWith("--mode="))?.slice(7) ?? "framing";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
// --experiment: the dev server's copy of SourceModelViewer.tsx is served with ONE token changed in the restore effect (the digest the effect hands to traceRestoreAction is read from
// recordRef.current, which the digest effect resets in the same commit, instead of from the sceneDigest state of the previous render). The repository is not edited.
const experiment = args.includes("--experiment");
const MODES = {
  framing: { file: join(repoRoot, "proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf"), name: "Synthetic-Junction-Inside-90.pdf", kicker: "Generated wall framing" },
  "plan-trace": { file: join(repoRoot, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf"), name: "Synthetic-Printed-Scale-Plan.pdf", kicker: "Automatic plan trace" },
};
const mode = MODES[modeId];
const lines = [];
const t0 = Date.now();
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const patched = { restore: false, digest: false, viewerExperiment: 0 };
await context.route(/\/src\/studio\/traceRecord\.ts/, async (route) => {
  const response = await route.fetch(); let body = await response.text();
  const restore = /export function traceRestoreAction\(([^)]*)\) \{/.exec(body), digest = /export async function traceSceneDigest\(([^)]*)\) \{/.exec(body);
  if (restore) { patched.restore = true; body = body.replace(restore[0], restore[0] + `\n  console.log("[diag] restore-action " + JSON.stringify({ pending: pending ? { scene: pending.sceneId, sha: pending.sceneSha256.slice(0, 8) } : null, bound: !!binding, mode, digest: digest ? digest.slice(0, 8) : null }));`); }
  if (digest) { patched.digest = true; body = body.replace(digest[0], digest[0] + `\n  console.log("[diag] digest-requested " + JSON.stringify({ revision: modelRevision, mode }));`); }
  await route.fulfill({ response, body });
});
if (experiment) await context.route(/\/src\/studio\/SourceModelViewer\.tsx/, async (route) => {
  const response = await route.fetch(); let body = await response.text();
  const before = "traceRestoreAction(pending, binding, traceMode, sceneDigest)";
  patched.viewerExperiment = body.split(before).length - 1;
  body = body.split(before).join("traceRestoreAction(pending, binding, traceMode, recordRef.current.digest)");
  await route.fulfill({ response, body });
});
const page = await context.newPage(); page.setDefaultTimeout(60000);
page.on("console", (m) => { const t = m.text(); if (t.startsWith("[diag]")) lines.push(`${String(Date.now() - t0).padStart(6)} ms ${t.slice(7)}`); });
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
await page.waitForTimeout(2200);

const mark = (text) => lines.push(`${String(Date.now() - t0).padStart(6)} ms ---- ${text}`);
const kickerWait = (re) => page.waitForFunction((r) => new RegExp(r, "i").test(document.querySelector("section.live-wireframe h2.kicker")?.textContent ?? ""), re, { timeout: 150000 });
const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
await chooser.setFiles({ name: mode.name, mimeType: "application/pdf", buffer: readFileSync(mode.file) }); await page.waitForTimeout(3500);
mark("opening the drawing, Visualise");
await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
await kickerWait(mode.kicker); await page.waitForTimeout(3000);
mark(`viewer shows "${mode.kicker}"`);
await page.locator("section.live-wireframe").getByRole("button", { name: "Plan", exact: true }).first().click(); await page.waitForTimeout(900);
await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Record camera", exact: true }).waitFor({ timeout: 30000 });
mark("Record camera pressed");
await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(1200);
const recorded = await page.evaluate(async () => { const m = await import("/src/studio/modelViewSnapshot.ts"); const r = m.recordedModelView(); return r ? { scene: r.sceneId, sha8: r.sceneSha256.slice(0, 8), plan: r.view.plan, position: [...r.camera.position], up: [...r.camera.up] } : null; });
mark(`recorded view ${JSON.stringify(recorded)}`);
const beforeRestore = lines.length;
mark("Restore camera in Model pressed");
await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
await kickerWait(mode.kicker); await page.waitForTimeout(6000);
const stale = await page.evaluate(() => document.body.innerText.includes("earlier trace of this drawing"));
const cam = await page.evaluate(async () => { const m = await import("/src/studio/modelViewSnapshot.ts"); const v = m.latestModelView(); return v ? { scene: v.sceneId, plan: v.view.plan, position: [...v.camera.position], up: [...v.camera.up] } : null; });
const cameraGap = recorded && cam ? Math.max(...recorded.position.map((x, i) => Math.abs(x - cam.position[i]))) : null;
mark(`after the viewer settled: the page ${stale ? "SAYS" : "does not say"} "earlier trace"; viewer view plan ${cam?.plan}, largest camera position gap to the recorded one ${cameraGap === null ? "n/a" : cameraGap.toFixed(4)}`);
await browser.close();

const result = { schema: "xray.framing-restore-diagnostic/v1", mode: modeId, experiment, patched, recorded, staleNote: stale, viewAfter: cam, cameraGap, log: lines };
writeFileSync(join(packageDir, "browser", `framing-restore-diagnostic-${tag}-${modeId}${experiment ? "-experiment" : ""}.json`), JSON.stringify(result, null, 2) + "\n");
console.log(lines.slice(Math.max(0, beforeRestore - 6)).join("\n"));
console.log(`patched: ${JSON.stringify(patched)}; stale note ${stale}; camera gap ${cameraGap}`);
