import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";

const packageDir = join(import.meta.dirname, "..");
const outDir = join(packageDir, "inspection", "multi-view-audit");
const skillPath = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
const inject = readFileSync(skillPath, "utf8");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8214/";
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const errors = [];
const report = {
  schema: "xray.u04.multi-view-audit/v1",
  baseUrl,
  skillPath,
  injectSha256: sha256(inject),
  mode: "look-only; loaded the local app shell and injected the required same-page device frame; no UI controls were activated",
  viewport: { width: 1280, height: 800 },
  views: {},
  browserErrors: errors,
  httpErrors: [],
};
mkdirSync(outDir, { recursive: true });

let browser;
try {
  browser = await chromium.launch({ headless: true });
  report.browser = browser.version();
  const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) report.httpErrors.push({ status: response.status(), url: response.url() });
  });
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  const saveCapture = async (path) => {
    const bytes = await page.screenshot({ path: join(outDir, path), fullPage: false });
    return { screenshot: `inspection/multi-view-audit/${path}`, bytes: bytes.length, sha256: sha256(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  };
  const desktopCapture = await saveCapture("desktop-1280x800.png");
  report.views.desktop = await page.evaluate(() => ({
    status: "checked",
    viewport: { width: innerWidth, height: innerHeight },
    documentTitle: document.title,
    visibleText: document.body.innerText.slice(0, 900),
  }));
  report.views.desktop = { ...report.views.desktop, ...desktopCapture, applicationWorkspaceVisible: report.views.desktop.visibleText.includes("Open a drawing") };

  const injectionResult = await page.evaluate((source) => (0, eval)(source), inject);
  assert.match(injectionResult, /^multi-view audit on: Phone 390×844/);
  const deviceFrame = async (device) => {
    await page.evaluate((target) => window.__mva[target](), device);
    const frame = page.frames().find((candidate) => candidate !== page.mainFrame() && (candidate.url() === baseUrl || candidate.url() === new URL(baseUrl).href));
    assert.ok(frame, "same-origin device frame is present");
    await frame.waitForLoadState("domcontentloaded", { timeout: 30_000 });
    await frame.waitForFunction(() => /Open a drawing|Project is currently open in another window/.test(document.body.innerText), null, { timeout: 45_000 });
    const audit = await frame.evaluate(() => ({
      viewport: { width: innerWidth, height: innerHeight },
      documentTitle: document.title,
      visibleText: document.body.innerText.slice(0, 900),
    }));
    const filename = device === "phone" ? "desktop-with-phone-390x844.png" : "desktop-with-tablet-820x1180.png";
    const capture = await saveCapture(filename);
    const sessionLock = audit.visibleText.includes("Project is currently open in another window (Read-Only Mode)");
    report.views[device] = {
      status: sessionLock ? "checked-read-only-session-lock" : "checked",
      ...audit,
      applicationWorkspaceVisible: audit.visibleText.includes("Open a drawing"),
      sessionLockVisible: sessionLock,
      ...capture,
      desktopBackdrop: "1280×800",
      frameState: await page.evaluate(() => window.__mva.state()),
      lookOnlyNote: "Take Over Session and Retry were left untouched.",
    };
  };

  await deviceFrame("phone");
  await deviceFrame("tablet");
  const deviceFramesShowWorkspace = report.views.phone.applicationWorkspaceVisible && report.views.tablet.applicationWorkspaceVisible;
  const deviceFramesShowLock = report.views.phone.sessionLockVisible && report.views.tablet.sessionLockVisible;
  report.result = errors.length || (!deviceFramesShowWorkspace && !deviceFramesShowLock) ? "FAIL" : deviceFramesShowWorkspace ? "PASS" : "PARTIAL_DEVICE_FRAME_SESSION_LOCK";
  assert.ok(report.result !== "FAIL", errors.join(" | ") || "device frame showed neither the workspace nor the session-lock screen");
  await page.evaluate(() => window.__mva.close());
  await context.close();
} catch (error) {
  report.result = "FAIL";
  report.failure = error instanceof Error ? error.message : String(error);
  process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser?.close();
}
if (report.result === "PASS") console.log("U-04 multi-view audit PASS: desktop, phone and tablet workspace checked together");
else if (report.result === "PARTIAL_DEVICE_FRAME_SESSION_LOCK") console.log("U-04 multi-view audit PARTIAL: device frame showed the expected read-only session lock; takeover was not used");
else console.error(report.failure ?? errors.join(" | "));
