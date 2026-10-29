// Review finding 6 (Codex, 2026-10-29): F-06/F-11 must count a supporting document only by the file this device holds, and a
// photo only by its verified bytes. Built from the F-06 and F-11 harnesses (proof/growth/2026-10-29-field-F-06 and -F-11).
// Journey, with real events: a synthetic inspection-and-permit record file and a plain synthetic drawing are imported (the
// drawing last, so it is the active one); the record is added under Project > Supporting documents as an Approval and confirmed
// current; a synthetic PNG is added under Checks > Evidence & exports. In the construction worksheet hold point H1's release
// rests on that record, permit P1 rests on it, welding W1 needs a hot work permit, and high-severity observation O1 is closed
// with the stored photo. With the files intact nothing is reported.
// Fault injection (not the behaviour under test): the record's bytes and the photo's bytes are then changed in this device's
// storage (IndexedDB), keeping every fingerprint written beside them, and the page is reloaded; later they are deleted and the
// page reloaded again. Each time the release does not count, the permit covers no work and the observation is not closed, each
// with its reason in words. On bdf0a98c the fingerprints beside the files were trusted and nothing was reported.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, a fresh context each (no profile folder is left behind).
// Usage: node f06-f11-file-bytes.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f06-f11-file-bytes";
const runsRoot = `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const FILE = "Synthetic-H1-P1-record.svg", TITLE = "H1 and P1 record";
const TEXT = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><text x="20" y="40">SYNTHETIC H1 RELEASE AND P1 HOT WORK PERMIT</text><text x="20" y="80">for proof only</text></svg>`;
const DRAWING = "Synthetic-site-plan.svg";
const DRAWING_TEXT = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect x="20" y="20" width="360" height="260" fill="none" stroke="black"/><text x="40" y="60">SYNTHETIC SITE PLAN - for proof only</text></svg>`;
const FILE_SHA = createHash("sha256").update(Buffer.from(TEXT, "utf8")).digest("hex");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PNG_NAME = "Synthetic-cable-fixed.png", PNG_SHA = createHash("sha256").update(PNG).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f06-f11-file-bytes/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { record: { file: FILE, sha256: FILE_SHA }, drawing: DRAWING, photo: { name: PNG_NAME, bytes: PNG.length, sha256: PNG_SHA } },
  input: "Playwright locator clicks (trusted mouse events), typing, native select choices and the photo file chooser; the fault is injected by writing to IndexedDB from the page",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(browser, spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
    const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    const shot = async (file, label, target, block = "start") => {
      if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
    const state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
    const poll = async (body, arg, label) => { for (let i = 0; i < 150; i += 1) { if (await state(body, arg)) return; await page.waitForTimeout(200); } throw new Error(`timed out: ${label}`); };

    await page.goto(baseUrl);
    await settle();
    const docId = await page.evaluate(async ([files]) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      for (const [name, text] of files) await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      return useStudio.getState().job.documents.find((d) => d.name === files[0][0])?.id ?? null;
    }, [[[FILE, TEXT], [DRAWING, DRAWING_TEXT]]]);
    assert.ok(docId);
    await poll("return s.job.documents.find((d) => d.id === s.job.activeDocumentId)?.name === arg", DRAWING, "the plain drawing is the active one");
    const projectId = await state("return s.job.id");

    // 1. The record in the project's supporting documents, confirmed current; the closing photo stored in the project.
    const openSupporting = async () => {
      await press(page.getByRole("button", { name: "Project", exact: true }));
      const details = page.locator('dialog[aria-label="Project"] details.project-supporting-documents');
      if (!(await details.evaluate((el) => el.hasAttribute("open")))) await press(details.locator("> summary"));
      return details.locator(".supporting-document-register");
    };
    const supporting = await openSupporting();
    const addForm = supporting.getByRole("region", { name: "Add a supporting document" }).locator("form");
    await choose(addForm.locator("label:has(> span:text-is('Imported source file')) select"), docId);
    await choose(addForm.locator("label:has(> span:text-is('Document type')) select"), "approval");
    await fill(addForm.locator("label:has(> span:text-is('Title as shown on the source')) input"), TITLE);
    await press(addForm.getByRole("button", { name: "Add supporting document", exact: true }));
    const entry = () => supporting.locator("article.sdr-support-entry", { has: page.locator(`h4:text-is("${TITLE}")`) });
    await entry().waitFor();
    await choose(entry().locator("label:has(> span:text-is('Review state')) select"), "confirmed-current");
    await press(entry().getByRole("button", { name: "Save document details", exact: true }));
    await page.waitForFunction((title) => [...document.querySelectorAll("article.sdr-support-entry")].some((a) => a.querySelector("h4")?.textContent === title && a.querySelector(".sdr-support-status")?.textContent?.trim() === "Confirmed current"), TITLE);
    await press(page.getByRole("button", { name: "Close Project", exact: true }));
    const entryId = await state("return s.job.supportingDocumentRegister.entries[0].id");
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
    await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
    await page.getByLabel("Choose site evidence photos").setInputFiles({ name: PNG_NAME, mimeType: "image/png", buffer: PNG });
    await poll("return s.job.photos.length === 1", null, "photo stored");
    const photoId = await state("return s.job.photos[0].id");
    check("record-confirmed-and-photo-stored", { title: TITLE, photo: PNG_NAME });

    // 2. The worksheet: H1's release and P1 rest on the record; W1 needs hot work; O1 closed with the stored photo.
    let form;
    const workbench = page.locator(".industry-workbench");
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      await workbench.waitFor({ timeout: 30_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      await page.keyboard.press("Escape");
      form = workbench.locator("form[data-construction-worksheet]");
      await form.waitFor();
    };
    const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    const pick = async (locator, value) => { await choose(locator, value); await locator.press("Escape"); };
    const add = async (button, legend, fields) => {
      await press(form.getByRole("button", { name: button, exact: true }));
      const row = section(legend);
      for (const [label, value] of fields) await fill(row.getByLabel(label, { exact: true }), value);
      return row;
    };
    const calculate = async () => { await press(form.getByRole("button", { name: "Calculate construction draft", exact: true })); await form.locator("[data-construction-result]").waitFor(); await page.waitForTimeout(800); };
    const itpText = async () => flat(await form.locator('[data-construction-section="inspection-test-plan"]').innerText());
    const safetyText = async () => flat(await form.locator('[data-construction-section="site-safety"]').innerText());
    await openWorksheet();
    await fill(form.getByLabel("Inspection plan", { exact: true }), "ITP-1");
    await fill(form.getByLabel("People who may release a hold", { exact: true }), "Engineer");
    const addStep = async (n, id, description, kind, completedAt) => {
      await press(form.getByRole("button", { name: "Add step", exact: true }));
      const row = section(`Step ${n}`);
      await fill(row.getByLabel("Step", { exact: true }), id);
      await fill(row.getByLabel("Step description", { exact: true }), description);
      await pick(row.getByLabel("Step type", { exact: true }), kind);
      await fill(row.getByLabel("Step completed at", { exact: true }), completedAt);
      await fill(row.getByLabel("Step completed by", { exact: true }), "Foreman");
      return row;
    };
    const h1 = await addStep(1, "H1", "Pre-pour hold", "hold", "2026-10-20T08:00:00+10:00");
    await fill(h1.getByLabel("Step released by", { exact: true }), "Engineer");
    await fill(h1.getByLabel("Step released at", { exact: true }), "2026-10-20T09:00:00+10:00");
    await pick(h1.getByLabel("Step release record", { exact: true }), entryId);
    await addStep(2, "S2", "Pour", "surveillance", "2026-10-20T10:00:00+10:00");
    await fill(form.getByLabel("Site safety as-of date", { exact: true }), "2026-10-22");
    const p1 = await add("Add permit", "Permit 1", [["Permit", "P1"], ["Permit type", "hot work"], ["Permit holder", "Welder"], ["Permit issued by", "Supervisor"], ["Permit valid from", "2026-10-20"], ["Permit valid to", "2026-10-22"], ["Permit conditions", "fire watch"], ["Permit conditions acknowledged", "fire watch"]]);
    await pick(p1.getByLabel("Permit document", { exact: true }), entryId);
    await add("Add work", "Work 1", [["Work", "W1"], ["Work description", "Weld brackets"], ["Work date", "2026-10-21"], ["Work permit types needed", "hot work"]]);
    const o1 = await add("Add observation", "Observation 1", [["Observation", "O1"], ["Observation raised date", "2026-10-18"], ["Observation raised by", "Inspector"], ["Observation description", "Loose cable"], ["Observation closed date", "2026-10-21"], ["Observation closed by", "Supervisor"]]);
    await pick(o1.getByLabel("Observation severity", { exact: true }), "high");
    await pick(o1.getByLabel("Observation closing photo", { exact: true }), photoId);
    await calculate();
    let itp = await itpText(), safety = await safetyText();
    assert.match(itp, /No hold point is blocking later work\./, itp);
    assert.match(itp, /No issues reported by this check\./, itp);
    assert.match(safety, /As of 2026-10-22: 1 permit, 0 open and 1 closed observations\./, safety);
    assert.match(safety, /No issues reported by this check\./, safety);
    check("intact-files-count", {});
    await shot("01-intact.png", "With the record and the photo intact on this device: H1's release counts, P1 covers the welding, O1 is closed; nothing reported", form.locator('[data-construction-section="site-safety"]'));

    // 3. Fault: the bytes change in this device's storage; every fingerprint written beside them stays as it was.
    const tamper = (mode) => page.evaluate(async ({ projectId, docId, photoId, mode }) => {
      const open = (name) => new Promise((resolve, reject) => { const request = indexedDB.open(name); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      // "changed": other bytes of the same length in place of the original. The photo row is rewritten as a well-formed record
      // of that other content (its own sha256 field follows the new bytes), as a replaced file would be; the project's photo
      // metadata and the document's register and metadata keep the original fingerprint.
      const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const read = async (dbName, storeName, key) => {
        const db = await open(dbName);
        const record = await new Promise((resolve, reject) => { const request = db.transaction(storeName, "readonly").objectStore(storeName).get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
        db.close();
        return record;
      };
      const write = async (dbName, storeName, key, record) => {
        const db = await open(dbName);
        await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, "readwrite"), store = tx.objectStore(storeName);
          if (record === null) store.delete(key); else store.put(record);
          tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
        });
        db.close();
      };
      // One byte flipped: the record's last byte for the drawing text; for the PNG a byte inside its image data, so it stays a well-formed PNG.
      const other = (record, at) => { const bytes = new Uint8Array(record.bytes.slice(0)); bytes[at ?? bytes.length - 1] ^= 0xff; return bytes.buffer; };
      if (mode === "missing") {
        await write("xray-plan-content-v1", "projectDocuments", [projectId, docId], null);
        await write("xray-photo-content-v2", "project-photo-content", [projectId, photoId], null);
        return;
      }
      const plan = await read("xray-plan-content-v1", "projectDocuments", [projectId, docId]);
      await write("xray-plan-content-v1", "projectDocuments", [projectId, docId], { ...plan, bytes: other(plan) });
      const photo = await read("xray-photo-content-v2", "project-photo-content", [projectId, photoId]);
      const bytes = other(photo, 45);
      await write("xray-photo-content-v2", "project-photo-content", [projectId, photoId], { ...photo, bytes, sha256: await hex(bytes) });
    }, { projectId, docId, photoId, mode });
    const afterReload = async () => {
      await page.reload(); await settle();
      await poll("return Object.values(s.assetReadiness.photos).length === 1 && !['idle', 'loading'].includes(Object.values(s.assetReadiness.photos)[0].state)", null, "photo verified at load");
      await openWorksheet();
      if (await form.locator("[data-construction-result]").count() === 0) await calculate();
      await form.locator("[data-construction-result]").waitFor();
      await page.waitForTimeout(1500);
      return { itp: await itpText(), safety: await safetyText(), photoState: await state("return Object.values(s.assetReadiness.photos)[0].state"), photoMessage: await state("return Object.values(s.assetReadiness.photos)[0].message") };
    };
    await tamper("changed");
    let seen = await afterReload();
    run.found = { changed: { photoState: seen.photoState } };
    assert.equal(seen.photoState, "corrupt", seen.photoMessage);
    assert.ok(seen.itp.includes(`Hold point H1's release rests on ${TITLE}, whose file no longer matches the fingerprint recorded when it was added, so the release is not counted.`), seen.itp);
    assert.match(seen.itp, /Step S2 is recorded as done while hold point H1 before it has not been released\./, seen.itp);
    assert.ok(seen.safety.includes(`Permit P1 rests on ${TITLE}, whose file no longer matches the fingerprint recorded when it was added, so it covers no work.`), seen.safety);
    assert.match(seen.safety, /Work W1 needs a hot work permit, but none of that type covers its date\./, seen.safety);
    assert.ok(seen.safety.includes("Observation O1's closing photo no longer matches the fingerprint recorded with it, so the observation is not closed."), seen.safety);
    assert.match(seen.safety, /1 open and 0 closed observations/, seen.safety);
    check("changed-bytes-count-for-nothing", { photoState: seen.photoState });
    await shot("02-changed-itp.png", "After the record's bytes changed on this device: H1's release does not count and the pour is reported", form.locator('[data-construction-section="inspection-test-plan"]'));
    await shot("03-changed-safety.png", "After the bytes changed: P1 covers no work, the welding is reported, and O1 is not closed because its photo no longer matches", form.locator('[data-construction-section="site-safety"]'));

    // 4. Fault: the files are gone from this device's storage.
    await tamper("missing");
    seen = await afterReload();
    run.found.missing = { photoState: seen.photoState };
    assert.equal(seen.photoState, "missing");
    assert.ok(seen.itp.includes(`Hold point H1's release rests on ${TITLE}, whose file is not in this device's storage, so the release is not counted.`), seen.itp);
    assert.ok(seen.safety.includes(`Permit P1 rests on ${TITLE}, whose file is not in this device's storage, so it covers no work.`), seen.safety);
    assert.ok(seen.safety.includes("Observation O1's closing photo is not in this device's storage, so the observation is not closed."), seen.safety);
    assert.match(seen.safety, /Observation O1 is high severity and still open\./, seen.safety);
    check("missing-files-count-for-nothing", { photoState: seen.photoState });
    await shot("04-missing-safety.png", "With the files gone from this device: P1 covers no work and O1 stays open, each said in words", form.locator('[data-construction-section="site-safety"]'));
  } finally {
    await context.close();
  }
}

let failure = null;
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of RUNS) await runOne(browser, spec);
  assert.deepEqual(evidence.browserErrors.filter((e) => !/Failed to load resource/.test(e)), [], "no browser errors");
} catch (error) {
  failure = error;
} finally { await browser.close(); }
evidence.completedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : "PASS";
if (failure) evidence.failure = String(failure.stack ?? failure).split("\n").slice(0, 6).join("\n");
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}: ${evidence.runs.map((r) => `${r.name} ${r.checks.length} checks`).join("; ")}${failure ? `\n${evidence.failure}` : ""}`);
process.exit(failure ? 1 : 0);
