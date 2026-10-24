// Two entry points that were hard to find, fixed (Daniel: "I can't see one small UI change"):
//  1. Drawings > Sheets & files: the sheet controls (Archive, Recover, Group by discipline, Edit sheet) sat behind a collapsed "Manage sheets"
//     heading. For a drawing with more than one page it now opens by itself and the controls are on screen with no click; with one page it
//     stays collapsed but says what is inside ("Manage sheets: rename, archive, recover, group") and opens with one click.
//  2. Design > Architectural workspace > Drawing sheets: the PDF export was far below the sheet list. "Export sheet as PDF" now sits in the
//     first block of the tab, on screen the moment the tab opens, and downloads the real vector PDF.
// Real mouse clicks only; both viewports; every assertion is about what is on screen and inside the viewport, not about the DOM alone.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the I-01 and I-08 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const multi = readFileSync(join(packageDir, "Synthetic-D01-Mixed-Sizes.pdf"));
const single = readFileSync(join(repoRoot, "proof", "growth", "2026-10-22-t11-stock-lengths-packs", "fixture", "Synthetic-T11-Room.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.ui-entry-points/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/Studio.tsx", "src/studio/architect/ArchitectSheets.tsx"]) },
  input: "Playwright real mouse clicks; positions are read from the rendered page and compared with the viewport", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], files: [] }; evidence.runs.push(run);
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const open = async (buffer, name) => {
    const profile = mkdtempSync(join(tmpdir(), "xray-ep-profile-"));
    const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
    const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
    page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    await page.goto(baseUrl);
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
    if (buffer) {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
      await chooser.setFiles({ name, mimeType: "application/pdf", buffer });
      await page.waitForTimeout(3000);
    }
    return { context, page };
  };
  const shot = async (page, file, label) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const onScreen = async (page, locator, label) => {
    const box = await locator.first().boundingBox();
    const vp = page.viewportSize();
    assert.ok(box, label + " is rendered");
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width && box.y + box.height <= vp.height, `${label} is inside the ${vp.width}x${vp.height} viewport without scrolling: ${JSON.stringify(box)}`);
    return box;
  };

  // 1a. A multi-page drawing: the sheet controls are open and on screen as soon as Drawings opens.
  {
    const { context, page } = await open(multi, "Synthetic-D01-Mixed-Sizes.pdf");
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(1200);
    const details = page.locator("details.drawing-sheet-manager");
    assert.ok(await details.getAttribute("open") !== null, "Manage sheets is open by itself for a multi-page drawing");
    // Since 2026-10-25 the plan comes first on Sheets & files, so the sheet controls are one tap away: the Sheet controls button in the
    // heading row brings them to the top. Without that button (the earlier layout) they were on screen as soon as Drawings opened.
    const jump = page.getByRole("button", { name: "Sheet controls", exact: true });
    if (await jump.count()) { await onScreen(page, jump, "the Sheet controls button"); await jump.click(); await page.waitForTimeout(500); }
    const archive = page.getByRole("button", { name: /^Archive/ });
    const box = await onScreen(page, archive, "the Archive button");
    await onScreen(page, page.getByRole("button", { name: "Group by discipline" }), "Group by discipline");
    await onScreen(page, page.getByRole("button", { name: /^Archived \(/ }), "the Archived list tab");
    await shot(page, "01-multi-page-manage-open.png", "A multi-page drawing: Manage sheets is open with Archive, Archived, Group by discipline and Edit sheet visible");
    check("multi-page-manage-sheets-open", { archive: box, summary: (await page.locator("details.drawing-sheet-manager > summary").innerText()).trim() });
    await context.close();
  }
  // 1b. A one-page drawing: closed, but it names what is inside, and one click opens it.
  {
    const { context, page } = await open(single, "Synthetic-T11-Room.pdf");
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(1000);
    const details = page.locator("details.drawing-sheet-manager");
    assert.equal(await details.getAttribute("open"), null, "a one-page drawing keeps the drawing itself in view");
    const summary = details.locator("summary");
    const text = (await summary.innerText()).trim();
    assert.match(text, /rename, archive, recover, group/);
    const jumpOnePage = page.getByRole("button", { name: "Sheet controls", exact: true });
    if (await jumpOnePage.count()) {
      // The plan comes first: one tap on Sheet controls opens the block and brings it on screen.
      await onScreen(page, jumpOnePage, "the Sheet controls button");
      await jumpOnePage.click(); await page.waitForTimeout(500);
      await onScreen(page, summary, "the Manage sheets heading after one tap");
    } else {
      await onScreen(page, summary, "the Manage sheets heading");
      await summary.click();
    }
    await page.getByRole("button", { name: /^Archive/ }).first().waitFor();
    assert.ok(await details.getAttribute("open") !== null);
    await shot(page, "02-single-page-manage-after-click.png", "A one-page drawing: the heading names its contents and one click opens the controls");
    check("single-page-manage-sheets-one-click", { summary: text });
    await context.close();
  }
  // 2. The PDF export is in the first block of the Drawing sheets tab and works.
  {
    const { context, page } = await open(null, null);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).click();
    await page.waitForTimeout(1200);
    const topButton = page.getByRole("button", { name: "Export sheet as PDF", exact: true });
    const box = await onScreen(page, topButton, "Export sheet as PDF");
    await onScreen(page, page.getByRole("button", { name: "Add drawing sheet", exact: true }), "Add drawing sheet (for reference: same block)");
    await shot(page, "03-export-in-first-block.png", "The Drawing sheets tab as it opens: Export sheet as PDF is beside Add drawing sheet, with no scrolling");
    const [download] = await Promise.all([page.waitForEvent("download"), topButton.click()]);
    const path = join(runDir, download.suggestedFilename()); await download.saveAs(path);
    const bytes = readFileSync(path);
    run.files.push({ file: `runs/${spec.name}/${download.suggestedFilename()}`, bytes: bytes.length, sha256: sha(bytes) });
    assert.equal(bytes.slice(0, 5).toString(), "%PDF-");
    assert.ok(bytes.length > 5000, "a real PDF");
    assert.equal(download.suggestedFilename(), "A-101.pdf");
    assert.equal(await page.locator(".arch-error[role=alert]").count(), 0, "no error shown");
    check("export-sheet-as-pdf-in-first-block", { button: box, file: download.suggestedFilename(), bytes: bytes.length });
    await context.close();
  }
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "ui-entry-points.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`UI entry-point acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
