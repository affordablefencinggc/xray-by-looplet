// DERIVED COPY (U-06 fixes, 2026-11-08) of proof/growth/2026-10-22-u02-command-palette/browser/u02-command-palette.mjs: "journey updated for the new no-match wording". Exact change in diffs/u02-command-palette.mjs.diff.
// The cited journey stops at its check 4: the palette's empty-result message was reworded by commit 982f80f56 (U-02, "find drawings, sheets, measured runs and takeoff items in the command list") from
// 'No command matches "zzzz". Try a tab name such as Takeoff, Estimate or Checks.' to 'Nothing matches "zzzz". Try a tab name such as Takeoff, Estimate or Checks, or the name of a sheet, run or takeoff item.'
// The one regular expression is updated to the new wording; nothing else differs, so the rest of the journey (it opens the palette from the header's Commands button and runs commands) is the cited one.
// The clean function is written with character codes and the result file with JSON escapes, so that this file and its result stay ASCII (the only other differences).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "u02-command-palette.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u02-command-palette/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u02.command-palette/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
// (the original replaces five typographic characters by ASCII and everything else outside printable ASCII by "?"; written here with character codes so that this file stays ASCII)
const clean = (t) => String(t ?? "").split("").map((c) => { const n = c.charCodeAt(0); return n === 0x2013 || n === 0x2014 ? "-" : n === 0xb7 ? "|" : n === 0xd7 ? "x" : n === 0x2192 ? "->" : n === 0x2026 ? "..." : ((n >= 32 && n <= 126) || n === 9 || n === 10 || n === 13 ? c : "?"); }).join("");
// The result file is written with every non-ASCII character as a JSON escape, so that it stays ASCII.
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/CommandPalette.tsx",
  "src/studio/paletteCommands.ts",
  "src/studio/commandPalette.css",
  "src/studio/paletteCommands.test.ts",
  "src/studio/Studio.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const palette = (page) => page.locator('dialog[aria-label="Commands"]');
const current = (page) => page.locator('nav[aria-label="Workspace tools"] button[aria-current="page"]').first().innerText();
const main = (page) => page.locator('nav[aria-label="Main workflow"] button[aria-current="page"]').first().innerText();

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};

    // 1. The command list has a visible, labelled button and opens from the keyboard.
    const opener = page.getByRole("button", { name: /^Commands/ });
    assert.ok(await opener.isVisible(), "a visible Commands button names the shortcut");
    assert.match(await opener.innerText(), /Ctrl\+K/);
    await page.keyboard.press("Control+k");
    await palette(page).waitFor({ timeout: 5000 });
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Search commands", "focus lands in the search box");
    const all = await palette(page).getByRole("option").count();
    assert.ok(all >= 10, "the full list is shown before typing: " + all);
    await shot(page, vp.name, "01-command-list-open.png", "Ctrl+K opens the command list with focus in the search box");
    found["opens"] = "Ctrl+K and the Commands button; " + all + " commands listed";

    // 2. Typing finds the screen by what it does; Enter goes there.
    await page.keyboard.type("price");
    await page.waitForTimeout(300);
    assert.equal(await palette(page).getByRole("option").first().innerText().then((t) => t.split("\n")[0]), "Estimate: Costs & pricing", "price finds Estimate");
    assert.equal(await palette(page).locator('[role="option"][aria-selected="true"]').count(), 1);
    await shot(page, vp.name, "02-typed-price.png", "typing price narrows the list to Estimate: Costs & pricing");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1200);
    assert.equal(await palette(page).count(), 0, "the list closes after a command runs");
    assert.equal(await main(page), "Estimate");
    assert.equal(await current(page), "Costs & pricing");
    found["find and go"] = "price -> Estimate: Costs & pricing";

    // 3. It works from inside a text field, Arrow keys move the highlight, Escape closes and returns focus.
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: /Quantities . components/ }).first().click();
    await page.waitForTimeout(900);
    await page.getByLabel("Saved view name").first().focus().catch(() => {});
    await page.keyboard.press("Control+k");
    await palette(page).waitFor({ timeout: 5000 });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    const active = await palette(page).locator('[role="option"][aria-selected="true"]').innerText();
    assert.ok(active.length > 0);
    assert.equal(await palette(page).locator('[role="option"]').nth(2).getAttribute("aria-selected"), "true", "two ArrowDown presses move the highlight to the third command");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    assert.equal(await palette(page).count(), 0, "Escape closes the list");
    found["keyboard"] = "opens from the keyboard anywhere; ArrowDown moves; Escape closes";

    // 4. No match says so in words.
    await opener.click();
    await palette(page).waitFor({ timeout: 5000 });
    await page.keyboard.type("zzzz");
    await page.waitForTimeout(300);
    assert.match(await palette(page).innerText(), /Nothing matches "zzzz"\. Try a tab name such as Takeoff, Estimate or Checks, or the name of a sheet, run or takeoff item\./);
    await shot(page, vp.name, "03-no-match.png", "a search with no match says so and suggests tab names");
    found["no match"] = "plain message";

    // 5. The shortcut list shows the keys the studio really answers to, and the keys work.
    await page.keyboard.press("Control+a");
    await page.keyboard.type("keyboard");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    const dialog = page.locator('dialog[aria-label="Keyboard shortcuts"]');
    await dialog.waitFor({ timeout: 5000 });
    const keys = await dialog.innerText();
    for (const k of ["Ctrl+K", "1 to 9", "Measure a run", "Turn snapping on or off", "Finish the trace you are drawing"]) assert.ok(keys.includes(k), "shortcut list names " + k);
    await shot(page, vp.name, "04-keyboard-shortcuts.png", "the keyboard shortcut list");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    await page.evaluate(() => { document.activeElement?.blur(); });
    await page.keyboard.press("3");
    await page.waitForTimeout(900);
    assert.equal(await current(page), "Measure", "the key 3 goes to the third pane, Measure, as the list says");
    found["shortcut list"] = "lists the keys; pressing 3 goes to Measure";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((m) => vp.name + ": " + clean(m)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, asciiJson(evidence) + String.fromCharCode(10));
  console.log("U-02 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, asciiJson(evidence) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
