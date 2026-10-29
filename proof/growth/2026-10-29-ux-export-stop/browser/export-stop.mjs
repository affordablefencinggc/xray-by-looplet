// U-08 remainder: the one long export says what it is doing and can be stopped (w-services, 2026-10-29).
// Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and tablet 834x1112, real file
// chooser and real clicks.
//
// A synthetic 45 MB PDF is generated at run time by
// proof/growth/2026-10-29-ux-import-progress/fixture/make-large-synthetic-pdf.mjs (seed "a"; size and SHA-256 in
// the evidence). With it open:
// 1. Project > Project library > Export Portable Archive (.xray). The status line names the step and offers Stop
//    export (every text the line shows is logged). Stop export is clicked with the mouse. The line reads "Archive export stopped. No file was downloaded." and no download
//    event fires.
// 2. Export again and leave it alone: a .xray file downloads, larger than the drawing, and the success notice shows.
// The evidence manifest export is also timed (the PDF/CSV-type exports are covered by the README's timings).
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8131/";
const expectRed = process.argv.includes("--expect-red");
const runsName = expectRed ? "runs-red" : "runs";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const generator = "proof/growth/2026-10-29-ux-import-progress/fixture/make-large-synthetic-pdf.mjs";
const fixturePath = join(mkdtempSync(join(tmpdir(), "xray-export-stop-")), "synthetic-large-a.pdf");
execFileSync(process.execPath, [join(repoRoot, generator), fixturePath, "45", "a"]);
const fixtureBytes = readFileSync(fixturePath);
const evidence = {
  schema: "xray.ux.export-stop/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { name: "synthetic-large-a.pdf", bytes: fixtureBytes.length, sha256: sha(fixtureBytes), generator: `${generator} <out> 45 a` },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "real file chooser, Playwright locator clicks; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-export-stop-profile-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const shot = async (file, label) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles(fixturePath);
  await page.getByText("Your drawing is in. What next?").waitFor({ timeout: 120_000 });
  await page.waitForTimeout(1500);

  // Timing of the evidence manifest export, for the README.
  await page.getByRole("button", { name: "Checks", exact: true }).first().click();
  await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
  await page.waitForTimeout(1000);
  let t = Date.now();
  await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export current manifest" }).click()]);
  run.manifestMs = Date.now() - t;

  // 1. Export the archive and stop it.
  await page.getByRole("button", { name: "Project", exact: true }).first().click();
  const dialog = page.locator("dialog.workspace-dialog[open]");
  await dialog.getByRole("button", { name: "Project library", exact: true }).click();
  const panel = dialog.locator('section[aria-label="Portable project archive"]');
  await panel.waitFor();
  await panel.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const status = panel.locator("p.import-status");
  // Every text the archive status line shows is logged as it changes: collecting and packing hold the page, so a read
  // made after a click can come too late to see them.
  await panel.evaluate((el) => {
    window.__statusLog = [];
    new MutationObserver(() => { const p = el.querySelector("p.import-status, p[role=status]"); const t = p?.innerText.replace(/\s+/g, " ").trim(); if (t && window.__statusLog.at(-1) !== t) window.__statusLog.push(t); })
      .observe(el, { subtree: true, childList: true, characterData: true });
  });
  const before = downloads.length;
  await panel.getByRole("button", { name: "Export Portable Archive (.xray)" }).click();
  const stopButton = status.getByRole("button", { name: "Stop archive export" });
  await stopButton.waitFor({ timeout: 10_000 });
  const box = await stopButton.boundingBox();
  await shot("01-exporting.png", "Exporting the archive: the step and Stop export");
  // A real pointer click at the button. The page may be held by the packing work; the browser queues the click as it
  // would a person's, and the export reads it at its next boundary.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await panel.getByText("Archive export stopped. No file was downloaded.").waitFor({ timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const statusLog = await page.evaluate(() => window.__statusLog);
  const notice = (await panel.innerText()).replace(/\s+/g, " ");
  await shot("02-stopped.png", "After Stop export: nothing downloaded");
  run.statusLog = statusLog;
  assert.ok(statusLog.some((t) => /^Exporting the archive: (collecting saved records and original drawings|packing and checking the files)\. Nothing is downloaded until it is packed\. Stop export$/.test(t)), `the step and Stop export were shown: ${JSON.stringify(statusLog)}`);
  assert.match(notice, /Archive export stopped\. No file was downloaded\./);
  assert.equal(downloads.length, before, "no download after a stop");
  check("stop-downloads-nothing", { statusLog, downloadsAfterStop: downloads.length - before });

  // 2. Export again and leave it alone.
  t = Date.now();
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120_000 }), panel.getByRole("button", { name: "Export Portable Archive (.xray)" }).click()]);
  const archiveMs = Date.now() - t;
  const saved = join(tmpdir(), `xray-export-stop-${spec.name}.xray`);
  await download.saveAs(saved);
  await page.waitForTimeout(1000);
  const done = (await panel.innerText()).replace(/\s+/g, " ");
  await shot("03-downloaded.png", "Left alone: the archive downloads");
  const size = statSync(saved).size;
  assert.match(download.suggestedFilename(), /\.xray$/);
  assert.ok(size > fixtureBytes.length, `the archive (${size} bytes) carries the ${fixtureBytes.length} byte drawing`);
  assert.match(done, /Archive prepared for /);
  check("finishes-when-left-alone", { file: download.suggestedFilename(), bytes: size, archiveMs, manifestMs: run.manifestMs });
  await context.close();
}

for (const spec of RUNS) {
  try { await runOne(spec); }
  catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.finishedAt = new Date().toISOString();
evidence.result = expectRed ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "export-stop-red.json" : "export-stop.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks })), browserErrors: evidence.browserErrors }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
