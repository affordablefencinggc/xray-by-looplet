// V-01: named project versions. A saved milestone reopens the exact drawing, sources and commercial state, and the list of named
// versions can be browsed and restored in either direction. Real headless Chromium, fresh profile, desktop 1280x800 and tablet 834x1112,
// real clicks, typing and the real file chooser.
//
//   node v01-named-versions.mjs <base url> [--expect-red] [--viewport=desktop|tablet]
//
// The named versions are the app's own Backups library (named, searchable, archivable snapshots that are restored after a review).
// Version 1, "Issued for quote": a drawing, sheet 1 named "Issued plan", a supplier price book with one priced line of 2 ea.
// Version 2, "Revised after site visit": the sheet renamed "Revised plan", a second priced line of 5 ea, the project renamed.
// Then version 1 is restored and checked byte for byte, then version 2 is restored and checked byte for byte.
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `v01-named-versions${red ? "-red" : ""}${vpSuffix}.json`);
const RATES = "proof/growth/2026-10-22-b03-duplicate-price-books/fixtures/b03-rates.csv";
const PLAN = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const evidence = makeEvidence({ schema: "xray.v01.named-versions/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { rates: RATES, plan: PLAN },
  sourcePaths: ["src/studio/projectBackup.ts", "src/studio/projectBackupStorage.ts", "src/studio/ProjectBackups.tsx", "src/studio/workspaceRestorePlan.ts", "src/studio/workspaceRestoreStorage.ts", "src/studio/workspaceRestore.ts"] });
const shot = shotWriter({ packageDir, evidence, red });
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);

