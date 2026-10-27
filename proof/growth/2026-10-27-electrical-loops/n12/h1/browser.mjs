import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const proofDir = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const root = resolve(proofDir, "../../../../../");
const H0 = "3731c4db677a916af7b6642f56228f40069a97f4";
const REVIEW = "6ae725d7df36eda02d2f30e1fa6071bdd59c6234";
const sourcePaths = [
  "src/studio/industries/electrical/energySystemCheck.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const args = process.argv.slice(2);
const expectRed = args.includes("--expect-red");
const mode = expectRed ? "red" : "green";
const labelIndex = args.indexOf("--label");
const label = labelIndex >= 0 ? args[labelIndex + 1] : (expectRed ? "r1" : "g1");
assert.ok(label && /^[a-z0-9-]+$/i.test(label), "Provide an alphanumeric --label");
const urlArg = args.find((arg) => arg.startsWith("http://") || arg.startsWith("https://"));
const baseUrl = urlArg ?? "http://127.0.0.1:8101/";
const specList = [
  { name: "desktop-1280x800", viewport: { width: 1280, height: 800 } },
  { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } },
];
const outputJson = join(proofDir, "browser-" + mode + "-" + label + ".json");
const runRoot = join(proofDir, "runs-" + mode + "-" + label);
assert.ok(!existsSync(outputJson), "Refusing to overwrite " + outputJson);
assert.ok(!existsSync(runRoot), "Refusing to overwrite " + runRoot);

const git = (gitArgs) => execFileSync("git", gitArgs, { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }).trim();
const gitBlob = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const hash = (value) => createHash("sha256").update(value).digest("hex");
const normalizedText = (bytes) => bytes.toString("utf8").replace(/\r\n/g, "\n");
const head = git(["rev-parse", "HEAD"]);
assert.equal(head, H0, "Browser proof must run at the pinned N-12 H0 commit");
assert.equal(git(["rev-parse", H0 + "^"]), git(["rev-parse", REVIEW]), "N-12 H0 must be directly on the N-12 review baseline");

