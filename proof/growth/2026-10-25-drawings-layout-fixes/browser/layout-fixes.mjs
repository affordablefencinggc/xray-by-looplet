// Drawings > Sheets & files, the three problems found in the Chrome re-walk of the resize limits (re-walk 11).
//  1. At the default size the plan's resize bar was below the first screen on desktop: it now stays in view (it sticks to the bottom of the
//     window while any of the plan is on screen), at both sizes, and after a small scroll.
//  2. At the smallest or largest size the bar said nothing: it now names the end of its range.
//  3. On tablet the archive impact preview opened inside the register's own 300 px list box, clipped, with Confirm out of reach: the list
//     now grows while a review is open, and the review is brought into view with Confirm on screen.
// Desktop 1280x800 and tablet 834x1112, real pointer events and keys. Run against a build WITHOUT the change (--expect-red) to see it fail.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "layout-fixes-red" : "layout-fixes") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const FIXTURE = "proof/growth/2026-10-25-drawings-resizable-plan/fixture/Synthetic-14-Sheet-Set.pdf";
const fixture = readFileSync(join(repoRoot, FIXTURE));
const sha = v => createHash("sha256").update(v).digest("hex");
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const evidence = { schema: "xray.drawings.layout-fixes/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/sheetsLayout.ts", "src/studio/SheetsResize.tsx", "src/studio/sheetsLayout.css", "src/studio/sheetManager.css", "src/studio/SheetManager.tsx"]) ?? "" },
  fixture: { path: FIXTURE, sha256: sha(fixture) }, runs: [], screenshots: [] };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(60_000);
    const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(dir, file) }); evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/${file}`, label, bytes: bytes.length, sha256: sha(bytes) }); };
    const rect = sel => page.evaluate(s => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; }, sel);
    const bar = '[role="separator"][aria-label="Resize the plan"]';
    const scroller = ".workspace-central-content";
    const inView = (r, s) => r && r.top >= s.top - 1 && r.bottom <= s.bottom + 1;

    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Synthetic-14-Sheet-Set.pdf", mimeType: "application/pdf", buffer: fixture });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForSelector("img.document-source-page"); await page.waitForTimeout(1500);

    // 1. The plan bar is on the first screen at the default size, and stays in view after a small scroll.
    let s = await rect(scroller), b = await rect(bar);
    const first = inView(b, s);
    run.checks.push({ id: "bar-on-first-screen", pass: first, bar: b, scroller: s });
    await shot("01-first-screen-bar-in-view.png", "The plan and its resize bar are both on the first screen");
    await page.evaluate(sel => { const el = document.querySelector(sel); el.scrollTop += 120; }, scroller);
    await page.waitForTimeout(300);
    s = await rect(scroller); b = await rect(bar);
    const afterScroll = inView(b, s);
    run.checks.push({ id: "bar-stays-in-view-after-scroll", pass: afterScroll, bar: b, scroller: s });
    assert.ok(first, "the plan bar is on the first screen at the default size: " + JSON.stringify({ bar: b, scroller: s }));
    assert.ok(afterScroll, "and stays in view after a small scroll: " + JSON.stringify({ bar: b, scroller: s }));
    await page.evaluate(sel => { document.querySelector(sel).scrollTop = 0; }, scroller);

    // 2. The bar names the ends of its range.
    const handle = page.locator(bar);
    const hint = async () => (await page.locator(bar + " .size-handle-hint").innerText()).replace(/\s+/g, " ");
    await handle.focus();
    await page.keyboard.press("Home"); await page.waitForTimeout(400);
    const atMin = await hint();
    await page.keyboard.press("End"); await page.waitForTimeout(500);
    const atMax = await hint();
    await page.keyboard.press("Home"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(300);
    const between = await hint();
    run.checks.push({ id: "bar-names-its-limits", pass: /smallest size/.test(atMin) && /largest the plan can use/.test(atMax) && !/smallest|largest/.test(between), atMin, atMax, between });
    await page.keyboard.press("Home"); await page.waitForTimeout(400);
    await shot("02-smallest-size-hint.png", "At the floor the bar says it is at the smallest size");
    assert.match(atMin, /smallest size/); assert.match(atMax, /largest the plan can use/); assert.doesNotMatch(between, /smallest|largest/);
    await page.keyboard.press("Control+a").catch(() => {});
    await page.evaluate(() => localStorage.removeItem("xray:sheets-layout:v1"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click().catch(() => {});
    await page.waitForSelector("img.document-source-page", { timeout: 30_000 }).catch(() => {});

    // 3. The archive review is not clipped inside the list and Confirm is on screen.
    await page.getByRole("button", { name: "Sheet controls", exact: true }).click(); await page.waitForTimeout(700);
    await page.getByRole("button", { name: /^Archive Sheet/ }).first().click(); await page.waitForTimeout(900);
    const review = await rect(".sheet-archive-review"), sc = await rect(scroller);
    const confirm = page.getByRole("button", { name: "Confirm archive" });
    const confirmBox = await confirm.boundingBox();
    const clipped = await page.evaluate(() => { const l = document.querySelector(".sheet-manager-list"); return l ? l.scrollHeight - l.clientHeight : null; });
    const confirmVisible = confirmBox && confirmBox.y >= sc.top - 1 && confirmBox.y + confirmBox.height <= sc.bottom + 1;
    run.checks.push({ id: "archive-review-reachable", pass: !!review && clipped !== null && clipped <= 1 && !!confirmVisible, review, listOverflowPx: clipped, confirmBox, scroller: sc });
    await shot("03-archive-review-confirm-in-view.png", "The archive review and its Confirm button are fully reachable, not clipped in the list box");
    assert.ok(review, "the archive review opened");
    assert.ok(clipped !== null && clipped <= 1, "the review is not clipped inside a scrolling list box (overflow " + clipped + " px)");
    assert.ok(confirmVisible, "Confirm archive is on screen: " + JSON.stringify({ confirmBox, scroller: sc }));
    await page.getByRole("button", { name: "Cancel" }).first().click();
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Drawings layout fixes ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
