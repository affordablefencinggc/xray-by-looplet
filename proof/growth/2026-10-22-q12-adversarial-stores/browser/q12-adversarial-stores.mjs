import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "q12-adversarial-stores.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-q12-adversarial-stores/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.q12.adversarial-stores/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/persistence/adversarialStores.test.ts",
  "src/studio/construction/inventoryPersistence.ts"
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

const HOSTILE = {
  architect: "{not json: SYNTHETIC-HOSTILE-ARCHITECT",
  materials: JSON.stringify({ schema: "something-else", sentinel: "SYNTHETIC-HOSTILE-MATERIALS" }),
  priceBooks: "[[[[ SYNTHETIC-HOSTILE-PRICEBOOKS",
  inventory: "\u0000\u0001 SYNTHETIC-HOSTILE-INVENTORY",
  bom: JSON.stringify({ schema: "xray.bom-state/v99", note: "SYNTHETIC-HOSTILE-BOM" }),
  referenceRates: "not json at all SYNTHETIC-HOSTILE-RATES",
  workspaceSettings: "{\"projectId\":\"someone-else\",\"skin\":\"navy\"} SYNTHETIC-HOSTILE-SETTINGS",
  appearance: "[1,2,3] SYNTHETIC-HOSTILE-APPEARANCE",
  framing: JSON.stringify({ schema: "xray.framing-defaults/v99", note: "SYNTHETIC-HOSTILE-FRAMING" }),
  recipes: "{\"schema\":\"xray.fencing-recipe-state/v1\",\"jobId\":\"x\"} SYNTHETIC-HOSTILE-RECIPES",
};
const TABS = ["Drawings", "Takeoff", "Design", "Estimate", "Checks"];

try {
  evidence.stores = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    const boot = async () => {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
      await page.waitForTimeout(2500);
    };
    await boot();
    const id = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("xray:component-inventory:v1:")); return k ? decodeURIComponent(k.slice("xray:component-inventory:v1:".length)) : null; });
    assert.ok(id, "the app created a project to seed against");
    const e = encodeURIComponent(id);
    const keys = { architect: "xray:architect:v1:" + e, materials: "xray:project-materials:v1:" + e, priceBooks: "xray:price-books:v1:" + e, inventory: "xray:component-inventory:v1:" + e, bom: "xray:bom-state:v1:" + e, referenceRates: "xray:reference-price-sheet:v2:" + e,
      workspaceSettings: "xray:project-workspace-settings:v1:" + e, appearance: "xray:building-appearance:v2:" + e, framing: "xray:framing-defaults:v3:" + e, recipes: "xray:fencing-recipe-state:v1:" + e };
    await page.evaluate(([k, h]) => { for (const name of Object.keys(k)) localStorage.setItem(k[name], h[name]); }, [keys, HOSTILE]);
    await shot(page, vp.name, "01-hostile-bytes-seeded.png", "app before reload, hostile bytes now in four real stores");
    await boot();
    for (const tab of TABS) {
      await page.getByRole("button", { name: tab, exact: true }).first().click();
      await page.waitForTimeout(1200);
      const text = await page.evaluate(() => document.body.innerText.length);
      assert.ok(text > 120, tab + " still shows content with hostile stored data");
      assert.equal(await page.locator('[data-hydration-status="ready"]').count() > 0, true, tab + " stays hydrated");
    }
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await page.waitForTimeout(1000);
    await shot(page, vp.name, "02-estimate-after-hostile-bytes.png", "Estimate screen still renders after loading hostile stored data");
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1000);
    await shot(page, vp.name, "03-design-after-hostile-bytes.png", "Design screen still renders after loading hostile stored data");
    const after = await page.evaluate((k) => Object.fromEntries(Object.entries(k).map(([n, key]) => [n, localStorage.getItem(key)])), keys);
    const recoveryCopies = (key) => page.evaluate((k) => Object.keys(localStorage).filter((x) => x.startsWith(k + ":recovery:")).map((x) => localStorage.getItem(x)), key);
    const outcome = {};
    for (const name of Object.keys(HOSTILE)) {
      const kept = after[name] === HOSTILE[name], copied = !kept && (await recoveryCopies(keys[name])).includes(HOSTILE[name]);
      outcome[name] = kept ? "unchanged" : copied ? "replaced after a recovery copy of the old bytes was kept" : "OVERWRITTEN";
      assert.ok(kept || copied, name + ": hostile bytes were lost");
    }
    evidence.stores.push({ viewport: vp.name, projectIdLength: id.length, outcome });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((m) => vp.name + ": " + clean(m)));
    console.log("[" + vp.name + "] " + JSON.stringify(outcome));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Q-12 PASS");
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
