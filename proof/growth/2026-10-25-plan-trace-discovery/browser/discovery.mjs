// A real plan set does not start with the plan: sheet 1 is usually a cover. Opening such a PDF in Visualise must find the plan sheet by
// itself (automatic discovery), not ask for sheet 1 and stop at "set the scale". Synthetic-Cover-Then-Plan.pdf has a cover sheet with no
// scale and a plan with a printed scale on sheet 2; nothing is locked in Takeoff.
// Desktop 1280x800 and tablet 834x1112, real pointer events, network and console recorded. Run it against a build WITHOUT the change
// (--expect-red labels the output) to see it fail: the viewer asks for sheet 1 and no model appears.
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
const outName = (red ? "discovery-red" : "discovery") + ".json";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const pdf = readFileSync(join(packageDir, "fixture", "Synthetic-Cover-Then-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.plan-trace-discovery/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/LiveWireframeViewer.tsx"]) },
  input: "Playwright real mouse clicks; console messages and network requests recorded", runs: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, red ? "runs-red" : "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const profile = mkdtempSync(join(tmpdir(), "xray-disc-profile-"));
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  const traces = [], consoleErrors = [];
  page.on("console", m => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", e => consoleErrors.push("pageerror: " + e.message));
  page.on("request", r => { if (r.url().includes("/api/plan-trace")) { let body = {}; try { body = JSON.parse(r.postData() ?? "{}"); } catch { body = {}; } traces.push({ page: body.page ?? null, scales: body.scales ?? null }); } });
  page.on("response", async r => { if (r.url().includes("/api/plan-trace")) { const t = traces[traces.length - 1]; if (t) { t.status = r.status(); try { t.json = await r.json(); } catch { t.json = null; } } } });
  const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${spec.name}/${file}`, label, ...pngInfo(bytes), sha256: sha(bytes) }); };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-Cover-Then-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation", selected: true }).waitFor();
  await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
  await page.waitForTimeout(1500);
  const status = await page.locator("section.live-wireframe").getAttribute("data-live-status");
  const answered = traces.filter(t => t.status !== undefined);
  const ok = answered.find(t => t.status === 200 && t.json?.scene);
  const emptyShown = await page.getByText("No source-linked model to show").first().isVisible().catch(() => false);
  const heading = (await page.locator("section.live-wireframe .live-wireframe-heading").first().innerText().catch(() => "")).replace(/\s+/g, " ");
  await shot("01-cover-then-plan-builds.png", "A PDF whose sheet 1 is a cover: Visualise finds the plan on sheet 2 and builds the model, nothing locked");
  run.checks.push({ id: "first-request-is-discovery", pass: traces.length >= 1 && traces[0].page === null, requests: traces.map(t => ({ page: t.page, scales: t.scales, status: t.status })) });
  run.checks.push({ id: "plan-sheet-found-and-built", pass: !!ok && ok.json.selection.page === 2 && ok.json.selection.mode === "automatic" && ok.json.scene.summary.wallRuns > 0, selection: ok?.json?.selection ?? null, wallRuns: ok?.json?.scene?.summary?.wallRuns ?? null });
  run.checks.push({ id: "viewer-shows-the-model-for-sheet-2", pass: status !== "error" && status !== "idle" && !emptyShown && /Plan sheet 2 of 2/.test(heading), liveStatus: status, emptyShown, heading });
  run.checks.push({ id: "zero-console-errors", pass: consoleErrors.length === 0, consoleErrors });
  assert.ok(traces.length >= 1 && traces[0].page === null, "the first request is automatic discovery, not sheet 1 (requests: " + JSON.stringify(traces.map(t => ({ page: t.page, status: t.status }))) + ")");
  assert.ok(ok, "the tracer built a model (statuses: " + answered.map(t => t.status).join(",") + ")");
  assert.equal(ok.json.selection.page, 2, "it found the plan on sheet 2");
  assert.equal(ok.json.selection.mode, "automatic");
  assert.ok(ok.json.scene.summary.wallRuns > 0, "the model has traced walls");
  assert.ok(!emptyShown && status !== "error" && status !== "idle", "the viewer shows the model (" + status + ")");
  assert.match(heading, /Plan sheet 2 of 2/);
  assert.deepEqual(consoleErrors, [], "zero console errors");
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n"); }
console.log(`Discovery ${evidence.mode} run passed at ${RUNS.map(r => r.name).join(" and ")}.`);
