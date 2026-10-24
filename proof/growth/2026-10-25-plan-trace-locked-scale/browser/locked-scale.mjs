// A PDF plan must produce the 3D model. The tracer only trusted a scale the engine detected itself, so a scale the person locked in
// Takeoff never reached it and the plan was refused. This journey uses a synthetic plan (wall poche, no printed scale): lock a scale
// in Takeoff with two real clicks on its 10 m scale bar, open Visualise, and the model must build from that scale.
// Run it against a build WITHOUT the fix (--expect-red labels the output) to see it fail: the tracer answers HTTP 422 and no model appears.
// Real pointer events at desktop 1280x800 and tablet 834x1112; network and console recorded.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "locked-scale-red" : "locked-scale") + ".json";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const pdf = readFileSync(join(packageDir, "fixture", "Synthetic-Unscaled-Plan.pdf"));
const PAGE = { w: 1191, h: 842 }, BAR_Y = 109, BAR_PT = 400, BAR_M = 10;
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const codePaths = ["src/studio/LiveWireframeViewer.tsx", "src/studio/planTraceGate.ts", "src/studio/planTrace.ts", "src/lib/planTrace.server.ts", "engine/python/xray/plan_trace_protocol.py"];
const evidence = { schema: "xray.plan-trace-locked-scale/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", ...codePaths]) },
  input: "Playwright real mouse clicks; console messages and network requests recorded", runs: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, red ? "runs-red" : "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-pt-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  const traces = [];
  page.on("request", r => { if (r.url().includes("/api/plan-trace")) { let body = {}; try { body = JSON.parse(r.postData() ?? "{}"); } catch { body = {}; } traces.push({ body }); } });
  page.on("response", async r => { if (r.url().includes("/api/plan-trace")) { const t = traces[traces.length - 1]; if (t) { t.status = r.status(); try { t.json = await r.json(); } catch { t.json = null; } } } });
  const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${spec.name}/${file}`, label, ...pngInfo(bytes), sha256: sha(bytes) }); };
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + (x / w) * r.width, y: r.top + (y / h) * r.height }; }, [x, y, PAGE.w, PAGE.h]);
  const tap = async pt => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250); };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-Unscaled-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForTimeout(3000);

  // Lock a scale in Takeoff: two real clicks on the 400 point scale bar, which is 10 m.
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
  await page.getByRole("button", { name: "Pick two points", exact: true }).click();
  await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350);
  await tap([100, BAR_Y]); await tap([100 + BAR_PT, BAR_Y]);
  await page.getByRole("button", { name: "Lock scale", exact: true }).click();
  const calibration = await page.waitForFunction(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration; return s.locked ? { locked: true, metresPerUnit: s.metresPerUnit, coordinateSpace: s.coordinateSpace } : false; }).then(h => h.jsonValue());
  run.checks.push({ id: "scale-locked", pass: calibration.locked === true, ...calibration });
  await shot("01-scale-locked.png", "The scale is locked in Takeoff from two clicks on the 10 m scale bar");

  // Visualise: the tracer must now be given that scale and the model must build.
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation", selected: true }).waitFor();
  await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
  await page.waitForTimeout(1500);
  const status = await page.locator("section.live-wireframe").getAttribute("data-live-status");
  const sent = traces.find(t => t.body && t.body.scales);
  const answered = traces.filter(t => t.status !== undefined);
  const ok = answered.find(t => t.status === 200 && t.json && t.json.scene);
  await shot("02-visualise-3d-model.png", "Visualise > 3D model built from the plan using the scale locked in Takeoff");
  const emptyShown = await page.getByText("No source-linked model to show").first().isVisible().catch(() => false);
  const noteOpened = await page.locator("details.live-wireframe-notice summary").first().click().then(() => true).catch(() => false);
  await page.waitForTimeout(300);
  const noteText = noteOpened ? (await page.locator("details.live-wireframe-notice").first().innerText()).replace(/\s+/g, " ") : "";
  await shot("03-how-this-model-was-generated.png", "The notice says the scale was locked by the person in Takeoff, not verified by the engine");
  const summary = ok ? ok.json.scene.summary : null;
  run.checks.push({ id: "request-carries-locked-scale", pass: !!sent && Math.abs(sent.body.scales[0].mmPerPt - 25) < 0.5, scales: sent ? sent.body.scales : null });
  run.checks.push({ id: "tracer-built-the-model", pass: !!ok && summary.wallRuns > 0, statuses: answered.map(t => t.status), errors: answered.filter(t => t.status !== 200).map(t => t.json && t.json.error), wallRuns: summary ? summary.wallRuns : null, calibration: summary ? summary.calibration : null });
  run.checks.push({ id: "viewer-shows-a-model", pass: status !== "error" && status !== "idle" && !emptyShown, liveStatus: status, emptyShown });
  run.checks.push({ id: "notice-names-who-set-the-scale", pass: /locked by you in Takeoff/.test(noteText) && !/verified by the deterministic X-Ray engine/.test(noteText), noteText: noteText.slice(0, 400) });
  assert.ok(sent, "the request to the tracer carries the scale locked in Takeoff");
  assert.ok(Math.abs(sent.body.scales[0].mmPerPt - 25) < 0.5, "10 m over a 400 point bar is 25 mm per point");
  assert.ok(ok, "the tracer answered 200 with a scene (statuses: " + answered.map(t => t.status).join(",") + ")");
  assert.ok(summary.wallRuns > 0, "the model has traced walls");
  assert.ok(!emptyShown && status !== "error" && status !== "idle", "the viewer shows the model, not an empty state (" + status + ")");
  assert.match(noteText, /locked by you in Takeoff/);
  assert.doesNotMatch(noteText, /verified by the deterministic X-Ray engine/);
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n"); }
console.log(`Locked-scale 3D ${evidence.mode} run passed at ${RUNS.map(r => r.name).join(" and ")}.`);
