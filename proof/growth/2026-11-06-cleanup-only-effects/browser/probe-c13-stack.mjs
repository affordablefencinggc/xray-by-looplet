// Probe 3: what runs AlterationIssueHistory's cleanup in the running (development) app, with the component still on screen? The cleanup is made to record its own call stack (one line added to
// the cleanup, the re-arm left in place so nothing breaks; the file is restored byte for byte afterwards), then the C-13 route is walked: Design > Before / proposed preview opened. The stack names the React
// function that called it: doubleInvokeEffectsOnFiber (StrictMode's development-only extra setup and cleanup at mount) or the commit of a hidden Offscreen subtree (Activity).
//   node probe-c13-stack.mjs [http://127.0.0.1:8128/]  > c13-cleanup-stack.json
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, openDesignWorkspace, repoRootOf } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8128/";
const repoRoot = repoRootOf(import.meta.url);
const file = join(repoRoot, "src/studio/architect/AlterationIssueHistory.tsx");
const original = readFileSync(file), source = original.toString("utf8");
const from = "return () => { mounted.current = false; scope.cancel(); };";
if (source.split(from).length !== 2) throw new Error("the cleanup line to instrument was not found exactly once");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const out = { baseUrl, stacks: [] };
const browser = await chromium.launch({ headless: true });
try {
  writeFileSync(file, source.replace(from, () => "return () => { (window.__cleanupStacks ??= []).push((Error.stackTraceLimit = 100, new Error().stack)); mounted.current = false; scope.cancel(); };"));
  await new Promise((r) => setTimeout(r, 2500));
  const errors = [];
  const { context, page } = await boot(browser, { name: "desktop-1280x800", width: 1280, height: 800 }, baseUrl, errors);
  await openDesignWorkspace(page);
  await page.evaluate(async () => {
    const fixture = await import("/src/studio/architect/alterationSheetMarks.fixture.ts");
    const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
    const id = JSON.parse(localStorage.getItem(key)).id;
    localStorage.setItem(key, JSON.stringify(fixture.plottedAlterationProject({ jobId: id })));
  });
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  // The component is in the page's tree as soon as the Design workspace opens (the details panel is closed, not unmounted), so its mount-time effects have already run: keep every stack since the page loaded.
  const stacksBeforeOpening = await page.evaluate(() => (window.__cleanupStacks ?? []).length);
  out.cleanupCallsBeforeOpeningThePanel = stacksBeforeOpening;
  await page.locator("details.alteration-stage-preview > summary").click(); await page.waitForTimeout(1500);
  const onScreen = await page.locator(".alteration-issue-row").count();
  const stacks = await page.evaluate(() => window.__cleanupStacks ?? []);
  out.historyOnScreen = onScreen > 0;
  out.cleanupCallsWhileOnScreen = stacks.length;
  out.stacks = stacks.map((s) => s.split("\n").map((l) => l.trim()).filter((l) => /react-dom|AlterationIssueHistory/.test(l)).slice(0, 40).map((l) => l.replace(/\(http:\/\/127\.0\.0\.1:\d+/, "(").replace(/\?v=[0-9a-f]+/g, "")));
  out.namesDoubleInvoke = stacks.some((s) => /doubleInvokeEffectsOnFiber/.test(s));
  out.namesHiddenSubtree = stacks.some((s) => /commitPassiveUnmountOnFiber/.test(s) && /Offscreen|Activity/.test(s));
  out.browserErrors = errors;
  await context.close();
} finally {
  writeFileSync(file, original);
  await new Promise((r) => setTimeout(r, 1500));
  out.restoredByteForByte = sha(readFileSync(file)) === sha(original);
}
await browser.close();
console.log(JSON.stringify(out, null, 2));
process.exitCode = out.restoredByteForByte ? 0 : 1;
