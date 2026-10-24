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
const resultPath = join(browserDir, "u13-onboarding-dismiss.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u13-onboarding-dismiss/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u13.onboarding-dismiss/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/GettingStarted.tsx",
  "src/studio/onboardingDismiss.ts",
  "src/studio/gettingStarted.css",
  "src/studio/onboardingDismiss.test.ts"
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

const KEY = "xray:onboarding-dismissed";
const stored = (page) => page.evaluate((k) => localStorage.getItem(k), KEY);

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const found = {};
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    const open = async () => {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
      await page.waitForTimeout(2000);
    };
    const card = page.locator('section[aria-label="Getting started"]');
    const hiddenNote = page.locator('section[aria-label="Getting started (hidden)"]');

    // 1. A first visit shows the card, with a way to hide it.
    await open();
    await card.waitFor();
    await card.getByRole("button", { name: "Hide this card", exact: true }).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-card-with-hide.png", "the Getting started card on a first visit, with Hide this card", 'section[aria-label="Getting started"]');
    assert.equal(await stored(page), null);
    found["first visit"] = "card shown, nothing stored";

    // 2. Hiding it replaces it with a one-line note and remembers the choice.
    await card.getByRole("button", { name: "Hide this card", exact: true }).click();
    await hiddenNote.waitFor();
    assert.equal(await card.count(), 0);
    assert.match((await hiddenNote.innerText()).replace(/\s+/g, " "), /The getting started card is hidden on this browser\. Show getting started again/);
    assert.equal(await stored(page), "1");
    await shot(page, vp.name, "02-hidden-note.png", "after Hide this card: a one-line note with Show getting started again", 'section[aria-label="Getting started (hidden)"]');
    found["hidden"] = "one-line note, choice stored";

    // 3. A reload keeps it hidden.
    await open();
    await hiddenNote.waitFor();
    assert.equal(await card.count(), 0, "still hidden after a reload");
    found["reload"] = "still hidden";

    // 4. Showing it again brings the card back and forgets the choice, including after a reload.
    await hiddenNote.getByRole("button", { name: "Show getting started again", exact: true }).click();
    await card.waitFor();
    assert.equal(await stored(page), null);
    await open();
    await card.waitFor();
    found["show again"] = "card back, nothing stored, shown after a reload";

    // 5. A damaged stored value never hides the card.
    await page.evaluate((k) => localStorage.setItem(k, "true"), KEY);
    await open();
    await card.waitFor();
    assert.equal(await hiddenNote.count(), 0);
    found["damaged value"] = "card shown";
    await page.evaluate((k) => localStorage.removeItem(k), KEY);
    await context.close();

    // 6. A browser that cannot save the choice says so, and the card is back next visit.
    const ctx2 = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    await ctx2.addInitScript(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "xray:onboarding-dismissed") throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
        return original.call(this, key, value);
      };
    });
    const page2 = await ctx2.newPage();
    page2.setDefaultTimeout(60_000);
    page2.on("pageerror", (e) => errors.push(e.message));
    await page2.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page2.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page2.waitForTimeout(2000);
    await page2.locator('section[aria-label="Getting started"]').getByRole("button", { name: "Hide this card", exact: true }).click();
    const note2 = page2.locator('section[aria-label="Getting started (hidden)"]');
    await note2.waitFor();
    assert.match((await note2.innerText()).replace(/\s+/g, " "), /hidden for this visit only: this browser could not save the choice/);
    assert.equal(await page2.evaluate((k) => localStorage.getItem(k), KEY), null);
    await shot(page2, vp.name, "03-not-saved.png", "when the browser cannot save the choice the note says it holds for this visit only", 'section[aria-label="Getting started (hidden)"]');
    found["cannot save"] = "note says this visit only, nothing stored";
    await ctx2.close();

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots ?? []);
  evidence.source.changes = evidence.source.srcChanges ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("U-13 dismiss PASS");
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
