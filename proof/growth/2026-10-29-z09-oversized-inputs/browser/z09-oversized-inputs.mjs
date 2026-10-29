// Z-09: oversized inputs through every file chooser that has a size limit, and a full IndexedDB.
// Real headless Chromium, fresh profile, desktop 1280x800 and tablet 834x1112, real clicks and the real file chooser (files passed by path).
//
//   node z09-oversized-inputs.mjs <base url> [--expect-red] [--viewport=desktop|tablet]
//
// Every file is invented here in a temporary folder and deleted afterwards: a CSV one byte over the 2 MB price sheet limit, a PNG-signed file
// one byte over the 25 MiB photo limit, an SVG and a DXF 1 MiB over the 100 MB plan limit, and a backup 1 MiB over the 200 MB package limit.
// Each must be refused in words quickly, leave the project and its stores unchanged, and leave the page responsive (a tab click afterwards
// is timed). Then the browser's storage quota for the app is lowered through the DevTools protocol (Storage.overrideQuotaForOrigin) to
// just above what the app already uses, and a valid 3 MB drawing is opened: the drawing store (IndexedDB) cannot hold it.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, openSync, writeSync, closeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `z09-oversized-inputs${red ? "-red" : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.z09.oversized-inputs/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/documents.ts", "src/studio/evidence.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/ProjectBackups.tsx", "src/studio/projectBackup.ts", "src/studio/engine.ts"] });
const shot = shotWriter({ packageDir, evidence, red });
const MiB = 1024 * 1024;
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);

// ---------------------------------------------------------------- invented files
const dir = mkdtempSync(join(tmpdir(), "xray-z09-files-"));
function bigFile(name, head, totalBytes, tail = "") {
  const path = join(dir, name), fd = openSync(path, "w");
  const headBytes = Buffer.from(head, "utf8"), tailBytes = Buffer.from(tail, "utf8");
  writeSync(fd, headBytes);
  const chunk = Buffer.alloc(MiB, 0x20);
  let left = totalBytes - headBytes.length - tailBytes.length;
  while (left > 0) { const n = Math.min(left, chunk.length); writeSync(fd, chunk, 0, n); left -= n; }
  writeSync(fd, tailBytes); closeSync(fd);
  return path;
}
const FILES = {
  priceSheet: bigFile("Oversized-rates.csv", "description,unit,rate\nPost,ea,12.50\n", 2 * MiB + 1),
  photo: bigFile("Oversized-photo.png", "\x89PNG\r\n\x1a\n", 25 * MiB + 1),
  svg: bigFile("Oversized-plan.svg", '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><!--', 101 * MiB, "--></svg>"),
  dxf: bigFile("Oversized-plan.dxf", "0\nSECTION\n2\nENTITIES\n999\n", 101 * MiB, "\n0\nENDSEC\n0\nEOF\n"),
  backup: bigFile("Oversized-backup.json", '{"format":"xray.workspace-backup/v4","pad":"', 201 * MiB, '"}'),
};
// A valid 3 MB drawing for the full-storage step: an SVG of many short lines.
const lines = []; for (let i = 0; i < 40000; i++) lines.push(`<line x1="${i % 200}" y1="${(i * 7) % 200}" x2="${(i * 3) % 200}" y2="${(i * 11) % 200}" stroke="black"/>`);
const validSvg = join(dir, "Full-storage-plan.svg");
writeFileSync(validSvg, `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">${lines.join("")}</svg>`);

