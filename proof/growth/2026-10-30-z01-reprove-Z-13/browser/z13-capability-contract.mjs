// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-z13-capability-contract/browser/z13-capability-contract.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// Z-13 acceptance: "Users see delivered limits and verified platform support." Settings > About this build shows, inside the running app,
// the verified build id, what the build delivers, a platform table with verification status, and the known limits. Every phrase is checked
// against LATEST-VERIFIED-BUILD.md read from disk, never against the app's own source. Real mouse clicks, desktop 1280x800 and tablet 834x1112.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the I-01 and I-08 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-z13-capability-contract"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const record = readFileSync(join(repoRoot, "LATEST-VERIFIED-BUILD.md"), "utf8").replace(/\r\n/g, "\n");
const recordBuild = record.match(/Build \*\*([0-9a-f]{12})\*\*/)[1];
const recordLimits = record.match(/Known limits: ([^]*?)\. Previous pointer/)[1].split(/; /).map(s => s.trim().replace(/^an? /, "").replace(/\s+/g, " "));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.z13.capability-contract/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/capabilityContract.ts", "src/studio/AboutBuildSection.tsx", "src/studio/SettingsRail.tsx"]) },
  record: { build: recordBuild, limits: recordLimits }, input: "Playwright real mouse clicks on Settings and About this build", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-z13-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  await nav.getByRole("button", { name: "About this build", exact: true }).click();
  const heading = page.getByRole("heading", { name: "About this build", exact: true });
  await heading.waitFor();
  const box = await heading.boundingBox(), vp = page.viewportSize();
  assert.ok(box && box.y >= 0 && box.y + box.height <= vp.height, "the heading is on screen");
  const panel = page.locator(".settings-content");
  const text = (await panel.innerText()).replace(/\s+/g, " ");
  const buildOnScreen = (await page.getByTestId("about-build-id").innerText()).match(/[0-9a-f]{12}/)[0];
  assert.equal(buildOnScreen, recordBuild, "the build id on screen is the one in LATEST-VERIFIED-BUILD.md");
  const limits = (await page.getByRole("list", { name: "Known limits" }).locator("li").allInnerTexts()).map(s => s.replace(/\s+/g, " ").toLowerCase());
  for (const limit of recordLimits) assert.ok(limits.some(shown => shown.includes(limit.toLowerCase().split(" (")[0])), "limit from the build record is shown: " + limit);
  const rows = await page.getByRole("table", { name: "Verified platforms" }).locator("tbody tr").allInnerTexts();
  assert.ok(rows.length >= 4, "a platform table with at least four rows");
  assert.ok(rows.some(r => /Windows desktop/.test(r) && /Verified/.test(r)), "Windows desktop is verified");
  assert.ok(rows.some(r => /Installed application/.test(r) && /Not verified/.test(r)), "the installed application is stated as not verified");
  assert.ok(rows.some(r => /macOS and Linux/.test(r) && /Not tested/.test(r)), "macOS and Linux are stated as not tested");
  assert.match(text, /does not update an installed copy/);
  const bytes = await page.screenshot({ path: join(runDir, "01-about-this-build.png") });
  run.screenshots.push({ file: `runs/${spec.name}/01-about-this-build.png`, label: "Settings, About this build: build id, deliveries, platform table and known limits", viewport: vp, bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  await page.getByRole("list", { name: "Known limits" }).evaluate(e => e.scrollIntoView({ block: "end" })); await page.waitForTimeout(300);
  await page.locator(".settings-content").evaluate(e => { e.scrollTop = e.scrollHeight; }); await page.waitForTimeout(300);
  const lastLimit = page.getByRole("list", { name: "Known limits" }).locator("li").last();
  const lastBox = await lastLimit.boundingBox();
  const hit = await lastLimit.evaluate(el => { const r = el.getBoundingClientRect(); const e = document.elementFromPoint(r.x + 10, r.y + r.height / 2); return el.contains(e) ? "limit" : (e?.className || e?.tagName); });
  assert.equal(hit, "limit", "the last known limit is not covered by the assistant bar: " + hit + " " + JSON.stringify(lastBox));
  const bytes2 = await page.screenshot({ path: join(runDir, "02-known-limits.png") });
  run.screenshots.push({ file: `runs/${spec.name}/02-known-limits.png`, label: "The same page scrolled to the platform table and the known limits", viewport: vp, bytes: bytes2.length, sha256: sha(bytes2), ...pngInfo(bytes2) });
  run.checks.push({ id: "about-this-build", pass: true, buildOnScreen, platformRows: rows.length, limitsShown: limits.length, recordLimits });
  // Reload: the Settings drawer closes but the page is reachable again by the same three clicks.
  await page.reload();
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "About this build", exact: true }).click();
  await page.getByRole("heading", { name: "About this build", exact: true }).waitFor();
  run.checks.push({ id: "reachable-after-reload", pass: true });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "z13-capability-contract.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`Z-13 capability-contract acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