const originals = new Map(sourcePaths.map((path) => [path, readFileSync(resolve(root, path))]));
for (const path of sourcePaths) {
  assert.equal(normalizedText(originals.get(path)), normalizedText(gitBlob(H0, path)), path + " must match the committed H0 blob before the proof");
}
const sourceBefore = sourcePaths.map((path) => ({ path, sha256: hash(originals.get(path)) }));
const evidence = {
  schema: "xray.n12-browser/v1",
  mode,
  label,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  browser: "installed Chrome, headless, isolated per viewport",
  baseUrl,
  headCommit: head,
  reviewCommit: git(["rev-parse", REVIEW]),
  sourcePaths,
  sourceBefore,
  input: {
    inverter: { id: "INV-1", maxDcVoltageV: "600", maxDcPowerKw: "6", acRatingKw: "5" },
    string: { id: "S-1", inverterId: "INV-1", modulesInSeries: "12", modulePowerW: "500.001", moduleVocAtColdestV: "50.0001" },
    charger: { id: "EV-1", ratedKw: "7.4001", supplyKw: "7.4", simultaneity: "1" },
    sources: "synthetic QA data entered through the visible form",
  },
  runs: [],
  browserErrors: [],
  httpFailures: [],
};
let sourceSwitch;
let passed = false;
try {
  if (expectRed) {
    for (const path of sourcePaths) writeFileSync(resolve(root, path), gitBlob(REVIEW, path));
    sourceSwitch = sourcePaths.map((path) => ({
      path,
      temporaryBlobCommit: git(["rev-parse", REVIEW]),
      workingSha256: hash(readFileSync(resolve(root, path))),
    }));
  }

  for (const spec of specList) {
    const runDir = join(runRoot, spec.name);
    mkdirSync(runDir, { recursive: true });
    const profile = mkdtempSync(join(runDir, "chrome-profile-"));
    const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
    evidence.runs.push(run);
    const context = await chromium.launchPersistentContext(profile, {
      headless: true,
      channel: "chrome",
      viewport: spec.viewport,
      args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
    });
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("console", (message) => {
      if (message.type() === "error") evidence.browserErrors.push("console[" + spec.name + "]: " + message.text());
    });
    page.on("pageerror", (error) => evidence.browserErrors.push("page[" + spec.name + "]: " + error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) evidence.httpFailures.push({ viewport: spec.name, status: response.status(), url: response.url() });
    });
    const check = (id, detail = {}) => run.checks.push({ id, pass: true, ...detail });
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
      await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
      const workflow = page.getByLabel("Main workflow");
      await workflow.getByRole("button", { name: "Estimate", exact: true }).click();
      const workbench = page.locator(".industry-workbench");
      await workbench.waitFor();
      if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) {
        await workbench.locator("> summary").click();
      }
      await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
      const form = workbench.locator('form[data-electrical-worksheet]');
      await form.waitFor();
      const solar = form.locator('fieldset:has(> legend:text-is("Solar, battery and EV charging"))');
      await solar.waitFor();

      const row = async (legend, addButton) => {
        let target = solar.locator('fieldset:has(> legend:text-is("' + legend + '"))');
        if (await target.count() === 0) {
          await solar.getByRole("button", { name: addButton, exact: true }).click();
          target = solar.locator('fieldset:has(> legend:text-is("' + legend + '"))');
          await target.waitFor();
        }
        return target;
      };
      const fill = async (scope, labelText, value) => {
        const field = scope.getByLabel(labelText, { exact: true });
        await field.fill(value);
      };
      const operand = async (scope, labelText, value) => {
        await fill(scope, labelText, value);
        await fill(scope, labelText + " source reference", "Synthetic QA data sheet");
      };

      const inverter = await row("Inverter 1", "Add inverter");
      await fill(inverter, "Inverter", "INV-1");
      await operand(inverter, "Maximum DC voltage (V)", "600");
      await operand(inverter, "Maximum DC power (kW)", "6");
      await operand(inverter, "AC rating (kW)", "5");

      const string = await row("String 1", "Add string");
      await fill(string, "String", "S-1");
      await fill(string, "Connected to inverter", "INV-1");
      await fill(string, "Modules in series", "12");
      await operand(string, "Module power (W)", "500.001");
      await operand(string, "Module voltage at the coldest temperature (V)", "50.0001");

      const charger = await row("EV charger 1", "Add EV charger");
      await fill(charger, "Charger", "EV-1");
      await operand(charger, "Charger rating (kW)", "7.4001");
      await operand(solar, "Supply available to the chargers (kW, optional)", "7.4");
      await operand(solar, "Share of charger rating running at once (0 to 1, optional)", "1");

      await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      const result = form.locator('[data-electrical-section="energy-system"]');
      await result.waitFor();
      const resultText = (await result.innerText()).replace(/\s+/g, " ");
      const expectedMessages = [
        "String S-1: 600.0012 V at the coldest temperature is above the inverter maximum of 600 V.",
        "Inverter INV-1: the array is 6.000012 kW, above its maximum DC input of 6 kW.",
        "The chargers need 7.4001 kW at your simultaneity, above the supply of 7.4 kW.",
      ];
      if (expectRed) {
        for (const message of expectedMessages) {
          assert.ok(!resultText.includes(message), "The review baseline unexpectedly reported this fractional excess: " + message);
        }
        check("fractional-limit-comparison-lost-on-review-baseline", { absentMessages: expectedMessages });
      } else {
        for (const message of expectedMessages) {
          assert.ok(resultText.includes(message), "Missing green fractional-excess issue: " + message + " Actual: " + resultText);
        }
        assert.ok(resultText.includes("6.000012"), "The calculated array power must retain its fractional value");
        check("fractional-voltage-power-and-charger-excesses-reported", { messages: expectedMessages, resultText });
      }

      const dimensions = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
      }));
      assert.equal(dimensions.width, spec.viewport.width);
      assert.equal(dimensions.height, spec.viewport.height);
      assert.ok(dimensions.documentWidth <= dimensions.width, "Page has horizontal overflow: " + JSON.stringify(dimensions));
      assert.ok(dimensions.bodyWidth <= dimensions.width, "Body has horizontal overflow: " + JSON.stringify(dimensions));
      check("viewport-size-and-horizontal-overflow", dimensions);

      await result.evaluate((element) => element.scrollIntoView({ block: "start" }));
      const screenshotPath = join(runDir, "energy-system-result.png");
      const png = await page.screenshot({ path: screenshotPath });
      assert.equal(png.toString("ascii", 1, 4), "PNG");
      const image = {
        file: "runs-" + mode + "-" + label + "/" + spec.name + "/energy-system-result.png",
        width: png.readUInt32BE(16),
        height: png.readUInt32BE(20),
        bytes: png.length,
        sha256: hash(png),
      };
      assert.equal(image.width, spec.viewport.width);
      assert.equal(image.height, spec.viewport.height);
      run.screenshots.push(image);
      check("result-captured-at-required-viewport", image);
      assert.ok(await result.isVisible(), "Energy-system result is not visible");

      const consoleErrorsBeforeClose = evidence.browserErrors.length;
      check("no-browser-console-or-page-errors", { currentErrorCount: consoleErrorsBeforeClose });
    } finally {
      await context.close();
      rmSync(profile, { recursive: true, force: true });
    }
  }

  assert.equal(evidence.browserErrors.length, 0, "Browser errors: " + evidence.browserErrors.join(" | ") + " HTTP failures: " + JSON.stringify(evidence.httpFailures));
  passed = true;
} finally {
  for (const [path, bytes] of originals) writeFileSync(resolve(root, path), bytes);
  const afterRestore = sourcePaths.map((path) => ({ path, sha256: hash(readFileSync(resolve(root, path))) }));
  assert.deepEqual(afterRestore, sourceBefore, "Temporary source switch must be restored byte-for-byte");
  evidence.sourceRestoredByteForByte = true;
  evidence.sourceAfterRestore = afterRestore;
  evidence.temporarySourceSwitch = sourceSwitch ?? null;
}

assert.equal(passed, true);
evidence.finishedAt = new Date().toISOString();
evidence.result = expectRed ? "EXPECTED_RED" : "PASS";
writeFileSync(outputJson, JSON.stringify(evidence, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
console.log(JSON.stringify({
  result: evidence.result,
  mode,
  label,
  h0: head,
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
  sourceRestoredByteForByte: evidence.sourceRestoredByteForByte,
  json: outputJson,
}, null, 2));
