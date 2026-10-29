// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-06/browser/d06-reorder-group.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d06-reorder-group-sheets/browser/d06-reorder-group.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// D-06 acceptance: discipline groups and sheet order persist after a restart and appear in the exported sheet register.
// Disciplines are typed in the Edit sheet form, "Group by discipline" and the move buttons are clicked, then the browser PROCESS is
// closed and relaunched on the same profile, and the downloaded register file is read back and compared.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-d06-reorder-group-sheets"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(join(sourcePackage, "fixture", "Synthetic-D06-Plan.pdf")), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d06.reorder-group/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/SheetManager.tsx", "src/studio/sheetLifecycle.ts", "src/studio/store.ts", "src/studio/Studio.tsx"]) },
  fixture: { name: "Synthetic-D06-Plan.pdf", bytes: pdf.length, sha256: pdfSha, pages: 3, note: "the D-14 synthetic three-page plan, reused unchanged" },
  input: "Playwright locator clicks and typing (CDP input, pointerType mouse); no touch tap", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d06-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const launch = () => chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  let context = await launch();
  let page;
  const wire = async () => {
    page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
    page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  };
  await wire();
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const manager = () => page.locator("section.sheet-manager");
  const shot = async (file, label) => {
    await manager().evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const openManager = async () => {
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.getByRole("button", { name: /Sheets/ }).first().click();
    const summary = page.locator("details.drawing-sheet-manager > summary"); await summary.waitFor();
    if (!(await page.locator("details.drawing-sheet-manager").evaluate(d => d.open))) await summary.click();
    await manager().waitFor();
  };
  const rows = () => manager().locator("ol.sheet-manager-list > li").evaluateAll(list => list.map(li => ({ page: Number(li.dataset.originalPage), discipline: li.dataset.discipline, name: li.querySelector(".sheet-manager-title strong").textContent })));
  const row = n => manager().locator(`ol.sheet-manager-list > li[data-original-page="${n}"]`);
  const headings = () => manager().locator("h3.sheet-discipline-heading").allInnerTexts();
  const edit = async (n, name, discipline) => {
    await row(n).getByRole("button", { name: /^Rename / }).click();
    const form = manager().locator("form.sheet-manager-rename");
    await form.getByLabel("Sheet name").fill(name);
    await form.getByLabel("Discipline").fill(discipline);
    await form.getByRole("button", { name: "Save name", exact: true }).click();
    await form.waitFor({ state: "detached" });
  };
  const stored = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => key.startsWith("xray.sheet-lifecycle.v1:")); return JSON.parse(localStorage.getItem(k)).pages.map(p => ({ page: p.pageIndex + 1, name: p.name, discipline: p.discipline ?? null })); });
  const exportRegister = async () => {
    const [download] = await Promise.all([page.waitForEvent("download"), manager().getByRole("button", { name: "Export sheet register", exact: true }).click()]);
    const path = join(runDir, download.suggestedFilename()); await download.saveAs(path);
    return { file: download.suggestedFilename(), text: readFileSync(path, "utf8") };
  };

  await page.goto(baseUrl); await settle();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-D06-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async expected => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await openManager();
  assert.deepEqual((await rows()).map(r => r.page), [1, 2, 3]);

  // Name and assign disciplines out of alphabetical order: page 1 Electrical, page 2 Architecture, page 3 Civil.
  await edit(1, "Power plan", "Electrical");
  await edit(2, "Ground floor plan", "Architecture");
  await edit(3, "Drainage plan", "Civil");
  assert.deepEqual((await rows()).map(r => r.discipline), ["Electrical", "Architecture", "Civil"]);
  await shot("01-disciplines-assigned.png", "Three sheets named and assigned Electrical, Architecture, Civil");

  // Group by discipline: groups sort alphabetically, so the order becomes 2, 3, 1.
  await manager().getByRole("button", { name: "Group by discipline", exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll("section.sheet-manager ol.sheet-manager-list > li")].map(li => li.dataset.originalPage).join() === "2,3,1");
  assert.deepEqual(await headings(), ["Architecture", "Civil", "Electrical"]);
  await shot("02-grouped.png", "After Group by discipline: Architecture, Civil, Electrical (pages 2, 3, 1)");
  check("grouped", { order: (await rows()).map(r => r.page), headings: await headings() });

  // Manual reorder inside the grouped list: move Electrical (page 1) up above Civil.
  await row(1).getByRole("button", { name: /Move .* up/ }).click();
  await page.waitForFunction(() => [...document.querySelectorAll("section.sheet-manager ol.sheet-manager-list > li")].map(li => li.dataset.originalPage).join() === "2,1,3");
  const arranged = await rows();
  assert.deepEqual(arranged.map(r => r.page), [2, 1, 3]);
  assert.deepEqual(await headings(), ["Architecture", "Electrical", "Civil"]);
  await shot("03-reordered.png", "Page 1 moved up: order 2, 1, 3 with headings Architecture, Electrical, Civil");
  const storedBefore = await stored();
  check("reordered", { rows: arranged, stored: storedBefore });

  // Export now, then compare to the screen.
  const exported = await exportRegister();
  const doc = JSON.parse(exported.text);
  assert.equal(doc.format, "xray.sheet-register/v1");
  assert.deepEqual(doc.sheets.map(s => s.originalPage), [2, 1, 3]);
  assert.deepEqual(doc.sheets.map(s => s.order), [1, 2, 3]);
  assert.deepEqual(doc.sheets.map(s => s.discipline), ["Architecture", "Electrical", "Civil"]);
  assert.deepEqual(doc.sheets.map(s => s.name), ["Ground floor plan", "Power plan", "Drainage plan"]);
  assert.equal(doc.source.sha256, pdfSha);
  check("export-matches-screen", { file: exported.file, exportSha256: sha(exported.text), sheets: doc.sheets.map(({ order, originalPage, name, discipline }) => ({ order, originalPage, name, discipline })) });

  // Restart: close the whole browser process and relaunch it on the same profile.
  await context.close();
  context = await launch(); await wire();
  await page.goto(baseUrl); await settle();
  await page.waitForFunction(async expected => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 30_000 });
  await openManager();
  const after = await rows();
  assert.deepEqual(after, arranged, "order, names and disciplines identical after a browser restart");
  assert.deepEqual(await headings(), ["Architecture", "Electrical", "Civil"]);
  assert.deepEqual(await stored(), storedBefore);
  await shot("04-after-browser-restart.png", "After closing and relaunching the browser the groups and order are unchanged");
  const exportedAfter = await exportRegister();
  assert.equal(exportedAfter.text, exported.text, "the exported register is byte-identical after the restart");
  check("restart", { rows: after, exportSha256: sha(exportedAfter.text) });

  // The sheet rail (desktop) follows the same order; the discipline filter narrows the list.
  await manager().getByLabel("Filter discipline group").selectOption("Civil");
  assert.deepEqual((await rows()).map(r => r.page), [3]);
  await shot("05-civil-filter.png", "Filtering to Civil shows only the drainage plan");
  check("filter", { shown: (await rows()).map(r => r.page) });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d06-reorder-group.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-06 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
