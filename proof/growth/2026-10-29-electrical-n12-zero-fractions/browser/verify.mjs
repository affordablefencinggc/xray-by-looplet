import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const proofRoot = resolve(scriptDir, "..");
const repoRoot = repoRootOf(import.meta.url);
const mode = process.argv[2];
const viewportName = process.argv[3];
const baseUrl = process.argv[4] ?? "http://127.0.0.1:8113/";
const spec = viewports.find((entry) => entry.name === viewportName);
assert.ok(mode === "green" || mode === "expected-red", "mode must be green or expected-red");
assert.ok(spec, "viewport must be desktop-1280x800 or tablet-834x1112");

const outDir = join(proofRoot, mode === "green" ? "h1" : "h0", mode === "green" ? "browser-green" : "browser-expected-red");
mkdirSync(outDir, { recursive: true });
const resultPath = join(outDir, `${spec.name}.json`);
const sourcePaths = ["src/studio/industries/electrical/energySystemCheck.ts", "src/studio/industries/electrical/electricalForm.ts"];
const evidence = makeEvidence({ schema: "xray.electrical.n12-zero-fractions-browser/v1", baseUrl, mode, repoRoot, sourcePaths });
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const sourceSha256 = (path) => sha256(readFileSync(join(repoRoot, path), "utf8").replace(/\r\n/g, "\n"));
evidence.testedSourceCommit = process.env.N12_SOURCE_COMMIT ?? evidence.source.commit;
evidence.sourceFileSha256 = Object.fromEntries(sourcePaths.map((path) => [path, sourceSha256(path)]));
evidence.inputMethod = "Headless Playwright clicks and fills dispatch real mouse and input events; pressSequentially types ids with keyboard events; fresh browser context per viewport run.";
evidence.viewport = spec;
evidence.mva = [];
const walk = { name: spec.name, viewport: spec, checks: [] };
evidence.runs.push(walk);
const check = (id, detail = {}) => walk.checks.push({ id, pass: true, ...detail });
const shot = shotWriter({ packageDir: outDir, evidence, red: false });
let browser = null;
let context = null;
let failure = null;
const browserErrors = [];

