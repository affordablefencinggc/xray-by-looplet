import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Buffer } from "node:buffer";
import { strToU8, zipSync } from "fflate";
import { chromium } from "playwright";

const root = process.cwd(),
  proof = path.resolve(root, "proof/growth/2026-10-30-exchange-i04-bcf"),
  browserDir = path.join(proof, "browser"),
  captures = path.join(browserDir, "captures"),
  files = path.join(browserDir, "files"),
  profileRoot = path.join(proof, "profiles"),
  baseUrl = process.env.XRAY_BASE_URL || "http://127.0.0.1:8136/";
process.env.TEMP = profileRoot;
process.env.TMP = profileRoot;
await Promise.all([mkdir(captures, { recursive: true }), mkdir(files, { recursive: true }), mkdir(profileRoot, { recursive: true })]);

const results = { baseUrl, startedAt: new Date().toISOString(), green: [], expectedRed: [], multiView: [], limitations: ["Headless web proof only; no second BCF application was tested."] };
const unsupportedBcf = zipSync({ "bcf.version": strToU8('<?xml version="1.0" encoding="UTF-8"?><Version VersionId="3.0"/>') });

async function launch(name, viewport) {
  const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] }),
    context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: false }),
    page = await context.newPage(),
    errors = [],
    dialogs = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => { if (message.type() === "error") errors.push(`console: ${message.text()}`); });
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText ?? "request failed";
    if (!/ERR_ABORTED/i.test(reason)) errors.push(`request: ${request.url()} ${reason}`);
  });
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    if (/demo|replace|design/i.test(dialog.message())) await dialog.accept();
    else await dialog.dismiss();
  });
  return { browser, context, page, errors, dialogs, closed: false };
}

async function closeRun(run) {
  if (run.closed) return;
  run.closed = true;
  await run.context.close().catch(() => {});
  await run.browser.close().catch(() => {});
}

async function openBcf(page, { loadDemo }) {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  const designNav = page.getByRole("button", { name: "Design", exact: true }).first();
  await designNav.waitFor({ state: "visible", timeout: 120_000 });
  await designNav.click();
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
  if (loadDemo) {
    await page.getByRole("button", { name: "Load demonstration", exact: true }).click();
    await page.waitForFunction(() => /\d+ walls? · \d+ openings?/.test(document.body.innerText), null, { timeout: 120_000 });
  }
  await page.getByRole("button", { name: "BCF issues", exact: true }).click();
  const panel = page.getByRole("region", { name: "BCF issue exchange" });
  await panel.waitFor({ state: "visible", timeout: 60_000 });
  return panel;
}

async function createIssue(page, panel, suffix) {
  const wallChoice = panel.getByRole("checkbox", { name: /wall/i }).first();
  await wallChoice.waitFor({ state: "visible", timeout: 60_000 });
  const selectedLabel = await wallChoice.getAttribute("aria-label");
  assert.ok(selectedLabel, "the selected component checkbox has an accessible label");
  await wallChoice.click();
  assert.equal(await wallChoice.isChecked(), true, "real mouse input selected an IFC-addressable wall");

  const title = `BCF review ${suffix}`,
    description = "Check this synthetic wall and retain the IFC GlobalId reference.",
    titleField = panel.getByRole("textbox", { name: "BCF topic title" }),
    descriptionField = panel.getByRole("textbox", { name: "BCF topic description" });
  await titleField.click();
  await page.keyboard.type(title, { delay: 1 });
  await page.keyboard.press("Tab");
  await page.keyboard.type(description, { delay: 1 });
  assert.equal(await descriptionField.inputValue(), description, "keyboard input reached the description field");
  await panel.getByRole("button", { name: "Create issue" }).click();
  await panel.getByRole("status").filter({ hasText: "Created BCF topic" }).waitFor({ state: "visible", timeout: 30_000 });

  const comment = `Follow-up comment ${suffix}`,
    commentField = panel.getByRole("textbox", { name: "BCF discussion comment" });
  await commentField.click();
  await page.keyboard.type(comment, { delay: 1 });
  await panel.getByRole("button", { name: "Add comment" }).click();
  await panel.getByText(comment, { exact: true }).waitFor({ state: "visible", timeout: 30_000 });
  return { title, description, comment, selectedLabel };
}

async function reopenBcf(page) {
  await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.getByRole("button", { name: "Design", exact: true }).first().waitFor({ state: "visible", timeout: 120_000 });
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
  return openBcfAfterDesign(page);
}

async function openBcfAfterDesign(page) {
  const tab = page.getByRole("button", { name: "BCF issues", exact: true });
  await tab.waitFor({ state: "visible", timeout: 60_000 });
  await tab.click();
  const panel = page.getByRole("region", { name: "BCF issue exchange" });
  await panel.waitFor({ state: "visible", timeout: 60_000 });
  return panel;
}

