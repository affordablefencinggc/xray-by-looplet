// The app now asks the plan tracer once for every PDF. Two journeys at desktop 1280x800 and tablet 834x1112, real pointer events:
//  A. A PDF that nobody has scaled (Synthetic-T11-Room.pdf): Visualise opens with ZERO console errors, the tracer is asked and answers
//     HTTP 200 with a typed needs-scale result (not an error), and the plain "Set and verify the scale in Takeoff" guidance is shown.
//  B. A PDF with a printed scale the Python engine can verify on its own (Synthetic-Printed-Scale-Plan.pdf): with NOTHING locked in
//     Takeoff, Visualise builds the 3D model, and the request carries no locked scale.
// Run it against a build WITHOUT the change to see it fail (--expect-red labels the output): the app never asks, so B shows no model.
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
const outName = (red ? "always-ask-red" : "always-ask") + ".json";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const unscaled = readFileSync(join(repoRoot, "proof", "growth", "2026-10-22-t11-stock-lengths-packs", "fixture", "Synthetic-T11-Room.pdf"));
const printed = readFileSync(join(packageDir, "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const codePaths = ["src/studio/LiveWireframeViewer.tsx", "src/studio/planTraceGate.ts", "src/studio/planTrace.ts", "src/lib/planTrace.server.ts", "engine/python/xray/plan_trace_protocol.py"];
const evidence = { schema: "xray.plan-trace-always-ask/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", ...codePaths]) },
  input: "Playwright real mouse clicks; console messages and network requests recorded", runs: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function openPdf(spec, name, buffer, fresh) {
  const profile = mkdtempSync(join(tmpdir(), "xray-aa-profile-"));
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  const traces = [], consoleErrors = [];
  page.on("console", m => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", e => consoleErrors.push("pageerror: " + e.message));
  page.on("request", r => { if (r.url().includes("/api/plan-trace")) { let body = {}; try { body = JSON.parse(r.postData() ?? "{}"); } catch { body = {}; } traces.push({ body }); } });
  page.on("response", async r => { if (r.url().includes("/api/plan-trace")) { const t = traces[traces.length - 1]; if (t) { t.status = r.status(); try { t.json = await r.json(); } catch { t.json = null; } } } });
  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name, mimeType: "application/pdf", buffer });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation", selected: true }).waitFor();
  await page.waitForTimeout(1500);
  return { context, page, traces, consoleErrors };
}

async function runOne(spec) {
  const runDir = join(packageDir, red ? "runs-red" : "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const shot = async (page, file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${spec.name}/${file}`, label, ...pngInfo(bytes), sha256: sha(bytes) }); };

  // A. Nobody has scaled this PDF.
  {
    const { context, page, traces, consoleErrors } = await openPdf(spec, "Synthetic-T11-Room.pdf", unscaled);
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
    await page.waitForTimeout(1000);
    const line = page.getByText(/Set and verify the scale in Takeoff/).first();
    const lineVisible = await line.isVisible().catch(() => false);
    const answered = traces.filter(t => t.status !== undefined);
    await shot(page, "01-unscaled-pdf-guidance.png", "A PDF nobody has scaled: the guidance is shown, no error");
    run.checks.push({ id: "unscaled-asks-and-gets-needs-scale", pass: answered.length >= 1 && answered.every(t => t.status === 200 && t.json?.schema === "xray.plan-trace-needs-scale/v1"), statuses: answered.map(t => t.status), schemas: answered.map(t => t.json?.schema) });
    run.checks.push({ id: "unscaled-zero-console-errors", pass: consoleErrors.length === 0, consoleErrors });
    run.checks.push({ id: "unscaled-guidance-visible", pass: lineVisible });
    assert.ok(answered.length >= 1, "the tracer is asked even though nothing is scaled");
    assert.ok(answered.every(t => t.status === 200 && t.json?.schema === "xray.plan-trace-needs-scale/v1"), "the refusal is an ordinary 200 needs-scale answer (statuses " + answered.map(t => t.status).join(",") + ")");
    assert.deepEqual(consoleErrors, [], "zero console errors");
    assert.ok(lineVisible, "the plain guidance is visible");
    await context.close();
  }

  // B. The engine can verify this PDF's printed scale; nothing is locked in Takeoff.
  {
    const { context, page, traces, consoleErrors } = await openPdf(spec, "Synthetic-Printed-Scale-Plan.pdf", printed);
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
    await page.waitForTimeout(1500);
    const status = await page.locator("section.live-wireframe").getAttribute("data-live-status");
    const answered = traces.filter(t => t.status !== undefined);
    const ok = answered.find(t => t.status === 200 && t.json?.scene);
    const emptyShown = await page.getByText("No source-linked model to show").first().isVisible().catch(() => false);
    await shot(page, "02-printed-scale-builds-without-locking.png", "A PDF with a printed scale builds the 3D model with nothing locked in Takeoff");
    await page.locator("details.live-wireframe-notice summary").first().click().catch(() => {});
    await page.waitForTimeout(300);
    const noteText = (await page.locator("details.live-wireframe-notice").first().innerText().catch(() => "")).replace(/\s+/g, " ");
    await shot(page, "03-notice-engine-verified.png", "The notice says the engine verified the scale (nobody locked one)");
    const summary = ok ? ok.json.scene.summary : null;
    run.checks.push({ id: "printed-scale-asks-without-lock", pass: traces.length >= 1 && traces.every(t => !t.body.scales), requests: traces.length, sentScales: traces.map(t => t.body.scales ?? null) });
    run.checks.push({ id: "printed-scale-builds", pass: !!ok && summary.wallRuns > 0, statuses: answered.map(t => t.status), errors: answered.filter(t => t.status !== 200).map(t => t.json?.error), wallRuns: summary?.wallRuns ?? null, calibration: summary?.calibration ?? null });
    run.checks.push({ id: "printed-scale-viewer-shows-model", pass: status !== "error" && status !== "idle" && !emptyShown, liveStatus: status, emptyShown });
    run.checks.push({ id: "printed-scale-notice-says-engine-verified", pass: /verified by the deterministic X-Ray engine/.test(noteText) && !/locked by you in Takeoff/.test(noteText), noteText: noteText.slice(0, 300) });
    run.checks.push({ id: "printed-scale-zero-console-errors", pass: consoleErrors.length === 0, consoleErrors });
    assert.ok(traces.length >= 1 && traces.every(t => !t.body.scales), "the tracer is asked with no locked scale");
    assert.ok(ok, "the tracer built the model with nothing locked (statuses: " + answered.map(t => t.status).join(",") + "; " + JSON.stringify(answered.filter(t => t.status !== 200).map(t => t.json?.error)) + ")");
    assert.ok(summary.wallRuns > 0, "the model has traced walls");
    assert.ok(!emptyShown && status !== "error" && status !== "idle", "the viewer shows the model (" + status + ")");
    assert.match(noteText, /verified by the deterministic X-Ray engine/);
    assert.deepEqual(consoleErrors, [], "zero console errors");
    await context.close();
  }
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n"); }
console.log(`Always-ask ${evidence.mode} run passed at ${RUNS.map(r => r.name).join(" and ")}.`);
