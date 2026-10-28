// U-07 (and U-03's pixel-ratio boundary): declared display scaling levels (w-services, 2026-10-29).
// Headless installed Chrome, a fresh on-disk profile per level, real pointer clicks and keyboard.
//
// Levels: desktop 1280x800 CSS pixels at device pixel ratio 1, 1.25, 1.5 and 2 (what Windows display
// scaling of 100, 125, 150 and 200 per cent gives on 1280x800, 1600x1000, 1920x1200 and 2560x1600
// screens), and tablet 834x1112 at 2 (an iPad). Per level:
//  - the empty project shows all six job steps above the bottom bar;
//  - with a synthetic plan open, the Commands list, the keyboard-shortcut list, the Settings panel
//    and the Project dialog each sit wholly inside the viewport, with their close control under the
//    pointer where it is drawn, their heading visible, and no text clipped;
//  - the plan image has at least one image pixel per device pixel, and the measuring overlay
//    canvas is drawn at the device pixel ratio.
// --expect-red injects a stylesheet that widens dialogs and the Settings panel past the viewport,
// standing in for a layout regression; the run passes only if every level fails.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8131/";
const expectRed = process.argv.includes("--expect-red");
const runsName = expectRed ? "runs-red" : "runs";
const LEVELS = [
  { name: "desktop-1280x800-at-1x", viewport: { width: 1280, height: 800 }, dpr: 1 },
  { name: "desktop-1280x800-at-1.25x", viewport: { width: 1280, height: 800 }, dpr: 1.25 },
  { name: "desktop-1280x800-at-1.5x", viewport: { width: 1280, height: 800 }, dpr: 1.5 },
  { name: "desktop-1280x800-at-2x", viewport: { width: 1280, height: 800 }, dpr: 2 },
  { name: "tablet-834x1112-at-2x", viewport: { width: 834, height: 1112 }, dpr: 2 },
];
const PLAN = "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.ux.high-dpi/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: PLAN, sha256: sha(readFileSync(join(repoRoot, PLAN))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "Playwright locator clicks and page.keyboard presses; headless installed Chrome with deviceScaleFactor per level; fresh on-disk profile per level",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;

// Runs in the page: one surface's fit, close control, heading and clipped text.
const inspect = (selector) => {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const clipped = [...el.querySelectorAll("*")].filter((e) => { const s = getComputedStyle(e); return e.children.length === 0 && e.textContent.trim() && e.getBoundingClientRect().width > 0 && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== "ellipsis" && e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent.trim().slice(0, 50));
  const close = [...el.querySelectorAll("button")].find((b) => /^close/i.test((b.getAttribute("aria-label") ?? b.textContent ?? "").trim()));
  let closeHit = null;
  if (close) { const c = close.getBoundingClientRect(); const hit = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); closeHit = !!hit && (hit === close || close.contains(hit)); }
  const heading = el.querySelector("h1, h2, h3");
  const hr = heading?.getBoundingClientRect();
  return { rect: [r.left, r.top, r.right, r.bottom].map(Math.round), inside: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, clipped, closeHit, heading: heading?.textContent.trim().slice(0, 40) ?? null, headingVisible: !!hr && hr.top >= 0 && hr.bottom <= innerHeight && hr.width > 0 };
};

async function runOne(level) {
  const runDir = join(packageDir, runsName, level.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: level.name, viewport: level.viewport, dpr: level.dpr, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-high-dpi-")), {
    headless: true, channel: "chrome", viewport: level.viewport, deviceScaleFactor: level.dpr, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  if (expectRed) await context.addInitScript(() => { addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".workspace-dialog, aside.workspace-settings { min-width: 1400px !important; }"; document.head.append(s); }); });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${level.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${level.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const shot = async (file, label) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${level.name}/${file}`, label, devicePixels: pngInfo(bytes), bytes: bytes.length, sha256: sha(bytes) });
  };
  const surface = async (id, selector) => {
    await page.waitForTimeout(500);
    const got = await page.evaluate(inspect, selector);
    await shot(`dpi-${id}.png`, id);
    assert.ok(got, `${id}: no ${selector} on screen`);
    assert.ok(got.inside, `${id} is not wholly inside the viewport: ${JSON.stringify(got.rect)}`);
    assert.deepEqual(got.clipped, [], `${id} has clipped text`);
    assert.equal(got.closeHit, true, `${id}: its close control is not under the pointer where it is drawn`);
    assert.ok(got.headingVisible, `${id}: heading not visible`);
    check(`${id}-fits`, got);
  };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1500);
  await shot("dpi-01-first-screen.png", "Empty project");
  const barTop = await page.evaluate(() => Math.round(document.querySelector(".workspace-diagnostics").getBoundingClientRect().top));
  const lastStep = await page.evaluate(() => Math.round(Math.max(...[...document.querySelectorAll(".getting-started li")].map((e) => e.getBoundingClientRect().bottom))));
  assert.ok(lastStep <= barTop, `the sixth step ends at ${lastStep}, below the bottom bar at ${barTop}`);
  check("six-steps-visible", { lastStep, barTop });

  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles({ name: "rotation-calibration-two-sheet-synthetic.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
  await page.getByText("Your drawing is in. What next?").waitFor();
  await page.waitForTimeout(3000);

  await page.keyboard.press("Control+k");
  await surface("02-commands", 'dialog.workspace-dialog[open]');
  await page.getByRole("option", { name: /keyboard shortcuts/i }).first().click().catch(async () => { await page.keyboard.type("shortcuts"); await page.keyboard.press("Enter"); });
  await surface("03-shortcuts", 'dialog.workspace-dialog[open]');
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Settings", exact: true }).first().click();
  await surface("04-settings", 'aside.workspace-settings');
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Project", exact: true }).first().click();
  await surface("05-project", 'dialog.workspace-dialog[open]');
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);

  await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click();
  await page.waitForTimeout(4000);
  const sharp = await page.evaluate(() => {
    const img = [...document.querySelectorAll("img.document-source-page")].find((e) => e.getBoundingClientRect().width > 200);
    const canvas = [...document.querySelectorAll("canvas")].find((e) => e.getBoundingClientRect().width > 300);
    const ir = img.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
    return { imagePerDevicePx: +(img.naturalWidth / (ir.width * devicePixelRatio)).toFixed(2), canvasPerDevicePx: +(canvas.width / (cr.width * devicePixelRatio)).toFixed(2), dpr: devicePixelRatio };
  });
  await shot("dpi-06-measure.png", "Takeoff > Measure with the plan");
  assert.ok(sharp.imagePerDevicePx >= 1, `plan image below device resolution: ${sharp.imagePerDevicePx}`);
  assert.ok(sharp.canvasPerDevicePx >= 0.99, `measuring overlay below device resolution: ${sharp.canvasPerDevicePx}`);
  check("plan-sharp", sharp);
  await context.close();
}

for (const level of LEVELS) {
  try { await runOne(level); }
  catch (error) {
    evidence.failures.push({ run: level.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.result = expectRed ? (evidence.failures.length === LEVELS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "high-dpi-red.json" : "high-dpi.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
