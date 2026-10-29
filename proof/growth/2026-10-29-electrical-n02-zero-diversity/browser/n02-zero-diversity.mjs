import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../../..");
const proof = dirname(here);
const expectRed = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8113/";
const outputIndex = process.argv.findIndex((arg) => arg === "--output");
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(baseUrl)) throw new Error("Use a loopback URL ending in /.");
if (outputIndex < 0 || !process.argv[outputIndex + 1]) throw new Error("Pass --output <directory>.");
const output = resolve(process.argv[outputIndex + 1]);
const mvaPath = "C:/Users/danie/.codex/skills/multi-view-audit/inject.js";
const mvaSource = readFileSync(mvaPath, "utf8");
const implementationPatch = readFileSync(join(proof, "h1", "implementation.patch"));
const digest = (value) => createHash("sha256").update(value).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
const sourceCommit = git("rev-parse", "HEAD");
const statusLines = git("status", "--porcelain=v1", "--untracked-files=all").split(/\r?\n/).filter(Boolean);
const trackedTreeClean = git("status", "--porcelain=v1", "--untracked-files=no") === "";
const evidence = {
  schemaVersion: 1,
  row: "N-02",
  runMode: expectRed ? "expected-red" : "green",
  verdict: null,
  baseUrl,
  host: hostname(),
  startedAt: new Date().toISOString(),
  sourceBranch: git("branch", "--show-current"),
  sourceCommit,
  productCodeCommit: expectRed ? "c81c9a84b3891defa976cb535394a8eb88288e02" : "8adbbf907176fd3043b9d3c5a2b8d96afa32f10a",
  implementationPatchSha256: digest(implementationPatch),
  harnessSha256: digest(readFileSync(fileURLToPath(import.meta.url))),
  trackedTreeClean,
  untrackedArtifactCount: statusLines.filter((line) => line.startsWith("??")).length,
  mvaInjectionSha256: digest(mvaSource),
  syntheticOnly: true,
  inputs: {
    circuitId: "C1",
    boardId: "DB-SYN",
    connectedKw: 2,
    diversityFactor: 0,
    factorSource: "SYNTHETIC DEMAND BASIS N-02, revision A",
    handCheck: "2 kW x 0 (explicit sourced factor) = 0 kW demand; with no factor supplied, demand is Unknown.",
  },
  viewports: [],
  browserErrors: [],
  httpErrors: [],
};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const normalize = (value) => value.replace(/\s+/g, " ").trim();
const browser = await chromium.launch({ headless: true });

async function capture(page, run, name) {
  const path = join(output, run.name, name);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
  run.screenshots.push({
    path: path.replace(output + "\\", "").replaceAll("\\", "/"),
    bytes: bytes.byteLength,
    sha256: digest(bytes),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  });
}

async function openElectrical(page) {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) {
    await workbench.locator(":scope > summary").click();
  }
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}

async function type(locator, value) {
  await locator.scrollIntoViewIfNeeded();
  await locator.click();
  await locator.press("Control+A");
  if (value === "") await locator.press("Backspace");
  else await locator.pressSequentially(value, { delay: 8 });
}

async function waitSaved(page) {
  await page.waitForFunction(() => {
    const draft = document.querySelector('[data-draft-industry="electrical"]');
    return draft?.getAttribute("data-draft-save") === "saved";
  }, undefined, { timeout: 30_000 });
}

async function addMultiView(page, run) {
  await page.evaluate((source) => { (0, eval)(source); }, mvaSource);
  await page.evaluate(() => window.__mva.tablet());
  await page.waitForFunction(() => {
    const frame = document.querySelector("#__multi_view_audit iframe");
    try {
      const doc = frame?.contentDocument;
      return !!doc && doc.readyState === "complete" && !!doc.body
        && (doc.querySelector('[data-hydration-status="ready"]') || doc.body.innerText.includes("Read-Only Mode"));
    } catch { return false; }
  }, undefined, { timeout: 60_000 });
  const frameText = await page.locator("#__multi_view_audit iframe").evaluate((frame) => frame.contentDocument?.body.innerText ?? "");
  run.multiViewAudit = { loaded: true, readOnlyGuardVisible: frameText.includes("Read-Only Mode"), frameText: normalize(frameText).slice(0, 220) };
  await capture(page, run, "01-desktop-with-tablet-frame.png");
  await page.evaluate(() => window.__mva.close());
}

async function setZeroLoad(form) {
  await form.getByRole("button", { name: "Add circuit load", exact: true }).click();
  const load = form.locator('fieldset:has(> legend:text-is("Circuit load 1"))');
  await type(load.getByLabel("Circuit", { exact: true }), "C1");
  await type(load.getByLabel("Board", { exact: true }), "DB-SYN");
  await type(load.getByLabel("Connected load (kW)", { exact: true }), "2");
  await type(load.getByLabel("Connected load (kW) source reference", { exact: true }), "SYNTHETIC LOAD BASIS N-02, revision A");
  await type(load.getByLabel("Diversity factor (0 to 1, optional)", { exact: true }), "0");
  await type(load.getByLabel("Diversity factor (0 to 1, optional) source reference", { exact: true }), "SYNTHETIC DEMAND BASIS N-02, revision A");
}

