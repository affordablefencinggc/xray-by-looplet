import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const proofRoot = resolve(here, "..");
const runDir = resolve(proofRoot, "runs");
const fixtureDir = resolve(proofRoot, "fixtures");
const outputDir = resolve(proofRoot, "browser-output");
const baseUrl = "http://127.0.0.1:8136/";
const greenFixture = resolve(fixtureDir, "i07-one-line.geojson");
const redFixture = resolve(fixtureDir, "i07-unanchored.geojson");
mkdirSync(runDir, { recursive: true });
mkdirSync(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  acceptDownloads: true,
});
const page = await context.newPage();
const consoleErrors = [];
const pageErrors = [];
const checks = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => pageErrors.push(String(error)));

async function keyboardReplace(label, value) {
  const input = page.getByLabel(label);
  await input.click();
  await input.press("Control+A");
  await input.type(String(value), { delay: 4 });
  assert.equal(await input.inputValue(), String(value), `${label} received real keyboard text`);
}

async function openDesign() {
  await page.getByRole("button", { name: "Design", exact: true }).click();
  await page.getByRole("button", { name: "Export DXF" }).waitFor();
  await page.locator(".arch-geojson-exchange").scrollIntoViewIfNeeded();
  const summary = page.locator(".arch-geojson-exchange summary");
  if (!(await summary.evaluate((node) => node.parentElement.open))) await summary.click();
}