async function openSheets(page) {
  const visible = () => page.locator('button[aria-label^="Rename "]').first().isVisible().catch(() => false);
  if (await visible()) return;
  await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(600);
  const controls = page.getByRole("button", { name: "Sheet controls", exact: true });
  await controls.first().click();
  await page.locator('button[aria-label^="Rename "]').first().waitFor({ state: "visible" });
}
async function renameSheet(page, from, to) {
  await openSheets(page);
  await page.getByRole("button", { name: `Rename ${from}`, exact: true }).click();
  await page.getByLabel("Sheet name", { exact: true }).fill(to);
  await page.getByRole("button", { name: "Save name", exact: true }).click(); await page.waitForTimeout(800);
}
async function renameProject(page, name) {
  await page.locator(".project-name").click();
  const input = page.getByLabel("Project name", { exact: true });
  await input.waitFor(); await input.fill(name);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForTimeout(500); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await page.waitForSelector('.save-chip[data-save-state="saved"]', { timeout: 30000 });
}
async function addPricedLine(page, quantity) {
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60000 });
  const section = page.locator('section[aria-label="Project price books"]');
  if (!(await section.locator("article", { hasText: "QA supplier rates" }).count())) {
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, RATES));
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-29");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic V-01 fixture");
    await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
  }
  await section.getByRole("button", { name: /^Library/ }).click();
  const card = section.locator("article", { hasText: "QA supplier rates" });
  const browse = card.getByText(/^Browse \d+ rates/);
  if (await browse.count()) { await browse.click(); await page.waitForTimeout(250); }
  await card.getByRole("button", { name: "Use rate" }).first().click(); await page.waitForTimeout(400);
  await section.getByLabel("Quantity (ea)", { exact: true }).fill(String(quantity)); await page.waitForTimeout(300);
  await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(900);
}
async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}
async function saveVersion(page, name) {
  await openBackups(page);
  await page.getByLabel("Backup name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save project backup" }).click();
  await page.getByText(`"${name}" saved and verified on this device`).or(page.getByText(`${String.fromCharCode(0x201c)}${name}${String.fromCharCode(0x201d)} saved and verified on this device`)).waitFor({ timeout: 90000 });
  await page.keyboard.press("Escape"); await page.waitForTimeout(500);
}
async function restoreVersion(page, name, vpName, shotName) {
  await openBackups(page);
  if (shotName) {
    const listed = (await page.locator("article.backup-item h3").allInnerTexts()).map((t) => clean(t));
    evidence.versionsListed ??= {}; evidence.versionsListed[vpName] = listed;
    assert.deepEqual([...listed].sort(), ["Issued for quote", "Revised after site visit"], "both named versions are listed");
    await shot(page, vpName, "00-two-named-versions-listed.png", "Backups lists the two named versions of the project", ".backup-list");
  }
  const item = page.locator("article.backup-item", { hasText: name });
  await item.getByRole("button", { name: "Inspect" }).click();
  await page.getByRole("button", { name: "Review restore impact" }).click();
  const restore = page.getByRole("button", { name: "Restore this snapshot and reload" });
  await restore.waitFor({ timeout: 60000 });
  if (shotName) await shot(page, vpName, shotName, "the restore review of '" + name + "' against the open later version", '[aria-label="Restore impact review"]');
  await restore.click();
  await page.waitForLoadState("domcontentloaded");
  const open = page.getByRole("button", { name: "Open workspace" });
  await open.waitFor({ timeout: 90000 });
  const screen = clean(await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300);
  await open.click();
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 }); await page.waitForTimeout(2500);
  return screen;
}
/** The exact stored state of the open project: its record, its supplier price books and priced worksheet, its sheet organisation and the drawing's bytes. */
const state = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const { createBrowserPlanStore } = await import("/src/studio/documents.ts");
  const job = useStudio.getState().job;
  const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const doc = job.documents.find((d) => d.source !== "sample");
  const binary = doc ? await createBrowserPlanStore().getReadOnly(job.id, doc) : null;
  const priceBooks = localStorage.getItem("xray:price-books:v1:" + job.id);
  const sheetKey = Object.keys(localStorage).find((k) => k.startsWith("xray.sheet-lifecycle.v1:") && k.includes(job.id));
  const lines = priceBooks ? (JSON.parse(priceBooks).worksheet ?? []) : [];
  return { id: job.id, name: job.name, revision: job.revision, jobRaw: localStorage.getItem("xray:fencing-job:v2"), priceBooks, sheetRaw: sheetKey ? localStorage.getItem(sheetKey) : null,
    sheetName: sheetKey ? JSON.parse(localStorage.getItem(sheetKey)).pages?.[0]?.name ?? null : null, planSha: binary ? await hex(binary.bytes) : null,
    pricedQuantities: lines.map((l) => l.quantity ?? l.qty ?? null) };
});
const summary = (s) => ({ name: s.name, revision: s.revision, sheetName: s.sheetName, pricedQuantities: s.pricedQuantities, planSha: s.planSha, jobSha: sha(s.jobRaw ?? ""), priceBooksSha: sha(s.priceBooks ?? ""), sheetSha: sha(s.sheetRaw ?? "") });

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    // ---- version 1: "Issued for quote"
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles(join(repoRoot, PLAN));
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.some((d) => d.source !== "sample"); }, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await renameSheet(page, "Sheet 1", "Issued plan");
    await addPricedLine(page, 2);
    await renameProject(page, "Garden studio - issued");
    const v1 = await state(page);
    found.version1 = summary(v1);
    assert.deepEqual(v1.pricedQuantities, ["2"], "version 1 has one priced line of 2 ea");
    assert.equal(v1.sheetName, "Issued plan");
    await saveVersion(page, "Issued for quote");
    step(vp.name + " version 1 saved");
    // ---- version 2: "Revised after site visit"
    await renameSheet(page, "Issued plan", "Revised plan");
    await addPricedLine(page, 5);
    await renameProject(page, "Garden studio - revised");
    const v2 = await state(page);
    found.version2 = summary(v2);
    assert.deepEqual(v2.pricedQuantities, ["2", "5"], "version 2 has a second priced line of 5 ea");
    assert.equal(v2.sheetName, "Revised plan");
    assert.notEqual(v2.priceBooks, v1.priceBooks, "version 2 changed the commercial state");
    assert.notEqual(v2.sheetRaw, v1.sheetRaw, "version 2 changed the sheet organisation");
    await saveVersion(page, "Revised after site visit");
    step("version 2 saved");
    // ---- restore version 1, then version 2
    found.restore1Screen = await restoreVersion(page, "Issued for quote", vp.name, "01-versions-listed-restoring-issued.png");
    const back1 = await state(page);
    found.afterRestore1 = summary(back1);
    await shot(page, vp.name, "02-issued-version-open.png", "version 'Issued for quote' reopened: its project name, sheet name and drawing");
    assert.equal(back1.jobRaw, v1.jobRaw, "the project record is byte for byte version 1's");
    assert.equal(back1.priceBooks, v1.priceBooks, "the supplier price books and priced worksheet are byte for byte version 1's");
    assert.equal(back1.sheetRaw, v1.sheetRaw, "the sheet organisation is byte for byte version 1's");
    assert.equal(back1.planSha, v1.planSha, "the drawing's original bytes are the same");
    step("version 1 restored");
    found.restore2Screen = await restoreVersion(page, "Revised after site visit", vp.name, null);
    const back2 = await state(page);
    found.afterRestore2 = summary(back2);
    await shot(page, vp.name, "03-revised-version-open.png", "version 'Revised after site visit' reopened: its project name, sheet name and drawing");
    assert.equal(back2.jobRaw, v2.jobRaw, "the project record is byte for byte version 2's");
    assert.equal(back2.priceBooks, v2.priceBooks, "the price books are byte for byte version 2's");
    assert.equal(back2.sheetRaw, v2.sheetRaw, "the sheet organisation is byte for byte version 2's");
    step("version 2 restored");
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `V-01 red run failed as expected: ${evidence.failure}` : "V-01 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("V-01 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`V-01 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
