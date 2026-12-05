import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8127/";
const outputRoot = join(scriptDir, "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
};

const syntheticStructuralForm = {
  sections: [
    { sectionId: "250UB31", description: "Universal beam 250UB31.4", massKgPerM: { value: "31.4", sourceReference: "Synthetic steel table rev A" } },
  ],
  members: [
    { memberId: "B1", sectionId: "250UB31", length: { value: "6", sourceReference: "Synthetic framing plan rev A" } },
  ],
  // S-13: Bar bending & detailing schedule
  barLibrary: [
    { diameterMm: "12", massKgPerM: { value: "0.888", sourceReference: "Synthetic bar mass table rev A" } },
    { diameterMm: "16", massKgPerM: { value: "1.578", sourceReference: "Synthetic bar mass table rev A" } },
  ],
  bars: [
    { mark: "N12-01", diameterMm: "12", count: "20", cutLength: { value: "2.4", sourceReference: "Synthetic slab detail rev A" } },
    { mark: "N16-01", diameterMm: "16", count: "10", cutLength: { value: "3.2", sourceReference: "Synthetic beam detail rev A" } },
  ],
  // S-03: Load combinations
  loadCases: [
    { caseId: "G", description: "Permanent dead load", unit: "kN", magnitude: "10", massKg: "", gravityMPerS2: "", sourceReference: "Synthetic dead load sheet" },
    { caseId: "Q", description: "Imposed live load", unit: "kN", magnitude: "5", massKg: "", gravityMPerS2: "", sourceReference: "Synthetic live load sheet" },
  ],
  combinations: [
    { combinationId: "ULS-1", description: "1.2G + 1.5Q" },
  ],
  combinationFactors: [
    { combinationId: "ULS-1", caseId: "G", factor: { value: "1.2", sourceReference: "Synthetic load factor table" } },
    { combinationId: "ULS-1", caseId: "Q", factor: { value: "1.5", sourceReference: "Synthetic load factor table" } },
  ],
  // S-01: Analytical model connectivity (3-node portal frame)
  modelNodes: [
    { nodeId: "N1", x: "0", y: "0", z: "0" },
    { nodeId: "N2", x: "0", y: "0", z: "3" },
    { nodeId: "N3", x: "4", y: "0", z: "3" },
  ],
  modelMembers: [
    { memberId: "C1", startNodeId: "N1", endNodeId: "N2" },
    { memberId: "R1", startNodeId: "N2", endNodeId: "N3" },
  ],
  calculated: false,
};

const evidence = {
  schema: "xray.wave183.structural-s01-s03-s13/v1",
  rows: ["S-01", "S-03", "S-13"],
  baseUrl,
  host: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  commit: git(["rev-parse", "HEAD"]),
  branch: git(["branch", "--show-current"]),
  runs: [],
  browserErrors: [],
  result: "RUNNING",
};