async function chooseFile(path) {
  const chooserPromise = page.waitForEvent("filechooser");
  await page.locator(".arch-geojson-actions label").filter({ hasText: "Import X-Ray GeoJSON" }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(path);
}

function independentLocalMm(position, anchor) {
  // Independent readback: WGS84 ellipsoid radii and metres-per-degree, then metres to mm.
  const rad = Math.PI / 180;
  const lat = anchor.latitude * rad;
  const f = 1 / 298.257223563;
  const e2 = f * (2 - f);
  const w = 1 - e2 * Math.sin(lat) ** 2;
  const n = 6_378_137 / Math.sqrt(w);
  const m = 6_378_137 * (1 - e2) / Math.pow(w, 1.5);
  const eastMetresPerDegree = n * Math.cos(lat) * rad;
  const northMetresPerDegree = m * rad;
  return [
    (position[0] - anchor.longitude) * eastMetresPerDegree * 1000,
    (position[1] - anchor.latitude) * northMetresPerDegree * 1000,
  ];
}

try {
  await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 60_000 });
  await openDesign();
  await keyboardReplace("Target origin X (millimetres)", 500);
  await keyboardReplace("Target origin Y (millimetres)", -250);

  await chooseFile(redFixture);
  const refusal = page.getByRole("alert");
  await refusal.waitFor({ timeout: 10_000 });
  const refusalText = (await refusal.innerText()).replace(/\s+/g, " ").trim();
  assert.match(refusalText, /explicit X-Ray WGS84 anchor/i);
  assert.match(await page.locator("body").innerText(), /Design objects \(0\)/);
  await refusal.scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(runDir, "01-expected-red-unanchored-refused.png"), fullPage: false });
  checks.push({
    name: "expected-red: unanchored GeoJSON rejected before confirmation or write",
    result: "PASS",
    observedError: refusalText,
    objectsAfterRefusal: 0,
  });
  await page.getByLabel("Dismiss drafting error").click();

  await chooseFile(greenFixture);
  const review = page.getByRole("dialog", { name: "Review design change" });
  await review.waitFor({ timeout: 10_000 });
  const reviewText = (await review.innerText()).replace(/\s+/g, " ").trim();
  assert.match(reviewText, /Add 1 GeoJSON reference line to the current design/i);
  assert.match(reviewText, /Existing project content will be kept/i);
  const busyText = await page.locator(".arch-exchange [role=status]").innerText();
  assert.match(busyText, /Reading GeoJSON/i);
  await page.screenshot({ path: resolve(runDir, "02-additive-import-confirmation.png"), fullPage: false });
  let focused = "";
  for (let i = 0; i < 6; i++) {
    focused = await page.evaluate(() => (document.activeElement?.textContent ?? "").replace(/\s+/g, " ").trim());
    if (focused.includes("Confirm design change")) break;
    await page.keyboard.press("Tab");
  }
  assert.ok(focused.includes("Confirm design change"), `keyboard focus reached confirm button (focused: ${focused})`);
  await page.keyboard.press("Enter");
  await page.getByText(/Added 1 GeoJSON reference line\./).waitFor({ timeout: 10_000 });
  assert.match(await page.locator("body").innerText(), /Design objects \(1\)/);
  const designTree = page.locator(".arch-design-tree");
  await designTree.locator("summary").click();
  const importedLineName = designTree.locator("button").first();
  await importedLineName.waitFor({ state: "visible", timeout: 5_000 });
  const importedLineLabel = await importedLineName.innerText();
  assert.match(importedLineLabel, /reference line/i);
  await page.screenshot({ path: resolve(runDir, "03-imported-reference-line.png"), fullPage: false });
  checks.push({
    name: "green: pointer file selection, additive preview, keyboard confirmation, one reference line",
    result: "PASS",
    reviewText,
    focusBeforeEnter: focused,
    importedObjectLabel: importedLineLabel,
  });

  await page.reload({ waitUntil: "networkidle", timeout: 60_000 });
  await openDesign();
  assert.match(await page.locator("body").innerText(), /Design objects \(1\)/);
  checks.push({ name: "saved reference line remains after a full-page reload", result: "PASS" });

  await keyboardReplace("Anchor longitude (WGS84 degrees)", 151.2);
  await keyboardReplace("Anchor latitude (WGS84 degrees)", -33.86);
  const exportButton = page.getByRole("button", { name: "Export GeoJSON" });
  assert.equal(await exportButton.isEnabled(), true);
  const downloadPromise = page.waitForEvent("download");
  await exportButton.click();
  const download = await downloadPromise;
  const exportedPath = resolve(outputDir, "architect-reference-lines.geojson");
  await download.saveAs(exportedPath);
  const exportedText = readFileSync(exportedPath, "utf8");
  const exported = JSON.parse(exportedText);
  assert.equal(exported.type, "FeatureCollection");
  assert.equal(exported.xrayFormat, "xray.reference-lines/v1");
  assert.match(exported.xrayCoordinateModel, /\+X east, \+Y north/);
  assert.deepEqual(exported.xrayAnchor, { longitude: 151.2, latitude: -33.86 });
  assert.equal(exported.features.length, 1);
  assert.equal(exported.features[0].geometry.type, "LineString");
  const positions = exported.features[0].geometry.coordinates;
  const anchor = exported.xrayAnchor;
  const localA = independentLocalMm(positions[0], anchor);
  const localB = independentLocalMm(positions[1], anchor);
  const expectedA = [500, -250];
  const expectedB = [1500, 1750];
  for (const [axis, name] of [[0, "east / X"], [1, "north / Y"]]) {
    assert.ok(Math.abs(localA[axis] - expectedA[axis]) < 0.1, `independent readback A ${name}: ${localA[axis]} mm`);
    assert.ok(Math.abs(localB[axis] - expectedB[axis]) < 0.1, `independent readback B ${name}: ${localB[axis]} mm`);
  }
  const expectedSha256 = createHash("sha256").update(exportedText, "utf8").digest("hex");
  await page.waitForFunction(() => {
    const key = Object.keys(localStorage).find((item) => item.startsWith("xray:export-log:v1:"));
    if (!key) return false;
    try {
      return JSON.parse(localStorage.getItem(key)).entries.some((entry) => entry.kind === "architect-geojson");
    } catch { return false; }
  }, null, { timeout: 10_000 });
  const exportEntry = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((item) => item.startsWith("xray:export-log:v1:"));
    return JSON.parse(localStorage.getItem(key)).entries.find((entry) => entry.kind === "architect-geojson");
  });
  assert.equal(exportEntry.filename, "architect-reference-lines.geojson");
  assert.equal(exportEntry.sha256, expectedSha256);
  assert.equal(exportEntry.bytes, Buffer.byteLength(exportedText, "utf8"));
  assert.equal(exportEntry.basis, "design");
  checks.push({
    name: "exported GeoJSON independently reads back to the target-origin millimetre coordinates and is revision logged",
    result: "PASS",
    localAmm: localA,
    localBmm: localB,
    exportRevision: exportEntry.revision,
    sha256: exportEntry.sha256,
    bytes: exportEntry.bytes,
  });

  const responsive = [];
  for (const viewport of [{ width: 1280, height: 800 }, { width: 834, height: 1112 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.locator(".arch-geojson-exchange").scrollIntoViewIfNeeded();
    const geometry = await page.locator(".arch-geojson-exchange").evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width, viewportWidth: innerWidth };
    });
    assert.ok(geometry.left >= -1 && geometry.right <= viewport.width + 1, `GeoJSON controls fit at ${viewport.width}px: ${JSON.stringify(geometry)}`);
    const name = `${viewport.width}x${viewport.height}`;
    await page.screenshot({ path: resolve(runDir, `04-ui-${name}.png`), fullPage: false });
    responsive.push({ viewport, geometry, capture: `04-ui-${name}.png` });
  }
  checks.push({ name: "GeoJSON controls fit in desktop, tablet and phone viewports", result: "PASS", responsive });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator(".arch-geojson-exchange").scrollIntoViewIfNeeded();
  const mvaSource = readFileSync("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
  const mvaResult = await page.evaluate((source) => (0, eval)(source), mvaSource);
  assert.match(mvaResult, /multi-view audit on: Phone 390×844/);
  await page.waitForTimeout(800);
  const deviceFrame = page.frames().find((frame) => frame !== page.mainFrame() && frame.url().startsWith(baseUrl));
  assert.ok(deviceFrame, "MVA iframe loaded the same page on this origin");
  const lockedPhone = await deviceFrame.locator("body").innerText();
  assert.match(lockedPhone, /Project is currently open in another window \(Read-Only Mode\)/);
  assert.match(lockedPhone, /Editing tools stay closed in this window/);
  await page.evaluate(() => { window.__mva.moveTo(900, 10); window.__mva.phone(); });
  await page.screenshot({ path: resolve(runDir, "05-mva-desktop-with-phone.png"), fullPage: false });
  await page.evaluate(() => window.__mva.tablet());
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(runDir, "06-mva-desktop-with-tablet.png"), fullPage: false });
  checks.push({
    name: "multi-view audit shows desktop beside phone/tablet; the editor lock keeps the second view read-only",
    result: "PASS",
    injection: mvaResult,
    deviceFrameText: lockedPhone.replace(/\s+/g, " ").trim(),
    takeOverClicked: false,
    captures: ["05-mva-desktop-with-phone.png", "06-mva-desktop-with-tablet.png"],
  });
  await page.evaluate(() => window.__mva.close());

  assert.deepEqual(consoleErrors, [], "browser console contains no errors");
  assert.deepEqual(pageErrors, [], "browser contains no uncaught page errors");
  const result = {
    ok: true,
    url: baseUrl,
    browser: "headless Chromium",
    viewportRuns: ["1280x800", "834x1112", "390x844"],
    pointerEvents: ["Design navigation", "GeoJSON details", "file chooser", "GeoJSON export"],
    keyboardEvents: ["anchor and insertion values", "review confirmation via Tab and Enter"],
    checks,
    consoleErrors,
    pageErrors,
  };
  writeFileSync(resolve(proofRoot, "gates/browser-run.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  const failure = {
    ok: false,
    error: String(error?.stack ?? error),
    consoleErrors,
    pageErrors,
    checks,
  };
  writeFileSync(resolve(proofRoot, "gates/browser-run-failed.json"), JSON.stringify(failure, null, 2) + "\n");
  console.error(JSON.stringify(failure, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
