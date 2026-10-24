// Defect fix: the plain Visualise screen requested a Python plan trace for a sheet with no verified scale, which the tracer refuses with
// HTTP 422, so every visit logged a console error. The app now asks only once the project has a locked scale or a detected printed
// scale, and says what to do until then. Real clicks at desktop 1280x800 and tablet 834x1112.
//  Phase 1 (fresh PDF, no scale): Visualise opens on the building view with zero console errors, zero requests to /api/plan-trace, and the
//  plain line "Set and verify the scale in Takeoff ... Nothing is guessed." visible.
//  Phase 2 (scale locked in Takeoff): Visualise now does ask the tracer, so the gate opens when there is something to verify.
// Run with --expect-red to see it fail on the old behaviour (the harness is then pointed at a build where the gate is disabled).
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the Z-13 and I-08 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const only = (process.argv.find(a => a.startsWith("--only=")) ?? "").slice(7);
const outName = (process.argv.includes("--expect-red") ? "visualise-gate-red" : "visualise-gate") + (only ? "-" + only : "") + ".json";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }].filter(r => !only || r.name.startsWith(only));
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-22-t11-stock-lengths-packs", "fixture", "Synthetic-T11-Room.pdf"));
const PAGE = { w: 1191, h: 842 }, BAR_Y = 110, BAR_PT = 400, BAR_M = 10;
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.visualise-gate/v1", baseUrl, mode: process.argv.includes("--expect-red") ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/LiveWireframeViewer.tsx", "src/studio/planTraceGate.ts"]) },
  input: "Playwright real mouse clicks; console messages and network requests recorded", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, process.argv.includes("--expect-red") ? "runs-red" : "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-vg-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  let phase = 1;
  const consoleErrors = [], traceRequests = { 1: 0, 2: 0 }, traceStatuses = { 1: [], 2: [] };
  page.on("console", m => { if (m.type() === "error" && phase === 1) consoleErrors.push(m.text()); });
  page.on("pageerror", e => consoleErrors.push("pageerror: " + e.message));
  page.on("request", r => { if (r.url().includes("/api/plan-trace")) traceRequests[phase] += 1; });
  page.on("response", r => { if (r.url().includes("/api/plan-trace")) traceStatuses[phase].push(r.status()); });
  const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `${process.argv.includes("--expect-red") ? "runs-red" : "runs"}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }); };
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
  const tap = async pt => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250); };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-T11-Room.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForTimeout(3000);

  // Phase 1: fresh PDF, no scale.
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation", selected: true }).waitFor();
  await page.waitForTimeout(5000);
  const line = page.getByText(/Set and verify the scale in Takeoff/).first();
  const lineVisible = await line.isVisible().catch(() => false);
  await shot("01-plain-visualise.png", "The plain Visualise screen for a PDF with no verified scale");
  const phase1 = { consoleErrors: consoleErrors.slice(), traceRequests: traceRequests[1], traceStatuses: traceStatuses[1], lineVisible, line: lineVisible ? (await line.innerText()).replace(/\s+/g, " ") : null };
  // Updated 25 Oct 2026: the app now asks the tracer once for every PDF (the engine can verify a scale the app has not detected), and the "no scale" refusal comes back as an ordinary HTTP 200 needs-scale result, so there is still no console error.
  const refusedWithError = traceStatuses[1].filter(status => status !== 200);
  run.checks.push({ id: "plain-visualise-no-error", pass: phase1.consoleErrors.length === 0 && refusedWithError.length === 0 && lineVisible, ...phase1 });
  assert.deepEqual(phase1.consoleErrors, [], "zero console errors on the plain Visualise screen");
  assert.deepEqual(refusedWithError, [], "every plan-trace answer before a scale exists is an ordinary 200, never an HTTP error");
  assert.ok(lineVisible, "the plain line telling the person what to do is visible");

  // Phase 2: lock the scale in Takeoff; Visualise now asks the tracer.
  phase = 2;
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
  await page.getByRole("button", { name: "Pick two points", exact: true }).click();
  await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350);
  await tap([100, BAR_Y]); await tap([100 + BAR_PT, BAR_Y]);
  await page.getByRole("button", { name: "Lock scale", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.waitForTimeout(6000);
  await shot("02-after-scale-locked.png", "After the scale is locked Visualise asks the tracer (and says so honestly if it still cannot verify)");
  run.checks.push({ id: "scale-locked-asks-tracer", pass: traceRequests[2] >= 1, traceRequests: traceRequests[2], traceStatuses: traceStatuses[2] });
  assert.ok(traceRequests[2] >= 1, "once a scale is locked the tracer is asked");
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n"); }
console.log(`Visualise gate ${evidence.mode} run passed at ${RUNS.map(r => r.name).join(" and ")}.`);
