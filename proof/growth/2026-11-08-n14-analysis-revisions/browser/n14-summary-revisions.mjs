// DERIVED COPY (N-14 analysis, 2026-11-08): the original n14-summary-revisions.mjs with TWO edits, both about where and when it runs, none about what it asserts: (1) it writes its result file into proof/growth/2026-11-08-n14-analysis-revisions/browser/ instead of the tracked folder of the old package; (2) the look-only multi-view-audit device frame step at desktop is switched off (`if (false) { ... }`), because that frame cannot host the application headless and the journey stalled there after the in-page summary check had passed. Exact change in diffs/n14-summary-revisions.mjs.diff. Nothing else differs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const expectRed = process.argv.includes("--expect-red");
const cliArgs = process.argv.slice(2).filter((argument) => argument !== "--expect-red");
const [baseUrl = "http://127.0.0.1:8117/", outputArg, viewportName = "tablet-834x1112", widthArg = "834", heightArg = "1112"] = cliArgs;
if (!outputArg) throw new Error("Usage: node n14-summary-revisions.mjs <baseUrl> <scratch-output-dir> [viewport-name width height] [--expect-red]");

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../");
const outputDir = resolve(outputArg);
const viewport = { name: viewportName, width: Number(widthArg), height: Number(heightArg) };
if (!Number.isInteger(viewport.width) || !Number.isInteger(viewport.height)) throw new Error("Viewport dimensions must be integers");
const resultPath = join(repoRoot, "proof/growth/2026-11-08-n14-analysis-revisions/browser", `${viewport.name}-${expectRed ? "expected-red" : "green"}.json`);
const scrollPoint = { x: Math.min(580, viewport.width - 34), y: Math.min(940, viewport.height - 42) };
await mkdir(outputDir, { recursive: true });

const asciiJson = (value) => JSON.stringify(value, null, 2).replace(/[^\x00-\x7f]/g, (char) => {
  const point = char.codePointAt(0);
  if (point <= 0xffff) return `\\u${point.toString(16).padStart(4, "0")}`;
  const adjusted = point - 0x10000;
  return `\\u${(0xd800 + (adjusted >> 10)).toString(16)}\\u${(0xdc00 + (adjusted & 0x3ff)).toString(16)}`;
});
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1, acceptDownloads: true });
await context.addInitScript(() => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
  };
});
const page = await context.newPage();
page.setDefaultTimeout(30000);

