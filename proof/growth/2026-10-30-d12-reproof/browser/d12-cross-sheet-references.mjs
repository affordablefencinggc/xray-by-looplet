import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { seed } from "./d12-seed.mjs";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "d12-cross-sheet-references.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-d12-cross-sheet-references/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.d12.cross-sheet-references/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/sheetReferenceRules.ts",
  "src/studio/architect/SheetReferences.tsx",
  "src/studio/architect/ArchitectSheets.tsx",
  "src/studio/architect/sheetReferenceRules.test.ts"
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

const refs = (page) => page.locator('section[aria-label="Cross-sheet references"]');
const banner = (page) => page.locator(".arch-superseded-banner");
const REF_KEY = /^xray:sheet-references:v1:/;
const openSheets = async (page) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click();
  await refs(page).waitFor({ timeout: 20_000 });
};
const addRef = async (page, label, targetIndex, revisionLabelStart) => {
  await refs(page).getByLabel("Reference label").fill(label);
  await refs(page).getByLabel("Reference target sheet").selectOption({ index: targetIndex });
  const options = await refs(page).getByLabel("Reference target revision").locator("option").allInnerTexts();
  const pick = options.findIndex((t) => t.startsWith(revisionLabelStart));
  assert.ok(pick >= 0, "revision option " + revisionLabelStart + " exists in: " + options.join(" | "));
  await refs(page).getByLabel("Reference target revision").selectOption({ index: pick });
  await refs(page).getByRole("button", { name: "Add reference" }).click();
  await page.waitForTimeout(500);
};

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
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const seeded = await page.evaluate("(" + seed.toString() + ")(" + JSON.stringify(jobId) + ")");
    assert.ok(seeded.issues.length >= 2, "two issued revisions exist");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openSheets(page);

    // 1. Nothing yet.
    assert.match(await refs(page).innerText(), /No references from this sheet yet\./);
    await shot(page, vp.name, "01-no-references.png", "the references section of Drawing sheets before any reference exists", '[aria-label="Cross-sheet references"]');

    // 2. A reference pinned to the earlier, now superseded, issued revision says so; opening it shows the superseded banner.
    await addRef(page, "Detail 3", 0, "Rev A");
    let text = (await refs(page).innerText()).replace(/\s+/g, " ");
    assert.match(text, /Detail 3 to .* \(issued revision\)/);
    assert.match(text, /Superseded target: Points to .* at Rev A, which has been superseded by Rev B\. Check whether this reference should point to the newer revision\./);
    await shot(page, vp.name, "02-superseded-target-flagged.png", "a reference to Rev A is flagged: that revision has been superseded by Rev B", '[aria-label="Cross-sheet references"]');
    await refs(page).getByRole("button", { name: "Open Detail 3" }).click();
    await page.waitForTimeout(1000);
    await banner(page).first().waitFor({ timeout: 10_000 });
    assert.match((await banner(page).first().innerText()).replace(/\s+/g, " "), /SUPERSEDED REVISION.*Rev A/);
    found["superseded"] = "flagged in the list; Open shows the SUPERSEDED REVISION banner for Rev A";
    await shot(page, vp.name, "03-opened-superseded-revision.png", "opening the reference shows the issued sheet at Rev A with its superseded banner", ".arch-superseded-banner");

    // 3. A reference pinned to the current issued revision is fine, and opens that revision.
    await openSheets(page);
    await addRef(page, "Section ref", 0, "Rev B");
    text = (await refs(page).innerText()).replace(/\s+/g, " ");
    assert.match(text, /Section ref to .* \(issued revision\) Points to .* at Rev B, the current issued revision\./);
    await refs(page).getByRole("button", { name: "Open Section ref" }).click();
    await page.waitForTimeout(1000);
    assert.match((await banner(page).first().innerText()).replace(/\s+/g, " "), /HISTORICAL ISSUE.*Rev B/);
    found["current issued revision"] = "reads as the current issued revision; Open shows the HISTORICAL ISSUE banner for Rev B";

    // 4. A reference to the live sheet switches the active sheet.
    await openSheets(page);
    const before = await page.getByLabel("Active drawing sheet").inputValue();
    await addRef(page, "Live ref", 1, "Live sheet");
    await refs(page).getByRole("button", { name: "Open Live ref" }).click();
    await page.waitForTimeout(1200);
    const after = await page.getByLabel("Active drawing sheet").inputValue();
    assert.notEqual(after, before, "opening a live-sheet reference makes that sheet the active one");
    found["live sheet"] = "Open switches the active drawing sheet";

    // 5. The references belong to the sheet they are on, are stored, and survive a reload.
    const stored = await page.evaluate((re) => Object.entries(localStorage).filter(([k]) => new RegExp(re).test(k)).map(([, v]) => JSON.parse(v).references.map((r) => r.label)), REF_KEY.source);
    assert.deepEqual(stored[0].sort(), ["Detail 3", "Live ref", "Section ref"]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openSheets(page);
    await page.getByLabel("Active drawing sheet").selectOption(before);
    await page.waitForTimeout(800);
    assert.match(await refs(page).innerText(), /Detail 3/);
    found["persisted"] = "three references stored and shown again after a reload";

    // 6. Remove one.
    await refs(page).getByRole("button", { name: "Remove Detail 3" }).click();
    await page.waitForTimeout(500);
    assert.ok(!/Detail 3/.test(await refs(page).locator("ul").innerText()), "the removed reference is gone");

    // 7. Unreadable stored references are reported and not overwritten.
    const hostileKey = await page.evaluate((re) => { const k = Object.keys(localStorage).find((x) => new RegExp(re).test(x)); localStorage.setItem(k, "not json SYNTHETIC-HOSTILE"); return k; }, REF_KEY.source);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openSheets(page);
    assert.match(await refs(page).innerText(), /Saved sheet references could not be read\. They are preserved; adding or removing references is blocked\./);
    assert.equal(await refs(page).getByRole("button", { name: "Add reference" }).count(), 0, "adding is blocked");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), hostileKey), "not json SYNTHETIC-HOSTILE", "the unreadable bytes are untouched");
    await shot(page, vp.name, "04-unreadable-references-blocked.png", "unreadable stored references are reported and preserved; adding is blocked", '[aria-label="Cross-sheet references"]');
    found["unreadable"] = "reported, adding blocked, bytes untouched";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 600));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("D-12 PASS");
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