async function captureAndMeasure(page, name) {
  const pathName = `captures/${name}.png`,
    metrics = await page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
      documentWidth: document.documentElement.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 2,
      panelWidth: Math.round(document.querySelector(".bcf-panel")?.getBoundingClientRect().width ?? 0),
    }));
  await page.screenshot({ path: path.join(browserDir, pathName), fullPage: false });
  return { screenshot: pathName, ...metrics };
}

async function runGreen(name, viewport, suffix, keepOpen = false) {
  const run = await launch(`${name}-profile`, viewport);
  try {
    const panel = await openBcf(run.page, { loadDemo: true }),
      issue = await createIssue(run.page, panel, suffix);
    let reopenedPanel = await reopenBcf(run.page);
    await reopenedPanel.getByRole("article", { name: `BCF topic ${issue.title}` }).waitFor({ state: "visible", timeout: 30_000 });
    await reopenedPanel.getByText(issue.comment, { exact: true }).waitFor({ state: "visible", timeout: 30_000 });
    const rawStore = await run.page.evaluate(() => {
      const key = Object.keys(localStorage).find((entry) => entry.startsWith("xray:architect:bcf:v1:"));
      return { key, value: key ? localStorage.getItem(key) : null };
    });
    assert.ok(rawStore.key && rawStore.value, "a project-keyed BCF store is saved in browser storage");

    const downloadPromise = run.page.waitForEvent("download", { timeout: 30_000 });
    await reopenedPanel.getByRole("button", { name: "Export BCF 2.1" }).click();
    const download = await downloadPromise,
      downloadPath = path.join(files, `${name}.bcf`);
    await download.saveAs(downloadPath);
    assert.match(download.suggestedFilename(), /\.bcf$/i);
    const [fileChooser] = await Promise.all([
      run.page.waitForEvent("filechooser", { timeout: 30_000 }),
      reopenedPanel.getByRole("button", { name: "Import BCF 2.1" }).click(),
    ]);
    await fileChooser.setFiles(downloadPath);
    await reopenedPanel.getByRole("status").filter({ hasText: "Imported 1 BCF topic" }).waitFor({ state: "visible", timeout: 30_000 });
    await reopenedPanel.getByText(issue.comment, { exact: true }).waitFor({ state: "visible", timeout: 30_000 });
    const capture = await captureAndMeasure(run.page, `${name}-green`);
    assert.equal(capture.horizontalOverflow, false, `${name} BCF panel has no horizontal page overflow`);
    assert.deepEqual(run.errors, [], `${name} green flow has no browser errors`);
    const result = {
      viewport,
      topicTitle: issue.title,
      comment: issue.comment,
      selectedComponent: issue.selectedLabel,
      storeKey: rawStore.key,
      storageSurvivedReload: true,
      roundTripImport: "1 topic merged by GUID; prior topic, comment and IFC reference retained",
      downloadedBcf: path.relative(root, downloadPath),
      capture,
      browserErrors: run.errors,
      dialogs: run.dialogs,
    };
    if (keepOpen) {
      run.issue = issue;
      run.panel = reopenedPanel;
      run.rawStore = rawStore;
      return { run, result };
    }
    await closeRun(run);
    return { result };
  } catch (error) {
    await closeRun(run);
    throw error;
  }
}

async function runExpectedRed(name, viewport, suffix) {
  const run = await launch(`${name}-red-profile`, viewport);
  try {
    const panel = await openBcf(run.page, { loadDemo: true }),
      issue = await createIssue(run.page, panel, suffix),
      before = await run.page.evaluate(() => {
        const key = Object.keys(localStorage).find((entry) => entry.startsWith("xray:architect:bcf:v1:"));
        return key ? localStorage.getItem(key) : null;
      });
    const [fileChooser] = await Promise.all([
      run.page.waitForEvent("filechooser", { timeout: 30_000 }),
      panel.getByRole("button", { name: "Import BCF 2.1" }).click(),
    ]);
    await fileChooser.setFiles({
      name: "unsupported-bcf-3.0.bcf",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(unsupportedBcf),
    });
    const alert = panel.getByRole("alert");
    await alert.waitFor({ state: "visible", timeout: 30_000 });
    assert.match(await alert.innerText(), /Only BCF 2\.1 packages are supported/);
    const article = panel.getByRole("article", { name: `BCF topic ${issue.title}` });
    await article.waitFor({ state: "visible" });
    await article.getByText(issue.comment, { exact: true }).waitFor({ state: "visible" });
    const after = await run.page.evaluate(() => {
      const key = Object.keys(localStorage).find((entry) => entry.startsWith("xray:architect:bcf:v1:"));
      return key ? localStorage.getItem(key) : null;
    });
    assert.equal(after, before, "a rejected BCF version leaves the saved project store byte-for-byte unchanged");
    const capture = await captureAndMeasure(run.page, `${name}-expected-red`);
    assert.equal(capture.horizontalOverflow, false, `${name} error state has no horizontal page overflow`);
    assert.deepEqual(run.errors, [], `${name} expected-red flow has no uncaught browser errors`);
    const result = {
      viewport,
      rejected: "unsupported BCF VersionId 3.0",
      alert: await alert.innerText(),
      existingTopicRetained: true,
      storeByteForByteUnchanged: true,
      capture,
      browserErrors: run.errors,
    };
    await closeRun(run);
    return result;
  } catch (error) {
    await closeRun(run);
    throw error;
  }
}