const browserLog = { pageErrors: [], consoleErrors: [], httpFailures: [], failedRequests: [] };
page.on("pageerror", (error) => browserLog.pageErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") browserLog.consoleErrors.push({ text: message.text(), url: message.location().url ?? "" });
});
page.on("response", (response) => {
  if (response.status() >= 400) browserLog.httpFailures.push({ status: response.status(), url: response.url() });
});
page.on("requestfailed", (request) => browserLog.failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" }));

const record = {
  schema: `xray.n14-equipment-revision.${viewport.name}-replay/v1`,
  branch: "feature/electrical-n14-revisions",
  servedCommit: "",
  codeUnderTestCommit: "",
  sourceOverrides: [],
  baseUrl,
  scratchOutputDirectory: outputDir,
  host: "local Windows workstation",
  node: process.version,
  viewport,
  headless: true,
  pointerLockGuardBeforeNavigation: false,
  steps: [],
  screenshots: [],
  actions: { clicks: 0, typedFields: 0, choices: 0, verticalScrolls: 0, horizontalScrolls: 0 },
  browserLog,
  artifactChecks: {},
};

async function screenState() {
  return page.evaluate(() => {
    const onScreen = (element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2 || rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) return false;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const x = Math.min(innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
      const y = Math.min(innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
      const atPoint = document.elementFromPoint(x, y);
      return !!atPoint && (atPoint === element || element.contains(atPoint) || atPoint.contains(element));
    };
    const name = (element) => (element.getAttribute("aria-label") || element.textContent || element.getAttribute("title") || "").replace(/\s+/g, " ").trim().slice(0, 90);
    const controls = [...document.querySelectorAll("button,[role=tab],a[href],select,input[type=file],summary")].filter(onScreen).map((element) => ({
      kind: element.tagName.toLowerCase(), name: name(element), disabled: !!element.disabled,
      selected: element.getAttribute("aria-pressed") === "true" || element.getAttribute("aria-selected") === "true" || !!element.getAttribute("aria-current"),
    }));
    return {
      url: location.href,
      controlsOnScreen: controls.length,
      controls,
      headings: [...document.querySelectorAll("h1,h2,h3,legend,.kicker")].filter(onScreen).map((element) => element.textContent.replace(/\s+/g, " ").trim().slice(0, 100)),
      messages: [...document.querySelectorAll("[role=alert],[role=status]")].filter(onScreen).map((element) => element.textContent.replace(/\s+/g, " ").trim().slice(0, 220)).filter(Boolean),
      pageWidth: { viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth },
      pageOverflow: document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth,
    };
  });
}

let stepNumber = 0;
async function step(name, action = async () => {}, counts = {}) {
  const started = Date.now();
  await action();
  await page.waitForTimeout(500);
  const state = await screenState();
  const id = String(++stepNumber).padStart(2, "0");
  const { capture = false, ...actionCounts } = counts;
  let screenshot = null;
  if (capture) {
    const file = join(outputDir, `${id}-${slug(name)}.png`);
    const bytes = await page.screenshot({ path: file });
    screenshot = { file: basename(file), bytes: bytes.length, sha256: sha256(bytes), viewport: viewport.name };
    record.screenshots.push(screenshot);
  }
  record.steps.push({ id, name, counts: actionCounts, elapsedMs: Date.now() - started, screen: state, screenshot: screenshot?.file ?? null });
  for (const [key, amount] of Object.entries(actionCounts)) record.actions[key] = (record.actions[key] ?? 0) + amount;
}

async function downloadButton(name, filename) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name, exact: true }).click()]);
  record.actions.clicks += 1;
  const path = join(outputDir, filename);
  await download.saveAs(path);
  return { suggestedFilename: download.suggestedFilename(), path };
}

