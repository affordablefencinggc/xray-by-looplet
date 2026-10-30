// Re-run copy (2026-10-29, w-lifecycle) of proof/growth/2026-10-29-reprove-B-10/browser/b10-corrupt-original.mjs (itself w-reprove's copy of
// the 2026-10-28 harness). Outputs go to this package; the only change is that the JSON is written as ASCII (\u escapes).
// B-10 re-proof (2026-10-28, w-reprove): a corrupt original found after the restore review refuses the real restore action,
// leaves the active project record untouched and keeps the conflicting stored bytes. Playwright port of the 2026-09-11
// asset-conflict scenario (proof/growth/2026-09-11-restore/asset-conflict.json): the same steps, with real mouse clicks,
// keyboard typing and the real file chooser at 1280x800 and 834x1112. The one scripted step is the fixture-only corruption of
// the stored original (first byte set to 0 in IndexedDB), as in the original scenario; it stands for damage after review. (The store is now "projectDocuments", scoped by project; it was "documents" on 09-11.)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const fixtureRel = "proof/growth/2026-10-21-b04-browser-restart/fixture/Synthetic-B04-Source.svg";
const svg = readFileSync(join(repoRoot, fixtureRel)), sha = v => createHash("sha256").update(v).digest("hex"), svgSha = sha(svg);
const FILE = "Synthetic-B10-Source.svg";
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const evidence = { schema: "xray.b10.corrupt-original-reprove/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { path: fixtureRel, importedAs: FILE, bytes: svg.length, sha256: svgSha }, input: "real file chooser, Playwright locator clicks (CDP mouse), keyboard typing; one scripted fixture corruption", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const profileDir = mkdtempSync(join(tmpdir(), "xray-b10-profile-"));
  const context = await chromium.launchPersistentContext(profileDir, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const until = async (pred, arg, timeout = 30_000) => { const end = Date.now() + timeout; while (Date.now() < end) { if (await page.evaluate(pred, arg)) return; await page.waitForTimeout(150); } throw new Error("timed out waiting for " + String(pred).slice(0, 160)); };
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }); };
  const saved = () => until(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.lastSavedJobRevision === s.job.revision && s.persistenceError === null; });
  const closeAll = async () => { for (let i = 0; i < 5; i++) { const open = page.locator("dialog[open]"); if (!(await open.count())) break; await open.last().getByRole("button", { name: /^Close/ }).first().click(); await page.waitForTimeout(250); } };
  const openProject = async () => { if (!(await page.getByRole("dialog", { name: "Project" }).isVisible().catch(() => false))) await page.getByRole("button", { name: "Project", exact: true }).click(); };
  const createProject = async name => {
    await openProject(); await page.getByRole("button", { name: "Project library", exact: true }).click();
    const lib = page.getByRole("dialog", { name: "Project library" });
    await lib.getByLabel("New project name").click(); await page.keyboard.type(name);
    await lib.getByRole("button", { name: "Create project", exact: true }).click();
    await until(async n => (await import("/src/studio/store.ts")).useStudio.getState().job.name === n, name); await saved(); await closeAll();
  };
  const storedOriginal = () => page.evaluate(async name => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open("xray-plan-content-v1"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const all = await new Promise((res, rej) => { const tx = db.transaction("projectDocuments", "readonly"), r = tx.objectStore("projectDocuments").getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    db.close(); const v = all.find(x => x.name === name); if (!v) return null;
    const bytes = new Uint8Array(v.bytes); return { count: all.filter(x => x.name === name).length, first: bytes[0], length: bytes.length, hex16: [...bytes.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("") };
  }, FILE);

  try {
    await page.goto(baseUrl); await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(800);
    await createProject("Library proof");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: FILE, mimeType: "image/svg+xml", buffer: svg });
    await until(async w => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === w, svgSha); await saved();
    const original = await storedOriginal();
    assert.ok(original && original.first === 0x3c, "the stored original starts with '<'");
    // Save a backup of this project.
    await openProject(); await page.getByRole("button", { name: /Backups/ }).first().click();
    const backups = page.locator(".project-backups");
    await backups.getByRole("button", { name: /Save project backup/ }).click();
    await backups.locator(".backup-item").first().waitFor();
    await until(() => document.querySelector(".project-backups")?.getAttribute("aria-busy") !== "true");
    check("backup-saved", { item: await backups.locator(".backup-item").first().innerText(), storedOriginal: original });
    await closeAll();
    // Switch to another project and back (the 09-11 scenario restored from the other project; backups are now listed per
    // project, so the review is made from the backed-up project's own backup list after the round trip).
    const libraryProofId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await createProject("Before restore");
    await openProject(); await page.getByRole("button", { name: "Project library", exact: true }).click();
    await page.getByRole("dialog", { name: "Project library" }).locator(`li[data-project-id="${libraryProofId}"]`).getByRole("button", { name: "Open", exact: true }).click();
    await until(async id => (await import("/src/studio/store.ts")).useStudio.getState().job.id === id, libraryProofId); await saved(); await closeAll();
    const activeBefore = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));
    await openProject(); await page.getByRole("button", { name: /Backups/ }).first().click();
    const items = backups.locator(".backup-item");
    await items.first().waitFor({ timeout: 15_000 }).catch(() => {});
    if (!(await items.count())) throw new Error("no backup listed for the open project: " + (await backups.innerText()).slice(0, 400));
    await items.first().getByRole("button", { name: "Inspect", exact: true }).click();
    const review = page.locator(".backup-restore-review");
    await review.getByRole("button", { name: "Review restore impact", exact: true }).click();
    await review.locator(".restore-review-result").waitFor();
    const reviewText = await review.locator(".restore-review-result").innerText();
    assert.equal(await review.locator(".restore-conflicts").count(), 0, "the review finds no conflict before the damage");
    await review.locator(".restore-review-result").scrollIntoViewIfNeeded(); await shot("01-review-clean.png", "Restore review: integrity complete, no conflicts, workspace unchanged");
    check("review-clean", { result: reviewText });
    // Fixture-only damage after the review: the stored original's first byte becomes 0.
    await page.evaluate(async name => {
      const db = await new Promise((res, rej) => { const r = indexedDB.open("xray-plan-content-v1"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      await new Promise((res, rej) => { const tx = db.transaction("projectDocuments", "readwrite"), s = tx.objectStore("projectDocuments"), r = s.getAll();
        r.onsuccess = () => { const v = r.result.find(x => x.name === name); if (!v) { tx.abort(); return; } const bytes = v.bytes.slice(0); new Uint8Array(bytes)[0] = 0; s.put({ ...v, bytes }); };
        tx.oncomplete = res; tx.onabort = () => rej(tx.error ?? new Error("fixture missing")); });
      db.close();
    }, FILE);
    const damaged = await storedOriginal();
    assert.equal(damaged.first, 0);
    let reloaded = false; page.on("framenavigated", f => { if (f === page.mainFrame()) reloaded = true; });
    await review.getByRole("button", { name: "Restore this snapshot and reload", exact: true }).click();
    const alert = review.getByRole("alert"); await alert.waitFor({ timeout: 30_000 });
    const alertText = await alert.innerText();
    await page.waitForTimeout(1500);
    const activeAfter = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));
    assert.equal(activeAfter, activeBefore, "the active project record is byte-identical after the refused restore");
    assert.equal(reloaded, false, "the page did not reload"); assert.ok(await page.locator(".workbench").count(), "the editor is still mounted");
    const kept = await storedOriginal();
    assert.deepEqual(kept, damaged, "the conflicting stored bytes are kept, not overwritten");
    await alert.scrollIntoViewIfNeeded(); await shot("02-restore-refused.png", "Restore refused after the original was damaged; the workspace stays as it was");
    check("restore-refused", { alert: alertText, activeRecordUnchanged: true, activeRecordSha256: sha(activeBefore ?? ""), reloaded, storedOriginalAfter: kept });
    check("browser-errors", { count: evidence.browserErrors.length });
  } finally { await context.close(); rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
}
try { for (const spec of RUNS) await runOne(spec); }
// Written as ASCII: characters outside it (the app's em dash, middle dot and curly quotes) are kept exactly as JSON \u escapes.
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "b10-corrupt-original.json"), JSON.stringify(evidence, null, 2).replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`B-10 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
