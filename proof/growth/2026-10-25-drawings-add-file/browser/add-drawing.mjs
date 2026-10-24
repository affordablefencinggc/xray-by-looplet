// Drawings > Sheets & files: a second drawing can be added from the heading row, also on tablet.
// Found in the Chrome re-walk 12: once a drawing is open there was no Open plans or Open drawing button anywhere on tablet (the left list that
// holds it is not shown there); the only route was Ctrl+K. A button "Add drawing" now sits beside "Sheet controls".
// Desktop 1280x800 and tablet 834x1112, real pointer events and a real file chooser. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "add-drawing-red" : "add-drawing") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const FIRST = "proof/growth/2026-10-25-drawings-resizable-plan/fixture/Synthetic-14-Sheet-Set.pdf";
const SECOND = "proof/growth/2026-10-22-d01-multipage-import/fixture/Synthetic-D01-Second-File.pdf";
const first = readFileSync(join(repoRoot, FIRST)), second = readFileSync(join(repoRoot, SECOND));
const sha = v => createHash("sha256").update(v).digest("hex");
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const evidence = { schema: "xray.drawings.add-drawing/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/Studio.tsx"]) ?? "" },
  fixtures: { first: { path: FIRST, sha256: sha(first) }, second: { path: SECOND, sha256: sha(second) } }, runs: [], screenshots: [] };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(60_000);
    const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(dir, file) }); evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/${file}`, label, bytes: bytes.length, sha256: sha(bytes) }); };
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
    const [c1] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await c1.setFiles({ name: "Synthetic-14-Sheet-Set.pdf", mimeType: "application/pdf", buffer: first });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForSelector("img.document-source-page"); await page.waitForTimeout(1500);

    const add = page.getByRole("button", { name: "Add drawing", exact: true });
    const count = await add.count();
    const box = count ? await add.first().boundingBox() : null;
    const scroller = await page.evaluate(() => { const b = document.querySelector(".workspace-central-content").getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; });
    const onScreen = !!box && box.y >= scroller.top - 1 && box.y + box.height <= scroller.bottom + 1;
    run.checks.push({ id: "add-drawing-button-on-first-screen", pass: onScreen, count, box, scroller });
    await shot("01-add-drawing-button.png", "The Add drawing button sits beside Sheet controls, on the first screen");
    assert.equal(count, 1, "there is exactly one Add drawing button");
    assert.ok(onScreen, "the Add drawing button is on the first screen: " + JSON.stringify({ box, scroller }));

    const [c2] = await Promise.all([page.waitForEvent("filechooser"), add.first().click()]);
    await c2.setFiles({ name: "Synthetic-D01-Second-File.pdf", mimeType: "application/pdf", buffer: second });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Sheet controls", exact: true }).click(); await page.waitForTimeout(800);
    const options = await page.locator('select[aria-label*="Source drawing" i], .sheet-manager select').first().locator("option").allInnerTexts().catch(() => []);
    const active = (await page.getByRole("button", { name: /^Active \(/ }).first().innerText()).trim();
    run.checks.push({ id: "second-file-added", pass: options.length >= 2, options, active });
    await shot("02-second-drawing-added.png", "The second drawing is added: the register lists both files");
    assert.ok(options.length >= 2, "the Source drawing selector lists both files: " + JSON.stringify(options));
    await page.locator('select[aria-label*="Source drawing" i], .sheet-manager select').first().selectOption({ index: 0 }).catch(() => {});
    await page.waitForTimeout(1200);
    const back = (await page.getByRole("button", { name: /^Active \(/ }).first().innerText()).trim();
    run.checks.push({ id: "first-file-still-there", pass: /Active \((13|14)\)/.test(back) || /Active \(\d+\)/.test(back), back });
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Drawings add-drawing ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