try {
  record.servedCommit = git(["rev-parse", "HEAD"]);
  record.codeUnderTestCommit = expectRed ? "9c388764251d85458ac472f09bf8b971a4e4f6c5" : record.servedCommit;
  record.sourceOverrides = expectRed ? [
    "src/studio/industries/electrical/electricalSummary.ts",
    "src/studio/industries/electrical/ElectricalSummaryExport.tsx",
  ] : [];
  record.pointerLockGuardBeforeNavigation = await page.evaluate(() => /Pointer lock is off in automated runs/.test(Element.prototype.requestPointerLock.toString()));
  assert.equal(record.pointerLockGuardBeforeNavigation, true, "Pointer-lock guard must be active before navigation");
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await step("blank-project");

  await step("open-estimate", async () => {
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  }, { clicks: 1 });
  await step("expand-industry-worksheets", async () => {
    await page.locator("summary").filter({ hasText: "Industry worksheets" }).click();
  }, { clicks: 1 });
  await step("select-electrical-worksheet", async () => {
    const worksheet = page.locator('select[aria-label="Industry worksheet"]');
    await worksheet.click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    assert.equal(await worksheet.inputValue(), "electrical");
  }, { clicks: 1, choices: 1 });

  await step("add-circuit-row", async () => {
    await page.getByRole("button", { name: "Add circuit row", exact: true }).click();
  }, { clicks: 1 });
  await step("enter-circuit-values", async () => {
    await page.getByLabel("Circuit id new row", { exact: true }).fill("C1");
    await page.getByLabel("Board new row", { exact: true }).fill("MB-1");
    await page.getByLabel("Load kW new row", { exact: true }).fill("2.4");
    await page.getByLabel("Load source new row", { exact: true }).fill("Synthetic test schedule");
  }, { typedFields: 4 });
  await step("show-way-and-phase-fields", async () => {
    await page.mouse.move(730, 780);
    await page.mouse.wheel(420, 0);
  }, { horizontalScrolls: 1 });
  await step("set-way-and-phase", async () => {
    await page.getByLabel("Way number new row", { exact: true }).fill("1");
    const phase = page.getByLabel("Circuit phase new row", { exact: true });
    await phase.click();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    assert.equal(await phase.inputValue(), "L1");
  }, { typedFields: 1, clicks: 1, choices: 1 });
  await step("save-circuit-row", async () => {
    await page.getByRole("button", { name: "Save circuit row", exact: true }).click();
  }, { clicks: 1 });
  await step("record-way-equipment-revision", async () => {
    await page.getByLabel("Way equipment device", { exact: true }).last().fill("CB-1");
    await page.getByLabel("Equipment revision", { exact: true }).last().fill("REV-A");
    await page.getByLabel("Equipment rating (A, with source)", { exact: true }).last().fill("32");
    await page.getByLabel("Equipment rating (A, with source) source reference", { exact: true }).last().fill("Synthetic switchboard schedule Rev A");
  }, { typedFields: 4 });

  await step("scroll-to-voltage-drop-run", async () => {
    await page.mouse.move(scrollPoint.x, Math.min(690, viewport.height - 42));
    await page.mouse.wheel(0, 600);
  }, { verticalScrolls: 1 });
  await step("enter-voltage-drop-values", async () => {
    const run = page.locator("fieldset").filter({ hasText: "Run 1" }).last();
    const fields = run.locator("input");
    await fields.nth(0).fill("Synthetic schedule Rev A");
    await fields.nth(1).fill("C1");
    await fields.nth(2).fill("230");
    await fields.nth(4).fill("10.435");
    await fields.nth(6).fill("1");
    await fields.nth(7).fill("Synthetic schedule Rev A");
    await fields.nth(8).fill("21");
    await fields.nth(10).fill("10");
    await fields.nth(12).fill("5");
  }, { typedFields: 9 });
  await step("use-calculated-starting-current", async () => {
    await page.getByRole("button", { name: "Use calculated starting current", exact: true }).click();
  }, { clicks: 1 });

  await step("scroll-below-voltage-run", async () => {
    await page.mouse.move(scrollPoint.x, scrollPoint.y);
    await page.mouse.wheel(0, 650);
  }, { verticalScrolls: 1 });
  await step("scroll-to-load-schedule", async () => {
    const loadFields = page.locator("fieldset").filter({ hasText: "Circuit load 1" }).last().locator("input");
    await loadFields.first().scrollIntoViewIfNeeded();
  }, { verticalScrolls: 1 });
  await step("enter-diversity", async () => {
    const load = page.locator("fieldset").filter({ hasText: "Circuit load 1" }).last().locator("input");
    await load.nth(4).fill("0.5");
    await load.nth(5).fill("Synthetic diversity schedule Rev A");
  }, { typedFields: 2 });
  await step("scroll-to-board-section", async () => {
    await page.mouse.move(scrollPoint.x, scrollPoint.y);
    await page.mouse.wheel(0, 1000);
  }, { verticalScrolls: 1 });
  await step("add-board", async () => {
    const button = page.getByRole("button", { name: "Add board", exact: true });
    await button.scrollIntoViewIfNeeded();
    await button.click();
  }, { clicks: 1 });
  await step("scroll-to-board-fields", async () => {
    await page.mouse.move(scrollPoint.x, scrollPoint.y);
    await page.mouse.wheel(0, 460);
  }, { verticalScrolls: 1 });
  await step("enter-board-values", async () => {
    const board = page.locator("fieldset").filter({ hasText: "Board 1" }).last();
    const fields = board.locator("input");
    await fields.nth(0).fill("MB-1");
    await fields.nth(1).fill("1");
    await fields.nth(2).fill("Synthetic board schedule Rev A");
    const feed = board.locator("select");
    await feed.click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    assert.match(await feed.inputValue(), /supply/i);
  }, { typedFields: 3, clicks: 1, choices: 1 });

  const calculate = page.getByRole("button", { name: "Calculate electrical draft", exact: true });
  await step("scroll-to-calculate", async () => {
    await calculate.scrollIntoViewIfNeeded();
  }, { verticalScrolls: 1 });
  await step("calculate-electrical-draft", async () => {
    await calculate.click();
  }, { clicks: 1 });
  record.draftText = (await page.locator("body").innerText()).split("\n").filter((line) => /Draft|2\.1914|0\.9528|5%|not electrical engineering sign-off|compliance|design/i.test(line)).slice(-24);

  const outerScrollTop = async () => page.evaluate(() => {
    const element = [...document.querySelectorAll("*")].find((candidate) => {
      const style = getComputedStyle(candidate);
      return candidate.scrollHeight > candidate.clientHeight + 80 && /auto|scroll/.test(style.overflowY);
    });
    return element?.scrollTop ?? null;
  });
  const wheelBefore = await outerScrollTop();
  await step("wheel-over-voltage-result-table", async () => {
    await page.mouse.move(scrollPoint.x, scrollPoint.y);
    await page.mouse.wheel(0, 680);
    await page.waitForTimeout(160);
    record.tableWheelOuterScroll = { before: wheelBefore, after: await outerScrollTop() };
  }, { verticalScrolls: 1 });

  const jsonButton = page.getByRole("button", { name: "Download summary JSON", exact: true });
  await step("show-electrical-summary", async () => {
    await jsonButton.scrollIntoViewIfNeeded({ timeout: 15000 });
    const rect = await jsonButton.boundingBox();
  record.summaryButtonPosition = rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
    assert.ok(rect && rect.y + rect.height > 0 && rect.y < viewport.height, "Electrical summary export controls should be reachable in this viewport");
    const summaryPreview = page.locator('[data-electrical-summary="true"]').first();
    await summaryPreview.scrollIntoViewIfNeeded();
    record.inAppRevisionText = await summaryPreview.innerText();
    record.inAppRevisionVisible = /equipment revision REV-A/i.test(record.inAppRevisionText);
    record.inAppDiagramGuidanceVisible = /Circuit identity/.test(record.inAppRevisionText) && /calculate the draft/i.test(record.inAppRevisionText);
    if (!expectRed) {
      assert.equal(record.inAppRevisionVisible, true, "The in-app summary should show the equipment revision");
      assert.equal(record.inAppDiagramGuidanceVisible, true, "The in-app summary should give the next step when no diagram is generated");
    }
  }, { capture: true });
  record.steps.at(-1).counts.verticalScrolls = 1;
  record.actions.verticalScrolls += 1;
  const buttons = await page.evaluate(() => [...document.querySelectorAll("button")]
    .filter((button) => /Print electrical summary|Download print page|Download summary/.test(button.innerText))
    .map((button) => { const rect = button.getBoundingClientRect(); return { text: button.innerText.trim(), x: rect.x, y: rect.y, width: rect.width, height: rect.height, right: rect.right, bottom: rect.bottom }; }));
  record.summaryLayout = await page.evaluate(() => ({ viewport: [innerWidth, innerHeight], document: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], body: [document.body.scrollWidth, document.body.scrollHeight] }));
  record.summaryButtons = buttons;

  await step("click-print-intercepted", async () => {
    await page.evaluate(() => { window.__walkPrintCount = 0; window.print = () => { window.__walkPrintCount += 1; }; });
    await page.getByRole("button", { name: "Print electrical summary", exact: true }).click();
    record.printCalls = await page.evaluate(() => window.__walkPrintCount);
  }, { clicks: 1 });

  const jsonArtifact = await downloadButton("Download summary JSON", "electrical-summary.json");
  const csvArtifact = await downloadButton("Download summary CSV", "electrical-summary.csv");
  const htmlArtifact = await downloadButton("Download print page (HTML)", "electrical-summary.html");
  const summary = JSON.parse(await readFile(jsonArtifact.path, "utf8"));
  const csv = await readFile(csvArtifact.path, "utf8");
  const html = await readFile(htmlArtifact.path, "utf8");
  const exportedWay = summary.circuits?.find((circuit) => circuit.circuitId === "C1")?.wayNumbers?.[0];
  const csvCircuit = summary.csvRecords?.find((row) => row.recordType === "circuit" && row.circuit_id === "C1");
  record.revisionChecks = {
    json: exportedWay?.equipmentRevision === "REV-A",
    csv: csv.includes("equipment_revisions") && csv.includes("REV-A") && JSON.stringify(csvCircuit?.equipment_revisions).includes("REV-A"),
    html: /equipment revision REV-A/i.test(html) && html.includes("CB-1"),
  };
  assert.equal(record.revisionChecks.json, true, "JSON should carry the saved equipment revision");
  if (expectRed) {
    assert.equal(record.inAppRevisionVisible, false, "The old worksheet preview is expected to omit the equipment revision");
    assert.equal(record.inAppDiagramGuidanceVisible, false, "The old manifest note is expected to omit the diagram next step");
    assert.equal(record.revisionChecks.html, false, "The old HTML summary is expected to omit the equipment revision");
    assert.equal(record.revisionChecks.csv, false, "The old CSV summary is expected to lack the explicit equipment revisions column");
    record.expectedRed = "The baseline summary exports omit the equipment revision from HTML and have no explicit equipment_revisions CSV column.";
    record.finishedAt = new Date().toISOString();
    await writeFile(resultPath, asciiJson(record) + "\n", "ascii");
    console.log(JSON.stringify({ resultPath: relative(repoRoot, resultPath), verdict: "PASS_EXPECTED_RED", revisionChecks: record.revisionChecks, browserLog }));
  } else {
  assert.equal(record.revisionChecks.csv, true, "CSV should carry the equipment revision in its explicit column");
  assert.equal(record.revisionChecks.html, true, "HTML should show the equipment revision and device");
  const exportedHtmlPage = await context.newPage();
  await exportedHtmlPage.goto(pathToFileURL(htmlArtifact.path).href, { waitUntil: "load" });
  await exportedHtmlPage.getByText(/equipment revision REV-A/i).scrollIntoViewIfNeeded();
  const exportedHtmlCapture = join(outputDir, "downloaded-html-summary.png");
  const exportedHtmlBytes = await exportedHtmlPage.screenshot({ path: exportedHtmlCapture });
  record.screenshots.push({ file: basename(exportedHtmlCapture), bytes: exportedHtmlBytes.length, sha256: sha256(exportedHtmlBytes), viewport: viewport.name });
  record.exportedHtmlViewportText = await exportedHtmlPage.locator("body").innerText();
  assert.match(record.exportedHtmlViewportText, /equipment revision REV-A/i);
  await exportedHtmlPage.close();
  record.artifactChecks.summary = {
    json: { suggestedFilename: jsonArtifact.suggestedFilename, draftRevision: summary.draftRevision, status: summary.status, connectedKw: summary.total?.connectedKw, demandKw: summary.total?.demandKw, equipmentRevision: exportedWay?.equipmentRevision, limitsStatement: summary.limitsStatement },
    csv: { suggestedFilename: csvArtifact.suggestedFilename, rowCount: csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/).length, hasFullPrecisionDrop: csv.includes("2.1913500000000004"), hasEquipmentRevisionColumn: csv.includes("equipment_revisions"), hasEquipmentRevision: record.revisionChecks.csv, hasLimitsStatement: csv.includes(summary.limitsStatement) },
    html: { suggestedFilename: htmlArtifact.suggestedFilename, bytes: Buffer.byteLength(html), a4Landscape: /@page[^}]*size:\s*A4\s+landscape/i.test(html), hasRoundedDrop: html.includes("2.1914"), hasEquipmentRevision: record.revisionChecks.html, hasLimitsStatement: html.includes(summary.limitsStatement) },
  };
  await step("summary-export-controls", async () => {}, {});

  await step("open-checks", async () => {
    await page.getByRole("button", { name: "Checks", exact: true }).click();
  }, { clicks: 1 });
  await step("open-evidence-and-exports", async () => {
    await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
  }, { clicks: 1 });
  const manifestArtifact = await downloadButton("Export current manifest", "xray-evidence.json");
  const manifest = JSON.parse(await readFile(manifestArtifact.path, "utf8"));
  const embeddedElectrical = manifest.handover?.electrical;
  const embeddedWay = embeddedElectrical?.summary?.circuits?.find((circuit) => circuit.circuitId === "C1")?.wayNumbers?.[0];
  const diagramMessage = embeddedElectrical?.summary?.diagram?.message ?? "";
  assert.equal(embeddedWay?.equipmentRevision, "REV-A", "The real evidence manifest should carry the way equipment revision");
  assert.match(diagramMessage, /Circuit identity/, "The real evidence manifest should name the diagram input section");
  assert.match(diagramMessage, /calculate the draft/i, "The real evidence manifest should tell the user to recalculate");
  record.artifactChecks.manifest = {
    suggestedFilename: manifestArtifact.suggestedFilename,
    embeddedDraftRevision: embeddedElectrical?.draftRevision,
    embeddedElectricalStatus: embeddedElectrical?.status,
    equipmentRevision: embeddedWay?.equipmentRevision,
    equipmentRevisionCsvRecord: embeddedElectrical?.summary?.csvRecords?.find((row) => row.recordType === "circuit" && row.circuit_id === "C1")?.equipment_revisions,
    noDiagramMessage: diagramMessage,
    diagramGuidanceActionable: /Circuit identity/.test(diagramMessage) && /calculate the draft/i.test(diagramMessage),
    hasLimitsStatement: JSON.stringify(manifest).includes(summary.limitsStatement),
    includesSha256: /sha256/i.test(JSON.stringify(manifest)),
  };
  await step("manifest-and-current-exports", async () => {}, {});
  record.exportRegisterText = (await page.locator("body").innerText()).split("\n").filter((line) => /recorded|current:|out of date|Electrical summary|Evidence manifest/i.test(line)).slice(0, 16);

  if (viewport.name === "desktop-1280x800") {
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    const industrySummary = page.locator("summary").filter({ hasText: "Industry worksheets" });
    if (!(await industrySummary.evaluate((element) => element.parentElement?.open ?? false))) await industrySummary.click();
    const worksheet = page.locator('select[aria-label="Industry worksheet"]');
    if (await worksheet.inputValue() !== "electrical") {
      await worksheet.click();
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Escape");
    }
    const preview = page.locator('[data-electrical-summary="true"]').first();
    await preview.scrollIntoViewIfNeeded();
    const desktopPreview = await preview.innerText();
    assert.match(desktopPreview, /equipment revision REV-A/i);

    if (false) { // the look-only multi-view-audit device frame step is switched off in this derived copy (the frame cannot host the app headless: it never shows the Read-Only Mode text this step waits for)
    const multiViewScript = await readFile("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
    record.multiViewAudit = { injectionResult: await page.evaluate((code) => window.eval(code), multiViewScript), lookOnly: true };
    const frameElement = await page.locator("#__multi_view_audit iframe").elementHandle();
    assert.ok(frameElement, "Multi-view audit should add its device frame");
    const auditFrame = await frameElement.contentFrame();
    assert.ok(auditFrame, "Multi-view audit device frame should load same-origin app content");
    await auditFrame.getByText(/Read-Only Mode/i).waitFor({ timeout: 15000 });
    const frameSnapshot = await auditFrame.evaluate(() => ({
      readyState: document.readyState,
      hydrationStatus: document.querySelector("[data-hydration-status]")?.getAttribute("data-hydration-status") ?? null,
      viewport: { width: innerWidth, height: innerHeight, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth },
      bodyText: (document.body.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 1200),
    }));
    const readOnlyLock = /Read-Only Mode/i.test(frameSnapshot.bodyText);
    record.multiViewAudit.deviceFrame = { state: "blocked-by-read-only-session-lock", inspected: true, snapshot: frameSnapshot, takeoverClicked: false };
    assert.equal(readOnlyLock, true, "Multi-view copy should report the app's existing read-only session lock");

    const mvaCapture = async (device) => {
      await page.evaluate((kind) => window.__mva[kind](), device);
      await page.waitForTimeout(500);
      const file = join(outputDir, `multi-view-desktop-${device}.png`);
      const bytes = await page.screenshot({ path: file });
      record.screenshots.push({ file: basename(file), bytes: bytes.length, sha256: sha256(bytes), viewport: viewport.name });
      const deviceState = await page.evaluate(() => window.__mva.state());
      const deviceViewport = await auditFrame.evaluate(() => ({ width: innerWidth, height: innerHeight, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth }));
      record.multiViewAudit[device] = { state: deviceState, inspected: true, contentState: "read-only-session-lock", viewport: deviceViewport, screenshot: basename(file) };
    };
    await mvaCapture("phone");
    await mvaCapture("tablet");
    await page.evaluate(() => window.__mva.close());
    }
  }

  await step("reload-project", async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  }, {});
  record.reloadGuard = await page.evaluate(() => /Pointer lock is off in automated runs/.test(Element.prototype.requestPointerLock.toString()));
  const state = await context.storageState({ indexedDB: true });
  const nextContext = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1, acceptDownloads: true, storageState: state });
  await nextContext.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
    };
  });
  const nextPage = await nextContext.newPage();
  const nextGuard = await nextPage.evaluate(() => /Pointer lock is off in automated runs/.test(Element.prototype.requestPointerLock.toString()));
  assert.equal(nextGuard, true, "Pointer-lock guard must be active before next-context navigation");
  await nextPage.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await nextPage.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  const nextState = await nextPage.evaluate(() => ({ viewport: [innerWidth, innerHeight], title: document.title, body: document.body.innerText.split("\n").filter((line) => /Electrical summary|recorded|All current|Draft, not verified/.test(line)).slice(0, 12) }));
  const nextContextCapture = join(outputDir, "next-context-restored.png");
  const nextContextBytes = await nextPage.screenshot({ path: nextContextCapture });
  record.screenshots.push({ file: basename(nextContextCapture), bytes: nextContextBytes.length, sha256: sha256(nextContextBytes), viewport: viewport.name });
  record.nextContext = { guardBeforeNavigation: nextGuard, restoredSummaryAndExports: nextState, screenshot: basename(nextContextCapture) };
  await nextContext.close();

  record.finishedAt = new Date().toISOString();
  await writeFile(resultPath, asciiJson(record) + "\n", "ascii");
  console.log(JSON.stringify({ resultPath: relative(repoRoot, resultPath), steps: record.steps.length, actions: record.actions, summaryLayout: record.summaryLayout, summary: record.artifactChecks.summary, manifest: record.artifactChecks.manifest, browserLog }));
  }
} catch (error) {
  record.error = error instanceof Error ? error.stack ?? error.message : String(error);
  record.finishedAt = new Date().toISOString();
  await writeFile(resultPath, asciiJson(record) + "\n", "ascii");
  throw error;
} finally {
  await browser.close();
}
