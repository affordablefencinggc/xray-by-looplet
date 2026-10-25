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
const resultPath = join(browserDir, "u13-onboarding-sample-isolation.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u13-onboarding-sample-isolation/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u13.onboarding-sample-isolation/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/GettingStarted.tsx",
  "src/studio/gettingStartedSteps.ts",
  "src/studio/gettingStarted.css",
  "src/studio/gettingStarted.test.ts",
  "src/studio/Studio.tsx"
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

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic onboarding source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const SAMPLE_TITLES = ["Crown Wharf", "Caroline", "Ruffles"];
const TABS = ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks"];
const current = (page) => page.locator('nav[aria-label="Workspace tools"] button[aria-current="page"]').first().innerText();

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};

    // 1. A new project opens on the getting-started card, which says it is empty and lists the order of work.
    const card = page.locator('[aria-label="Getting started"]');
    await card.waitFor({ timeout: 10_000 });
    const text = await card.innerText();
    assert.match(text, /This project starts empty\. Nothing you see is an example/);
    const steps = await card.locator("li").allInnerTexts();
    assert.equal(steps.length, 6);
    for (const [i, title] of ["Open a drawing", "See it in 3D", "Set the scale", "Measure", "Price it", "Check and export"].entries()) assert.ok(steps[i].includes(title), "step " + (i + 1) + " is " + title);
    await shot(page, vp.name, "01-new-project-getting-started.png", "a new project: Open a drawing, then the six steps and the statement that the project starts empty");
    await page.evaluate(() => document.querySelector('[aria-label="Getting started"]')?.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "02-getting-started-steps.png", "the six steps with a Go there button for each later step");
    found["new project"] = "card with 6 steps and the empty-project statement";

    // 2. Nothing on any screen of an empty project is a bundled sample: no catalogue building is named and the project is "No source plan".
    for (const tab of TABS) {
      await page.getByRole("button", { name: tab, exact: true }).first().click();
      await page.waitForTimeout(900);
      const body = await page.evaluate(() => document.body.innerText);
      for (const title of SAMPLE_TITLES) assert.ok(!body.includes(title), tab + " must not mention the sample building " + title);
      assert.ok(!/sample building|example building is shown as your job/i.test(body.replace("No example building is shown as your job.", "")), tab + " shows no sample building");
    }
    found["no sample on any screen"] = "six main screens name no catalogue building";
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(800);
    assert.equal(await page.getByRole("button", { name: "Download summary CSV" }).isDisabled(), true, "no export of an empty takeoff");
    assert.equal(await page.getByRole("button", { name: "Download evidence CSV" }).isDisabled(), true);
    await page.getByRole("button", { name: "Checks", exact: true }).first().click();
    await page.waitForTimeout(800);
    assert.ok((await page.evaluate(() => document.body.innerText)).includes("No drawing yet, so the drawing checks do not apply"), "Checks says the drawing checks do not apply with no drawing");
    found["empty takeoff and checks"] = "exports disabled; Checks says there is no drawing yet, so the drawing checks do not apply";

    // 3. The card's buttons go where they say.
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await card.getByRole("button", { name: "Go there" }).nth(0).click();
    await page.waitForTimeout(800);
    assert.equal(await current(page), "3D viewer", "See it in 3D goes to Visualise > 3D viewer");
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await card.getByRole("button", { name: "Go there" }).nth(1).click();
    await page.waitForTimeout(800);
    assert.equal(await current(page), "Measure", "Set the scale goes to Takeoff > Measure");
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await card.getByRole("button", { name: "Go there" }).nth(3).click();
    await page.waitForTimeout(800);
    assert.equal(await current(page), "Costs & pricing", "Price it goes to Estimate > Costs & pricing");
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await card.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await page.waitForTimeout(800);
    assert.equal(await current(page), "Costs & pricing", "the Estimate link goes to Costs & pricing");
    await shot(page, vp.name, "03-go-there-lands-on-estimate.png", "the Estimate link on the card lands on Costs & pricing");
    found["go there"] = "See it in 3D -> 3D viewer, Set the scale -> Measure, Price it -> Costs & pricing, Estimate link -> Costs & pricing";

    // 4. With a drawing open the card is gone: it is for an empty project only.
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await openSyntheticDrawing(page, "u13-onboarding.svg", SVG);
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('[aria-label="Getting started"]').count(), 0, "the card is hidden once a drawing is open");
    await shot(page, vp.name, "04-drawing-open-card-gone.png", "with a drawing open the card is gone");
    found["drawing open"] = "card gone";

    // 5. A new project brings the card back and carries nothing over from the drawing.
    await page.getByRole("button", { name: /^Project/ }).first().click();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Save and start new project" }).click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(1000);
    await page.locator('[aria-label="Getting started"]').waitFor({ timeout: 10_000 });
    assert.equal(await page.getByText("u13-onboarding.svg").count(), 0, "the previous drawing is not shown in the new project");
    await shot(page, vp.name, "05-new-project-card-back.png", "after Project > New the card is back and the previous drawing is not shown");
    found["new project after a drawing"] = "card back; previous drawing not shown";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((m) => vp.name + ": " + clean(m)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("U-13 PASS");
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