const projectState = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const s = useStudio.getState(), id = s.job.id;
  return { revision: s.job.revision, documents: s.job.documents.filter((d) => d.source !== "sample").length, photos: s.job.photos.length,
    priceBooks: localStorage.getItem("xray:price-books:v1:" + id), jobRaw: localStorage.getItem("xray:fencing-job:v2") };
});
async function timedTabClick(page, name) {
  const started = Date.now();
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.waitForTimeout(50);
  return Date.now() - started;
}
async function refusal(page, pattern, timeout = 30000) {
  const node = page.getByText(pattern).first();
  const started = Date.now();
  await node.waitFor({ timeout });
  return { text: clean(await node.innerText()).replace(/\s+/g, " ").slice(0, 400), ms: Date.now() - started };
}
async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.files = Object.fromEntries(Object.entries(FILES).map(([k, p]) => [k, { name: p.split(/[\\/]/).pop(), bytes: { priceSheet: 2 * MiB + 1, photo: 25 * MiB + 1, svg: 101 * MiB, dxf: 101 * MiB, backup: 201 * MiB }[k] }]));
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    const before = await projectState(page);

    // ---- drawings: an SVG and a DXF over the 100 MB plan limit, through Open drawing
    for (const [kind, path] of [["svg", FILES.svg], ["dxf", FILES.dxf]]) {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(path);
      found[kind] = await refusal(page, /larger than the 100 MB plan limit/);
      found[kind].tabClickMs = await timedTabClick(page, "Takeoff");
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(300);
      if (kind === "svg") await shot(page, vp.name, "01-oversized-drawing-refused.png", "an SVG over the 100 MB plan limit refused in words");
    }
    step(vp.name + " drawings refused");

    // ---- photo over 25 MiB, through Checks > Evidence & exports
    await page.getByRole("button", { name: "Checks", exact: true }).first().click();
    await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
    await page.locator('input[aria-label="Choose site evidence photos"]').setInputFiles(FILES.photo);
    found.photo = await refusal(page, /exceeds the 25 MiB photo limit/);
    await page.getByText(/exceeds the 25 MiB photo limit/).first().scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-oversized-photo-refused.png", "a photo over the 25 MiB limit refused in words");
    found.photo.tabClickMs = await timedTabClick(page, "Estimate");
    step("photo refused");

    // ---- price sheet over 2 MB, through Estimate > Import price sheet
    await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60000 });
    const section = page.locator('section[aria-label="Project price books"]');
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(FILES.priceSheet);
    found.priceSheet = await refusal(page, /up to 2 MB/);
    await shot(page, vp.name, "03-oversized-price-sheet-refused.png", "a price sheet over 2 MB refused in words");
    found.priceSheet.tabClickMs = await timedTabClick(page, "Drawings");
    step("price sheet refused");

    // ---- backup over 200 MB, through Backups > Import backup
    await openBackups(page);
    const [bChooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Import backup" }).click()]);
    await bChooser.setFiles(FILES.backup);
    found.backup = await refusal(page, /exceeds the 200 MB package limit/);
    await shot(page, vp.name, "04-oversized-backup-refused.png", "a backup over 200 MB refused in words");
    await page.keyboard.press("Escape"); await page.waitForTimeout(400);
    found.backup.tabClickMs = await timedTabClick(page, "Takeoff");
    step("backup refused");

    const afterRefusals = await projectState(page);
    found.unchangedAfterRefusals = JSON.stringify(afterRefusals) === JSON.stringify(before);
    assert.equal(found.unchangedAfterRefusals, true, "five refused files left the project and its stores unchanged");
    for (const k of ["svg", "dxf", "photo", "priceSheet", "backup"]) assert.ok(found[k].tabClickMs < 2000, k + ": the page answered a tab click within 2 s (" + found[k].tabClickMs + " ms)");

    // ---- a full drawing store. Chromium's DevTools quota override did not limit IndexedDB writes in this headless build (measured: the
    // override reported active, the page still saw a 10 GB quota and a 2 MB write succeeded), and filling a 10 GB quota for real is not
    // possible on this machine. So the full store is INJECTED, the way a full disk reaches an app: every read-write IndexedDB transaction
    // aborts before its writes land, and its error is the browser's own QuotaExceededError (a DOMException with an empty message, which
    // is what Chromium gives for an IndexedDB quota failure). Nothing is written. Said so in the README.
    await page.evaluate(() => {
      window.__z09Full = true;
      const original = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (...args) {
        const tx = original.apply(this, args);
        if (window.__z09Full && args[1] === "readwrite") {
          const quota = new DOMException("", "QuotaExceededError");
          Object.defineProperty(tx, "error", { configurable: true, get: () => quota });
          Promise.resolve().then(() => { try { tx.abort(); } catch { /* already finished */ } });
        }
        return tx;
      };
    });
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(300);
    const [fChooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await fChooser.setFiles(validSvg);
    await page.waitForTimeout(6000);
    found.fullStorage = { says: clean(await page.locator('[role="alert"]').allInnerTexts().then((t) => t.join(" | "))).replace(/\s+/g, " ").slice(0, 900) };
    const afterFull = await projectState(page);
    found.fullStorage.documentsAfter = afterFull.documents;
    found.fullStorage.projectUnchanged = afterFull.jobRaw === before.jobRaw;
    found.fullStorage.planRowsAfter = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const { createBrowserPlanStore } = await import("/src/studio/documents.ts"); const s = createBrowserPlanStore(); return s.list ? (await s.list(useStudio.getState().job.id)).length : null; }).catch((e) => "not countable: " + e.message);
    await shot(page, vp.name, "05-full-storage-drawing-refused.png", "the drawing store full (injected QuotaExceededError): what the person is told");
    assert.match(found.fullStorage.says, /The drawing was not saved\. This browser's storage is full/, "the drawing refusal is the plain storage-full sentence");
    assert.doesNotMatch(found.fullStorage.says, /QuotaExceeded|DOMException|IDB|transaction/i, "no raw exception text");
    assert.equal(found.fullStorage.documentsAfter, 0, "no drawing was added");
    assert.equal(found.fullStorage.projectUnchanged, true, "the project record is unchanged");
    // The photo store, full the same way.
    await page.getByRole("button", { name: "Checks", exact: true }).first().click();
    await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
    await page.locator('input[aria-label="Choose site evidence photos"]').setInputFiles({ name: "site-photo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64") });
    await page.waitForTimeout(4000);
    found.fullPhoto = { says: clean(await page.locator('[role="alert"]').allInnerTexts().then((t) => t.join(" | "))).replace(/\s+/g, " ").slice(0, 600), photosAfter: (await projectState(page)).photos };
    await page.getByText(/The photo was not saved/).first().scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, vp.name, "06-full-storage-photo-refused.png", "the photo store full (injected QuotaExceededError): what the person is told");
    assert.match(found.fullPhoto.says, /storage is full/i, "the photo refusal says the browser's storage is full");
    assert.doesNotMatch(found.fullPhoto.says, /QuotaExceeded|DOMException/i, "no raw exception text for the photo");
    assert.equal(found.fullPhoto.photosAfter, 0, "no photo was added");
    // Storage freed: the same drawing opens.
    await page.evaluate(() => { window.__z09Full = false; });
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(400);
    const [gChooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Open drawing|Add drawing/ }).first().click()]);
    await gChooser.setFiles(validSvg);
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.some((d) => d.source !== "sample"); }, null, { timeout: 60000 }).catch(() => {});
    found.afterStorageFreed = await projectState(page).then((s) => ({ documents: s.documents }));
    assert.equal(found.afterStorageFreed.documents, 1, "with storage free again the same drawing opens");
    console.log(JSON.stringify({ fullStorage: found.fullStorage, afterStorageFreed: found.afterStorageFreed }));
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); rmSync(dir, { recursive: true, force: true }); }
if (red) { console.log(evidence.result === "FAIL" ? `Z-09 red run failed as expected: ${evidence.failure}` : "Z-09 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("Z-09 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`Z-09 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
