// U-13 and the Chrome checker's first-screen findings (w-services, 2026-10-29). Headless installed
// Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer
// clicks and real keyboard presses (page.keyboard). Each capture is taken before its assertion.
//
// 1. Empty project: all six job-guide steps end above the bottom bar.
// 2. A synthetic plan opened and the page reloaded, nothing clicked or focused: PageDown moves the
//    main panel down, End to the bottom, Home back to the top.
// 3. At the bottom of the panel the last content ends above the bottom bar; the Live assistant
//    launcher and the Diagnostics bar share that one row without overlapping.
// 4. The Live assistant still opens from the launcher.
//
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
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
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const PLAN = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.ux.first-screen/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: PLAN, sha256: sha(readFileSync(join(repoRoot, PLAN))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src/studio"]) },
  input: "Playwright locator clicks and page.keyboard presses; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-ux-first-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const shot = async (file, label) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const box = (selector) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; }, selector);
  const panelState = () => page.evaluate(() => { const p = document.querySelector(".workspace-central-content"); return { scrollTop: Math.round(p.scrollTop), max: p.scrollHeight - p.clientHeight, active: document.activeElement === document.body ? "body" : document.activeElement?.tagName }; });

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1500);

  // 1. All six steps above the bottom bar.
  await shot("ux-01-first-screen.png", "Empty project: open card and the six-step job guide");
  const barTop = (await box(".workspace-diagnostics")).top;
  const steps = await page.locator(".getting-started li").evaluateAll((items) => items.map((e) => ({ text: e.querySelector(".getting-started-title")?.textContent, bottom: Math.round(e.getBoundingClientRect().bottom) })));
  assert.equal(steps.length, 6);
  for (const step of steps) assert.ok(step.bottom <= barTop, `${step.text} ends at ${step.bottom}, below the bottom bar at ${barTop}`);
  check("six-steps-above-the-fold", { steps, barTop });

  // 2. Open the synthetic plan, leave focus on nothing, and drive the page keys.
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
  await page.getByText("Your drawing is in. What next?").waitFor();
  await page.waitForTimeout(2500);
  // As the checker did: a fresh load with nothing clicked. (A click would make Chrome send page
  // keys to whatever was clicked, which hides the fault.)
  await page.reload();
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  await page.getByText("Your drawing is in. What next?").waitFor();
  await page.getByText("Preparing source page").waitFor({ state: "detached", timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const start = await panelState();
  assert.equal(start.active, "body", "after a fresh load nothing has focus");
  assert.ok(start.max > 50, `the plan panel must have something to scroll (max ${start.max})`);
  await page.keyboard.press("PageDown"); await page.waitForTimeout(300);
  const down = await panelState();
  await shot("ux-02-after-pagedown.png", "Plan view after PageDown with nothing focused");
  assert.ok(down.scrollTop > start.scrollTop, `PageDown must move the panel (from ${start.scrollTop} to ${down.scrollTop})`);
  await page.keyboard.press("Home"); await page.waitForTimeout(300);
  assert.equal((await panelState()).scrollTop, 0, "Home returns to the top");
  await page.keyboard.press("End"); await page.waitForTimeout(400);
  const end = await panelState();
  assert.ok(Math.abs(end.scrollTop - end.max) <= 1, `End reaches the bottom (${end.scrollTop} of ${end.max})`);
  check("page-keys-move-the-panel", { start, down, end });

  // 3. At the bottom, the last content clears the bottom row, and the two bars share it.
  // At full scroll the end of the content is the bottom edge of the scrolling panel itself.
  const lastContent = (await box(".workspace-central-content")).bottom;
  const launcher = await box("aside.live-assistant");
  const diagnostics = await box(".workspace-diagnostics");
  const diagnosticsLabel = await page.locator(".workspace-diagnostics-bar button").first().evaluate((e) => Math.round(e.getBoundingClientRect().right));
  await shot("ux-03-plan-bottom.png", "Plan panel scrolled to its end: last content above the bottom row; Diagnostics and Live assistant side by side");
  assert.ok(lastContent <= launcher.top, `the last content ends at ${lastContent}, under the Live assistant bar at ${launcher.top}`);
  assert.ok(launcher.top >= diagnostics.top - 1, `the Live assistant bar (top ${launcher.top}) must sit in the bottom row (top ${diagnostics.top}), not above it`);
  assert.ok(diagnosticsLabel <= launcher.left, `the Diagnostics control (right ${diagnosticsLabel}) must not be under the Live assistant bar (left ${launcher.left})`);
  check("bottom-row-shared", { lastContent, launcher, diagnostics, diagnosticsLabel });

  // 4. The assistant still opens from its launcher.
  await page.locator("aside.live-assistant .live-assistant-launcher").click();
  await page.locator("aside.live-assistant.is-open").waitFor();
  await page.waitForTimeout(500);
  await shot("ux-04-assistant-open.png", "The Live assistant opened from the launcher");
  check("assistant-opens", {});
  await context.close();
}

for (const spec of RUNS) {
  try { await runOne(spec); }
  catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.result = expectRed ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "first-screen-red.json" : "first-screen.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
