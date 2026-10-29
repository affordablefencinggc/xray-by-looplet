import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const pin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const baseUrl = "http://127.0.0.1:8132/";
const proofDir = resolve(root, "proof/growth/2026-10-30-electrical-n12-energy-reproof/h1/mva-real-browser");
const injectPath = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
mkdirSync(proofDir, { recursive: true });
const profile = mkdtempSync(join(proofDir, "chrome-profile-"));
const screenshotHash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
assert.equal(git(["rev-parse", "HEAD"]), pin, "MVA must use the current integration code pin");
assert.ok(existsSync(injectPath), "multi-view-audit inject.js must exist at the skill path");

const injectText = readFileSync(injectPath, "utf8");
const audit = {
  schema: "xray.multi-view-audit/v1",
  codePin: pin,
  host: hostname(),
  browser: "installed Chrome, headed, isolated temporary profile",
  baseUrl,
  lookOnlyAfterFixtureSetup: true,
  fixtureSetup: "Synthetic N-12 values were entered in an isolated temporary Chrome profile before injecting the look-only overlay.",
  desktop: {},
  devices: [],
  browserErrors: [],
  screenshots: [],
};

let context;
let page;

const fill = async (scope, label, value) => scope.getByLabel(label, { exact: true }).fill(value);
const operand = async (scope, label, value) => {
  await fill(scope, label, value);
  await fill(scope, label + " source reference", "Synthetic QA data sheet");
};
const row = async (solar, legend, addButton) => {
  let target = solar.locator('fieldset:has(> legend:text-is("' + legend + '"))');
  if (await target.count() === 0) {
    await solar.getByRole("button", { name: addButton, exact: true }).click();
    target = solar.locator('fieldset:has(> legend:text-is("' + legend + '"))');
    await target.waitFor();
  }
  return target;
};