async function capture(page, run, spec, file, caption) {
  const relPath = join(spec.name, file).replace(/\\/g, "/");
  const fullPath = join(outputRoot, relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  await page.waitForTimeout(200);
  const bytes = await page.screenshot({ path: fullPath, fullPage: false });
  assert.equal(bytes.readUInt32BE(16), spec.width);
  assert.equal(bytes.readUInt32BE(20), spec.height);
  run.screenshots.push({ file: `runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
}

async function seedSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Synthetic Structural S01-S03-S13");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
    .some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id) throw Error("Synthetic project was not saved.");
    const formKey = "xray.industry-drafts.v1:" + job.id;
    const library = {
      format: "xray.industry-drafts/1",
      projectId: job.id,
      revision: 1,
      drafts: { structural: { revision: 1, form } },
    };
    localStorage.setItem(formKey, JSON.stringify(library));
    localStorage.setItem("xray:industry-worksheet:v1", JSON.stringify({ industry: "structural", open: true }));
    return formKey;
  }, syntheticStructuralForm);
}

async function openStructural(page) {
  const workflow = page.getByLabel("Main workflow");
  const estimateButton = workflow.getByRole("button", { name: "Estimate", exact: true });
  if (await page.locator('form[data-structural-worksheet="true"], form:has(button:text-is("Calculate structural draft"))').count() === 0) await estimateButton.click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor({ timeout: 30000 });
  if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) {
    await workbench.locator(":scope > summary").click();
  }
  const chooser = workbench.getByLabel("Industry worksheet", { exact: true });
  if (await chooser.inputValue() !== "structural") await chooser.selectOption("structural");
  const form = workbench.locator("form").filter({ has: page.getByRole("button", { name: "Calculate structural draft" }) }).first();
  await form.waitFor({ timeout: 30000 });
  return form;
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/pricing-research|Failed to load resource/.test(msg.text())) {
      evidence.browserErrors.push(`${spec.name} console: ${msg.text()}`);
    }
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await seedSyntheticProject(page);
  const form = await openStructural(page);
  await form.getByRole("button", { name: "Calculate structural draft" }).click();
  const result = page.locator('section.structural-result[aria-label="Structural draft result"]');
  await result.waitFor({ timeout: 30000 });

  const checks = [
    {
      id: "S-01-model-connectivity",
      selector: '[data-structural-section="model-connectivity"]',
      file: "01-s01-model-connectivity.png",
      caption: "S-01 analytical model connectivity: 3 nodes, 2 members (C1=3m, R1=4m), 1 connected part",
      assertFn: (txt) => {
        assert.match(txt, /C1/);
        assert.match(txt, /R1/);
        assert.match(txt, /3/);
        assert.match(txt, /4/);
      },
    },
    {
      id: "S-03-load-combinations",
      selector: '[data-structural-section="load-combinations"]',
      file: "02-s03-load-combinations.png",
      caption: "S-03 load combination ULS-1 (1.2G + 1.5Q = 19.5 kN)",
      assertFn: (txt) => {
        assert.match(txt, /ULS-1/);
        assert.match(txt, /19\.5/);
        assert.match(txt, /kN/);
      },
    },
    {
      id: "S-13-bar-schedule",
      selector: '[data-structural-section="bar-schedule"]',
      file: "03-s13-bar-schedule.png",
      caption: "S-13 bar schedule: 12mm (48 m) and 16mm (32 m) totalled with mass from supplied table",
      assertFn: (txt) => {
        assert.match(txt, /12/);
        assert.match(txt, /16/);
        assert.match(txt, /48/);
        assert.match(txt, /32/);
      },
    },
  ];

  for (const c of checks) {
    const loc = result.locator(c.selector);
    await loc.waitFor({ timeout: 15000 });
    const txt = await loc.innerText();
    c.assertFn(txt);
    await loc.evaluate((el) => el.scrollIntoView({ block: "start", inline: "nearest" }));
    await capture(page, run, spec, c.file, c.caption);
    run.checks.push({ id: c.id, pass: true });
  }

  // Reload persistence check
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const formAfter = await openStructural(page);
  await formAfter.getByRole("button", { name: "Calculate structural draft" }).click();
  const resultAfter = page.locator('section.structural-result[aria-label="Structural draft result"]');
  await resultAfter.waitFor({ timeout: 30000 });
  for (const c of checks) {
    const loc = resultAfter.locator(c.selector);
    await loc.waitFor({ timeout: 15000 });
    c.assertFn(await loc.innerText());
  }
  run.checks.push({ id: "reload-persists-s01-s03-s13", pass: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `${spec.name} horizontal overflow: ${overflow}px`);
  run.checks.push({ id: "no-horizontal-overflow", pass: true, overflowPx: overflow });

  await context.close();
}

mkdirSync(outputRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewports) await runViewport(spec, browser);
  assert.deepEqual(evidence.browserErrors, [], `Browser errors: ${evidence.browserErrors.join(" | ")}`);
  evidence.result = "PASS";
} catch (err) {
  evidence.result = "FAIL";
  evidence.failure = String(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await browser.close();
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(scriptDir, "wave183-structural-results.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
