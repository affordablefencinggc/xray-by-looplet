// I-10, review finding 5 (Codex, 2026-10-29): the referenced-file check compared the recorded SHA-256 fields and never hashed the stored
// bytes, so bytes replaced under an unchanged recorded hash were reported as stored and matching. At 1280x800 and 834x1112, with real
// pointer events: two synthetic SVG drawings are opened with the real Open drawing chooser; Project > Backups lists both as stored and
// verified; then the stored bytes of one are replaced, in the browser's plan store, by different bytes of the same length, keeping its
// stored record's SHA-256, size, name and kind (the fixture step: it stands for bytes damaged or replaced outside the app; the app's own
// store refuses to write bytes that do not hash to their record); Check again: that file is reported as not matching its recorded
// identity, by name, and the other is still verified; Save project backup: refused naming it, no backup added; after a reload the same.
// The harness checks independently that the stored record's hash field is unchanged and that the new bytes hash to something else.
//   node i10-bytes-replaced.mjs [--base=...] [--expect-red] [--tag=name]
import { createHash } from "node:crypto";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, conclude, eachViewport, finish, makeEvidence, repoRootOf, shotWriter, startApp, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `i10-bytes-replaced-red${tag ? "-" + tag : ""}.json` : "i10-bytes-replaced.json");
const evidence = makeEvidence({ schema: "xray.i10.bytes-replaced/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/referencedFiles.ts", "src/studio/ReferencedFilesPanel.tsx", "src/studio/ProjectBackups.tsx", "src/studio/projectBackup.ts", "src/studio/documents.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const svg = (label, w) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="120" viewBox="0 0 ${w} 120"><title>${label}</title><rect x="8" y="8" width="${w - 16}" height="104" fill="none" stroke="#173b38" stroke-width="2"/><text x="20" y="64">${label}</text></svg>`;
const DRAWINGS = [["Synthetic-Ground-Plan.svg", 240], ["Synthetic-Site-Survey.svg", 260]];
const sha = (bytes) => createHash("sha256").update(Buffer.from(bytes)).digest("hex");

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const job = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job);
    const backupCount = () => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const { projectBackupAccessForProject } = await import("/src/studio/projectBackupStorage.ts"); return (await projectBackupAccessForProject(useStudio.getState().job.id).list()).length; });
    // The stored record of one original, read straight from IndexedDB (not through the app's store), with its bytes as a plain array.
    const storedRecord = (documentId) => page.evaluate(async (id) => {
      const { useStudio } = await import("/src/studio/store.ts"); const { PLAN_CONTENT_DB, PLAN_CONTENT_STORE } = await import("/src/studio/documentContract.ts");
      const projectId = useStudio.getState().job.id;
      const db = await new Promise((resolve, reject) => { const r = indexedDB.open(PLAN_CONTENT_DB); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
      const record = await new Promise((resolve, reject) => { const r = db.transaction(PLAN_CONTENT_STORE, "readonly").objectStore(PLAN_CONTENT_STORE).get([projectId, id]); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
      db.close();
      return record ? { ...record, bytes: [...new Uint8Array(record.bytes)] } : null;
    }, documentId);
    const section = page.locator('section[aria-label="Referenced files"]');
    const openBackups = async () => {
      await page.locator("button.project-menu-trigger").click();
      await page.getByRole("button", { name: /Backups/ }).first().click();
      await section.waitFor({ timeout: 20000 });
      await page.waitForFunction(() => !!document.querySelector('section[aria-label="Referenced files"] [data-referenced-files]'), null, { timeout: 30000 });
    };
    const shown = () => section.evaluate((el) => ({
      summary: el.querySelector("[data-referenced-files]")?.textContent ?? "",
      state: el.querySelector("[data-referenced-files]")?.getAttribute("data-referenced-files") ?? null,
      files: [...el.querySelectorAll("li[data-reference]")].map((li) => ({ name: li.dataset.referenceName, status: li.dataset.reference, text: li.textContent })),
    }));

    // 1. Two synthetic drawings opened together with the real Open drawing chooser.
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles(DRAWINGS.map(([name, w]) => ({ name, mimeType: "image/svg+xml", buffer: Buffer.from(svg(name.replace(/\.svg$/, ""), w)) })));
    await page.waitForFunction(async (names) => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return names.every((n) => s.job.documents.some((d) => d.name === n)) && s.lastSavedJobRevision === s.job.revision; }, DRAWINGS.map(([n]) => n), { timeout: 90000 });
    await page.waitForTimeout(1500);
    const j0 = await job(), docs = j0.documents.filter((d) => d.source !== "sample");
    step("two-drawings-are-in-the-project", docs.map((d) => d.name).join(", "), docs.length === 2 && DRAWINGS.every(([n]) => docs.some((d) => d.name === n)));

    // 2. Project > Backups: both stored and verified.
    await openBackups();
    const before = await shown();
    step("both-are-listed-as-stored-and-verified", JSON.stringify(before),
      before.state === "ok" && before.summary === "All 2 referenced files are stored on this device and match their recorded identity." && before.files.length === 2 && before.files.every((f) => f.status === "present"));

    // 3. Fixture: the stored bytes of the first drawing are replaced by different bytes of the same length; the record's hash, size, name
    //    and kind are kept. Written straight to IndexedDB: the app's own store refuses bytes that do not hash to their record.
    const target = docs.find((d) => d.name === DRAWINGS[0][0]), other = docs.find((d) => d.id !== target.id);
    const original = await storedRecord(target.id);
    await page.evaluate(async (id) => {
      const { useStudio } = await import("/src/studio/store.ts"); const { PLAN_CONTENT_DB, PLAN_CONTENT_STORE } = await import("/src/studio/documentContract.ts");
      const projectId = useStudio.getState().job.id;
      const db = await new Promise((resolve, reject) => { const r = indexedDB.open(PLAN_CONTENT_DB); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
      await new Promise((resolve, reject) => {
        const tx = db.transaction(PLAN_CONTENT_STORE, "readwrite"), store = tx.objectStore(PLAN_CONTENT_STORE), get = store.get([projectId, id]);
        get.onsuccess = () => {
          const record = get.result, bytes = new Uint8Array(record.bytes.slice(0)), text = new TextDecoder().decode(bytes);
          const at = text.indexOf("<title>Synthetic") + "<title>".length; // "S" of the title becomes "s": one byte, same length
          bytes[at] = "s".charCodeAt(0);
          store.put({ ...record, bytes: bytes.buffer });
        };
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
      });
      db.close();
    }, target.id);
    const replaced = await storedRecord(target.id);
    const facts = { recordedInProject: target.sha256, storedHashBefore: original.sha256, storedHashAfter: replaced.sha256, bytesBefore: original.bytes.length, bytesAfter: replaced.bytes.length,
      sizeBytesAfter: replaced.sizeBytes, digestBefore: sha(original.bytes), digestAfter: sha(replaced.bytes), bytesThatDiffer: original.bytes.filter((b, i) => b !== replaced.bytes[i]).length };
    step("the-fixture-replaced-the-bytes-under-the-same-recorded-hash", JSON.stringify(facts),
      facts.storedHashAfter === facts.storedHashBefore && facts.storedHashBefore === facts.recordedInProject && facts.digestBefore === facts.recordedInProject
      && facts.bytesAfter === facts.bytesBefore && facts.sizeBytesAfter === facts.bytesAfter && facts.digestAfter !== facts.recordedInProject && facts.bytesThatDiffer === 1);

    // 4. Check again: the replaced file does not match, by name; the other is still verified.
    await section.getByRole("button", { name: "Check again", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('section[aria-label="Referenced files"] [data-referenced-files]')?.getAttribute("data-referenced-files") === "problems", null, { timeout: 30000 });
    const after = await shown();
    const expected = `1 of 2 referenced files cannot be used: ${target.name} does not match its recorded identity.`;
    step("the-replaced-file-is-reported-as-not-matching-by-name", JSON.stringify(after),
      after.summary === expected && after.files.find((f) => f.name === target.name)?.status === "mismatch" && after.files.find((f) => f.name === other.name)?.status === "present");
    await section.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-replaced-bytes-do-not-match.png", "after the bytes were replaced under the same recorded hash: that file does not match, the other is verified");

    // 5. Save project backup: refused before anything is captured, naming it; no backup is added.
    const count0 = await backupCount();
    await page.getByRole("button", { name: /Save project backup/ }).click();
    const alert = page.locator(".project-backups .backup-notice[role=alert]");
    await alert.waitFor({ timeout: 30000 });
    const refusal = clean(await alert.innerText());
    const count1 = await backupCount();
    step("saving-a-backup-is-refused-naming-it", `${refusal} | backups ${count0} -> ${count1}`,
      refusal === `1 referenced file cannot be used: ${target.name} does not match its recorded identity. Nothing was saved. Restore it from a backup that holds it, or remove what depends on it.` && count1 === count0);
    await alert.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-backup-refused.png", "Save project backup refused, naming the file whose bytes no longer match; no backup added");

    // 6. After a reload the report is the same: it is read from storage, not remembered by the page.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    await openBackups();
    const reloaded = await shown();
    step("after-a-reload-the-same-file-is-reported", reloaded.summary, reloaded.summary === expected);
    const unexpected = errors.filter((e) => !/Failed to load resource|plan bytes|source bytes|unavailable|SHA-256 verification/i.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    evidence.browserErrors.push(...errors);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "I-10 bytes", red, failure, evidence });