async function runViewport(spec) {
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push(`${spec.name}: console: ${message.text()} (${JSON.stringify(message.location())})`);
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(`${spec.name}: page: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) evidence.httpErrors.push({ viewport: spec.name, status: response.status(), url: response.url() });
  });
  const run = { ...spec, checks: [], screenshots: [] };
  evidence.viewports.push(run);
  try {
    const form = await openElectrical(page);
    if (spec.width === 1280) await addMultiView(page, run);
    await setZeroLoad(form);
    await waitSaved(page);
    await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();

    if (expectRed) {
      const errorElement = form.locator('[data-electrical-error="true"]');
      const error = normalize(await errorElement.innerText());
      assert.match(error, /Load 1 diversity factor: enter a value greater than zero\./);
      assert.equal(await form.locator('[data-electrical-result="true"]').count(), 0);
      run.checks.push({ id: "baseline-refuses-the-visible-zero-to-one-factor", pass: true, error });
      await errorElement.scrollIntoViewIfNeeded();
      await capture(page, run, "02-zero-factor-refused.png");
    } else {
      const result = form.locator('[data-electrical-result="true"]');
      await result.waitFor();
      assert.equal(await form.locator('[data-electrical-error="true"]').count(), 0);
      const section = result.locator('[data-electrical-section="load-schedule"]');
      const text = normalize(await section.innerText());
      assert.match(text, /Board DB-SYN/);
      assert.match(text, /Demand 0 kW/);
      assert.match(text, /Connected load 2 kW/);
      assert.match(text, /No standard factor is supplied/);
      const load = form.locator('fieldset:has(> legend:text-is("Circuit load 1"))');
      assert.equal(await load.getByLabel("Diversity factor (0 to 1, optional)", { exact: true }).inputValue(), "0");
      assert.equal(await load.getByLabel("Diversity factor (0 to 1, optional) source reference", { exact: true }).inputValue(), "SYNTHETIC DEMAND BASIS N-02, revision A");
      const layout = await section.locator("[data-electrical-phase-load]").evaluate((element) => ({
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: innerWidth,
      }));
      assert.ok(layout.scrollWidth <= layout.clientWidth + 1, JSON.stringify(layout));
      assert.ok(layout.documentWidth <= layout.viewportWidth, JSON.stringify(layout));
      run.checks.push({ id: "sourced-zero-produces-zero-demand-without-overflow", pass: true, displayed: text, layout });
      run.manualCheck = evidence.inputs.handCheck;
      await section.scrollIntoViewIfNeeded();
      await capture(page, run, "02-sourced-zero-demand.png");

      await type(load.getByLabel("Diversity factor (0 to 1, optional)", { exact: true }), "");
      await type(load.getByLabel("Diversity factor (0 to 1, optional) source reference", { exact: true }), "");
      await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      const unknownText = normalize(await form.locator('[data-electrical-result="true"] [data-electrical-section="load-schedule"]').innerText());
      assert.match(unknownText, /Demand Unknown/);
      run.checks.push({ id: "missing-factor-remains-unknown", pass: true, displayed: unknownText });
      await form.locator('[data-electrical-result="true"] [data-electrical-section="load-schedule"]').scrollIntoViewIfNeeded();
      await capture(page, run, "03-missing-factor-unknown.png");

      await type(load.getByLabel("Diversity factor (0 to 1, optional)", { exact: true }), "0");
      await type(load.getByLabel("Diversity factor (0 to 1, optional) source reference", { exact: true }), "SYNTHETIC DEMAND BASIS N-02, revision A");
      await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      await waitSaved(page);
      await page.reload({ waitUntil: "domcontentloaded", timeout: 90_000 });
      const afterReload = await openElectrical(page);
      const reloadedLoad = afterReload.locator('fieldset:has(> legend:text-is("Circuit load 1"))');
      assert.equal(await reloadedLoad.getByLabel("Diversity factor (0 to 1, optional)", { exact: true }).inputValue(), "0");
      assert.equal(await reloadedLoad.getByLabel("Diversity factor (0 to 1, optional) source reference", { exact: true }).inputValue(), "SYNTHETIC DEMAND BASIS N-02, revision A");
      await afterReload.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      const restoredText = normalize(await afterReload.locator('[data-electrical-result="true"] [data-electrical-section="load-schedule"]').innerText());
      assert.match(restoredText, /Demand 0 kW/);
      run.checks.push({ id: "sourced-zero-survives-reload", pass: true, displayed: restoredText });
      await afterReload.locator('[data-electrical-result="true"] [data-electrical-section="load-schedule"]').scrollIntoViewIfNeeded();
      await capture(page, run, "04-zero-demand-after-reload.png");
    }

    run.finalViewport = await page.evaluate(() => ({ documentWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth, documentHeight: document.documentElement.scrollHeight, viewportHeight: innerHeight }));
  } catch (error) {
    run.failure = String(error?.stack ?? error);
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const spec of viewports) await runViewport(spec);
  assert.deepEqual(evidence.browserErrors, []);
  evidence.verdict = expectRed ? "EXPECTED_RED" : "PASS";
  evidence.finishedAt = new Date().toISOString();
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "results.json"), JSON.stringify(evidence, null, 2) + "\n");
  process.stdout.write(JSON.stringify(evidence, null, 2) + "\n");
} catch (error) {
  evidence.verdict = "FAIL";
  evidence.failure = String(error?.stack ?? error);
  evidence.finishedAt = new Date().toISOString();
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "results.json"), JSON.stringify(evidence, null, 2) + "\n");
  throw error;
} finally {
  await browser.close();
}
