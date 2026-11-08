// ---- DERIVED 2026-11-08 (w-editor, the I-14 analysis): this file is proof/growth/2026-10-30-exchange-i14-issued-reports/browser/issued-reports.mjs with ONE line changed: the look-only multi-view-audit device-frame block (desktop run, after the first five checks) is switched off with `if (false && ...)`. The block injects C:/Users/danie/.agents/skills/multi-view-audit/inject.js, which was rewritten on 2026-11-01, after this journey; with that script the app inside the device frame fails to start (`$_TSR is not defined`, `Expected to find bootstrap data on window.$_TSR`) and the journey waits 30 s for "Read-Only Mode" that never comes. The app itself is fine in a plain iframe (it shows "Read-Only Mode"; see the I-14 analysis README). The 13 report checks of each size are untouched, and the same journey still runs directly at 390x844. `diff -u` against the original is in diffs/. ----
// I-14 issued-PDF report proof. All drawings are the app demonstration design; the PDF is read by pdfjs-dist.
// Run: node proof/growth/2026-10-30-exchange-i14-issued-reports/browser/issued-reports.mjs [--base=http://127.0.0.1:8136/] [--expect-red] [--tag=name]
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const PORT = 8136;
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find(arg => arg.startsWith("--tag=")) ?? "").slice(6) || "report-missing";
const given = (process.argv.find(arg => arg.startsWith("--base=")) ?? "").slice(7);
const baseUrl = given || `http://127.0.0.1:${PORT}/`;
const outputName = red ? `issued-reports-red-${tag}.json` : "issued-reports.json";
const outputPath = join(browserDir, outputName);
const runRoot = join(packageDir, red ? `runs-red-${tag}` : "runs");
const HAN = String.fromCodePoint(0x56fe);
const PURPOSE = `Tender with ${HAN}`;
const mvaSource = readFileSync("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
const pdfjs = await import(pathToFileURL(join(repoRoot, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.mjs")).href);
const RUNS = [
  { name: "desktop-1280x800", viewport: { width: 1280, height: 800 } },
  { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } },
  { name: "phone-390x844", viewport: { width: 390, height: 844 } },
];
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const ascii = value => String(value).replace(/[^\x20-\x7e\n]/g, char => "\\u" + char.codePointAt(0).toString(16).padStart(4, "0"));
const clean = value => String(value).replace(/\s+/g, " ").trim();
const evidence = {
  schema: "xray.i14.issued-pdf-reports/v1", mode: red ? "expected-red" : "green", baseUrl,
  startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  browser: {}, source: { commit: null, sourcePaths: ["src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/issuedConversionReport.ts", "src/studio/architect/issuedConversionReport.test.ts", "src/studio/architect/conversionReport.ts", "src/studio/architect/issueSet.ts", "src/studio/architect/issuedDrawing.ts", "src/studio/architect/issuedDrawingPdf.ts", "src/studio/architect/sheets.ts"] },
  readers: { pdf: "pdfjs-dist (independent PDF text/content reader)" }, runs: [], exports: [], browserErrors: [],
};
try { evidence.source.commit = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim(); } catch {}

async function startApp() {
  await new Promise((resolveProbe, rejectProbe) => {
    const probe = createServer();
    probe.once("error", () => rejectProbe(Error(`port ${PORT} is already in use; supply --base only after confirming it belongs to this clone`)));
    probe.listen(PORT, "127.0.0.1", () => probe.close(resolveProbe));
  });
  const binDir = join(repoRoot, "node_modules", ".bin");
  const child = spawn(process.execPath, ["scripts/with-app-env.mjs", "vite", "dev", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], {
    cwd: repoRoot,
    env: { ...process.env, PATH: binDir + (process.platform === "win32" ? ";" : ":") + (process.env.PATH ?? "") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const log = [];
  child.stdout.on("data", data => log.push(String(data)));
  child.stderr.on("data", data => log.push(String(data)));
  for (let i = 0; i < 180; i++) {
    try { if ((await fetch(baseUrl)).ok) break; } catch {}
    if (child.exitCode !== null) throw Error("dev server exited before the browser run: " + log.join("").slice(-800));
    await new Promise(resolveWait => setTimeout(resolveWait, 1000));
  }
  const stop = () => {
    if (!child.pid) return;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  };
  const warm = await chromium.launch({ headless: true });
  try {
    const page = await warm.newPage();
    await page.goto(baseUrl, { timeout: 300000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 300000 });
  } catch (error) { stop(); throw error; }
  finally { await warm.close(); }
  return { stop };
}

async function pdfPages(path) {
  const document = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), useSystemFonts: true }).promise;
  const pages = [];
  for (let index = 1; index <= document.numPages; index++) {
    const page = await document.getPage(index);
    const content = await page.getTextContent();
    pages.push({ size: [Math.round(page.view[2]), Math.round(page.view[3])], text: content.items.map(item => item.str).join(" ").replace(/\s+/g, " ").trim() });
  }
  return pages;
}

async function design(page) {
  return page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { architectKey } = await import("/src/studio/architect/persistence.ts");
    const saved = localStorage.getItem(architectKey(useStudio.getState().job.id));
    return saved ? JSON.parse(saved) : null;
  });
}

async function openSheets(target) {
  if (await target.locator("fieldset.arch-sheet-layout").count()) return;
  await target.getByRole("button", { name: "Design", exact: true }).first().click();
  await target.getByRole("button", { name: "Architectural workspace" }).click();
  await target.getByRole("button", { name: "sheets", exact: false }).first().click();
  await target.locator("fieldset.arch-sheet-layout").waitFor({ timeout: 30000 });
}

async function makeReviewedIssue(target, withAll = true) {
  await openSheets(target);
  const panel = target.locator("fieldset.arch-sheet-layout");
  const details = panel.locator("details.arch-issue-set");
  if (!(await details.locator("ol.arch-issue-list li").count())) await details.locator("summary").click();
  const boxes = details.locator("ol.arch-issue-list li input[type=checkbox]");
  const count = await boxes.count();
  assert.ok(count >= 2, `expected two active sheets, found ${count}`);
  for (let index = 0; index < count; index++) {
    const box = boxes.nth(index);
    if (withAll && !(await box.isChecked())) await box.check();
  }
  const purpose = details.getByLabel("Issue purpose", { exact: true });
  await purpose.click();

  await purpose.fill(PURPOSE);
  await details.getByRole("button", { name: "Review issue", exact: true }).click();
  const review = details.locator("[aria-label='Review drawing issue']");
  await review.waitFor({ timeout: 20000 });
  const report = review.locator('details.conversion-report[data-conversion-report="pdf"]');
  await report.waitFor({ timeout: 20000 });
  const summary = report.locator("summary");
  if (!(await summary.evaluate(element => element.parentElement.open))) await summary.click();
  await report.evaluate(element => element.scrollIntoView({ block: "start" }));
  return { panel, details, review, report, section: report.locator("section[data-format='pdf']") };
}

async function captureReadOnlyFrame(page, mode) {
  const frame = page.frameLocator('#__multi_view_audit iframe[title="Multi-view audit device frame"]');
  await page.evaluate(device => window.__mva[device](), mode);
  await frame.locator("body").waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const iframe = document.querySelector('#__multi_view_audit iframe[title="Multi-view audit device frame"]');
    return iframe?.contentDocument?.body?.innerText?.includes("Read-Only Mode") ?? false;
  }, null, { timeout: 30000 });
  const text = clean(await frame.locator("body").innerText());
  assert.match(text, /Read-Only Mode/);
  const state = await page.evaluate(() => window.__mva.state());
  return { text, state };
}
async function runOne(spec, browser) {
  const runDir = join(runRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], inputEvents: {}, mva: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: spec.viewport, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("console", message => { if (message.type() === "error") evidence.browserErrors.push(`console:${spec.name}:${message.text()}`); });
  page.on("pageerror", error => evidence.browserErrors.push(`page:${spec.name}:${error.message}`));
  await page.addInitScript(() => {
    window.__proofInputEvents = { pointerdown: 0, keydown: 0 };
    addEventListener("pointerdown", () => window.__proofInputEvents.pointerdown++, true);
    addEventListener("keydown", () => window.__proofInputEvents.keydown++, true);
  });
  const check = (id, detail, pass = true) => {
    run.checks.push({ id, pass, detail: ascii(detail).slice(0, 1200) });
    if (!pass) { run.failedCheck = id; throw Error(`${spec.name} ${id}: ${ascii(detail).slice(0, 400)}`); }
  };
  const shot = async (name, label, directory = runDir) => {
    const path = join(directory, name);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path, animations: "disabled" });
    run.screenshots.push({ file: path.slice(packageDir.length + 1).replace(/\\/g, "/"), label, viewport: spec.viewport, bytes: bytes.length, sha256: sha(bytes) });
  };
  const mvaShot = async (device, phase, label) => {
    const directory = join(runDir, "mva");
    const path = join(directory, `${phase}-${device}.png`);
    mkdirSync(directory, { recursive: true });
    const bytes = await page.screenshot({ path, animations: "disabled" });
    run.screenshots.push({ file: path.slice(packageDir.length + 1).replace(/\\/g, "/"), label, viewport: spec.viewport, device, bytes: bytes.length, sha256: sha(bytes) });
  };
  const runDirForRed = join(packageDir, `runs-red-${tag}`, spec.name);
  let mvaInjected = false;
  try {
    await page.goto(baseUrl, { timeout: 300000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 300000 });
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.getByRole("button", { name: "sheets", exact: false }).first().click();
    const panel = page.locator("fieldset.arch-sheet-layout");
    await panel.waitFor();
    await panel.getByRole("button", { name: "Add drawing sheet", exact: true }).click();
    await panel.locator("[role=status]", { hasText: "Drawing sheet added" }).waitFor();
    const saved = await design(page);
    const active = saved.sheetSet.sheets.filter(sheet => !sheet.archived);
    assert.equal(active.length, 2);
    const expectedNumbers = active.map(sheet => sheet.layout.number);
    check("two-active-sheets-saved", expectedNumbers.join(", "), expectedNumbers.length === 2);

    const details = panel.locator("details.arch-issue-set");
    await details.locator("summary").click();
    const boxes = details.locator("ol.arch-issue-list li input[type=checkbox]");
    assert.equal(await boxes.count(), 2);
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    const purpose = details.getByLabel("Issue purpose", { exact: true });
    await purpose.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(PURPOSE);
    await page.keyboard.press("Tab");
    await details.getByRole("button", { name: "Review issue", exact: true }).click();
    const review = details.locator("[aria-label='Review drawing issue']");
    await review.waitFor();
    const report = review.locator('details.conversion-report[data-conversion-report="pdf"]');
    check("issue-report-is-offered-before-export", String(await report.count()), await report.count() === 1);
    const reportSummary = report.locator("summary");
    await reportSummary.click();
    const section = report.locator("section[data-format='pdf']");
    const reportDetails = await section.evaluate(element => {
      const losses = Object.fromEntries([...element.querySelectorAll("ul[data-lost] li")].map(li => [li.dataset.entry, { count: li.dataset.count === "" ? null : Number(li.dataset.count), text: li.textContent }]));
      const kept = Object.fromEntries([...element.querySelectorAll("ul:not([data-lost]) li")].map(li => [li.dataset.entry, { count: li.dataset.count === "" ? null : Number(li.dataset.count), text: li.textContent }]));
      return { name: element.querySelector("h4")?.textContent, scope: element.querySelector("p")?.textContent, kept, losses, text: element.innerText };
    });
    check("issue-report-names-the-conversion", reportDetails.name, reportDetails.name === "Issue-set PDF");
    check("issue-report-covers-register-and-selected-pages", JSON.stringify({ register: reportDetails.kept["issue-register"], pages: reportDetails.kept["sheet-pages"], viewports: reportDetails.kept.viewports, scope: reportDetails.scope }),
      reportDetails.kept["issue-register"]?.text.includes("One issue register") && reportDetails.kept["sheet-pages"]?.text.includes("2 vector drawing sheets") && reportDetails.kept.viewports?.text.includes("2 viewports") && expectedNumbers.every(number => reportDetails.scope.includes(number)));
    check("issue-report-counts-register-character-loss", JSON.stringify(reportDetails.losses.characters), reportDetails.losses.characters?.count === 1 && reportDetails.losses.characters.text.includes("Tender with"));
    await section.evaluate(element => element.scrollIntoView({ block: "start" }));
    await shot("01-issue-set-report.png", "Before export: issue-set PDF scope, page counts and loss report");

    // Multi-view audit: the project lease makes the injected device frame read-only. We inspect that lock state and do not take over; the same journey also runs directly at 390x844 below.
    if (false && spec.name === "desktop-1280x800" && !red) {
      await page.evaluate(source => (0, eval)(source), mvaSource);
      mvaInjected = true;
      const phone = await captureReadOnlyFrame(page, "phone");
      run.mva.push({ phase: "issue-preview", device: "phone", result: "Read-Only Mode observed; takeover control not used.", frame: phone.state });
      await mvaShot("phone", "issue-preview", "Desktop issue report with the phone frame showing the app's read-only session safeguard");
      await page.evaluate(() => window.__mva.tablet());
      const tablet = await captureReadOnlyFrame(page, "tablet");
      run.mva.push({ phase: "issue-preview", device: "tablet", result: "Read-Only Mode observed; takeover control not used.", frame: tablet.state });
      await mvaShot("tablet", "issue-preview", "Desktop issue report with the tablet frame showing the app's read-only session safeguard");
      await page.evaluate(() => window.__mva.close());
      mvaInjected = false;
    }
    const filesDir = join(runDir, "files");
    mkdirSync(filesDir, { recursive: true });
    const [issueDownload] = await Promise.all([page.waitForEvent("download"), review.getByRole("button", { name: "Export issue PDF", exact: true }).click()]);
    const issuePath = join(filesDir, issueDownload.suggestedFilename());
    await issueDownload.saveAs(issuePath);
    const issueNotice = clean(await panel.locator(".arch-sheet-register > p[role=status]").innerText());
    check("issue-notice-names-reported-losses", issueNotice, issueNotice === "Issued 2 sheets with an issue register. Issue-set PDF export does not carry: the editable X-Ray design, 1 text.");
    await panel.locator(".arch-sheet-register > p[role=status]").scrollIntoViewIfNeeded();
    await shot("02-issued-set-notice.png", "After export: issue-set loss summary");
    const issuePages = await pdfPages(issuePath);
    const issueBody = issuePages.map(page => page.text).join("\n");
    check("issue-pdf-register-and-pages-match-report", JSON.stringify(issuePages.map(page => page.text.slice(0, 220))),
      issuePages.length === 3 && issuePages[0].text.includes("Tender with ?") && expectedNumbers.every(number => issuePages[0].text.includes(number)) && issuePages.slice(1).every(page => expectedNumbers.some(number => page.text.includes(number))) && issueBody.includes("Tender with ?"));
    evidence.exports.push({ viewport: spec.name, file: issuePath.slice(packageDir.length + 1).replace(/\\/g, "/"), suggested: issueDownload.suggestedFilename(), bytes: readFileSync(issuePath).length, sha256: sha(readFileSync(issuePath)), pages: issuePages.length, reader: "pdfjs-dist" });

    // Open the saved issue's sheet. This navigation is read-only; the issue record is already persisted by the green journey above.
    const history = panel.locator("details.arch-issue-history-details");
    await history.getByRole("button", { name: "Inspect layout", exact: true }).first().click();
    const historicalReport = panel.locator('details.conversion-report[data-conversion-report="pdf"]');
    await historicalReport.waitFor();
    const historicalSummary = historicalReport.locator("summary");
    await historicalSummary.click();
    const historicalSection = historicalReport.locator("section[data-format='pdf']");
    const historicalDetails = await historicalSection.evaluate(element => {
      const losses = Object.fromEntries([...element.querySelectorAll("ul[data-lost] li")].map(li => [li.dataset.entry, { count: li.dataset.count === "" ? null : Number(li.dataset.count), text: li.textContent }]));
      const kept = Object.fromEntries([...element.querySelectorAll("ul:not([data-lost]) li")].map(li => [li.dataset.entry, { count: li.dataset.count === "" ? null : Number(li.dataset.count), text: li.textContent }]));
      return { name: element.querySelector("h4")?.textContent, scope: element.querySelector("p")?.textContent, kept, losses, text: element.innerText };
    });
    check("recreated-report-is-offered-before-export", historicalDetails.name, historicalDetails.name === "Recreated issued sheet PDF");
    check("recreated-report-names-saved-record-and-editable-design-loss", JSON.stringify({ historical: historicalDetails.kept["historical-record"], editable: historicalDetails.losses["editable-design"], scope: historicalDetails.scope }),
      historicalDetails.kept["historical-record"]?.text.includes("Saved issue identity and status") && historicalDetails.losses["editable-design"]?.count === null && /not the original issued PDF/.test(historicalDetails.scope));
    await historicalSection.evaluate(element => element.scrollIntoView({ block: "start" }));
    await shot("03-recreated-sheet-report.png", "Before recreated export: historical sheet scope and loss report");

    const [recreatedDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export issued PDF", exact: true }).click()]);
    const recreatedPath = join(filesDir, recreatedDownload.suggestedFilename());
    await recreatedDownload.saveAs(recreatedPath);
    const recreatedNotice = clean(await panel.locator(".arch-sheet-register > p[role=status]").innerText());
    check("recreated-notice-names-reported-loss", recreatedNotice, recreatedNotice === "Exported " + recreatedDownload.suggestedFilename() + ". Recreated issued sheet PDF export does not carry: the editable X-Ray design.");
    await panel.locator(".arch-sheet-register > p[role=status]").scrollIntoViewIfNeeded();
    await shot("04-recreated-pdf-notice.png", "After recreated export: historical PDF loss summary");
    const recreatedPages = await pdfPages(recreatedPath);
    check("recreated-pdf-matches-frozen-issue-report", JSON.stringify(recreatedPages.map(page => page.text.slice(0, 260))),
      recreatedPages.length === 1 && recreatedPages[0].text.includes("HISTORICAL ISSUE") && recreatedPages[0].text.includes("Recreated from saved issue") && !recreatedPages[0].text.includes("LIVE"));
    evidence.exports.push({ viewport: spec.name, file: recreatedPath.slice(packageDir.length + 1).replace(/\\/g, "/"), suggested: recreatedDownload.suggestedFilename(), bytes: readFileSync(recreatedPath).length, sha256: sha(readFileSync(recreatedPath)), pages: recreatedPages.length, reader: "pdfjs-dist" });

    const inputEvents = await page.evaluate(() => window.__proofInputEvents);
    run.inputEvents = inputEvents;
    check("real-pointer-and-keyboard-events-used", JSON.stringify(inputEvents), inputEvents.pointerdown > 0 && inputEvents.keydown > 0);
    const unexpected = evidence.browserErrors.filter(message => message.includes(`:${spec.name}:`) || message.includes(`:${spec.name}:`));
    check("no-uncaught-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
  } catch (error) {
    run.failure = ascii(error instanceof Error ? error.message : error).slice(0, 1400);
    if (red) {
      const path = join(runDirForRed, "red-at-failed-check.png");
      mkdirSync(dirname(path), { recursive: true });
      try {
        const bytes = await page.screenshot({ path, animations: "disabled" });
        run.screenshots.push({ file: path.slice(packageDir.length + 1).replace(/\\/g, "/"), label: "Expected-red run: the issue-set report contract failed", viewport: spec.viewport, bytes: bytes.length, sha256: sha(bytes) });
      } catch {}
    }
    throw error;
  } finally {
    if (mvaInjected) await page.evaluate(() => window.__mva?.close()).catch(() => {});
    await context.close();
  }
}

let app = null;
let browser = null;
let topFailure = null;
try {
  if (!given) app = await startApp();
  browser = await chromium.launch({ headless: true });
  evidence.browser = { engine: "Chromium", headless: true, version: browser.version() };
  const failures = [];
  for (const spec of RUNS) {
    try { await runOne(spec, browser); }
    catch (error) {
      failures.push({ viewport: spec.name, check: evidence.runs.at(-1)?.failedCheck ?? null, message: ascii(error instanceof Error ? error.message : error) });
      if (!red) throw error;
    }
  }
  if (red) {
    const expected = failures.length === RUNS.length && failures.every(failure => failure.check === "issue-report-names-the-conversion");
    evidence.expectedRed = { failures, expected };
    if (!expected) throw Error("Expected-red run was invalid: each viewport must fail the issue-set report-name contract.");
  } else if (evidence.browserErrors.length) throw Error("Browser errors: " + evidence.browserErrors.join(" | "));
} catch (error) { topFailure = error; }
finally {
  await browser?.close();
  app?.stop();
  evidence.finishedAt = new Date().toISOString();
  mkdirSync(browserDir, { recursive: true });
  writeFileSync(outputPath, JSON.stringify(evidence, null, 2) + "\n");
}
if (topFailure) { console.error(ascii(topFailure instanceof Error ? topFailure.message : topFailure)); process.exitCode = 1; }
else console.log(red ? `Expected red at both viewports: ${RUNS.map(run => run.name).join(", ")}.` : `I-14 issue-report proof passed at ${RUNS.map(run => run.name).join(" and ")}.`);