try {
  browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  ({ context } = await boot(browser, spec, baseUrl, browserErrors));
  const page = context.pages()[0];
  assert.deepEqual(page.viewportSize(), { width: spec.width, height: spec.height });
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); };
  const type = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.pressSequentially(value); };
  await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await press(workbench.locator("> summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = workbench.locator('form[data-electrical-worksheet]');
  await form.waitFor();
  const addRow = async (button, legend) => {
    await press(form.getByRole("button", { name: button, exact: true }));
    const row = form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    await row.waitFor();
    return row;
  };
  const operand = async (scope, label, value, reference) => {
    await fill(scope.getByLabel(label, { exact: true }), value);
    if (reference !== undefined) await fill(scope.getByLabel(`${label} source reference`, { exact: true }), reference);
  };
  const calculate = () => press(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  const battery = await addRow("Add battery", "Battery 1");
  await type(battery.getByLabel("Battery", { exact: true }), "BAT-SYN-1");
  await operand(battery, "Nominal capacity (kWh)", "10", "SYNTHETIC BATTERY BASIS, revision A");
  const usableFraction = "Usable fraction (0 to 1)";
  const charger = await addRow("Add EV charger", "EV charger 1");
  await type(charger.getByLabel("Charger", { exact: true }), "EV-SYN-1");
  await operand(charger, "Charger rating (kW)", "7.4", "SYNTHETIC CHARGER BASIS, revision A");
  const simultaneity = "Share of charger rating running at once (0 to 1, optional)";
  const error = form.locator('[data-electrical-error="true"]');
  const energyResult = form.locator('[data-electrical-section="energy-system"]');

  if (mode === "expected-red") {
    await operand(battery, usableFraction, "0", "SYNTHETIC USABLE FRACTION, revision A");
    await operand(form, simultaneity, "0", "SYNTHETIC SIMULTANEITY BASIS, revision A");
    await calculate();
    await error.waitFor({ state: "visible" });
    const chargerMessage = clean(await error.innerText());
    assert.match(chargerMessage, /Charger simultaneity: enter a value greater than zero/);
    check("h0-baseline-rejects-sourced-zero-charger-simultaneity", { message: chargerMessage });
    await shot(page, spec.name, "expected-red-zero-simultaneity.png", "The baseline rejects a sourced zero simultaneity.");

    await operand(form, simultaneity, "0.5", "SYNTHETIC SIMULTANEITY BASIS, revision A");
    await calculate();
    await error.waitFor({ state: "visible" });
    const batteryMessage = clean(await error.innerText());
    assert.match(batteryMessage, /Battery 1 usable fraction: enter a value greater than zero/);
    check("h0-baseline-rejects-sourced-zero-battery-fraction", { message: batteryMessage });
    await shot(page, spec.name, "expected-red-zero-battery-fraction.png", "The baseline rejects a sourced zero battery usable fraction.");
  } else {
    await operand(battery, usableFraction, "0", "SYNTHETIC USABLE FRACTION, revision A");
    await operand(form, simultaneity, "0", "SYNTHETIC SIMULTANEITY BASIS, revision A");
    await calculate();
    await energyResult.waitFor({ state: "visible" });
    let resultText = clean(await energyResult.innerText()).replace(/\s+/g, " ");
    assert.match(resultText, /Usable battery energy: BAT-SYN-1 0 kWh\./);
    assert.match(resultText, /Chargers: 7\.4 kW rated in total\. Load at your simultaneity: 0 kW\./);
    check("sourced-zero-fractions-calculate-zero", { batteryKwh: 0, chargerLoadKw: 0, text: resultText });

    await fill(form.getByLabel(simultaneity, { exact: true }), "");
    await fill(form.getByLabel(`${simultaneity} source reference`, { exact: true }), "");
    await calculate();
    resultText = clean(await energyResult.innerText()).replace(/\s+/g, " ");
    assert.match(resultText, /Load at your simultaneity: Unknown, because no simultaneity was entered\./);
    check("missing-simultaneity-remains-unknown", { text: resultText });

    await operand(form, simultaneity, "0", "SYNTHETIC SIMULTANEITY BASIS, revision A");
    await calculate();
    resultText = clean(await energyResult.innerText()).replace(/\s+/g, " ");
    check("zero-fraction-result-restored-for-capture", { text: resultText });
    await energyResult.scrollIntoViewIfNeeded();
    await shot(page, spec.name, "zero-fractions-result.png", "A sourced zero produces 0 kWh usable battery energy and 0 kW charger load.");

    if (spec.name === "desktop-1280x800") {
      const injection = readFileSync("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
      const injected = await page.evaluate(injection);
      assert.match(injected, /multi-view audit on/);
      const frame = page.locator('iframe[title="Multi-view audit device frame"]');
      const awaitDeviceView = async (width, height) => page.waitForFunction(({ width, height }) => {
        const current = document.querySelector('iframe[title="Multi-view audit device frame"]');
        const body = current?.contentDocument?.body;
        const opened = !!body && (body.innerText.includes("Project is currently open in another window") || !!body.querySelector('.workbench[data-hydration-status="ready"]'));
        return opened && current?.contentWindow?.innerWidth === width && current?.contentWindow?.innerHeight === height;
      }, { width, height }, { timeout: 30000 });
      const summary = async () => frame.evaluate((element) => {
        const document = element.contentDocument;
        const text = String(document?.body?.innerText ?? "")
          .replace(/[\u2013\u2014]/g, "-").replace(/\u00b7/g, "|").replace(/\u00d7/g, "x")
          .replace(/\u2192/g, "->").replace(/\u2026/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
        return {
          innerWidth: element.contentWindow?.innerWidth ?? null,
          innerHeight: element.contentWindow?.innerHeight ?? null,
          readOnly: document?.body?.innerText.includes("Project is currently open in another window") ?? false,
          text: text.replace(/\s+/g, " ").slice(0, 500),
        };
      });
      await frame.waitFor({ state: "attached" });
      await awaitDeviceView(390, 844);
      evidence.mva.push({ device: "phone", view: await summary(), state: await page.evaluate(() => window.__mva.state()) });
      await shot(page, spec.name, "mva-desktop-phone.png", "Desktop worksheet with the multi-view phone frame visible.");
      await page.evaluate(() => window.__mva.tablet());
      await awaitDeviceView(820, 1180);
      evidence.mva.push({ device: "tablet", view: await summary(), state: await page.evaluate(() => window.__mva.state()) });
      await shot(page, spec.name, "mva-desktop-tablet.png", "Desktop worksheet with the multi-view tablet frame visible.");
      await page.evaluate(() => window.__mva.close());
      check("multi-view-audit-frame-opened-phone-and-tablet", { devices: evidence.mva.map((entry) => entry.device) });
    }
  }
  check("no-browser-errors", { browserErrors: browserErrors.length });
  if (browserErrors.length) throw new Error(`Browser errors: ${browserErrors.slice(0, 4).map(clean).join(" | ")}`);
} catch (error) {
  failure = error;
} finally {
  await context?.close();
  await browser?.close();
}

evidence.browserErrors = browserErrors.map(clean);
evidence.finishedSourceFileSha256 = Object.fromEntries(sourcePaths.map((path) => [path, sourceSha256(path)]));
finish(evidence, resultPath, failure);
if (failure) {
  console.error(clean(failure instanceof Error ? failure.message : failure));
  process.exitCode = 1;
} else {
  console.log(`${mode} ${spec.name}: ${walk.checks.length} checks, ${evidence.screenshots.length} captures, ${browserErrors.length} browser errors`);
}