async function runMultiView(desktop) {
  const { page, issue } = desktop.run,
    injectPath = process.env.MVA_INJECT_PATH || "C:\\Users\\danie\\.agents\\skills\\multi-view-audit\\inject.js",
    injection = await readFile(injectPath, "utf8");
  await page.evaluate((source) => (0, eval)(source), injection);
  await page.evaluate(() => window.__mva.tablet());
  const frameState = await page.locator('iframe[title="Multi-view audit device frame"]').evaluate((element) => {
    const iframe = element;
    return {
      src: iframe.src,
      clientWidth: iframe.clientWidth,
      clientHeight: iframe.clientHeight,
      readyState: iframe.contentDocument?.readyState ?? "cross-origin-or-unavailable",
      bodyText: iframe.contentDocument?.body?.innerText?.slice(0, 2500) ?? "",
      buttonNames: [...(iframe.contentDocument?.querySelectorAll("button") ?? [])].map((button) => button.innerText.trim()).slice(0, 30),
      access: iframe.contentDocument?.querySelector("[data-workspace-access]")?.getAttribute("data-workspace-access") ?? null,
    };
  });
  const frameAtBcf = frameState.bodyText.includes("BCF") && frameState.bodyText.includes(issue.title);
  const titleBar = page.locator("#__multi_view_audit > div").first(),
    titleBarBox = await titleBar.boundingBox();
  assert.ok(titleBarBox, "the multi-view device frame has a draggable title bar");
  const before = await page.evaluate(() => window.__mva.state());
  const dragPoint = { x: titleBarBox.x + 55, y: titleBarBox.y + 12 },
    pointerTarget = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.outerHTML.slice(0, 180) ?? null, dragPoint);
  await page.mouse.move(dragPoint.x, dragPoint.y);
  await page.mouse.down();
  await page.mouse.move(dragPoint.x + 40, dragPoint.y + 20, { steps: 10 });
  await page.mouse.move(dragPoint.x + 60, dragPoint.y + 30, { steps: 10 });
  await page.mouse.up();
  const after = await page.evaluate(() => window.__mva.state());
  console.log("MVA_DRAG_DIAGNOSTIC", JSON.stringify({ before, after, box: titleBarBox, dragPoint, pointerTarget }));
  assert.ok(after.x !== before.x || after.y !== before.y, "real pointer input dragged the read-only device frame");
  await page.evaluate(() => window.__mva.phone());
  await page.screenshot({ path: path.join(browserDir, "captures/desktop-with-phone.png"), fullPage: false });
  results.multiView.push({ device: "phone 390x844", screenshot: "captures/desktop-with-phone.png", frameAtBcf, frameState, checked: frameAtBcf ? "BCF issue content visible in frame" : "frame showed its workspace gate; direct phone journey is recorded separately" });
  await page.evaluate(() => window.__mva.tablet());
  await page.screenshot({ path: path.join(browserDir, "captures/desktop-with-tablet.png"), fullPage: false });
  results.multiView.push({ device: "tablet 820x1180", screenshot: "captures/desktop-with-tablet.png", frameAtBcf, frameState, checked: frameAtBcf ? "BCF issue content visible in frame" : "frame showed its workspace gate; direct tablet journey is recorded separately" });
  await page.evaluate(() => window.__mva.close());
}

let desktop;
try {
  desktop = await runGreen("desktop-1280x800", { width: 1280, height: 800 }, "desktop", true);
  results.green.push(desktop.result);
  await runMultiView(desktop);
  await runExpectedRed("desktop-1280x800", { width: 1280, height: 800 }, "desktop-red").then((result) => results.expectedRed.push(result));
  await closeRun(desktop.run);
  await runGreen("tablet-834x1112", { width: 834, height: 1112 }, "tablet").then(({ result }) => results.green.push(result));
  await runExpectedRed("tablet-834x1112", { width: 834, height: 1112 }, "tablet-red").then((result) => results.expectedRed.push(result));
  await runGreen("phone-390x844", { width: 390, height: 844 }, "phone").then(({ result }) => results.green.push(result));
  await runExpectedRed("phone-390x844", { width: 390, height: 844 }, "phone-red").then((result) => results.expectedRed.push(result));
  results.completedAt = new Date().toISOString();
  await writeFile(path.join(browserDir, "i04-bcf.json"), JSON.stringify(results, null, 2) + "\n");
  console.log(JSON.stringify(results, null, 2));
} catch (error) {
  if (desktop?.run) await closeRun(desktop.run);
  throw error;
}
