import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, "..");
const fixtureDir = resolve(packageRoot, "fixtures");
const runRoot = resolve(packageRoot, "runs");
const goodFile = resolve(fixtureDir, "straight-alignment-and-tin.landxml");
const badFile = resolve(fixtureDir, "expected-red-dtd.landxml");
const results = { baseUrl: "http://127.0.0.1:8136/", runs: [] };
const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });

function check(condition, message, run) {
  run.checks.push({ message, passed: Boolean(condition) });
  if (!condition) throw new Error(`${run.viewport.name}: ${message}`);
}

async function openDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).click();
  await page.getByRole("button", { name: "Sketch & redesign", exact: true }).click();
  const exchange = page.locator(".arch-landxml-exchange");
  await exchange.waitFor({ state: "visible", timeout: 15000 });
  await exchange.scrollIntoViewIfNeeded();
  const summary = exchange.locator(":scope > summary");
  if (!(await summary.evaluate((node) => node.parentElement?.hasAttribute("open")))) await summary.click();
  return exchange;
}

async function chooseFile(page, filePath) {
  const chooserPromise = page.waitForEvent("filechooser");
  await page.locator(".arch-landxml-import").click();
  const chooser = await chooserPromise;
  await chooser.setFiles(filePath);
}

for (const viewport of [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
  { name: "phone-390x844", width: 390, height: 844 },
]) {
  const run = { viewport, checks: [], captures: [], downloads: [], consoleErrors: [], pageErrors: [], failedRequests: [] };
  results.runs.push(run);
  const runDir = resolve(runRoot, viewport.name);
  mkdirSync(runDir, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    ...(viewport.width < 900 ? { isMobile: true, hasTouch: true } : {}),
  });
  const page = await context.newPage();
  page.on("console", (message) => { if (message.type() === "error") run.consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => run.pageErrors.push(error.message));
  page.on("requestfailed", (request) => run.failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" }));

  await page.goto(results.baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator("[data-hydration-status='ready']").waitFor({ state: "visible", timeout: 20000 });
  const exchange = await openDesign(page);
  const layout = await page.evaluate(() => ({
    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    summaryHeight: document.querySelector(".arch-landxml-exchange > summary")?.getBoundingClientRect().height ?? 0,
    importHeight: document.querySelector(".arch-landxml-import")?.getBoundingClientRect().height ?? 0,
    exportHeight: document.querySelector(".arch-landxml-actions > button")?.getBoundingClientRect().height ?? 0,
  }));
  run.layout = layout;
  console.log(`${viewport.name} layout ${JSON.stringify(layout)}`);
  check(!layout.horizontalOverflow, "page has no horizontal overflow at this viewport", run);
  if (viewport.width < 900) {
    check(layout.summaryHeight >= 44, "LandXML section summary meets the 44 px touch-target minimum", run);
    check(layout.importHeight >= 44, "LandXML import control meets the 44 px touch-target minimum", run);
    check(layout.exportHeight >= 44, "LandXML export control meets the 44 px touch-target minimum", run);
  }
  await chooseFile(page, goodFile);

  const confirmation = page.getByRole("dialog", { name: "Review design change" });
  await confirmation.waitFor({ state: "visible", timeout: 10000 });
  const confirmationText = await confirmation.innerText();
  check(confirmationText.includes("Add 1 straight alignment(s) and 1 TIN surface(s)"), "review dialog previews the imported alignment and TIN counts", run);
  check(confirmationText.includes("Vertical profiles are not imported"), "review dialog reports the omitted vertical profile", run);
  const confirmationCapture = resolve(runDir, "01-review-import.png");
  await page.screenshot({ path: confirmationCapture });
  run.captures.push(confirmationCapture);

  run.keyboardFocusPath = [];
  let focused = "";
  for (let step = 0; step < 8 && focused !== "Confirm design change"; step++) {
    await page.keyboard.press("Tab");
    focused = await page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
    run.keyboardFocusPath.push(focused);
  }
  check(focused === "Confirm design change", "keyboard Tab order reaches Confirm design change", run);
  await page.keyboard.press("Enter");
  await confirmation.waitFor({ state: "hidden", timeout: 10000 });
  const afterImport = (await exchange.locator("[role='status']").first().innerText()).trim();
  check(afterImport.includes("1 alignment(s), 1 TIN surface(s) stored"), "confirmed import stores one alignment and one TIN", run);
  check(afterImport.includes("1 alignment(s)"), "import preserves the alignment when its unsupported profile is omitted", run);
  const importNotice = await page.locator(".arch-saved").innerText();
  check(importNotice.includes("Vertical profiles are not imported"), "import notice retains the profile loss warning", run);
  const importedCapture = resolve(runDir, "02-imported.png");
  await page.screenshot({ path: importedCapture });
  run.captures.push(importedCapture);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("[data-hydration-status='ready']").waitFor({ state: "visible", timeout: 20000 });
  const reloadedExchange = await openDesign(page);
  const afterReload = (await reloadedExchange.locator("[role='status']").first().innerText()).trim();
  check(afterReload.includes("1 alignment(s), 1 TIN surface(s) stored"), "imported LandXML project data survives browser reload", run);
  const reloadCapture = resolve(runDir, "03-after-reload.png");
  await page.screenshot({ path: reloadCapture });
  run.captures.push(reloadCapture);

  const downloadPromise = page.waitForEvent("download");
  await reloadedExchange.getByRole("button", { name: "Export LandXML" }).click();
  const download = await downloadPromise;
  check(download.suggestedFilename() === "architect-civil.landxml", "export produces the LandXML filename", run);
  const exportedFile = resolve(runDir, "architect-civil.landxml");
  await download.saveAs(exportedFile);
  run.downloads.push(exportedFile);
  const exportNotice = await page.locator(".arch-note[role='status']").innerText();
  check(exportNotice.includes("Exported 1 straight alignment(s) and 1 TIN surface(s) as metric LandXML 1.2"), "export notice states the written civil content and units", run);
  const exportCapture = resolve(runDir, "04-exported.png");
  await page.screenshot({ path: exportCapture });
  run.captures.push(exportCapture);

  await chooseFile(page, badFile);
  const error = page.locator(".arch-error[role='alert']");
  await error.waitFor({ state: "visible", timeout: 10000 });
  const errorText = await error.innerText();
  check(errorText.includes("DTD and entity declarations are not supported"), "expected-red DTD input is refused before import confirmation", run);
  const afterRefusal = (await reloadedExchange.locator("[role='status']").first().innerText()).trim();
  check(afterRefusal.includes("1 alignment(s), 1 TIN surface(s) stored"), "expected-red input leaves the saved alignment and TIN counts unchanged", run);
  await error.scrollIntoViewIfNeeded();
  const redCapture = resolve(runDir, "05-expected-red.png");
  await page.screenshot({ path: redCapture });
  run.captures.push(redCapture);

  check(run.consoleErrors.length === 0, "browser console has no errors", run);
  check(run.pageErrors.length === 0, "browser has no uncaught page errors", run);
  check(run.failedRequests.length === 0, "browser has no failed requests", run);
  await context.close();
}

await browser.close();
writeFileSync(resolve(packageRoot, "browser", "landxml-proof.json"), JSON.stringify(results, null, 2) + "\n");
console.log(JSON.stringify(results, null, 2));
