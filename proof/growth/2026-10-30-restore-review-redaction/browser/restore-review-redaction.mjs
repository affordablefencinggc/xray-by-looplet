// Z-08 on screen: the restore review's conflict text quotes a drawing's name; a key-shaped piece in that name is replaced. Desktop 1280x800 and
// tablet 834x1112, headless, a fresh profile per size, real clicks. Per size: a drawing (a valid synthetic SVG) named with a key-shaped piece is
// opened; Project > Backups saves a backup; the drawing's stored original is then removed from this browser's plan store (as if the device
// had lost it); Inspect > Review restore impact reports the real conflict "Current original plan "<name>" is missing ...". The conflict
// line must show the name with the piece replaced and the rest of the sentence intact. The review's row label ("Original plan: <name>") is the
// stored name, shown as stored.
//   node restore-review-redaction.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8133/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `restore-review-redaction-red${tag ? "-" + tag : ""}.json` : "restore-review-redaction.json");
const evidence = makeEvidence({ schema: "xray.restore-review-redaction-journey/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/BackupRestoreReview.tsx", "src/lib/credentialShapes.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

// Invented for this run.
const KEY = "PlantedFileKey0123456789abcdef";
const NAME = `Quokka plans api_key=${KEY}.svg`;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic restore review source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';

async function journey(browser, vp) {
  const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
  const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    // 1. A drawing named with a key-shaped piece.
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click({ force: true })]);
    await chooser.setFiles({ name: NAME, mimeType: "image/svg+xml", buffer: Buffer.from(SVG) });
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary !== null && s.lastSavedJobRevision === s.job.revision && s.persistenceError === null; }, null, { timeout: 60000 });
    note("the-drawing-is-open-under-its-stored-name", await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.documents.map((d) => d.name).join(" | ")), true);
    // 2. A backup, with its original present.
    await page.getByRole("button", { name: /^Project/ }).first().click(); await page.waitForTimeout(700);
    await page.locator("button.backup-trigger").click(); await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.locator(".backup-notice", { hasText: "saved and verified" }).first().waitFor({ timeout: 60000 });
    // 3. The device loses the drawing's original.
    const removed = await page.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open("xray-plan-content-v1");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => { const db = open.result, tx = db.transaction("projectDocuments", "readwrite"), store = tx.objectStore("projectDocuments"), count = store.count();
        count.onsuccess = () => { store.clear(); tx.oncomplete = () => { db.close(); resolve(count.result); }; }; };
    }));
    note("the-original-is-removed-from-this-browser-s-plan-store", `${removed} stored originals removed`, removed >= 1);
    // 4. Inspect, then Review restore impact.
    await page.getByRole("button", { name: "Inspect", exact: true }).first().click(); await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Review restore impact" }).click();
    const conflicts = page.locator('ul[aria-label="Restore conflicts"]');
    await conflicts.waitFor({ timeout: 60000 });
    const text = clean(await conflicts.innerText()).replace(/\s+/g, " "), html = await conflicts.innerHTML();
    note("the-conflict-is-reported-with-the-name-and-the-key-piece-replaced", text.slice(0, 300),
      /Current original plan .Quokka plans api_key=\[redacted\]. is missing; a complete before-restore backup cannot yet be made\./.test(text));
    note("the-key-is-not-in-the-conflict-text-or-markup", `${text.includes(KEY) ? "TEXT HAS KEY " : ""}${html.includes(KEY) ? "MARKUP HAS KEY" : "no key in text or markup"}`, !text.includes(KEY) && !html.includes(KEY));
    await conflicts.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    await shot(page, vp.name, "01-restore-conflict-key-redacted.png", "Restore review: the conflict names the drawing with the key-shaped piece replaced; the row label below shows the stored name");
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
  } finally { await context.close(); }
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    try { await journey(browser, vp); }
    catch (error) { if (!red) throw error; failures.push(clean(error instanceof Error ? error.message : error)); }
  }
  if (red) failure = Error(failures.length === viewports.length ? failures.join(" || ") : `RED RUN INVALID: only ${failures.length} of ${viewports.length} viewports failed: ${failures.join(" || ")}`);
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { const valid = failure && !String(evidence.failure).startsWith("RED RUN INVALID"); console.log(valid ? `Restore-review red run failed as expected: ${evidence.failure}` : `Restore-review red run is NOT a valid red: ${evidence.failure}`); process.exitCode = valid ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Restore-review PASS: ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