try {
  context = await chromium.launchPersistentContext(profile, {
    headless: false,
    channel: "chrome",
    viewport: { width: 1280, height: 800 },
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("console", (message) => {
    if (message.type() === "error") audit.browserErrors.push("console: " + message.text());
  });
  page.on("pageerror", (error) => audit.browserErrors.push("page: " + error.message));
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
  const workflow = page.getByLabel("Main workflow");
  await workflow.getByRole("button", { name: "Estimate", exact: true }).click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await workbench.locator("> summary").click();
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = workbench.locator('form[data-electrical-worksheet]');
  await form.waitFor();
  const solar = form.locator('fieldset:has(> legend:text-is("Solar, battery and EV charging"))');
  await solar.waitFor();

  const inverter = await row(solar, "Inverter 1", "Add inverter");
  await fill(inverter, "Inverter", "INV-1");
  await operand(inverter, "Maximum DC voltage (V)", "600");
  await operand(inverter, "Maximum DC power (kW)", "6");
  await operand(inverter, "AC rating (kW)", "5");
  const string = await row(solar, "String 1", "Add string");
  await fill(string, "String", "S-1");
  await fill(string, "Connected to inverter", "INV-1");
  await fill(string, "Modules in series", "12");
  await operand(string, "Module power (W)", "500.001");
  await operand(string, "Module voltage at the coldest temperature (V)", "50.0001");
  const battery = await row(solar, "Battery 1", "Add battery");
  await fill(battery, "Battery", "BAT-1");
  await operand(battery, "Nominal capacity (kWh)", "10");
  await operand(battery, "Usable fraction (0 to 1)", "0.8");
  const charger = await row(solar, "EV charger 1", "Add EV charger");
  await fill(charger, "Charger", "EV-1");
  await operand(charger, "Charger rating (kW)", "7.4001");
  await operand(solar, "Supply available to the chargers (kW, optional)", "7.4");
  await operand(solar, "Share of charger rating running at once (0 to 1, optional)", "1");
  await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
  const result = form.locator('[data-electrical-section="energy-system"]');
  await result.waitFor();
  const resultText = (await result.innerText()).replace(/\s+/g, " ");
  for (const expected of [
    "Usable battery energy: BAT-1 8 kWh.",
    "String S-1: 600.0012 V at the coldest temperature is above the inverter maximum of 600 V.",
    "Inverter INV-1: the array is 6.000012 kW, above its maximum DC input of 6 kW.",
    "The chargers need 7.4001 kW at your simultaneity, above the supply of 7.4 kW.",
  ]) assert.ok(resultText.includes(expected), "MVA desktop fixture is missing: " + expected);
  await result.evaluate((element) => element.scrollIntoView({ block: "start" }));
  audit.desktop = { viewport: { width: 1280, height: 800 }, featureStateVisible: true, resultText };

  const injectionResult = await page.evaluate(injectText);
  assert.match(injectionResult, /multi-view audit on: Phone/);
  const frame = page.frameLocator('iframe[title="Multi-view audit device frame"]');
  const waitForFrame = async (width) => page.waitForFunction((expectedWidth) => {
    const iframe = document.querySelector('iframe[title="Multi-view audit device frame"]');
    const doc = iframe?.contentDocument;
    const text = doc?.body?.innerText ?? "";
    const settled = Boolean(doc?.querySelector('.workbench[data-hydration-status="ready"]'))
      || text.includes("Project is currently open in another window (Read-Only Mode)")
      || text.includes("String S-1: 600.0012");
    return iframe?.contentWindow?.innerWidth === expectedWidth && settled;
  }, width, { timeout: 30000 });
  const captureDevice = async (device, width, height, filename) => {
    await page.evaluate((name) => window.__mva[name](), device);
    await waitForFrame(width);
    const bodyText = (await frame.locator("body").innerText()).replace(/\s+/g, " ");
    const screenshotPath = join(proofDir, filename);
    const png = await page.screenshot({ path: screenshotPath, fullPage: false });
    const image = { file: filename, width: png.readUInt32BE(16), height: png.readUInt32BE(20), bytes: png.length, sha256: screenshotHash(png) };
    assert.equal(image.width, 1280);
    assert.equal(image.height, 800);
    audit.screenshots.push(image);
    audit.devices.push({ device, viewport: { width, height }, featureStateInFrame: /String S-1: 600\.0012|BAT-1 8 kWh/.test(bodyText), readOnlyMessageVisible: /Project is currently open in another window \(Read-Only Mode\)/.test(bodyText), bodyText: bodyText.slice(0, 1800), overlayState: await page.evaluate(() => window.__mva.state()) });
  };

  await captureDevice("phone", 390, 844, "desktop-with-phone.png");
  await captureDevice("tablet", 820, 1180, "desktop-with-tablet.png");
  assert.equal(audit.browserErrors.length, 0, "MVA browser errors: " + audit.browserErrors.join(" | "));
  await page.evaluate(() => window.__mva.close());
  audit.result = "PASS";
  audit.finishedAt = new Date().toISOString();
  const raw = JSON.stringify(audit, null, 2) + "\n";
  const ascii = raw.replace(/[\u0080-\u{10ffff}]/gu, (character) => `\\u${character.codePointAt(0).toString(16).padStart(4, "0")}`);
  writeFileSync(join(proofDir, "audit.json"), ascii, { encoding: "ascii", flag: "wx" });
  console.log(JSON.stringify({ result: audit.result, desktop: audit.desktop.viewport, devices: audit.devices.map(({ device, viewport, featureStateInFrame, readOnlyMessageVisible }) => ({ device, viewport, featureStateInFrame, readOnlyMessageVisible })), browserErrors: audit.browserErrors.length, screenshots: audit.screenshots }, null, 2));
} catch (error) {
  audit.result = "FAIL";
  audit.error = error instanceof Error ? error.message : String(error);
  audit.finishedAt = new Date().toISOString();
  writeFileSync(join(proofDir, "audit-failure.json"), JSON.stringify(audit, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
  throw error;
} finally {
  if (page && await page.evaluate(() => Boolean(window.__mva)).catch(() => false)) await page.evaluate(() => window.__mva.close()).catch(() => {});
  if (context) await context.close();
  rmSync(profile, { recursive: true, force: true });
}
