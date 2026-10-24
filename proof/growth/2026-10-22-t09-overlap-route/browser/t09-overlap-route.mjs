import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "t09-overlap-route.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-t09-overlap-route/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.t09.overlap-route/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/revisionTakeoffEvidence.ts",
  "src/studio/revisionQuantityComparison.test.ts"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const fixture = JSON.parse(readFileSync(join(packageDir, "fixture", "synthetic-ui-fixture.json"), "utf8"));
const NEAR = /earlier issue has overlapping measurements/i;

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.evaluate(async ({ job, sources }) => {
      localStorage.clear();
      localStorage.setItem("xray:fencing-job:v2", JSON.stringify(job));
      const request = indexedDB.open("xray-plan-content-v1", 2);
      const database = await new Promise((resolve, reject) => { request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains("projectDocuments")) request.result.createObjectStore("projectDocuments", { keyPath: ["projectId", "documentId"] }); }; request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      await new Promise((resolve, reject) => { const t = database.transaction("projectDocuments", "readwrite"); const s = t.objectStore("projectDocuments"); for (const x of sources) { const bytes = Uint8Array.from(atob(x.bytesBase64), (c) => c.charCodeAt(0)); s.put({ projectId: x.projectId, documentId: x.documentId, name: x.name, kind: x.kind, mimeType: x.mimeType, sizeBytes: x.sizeBytes, sha256: x.sha256, bytes: bytes.buffer }); } t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); });
      database.close();
    }, { job: fixture.job, sources: fixture.sources });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2000);
    const found = {};
    const openRegister = async () => { await page.locator(".project-menu-trigger").click(); await page.getByRole("heading", { name: "Source drawing register" }).waitFor(); await page.waitForTimeout(600); };
    const issueRow = (label) => page.locator(".sdr-issue").nth(label === "P1" ? 0 : 1);
    const coverageRow = (label) => page.locator(".sdr-completeness-row").filter({ hasText: label });
    const reviewOverlaps = async () => {
      const review = page.locator("section.takeoff-overlap-review");
      await review.waitFor({ timeout: 30_000 });
      let n = 0;
      while (await review.getByRole("button", { name: "Both are distinct · include both" }).count()) {
        await review.getByRole("button", { name: "Both are distinct · include both" }).first().click();
        await page.waitForTimeout(500);
        if (++n > 12) throw Error("too many overlap pairs");
      }
      return n;
    };

    // 1. The seeded markers sit one source unit apart, inside the 5-unit duplicate distance. P1 (earlier issue) is refused, and the
    // refusal says where it is stuck and how to get out.
    await openRegister();
    const p1Coverage = coverageRow("P1");
    await p1Coverage.waitFor();
    const refusal = (await p1Coverage.innerText()).replace(/\s+/g, " ");
    assert.match(refusal, NEAR, "the earlier issue's refusal names the overlap problem: " + refusal.slice(0, 300));
    assert.match(refusal, /Set it as the current issue/i);
    const copyWidth = await p1Coverage.locator(".sdr-completeness-copy").evaluate((e) => e.getBoundingClientRect().width);
    assert.ok(copyWidth >= 200, "the refusal text has room to read (not one character per line): " + Math.round(copyWidth) + "px");
    await shot(page, vp.name, "01-earlier-issue-refusal.png", "the earlier issue's takeoff coverage is refused for overlapping markers and says to set it as the current issue, review, then restore", ".sdr-completeness-row");
    found["refusal"] = "P1: " + refusal.match(/This earlier issue[^.]*\./)[0];
    // While P1 is not current, Takeoff cannot show its overlap review (the dead end the message now explains).
    await issueRow("P1").getByRole("button", { name: "Review this issue in Measure" }).click();
    await page.waitForFunction((id) => JSON.parse(localStorage.getItem("xray:fencing-job:v2") ?? "null")?.activeDocumentId === id, fixture.expected.baseDocumentId, { timeout: 30_000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(2000);
    assert.equal(await page.locator("section.takeoff-overlap-review").count(), 0, "no overlap review is offered on a not-current issue");
    found["dead end"] = "Takeoff on P1 (not current) offers no overlap review";

    // 2. The route the message names: set P1 current, review its overlaps in Takeoff, then set P2 current again and review P2.
    await openRegister();
    await issueRow("P1").getByRole("button", { name: "Set as current issue" }).click(); await page.waitForTimeout(600);
    await issueRow("P1").getByRole("button", { name: "Review this issue in Measure" }).click();
    await page.waitForFunction((id) => JSON.parse(localStorage.getItem("xray:fencing-job:v2") ?? "null")?.activeDocumentId === id, fixture.expected.baseDocumentId, { timeout: 30_000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(2000);
    const p1Pairs = await reviewOverlaps();
    assert.ok(p1Pairs >= 1, "P1 overlaps were reviewable once P1 was current");
    await shot(page, vp.name, "02-p1-overlaps-reviewed.png", "with P1 current, its overlap review appears in Takeoff and each pair was reviewed as distinct", "section.takeoff-overlap-review");
    found["P1 review"] = p1Pairs + " pairs reviewed with P1 current";
    await openRegister();
    await issueRow("P2").getByRole("button", { name: "Set as current issue" }).click(); await page.waitForTimeout(600);
    await issueRow("P2").getByRole("button", { name: "Review this issue in Measure" }).click();
    await page.waitForFunction((id) => JSON.parse(localStorage.getItem("xray:fencing-job:v2") ?? "null")?.activeDocumentId === id, fixture.expected.revisedDocumentId, { timeout: 30_000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(2000);
    const p2Pairs = await reviewOverlaps();
    found["P2 review"] = p2Pairs + " pairs reviewed with P2 current";

    // 3. With the right issue current again and both overlap sets reviewed, coverage can be confirmed and the comparison runs.
    await openRegister();
    const current = JSON.parse(await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2")));
    assert.equal(current.sourceDrawingRegister.drawings[0].currentDocumentId, fixture.expected.revisedDocumentId, "P2 is the current issue again");
    for (const label of ["P1", "P2"]) {
      const row = coverageRow(label);
      const checks = row.locator('input[type="checkbox"]');
      for (let i = 0; i < await checks.count(); i++) await checks.nth(i).check();
      await row.getByRole("button", { name: "Confirm reviewed item coverage" }).click();
      await row.getByRole("button", { name: "Takeoff coverage confirmed" }).waitFor();
    }
    await page.getByRole("button", { name: "Compare quantities" }).click();
    const result = page.getByRole("region", { name: "Revision quantity comparison result" });
    await result.waitFor({ timeout: 30_000 });
    const text = (await result.innerText()).replace(/\s+/g, " ");
    assert.ok(text.includes("Boundary fence") && text.includes("+2 m"), "the comparison reconciles after the route: " + text.slice(0, 200));
    assert.ok(text.includes("New fixtures 0 ea 2 ea added +2 ea"), "the marker counts reconcile");
    await shot(page, vp.name, "03-comparison-after-route.png", "after reviewing the overlaps through the named route the quantity comparison runs", ".sdr-compare-result");
    found["comparison"] = "reconciles after the route (fence +2 m, new fixtures +2 ea)";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 700));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots ?? []);
  evidence.source.changes = evidence.source.srcChanges ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("T-09 route PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
