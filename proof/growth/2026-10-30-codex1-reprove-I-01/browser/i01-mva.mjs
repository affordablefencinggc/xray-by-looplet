import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const outDir = join(packageDir, "mva");
mkdirSync(outDir, { recursive: true });
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8136/";
const injectPath = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on("console", message => { if (message.type() === "error") errors.push("console: " + message.text()); });
page.on("pageerror", error => errors.push("page: " + error.message));
const screenshots = [];
const capture = async (file, device) => {
  const bytes = await page.screenshot({ path: join(outDir, file) });
  screenshots.push({ file: "mva/" + file, device, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
};

await page.goto(baseUrl);
await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
await page.getByRole("button", { name: "Design", exact: true }).first().click();
await page.getByRole("button", { name: "Architectural workspace" }).click();
await page.locator("svg.architect-plan").waitFor();
await page.getByRole("button", { name: "Load demonstration" }).click();
await page.locator("footer.arch-exchange").evaluate(element => element.scrollIntoView({ block: "center" }));
await page.addScriptTag({ path: injectPath });
await page.waitForTimeout(300);
const initialState = await page.evaluate(() => window.__mva.state());
assert.ok(initialState && initialState.device, "multi-view audit overlay injected");

await page.evaluate(() => window.__mva.phone());
await page.waitForTimeout(500);
await page.locator("#__multi_view_audit iframe").waitFor({ timeout: 10000 });
await capture("desktop-with-phone-frame.png", "phone");
await page.evaluate(() => window.__mva.tablet());
await page.waitForTimeout(500);
await capture("desktop-with-tablet-frame.png", "tablet");
const finalState = await page.evaluate(() => window.__mva.state());
await page.evaluate(() => window.__mva.close());
await context.close();
await browser.close();
assert.deepEqual(errors, []);
const result = {
  schema: "xray.i01.multi-view-audit/v1",
  sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(),
  baseUrl,
  desktop: { viewport: "1280x800", result: "visible CAD exchange workspace after loading synthetic demonstration" },
  phone: { viewport: "390x844", result: "same page rendered in injected phone frame" },
  tablet: { viewport: "820x1180", result: "same page rendered in injected tablet frame" },
  finalOverlayState: finalState,
  screenshots,
  browserErrors: errors
};
writeFileSync(join(outDir, "mva.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({ sourceCommit: result.sourceCommit, screenshots, browserErrors: errors }, null, 2));
