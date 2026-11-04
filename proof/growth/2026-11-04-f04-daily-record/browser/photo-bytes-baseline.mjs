// Chief points 1 and 2 (2026-10-29), after review finding 6: a photo chosen as punch-list evidence (F-05), as a daily site report
// attachment (F-04) or as an observation's closing photo (F-11) counts only while it is in the project and this device holds its
// bytes, verified against its fingerprint. A photo removed from the project proves nothing.
// Built from the F-05 journey (proof/growth/2026-10-29-field-F-05) and the finding 6 journey
// (proof/growth/2026-10-29-field-review-fixes/browser/f06-f11-file-bytes.mjs).
// Journey, with real events: a plain synthetic drawing is imported; a synthetic PNG is added under Checks > Evidence & exports
// through the photo file picker. In the construction worksheet task T9 is closed with the stored photo as its evidence, daily
// site report DSR-1 attaches it, and high-severity observation O1 is closed with it. With the photo intact all three count.
// Fault injection (not the behaviour under test): the photo's bytes are changed in this device's storage (IndexedDB) as other
// well-formed content, keeping the fingerprint the project lists, and the page is reloaded. Then the photo is removed from the
// project with the app's own Remove button, and the page is reloaded once more.
// Every expectation is recorded as a check, pass or fail, and the run fails at the end if any failed, so a run on the code
// before the fix lists each expectation it misses instead of stopping at the first.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, a fresh context each (no profile folder is left behind).
// Usage: node photo-bytes.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "photo-bytes";
const runsRoot = `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const DRAWING = "Synthetic-site-plan.svg";
const DRAWING_TEXT = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect x="20" y="20" width="360" height="260" fill="none" stroke="black"/><text x="40" y="60">SYNTHETIC SITE PLAN - for proof only</text></svg>`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PNG_NAME = "Synthetic-door-fixed.png", PNG_SHA = createHash("sha256").update(PNG).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.photo-bytes/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { drawing: DRAWING, photo: { name: PNG_NAME, bytes: PNG.length, sha256: PNG_SHA, note: "a 1 x 1 synthetic PNG added through the app's photo file picker" } },
  input: "Playwright locator clicks (trusted mouse events), typing, native select choices, the photo file chooser and the photo's Remove button; the fault is injected by writing to IndexedDB from the page",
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
    // Each expectation is a check: a text that must (or must not) appear in a section, or a value that must match.
    const expect = (id, pass, detail = {}) => run.checks.push({ id, pass: Boolean(pass), ...detail });
    const has = (id, text, wanted) => expect(id, text.includes(wanted), text.includes(wanted) ? { wanted } : { wanted, found: text });
    const lacks = (id, text, unwanted) => expect(id, !text.includes(unwanted), text.includes(unwanted) ? { unwanted, found: text } : { unwanted });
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
    await page.evaluate(async ([name, text]) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
    }, [DRAWING, DRAWING_TEXT]);
    await poll("return s.job.documents.some((d) => d.name === arg)", DRAWING, "drawing imported");
    const projectId = await state("return s.job.id");

    // 1. The photo stored in the project through the photo file picker.
    const openEvidence = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
      await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
    };
    await openEvidence();
    await page.getByLabel("Choose site evidence photos").setInputFiles({ name: PNG_NAME, mimeType: "image/png", buffer: PNG });
    await poll("return s.job.photos.length === 1", null, "photo stored");
    const stored = await state("const p = s.job.photos[0]; return { id: p.id, name: p.name, sha256: p.sha256 };");
    expect("photo-stored-with-its-fingerprint", stored.sha256 === PNG_SHA, { stored });

    // 2. The worksheet: T9 closed with the photo as evidence, DSR-1 attaching it, O1 closed with it.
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
    const sectionText = async (name) => flat(await form.locator(`[data-construction-section="${name}"]`).innerText());
    const read = async () => ({ punch: await sectionText("punch-list"), dsr: await sectionText("daily-site-reports"), safety: await sectionText("site-safety") });
    await openWorksheet();

    await fill(form.getByLabel("Punch list as-of date", { exact: true }), "2026-10-22");
    await add("Add task", "Task 1", [["Task", "T9"], ["Task title", "Fix door"], ["Task area", "Level 1"], ["Task assigned to (optional)", "Sam"]]);
    await pick(section("Task 1").getByLabel("Task status", { exact: true }), "closed");
    await fill(section("Task 1").getByLabel("Task closed by", { exact: true }), "Foreman");
    await fill(section("Task 1").getByLabel("Task closed at", { exact: true }), "2026-10-20T15:00:00+10:00");
    const evidenceRow = await add("Add evidence", "Evidence 1", [["Evidence task", "T9"]]);
    await pick(evidenceRow.getByLabel("Evidence stored photo", { exact: true }), stored.id);
    await fill(evidenceRow.getByLabel("Evidence author", { exact: true }), "Foreman");
    await fill(evidenceRow.getByLabel("Evidence captured at", { exact: true }), "2026-10-20T14:50:00+10:00");

    await add("Add report", "Report 1", [["Report", "DSR-1"], ["Report site", "SITE-A"], ["Report date", "2026-10-20"], ["Report author", "Foreman"], ["Report author role", "Site supervisor"], ["Report created at", "2026-10-20T17:00:00+10:00"]]);
    await add("Add work record", "Work record 1", [["Work record report", "DSR-1"], ["Work record description", "Rehang door D1"]]);
    const attachmentRow = await add("Add attachment", "Attachment 1", [["Attachment report", "DSR-1"]]);
    await pick(attachmentRow.getByLabel("Attachment stored photo", { exact: true }), stored.id);
    await fill(attachmentRow.getByLabel("Attachment author", { exact: true }), "Foreman");
    await fill(attachmentRow.getByLabel("Attachment captured at", { exact: true }), "2026-10-20T14:50:00+10:00");

    await fill(form.getByLabel("Site safety as-of date", { exact: true }), "2026-10-22");
    const o1 = await add("Add observation", "Observation 1", [["Observation", "O1"], ["Observation raised date", "2026-10-18"], ["Observation raised by", "Inspector"], ["Observation description", "Door closer loose"], ["Observation closed date", "2026-10-21"], ["Observation closed by", "Supervisor"]]);
    await pick(o1.getByLabel("Observation severity", { exact: true }), "high");
    await pick(o1.getByLabel("Observation closing photo", { exact: true }), stored.id);
    await calculate();

    const print = PNG_SHA.slice(0, 12);
    const taskPhotoLine = `Task T9 was closed with stored photo ${PNG_NAME} (fingerprint ${print}...), captured 2026-10-20T14:50:00+10:00.`;
    const reportPhotoLine = `Report DSR-1: stored photo ${PNG_NAME} (fingerprint ${print}...), captured 2026-10-20T14:50:00+10:00.`;
    const observationPhotoLine = `Observation O1 was closed with stored photo ${PNG_NAME} (fingerprint ${print}...).`;
    let seen = await read();
    has("intact: T9 closed", seen.punch, "As of 2026-10-22: 0 open, 0 in progress, 1 closed.");
    has("intact: T9 closed with the photo", seen.punch, taskPhotoLine);
    has("intact: punch list reports nothing", seen.punch, "No issues reported by this check.");
    has("intact: DSR-1 counts 1 attachment", seen.dsr, "DSR-1 SITE-A 2026-10-20 Foreman 0 0 Unknown 1");
    has("intact: DSR-1 attaches the photo", seen.dsr, reportPhotoLine);
    has("intact: reports report nothing", seen.dsr, "No issues reported by this check.");
    has("intact: O1 closed", seen.safety, "0 open and 1 closed observations.");
    has("intact: O1 closed with the photo", seen.safety, observationPhotoLine);
    // Each section's note states the rule.
    has("note: punch list", seen.punch, "A photo counts only while it is still in the project and this device holds its bytes, checked against its fingerprint; a task marked closed with no evidence that counts is counted as open.");
    has("note: daily site reports", seen.dsr, "and counts only while that photo is still in the project and this device holds its bytes, checked against its fingerprint.");
    has("note: site safety", seen.safety, "a photo chosen from this project counts only while it is still in the project and this device holds its bytes, checked against its fingerprint.");
    await shot("01-intact-punch.png", "With the photo intact on this device: T9 is closed with the stored photo and nothing is reported", form.locator('[data-construction-section="punch-list"]'));
    await shot("02-intact-dsr.png", "With the photo intact: DSR-1 counts 1 attachment, the stored photo", form.locator('[data-construction-section="daily-site-reports"]'));

    // 3. Fault: the photo's bytes change in this device's storage; the fingerprint the project lists stays as it was.
    await page.evaluate(async ({ projectId, photoId }) => {
      const open = (name) => new Promise((resolve, reject) => { const request = indexedDB.open(name); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const db = await open("xray-photo-content-v2");
      const record = await new Promise((resolve, reject) => { const request = db.transaction("project-photo-content", "readonly").objectStore("project-photo-content").get([projectId, photoId]); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      // One byte flipped inside the image data, so it stays a well-formed PNG; the row's own sha256 field follows the new bytes,
      // as a replaced file's would. The project's photo metadata keeps the original fingerprint.
      const bytes = new Uint8Array(record.bytes.slice(0)); bytes[45] ^= 0xff;
      const next = { ...record, bytes: bytes.buffer, sha256: await hex(bytes.buffer) };
      await new Promise((resolve, reject) => { const tx = db.transaction("project-photo-content", "readwrite"); tx.objectStore("project-photo-content").put(next); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
      db.close();
    }, { projectId, photoId: stored.id });
    const afterReload = async (photoCount) => {
      await page.reload(); await settle();
      if (photoCount > 0) await poll("return Object.values(s.assetReadiness.photos).length === 1 && !['idle', 'loading'].includes(Object.values(s.assetReadiness.photos)[0].state)", null, "photo checked at load");
      await openWorksheet();
      if (await form.locator("[data-construction-result]").count() === 0) await calculate();
      await form.locator("[data-construction-result]").waitFor();
      await page.waitForTimeout(1500);
      return read();
    };
    seen = await afterReload(1);
    const photoState = await state("return Object.values(s.assetReadiness.photos)[0]?.state ?? null");
    expect("changed: the app's own photo check reports corrupt", photoState === "corrupt", { photoState });
    has("changed: T9 counted open", seen.punch, "As of 2026-10-22: 1 open, 0 in progress, 0 closed.");
    has("changed: T9's photo not counted, said", seen.punch, `Task T9's evidence photo ${PNG_NAME} no longer matches the fingerprint recorded with it, so it is not counted as evidence.`);
    has("changed: T9 not closed, said", seen.punch, "Task T9 is marked closed, but none of its evidence counts, so it is counted as open.");
    lacks("changed: no closing photo line for T9", seen.punch, taskPhotoLine);
    has("changed: DSR-1 counts 0 attachments", seen.dsr, "DSR-1 SITE-A 2026-10-20 Foreman 0 0 Unknown 0");
    has("changed: DSR-1's photo not counted, said", seen.dsr, `Report DSR-1's attachment ${PNG_NAME} no longer matches the fingerprint recorded with it, so it is not counted as an attachment.`);
    lacks("changed: no stored photo line for DSR-1", seen.dsr, reportPhotoLine);
    has("changed: O1 not closed, said", seen.safety, "Observation O1's closing photo no longer matches the fingerprint recorded with it, so the observation is not closed.");
    has("changed: O1 open", seen.safety, "1 open and 0 closed observations.");
    await shot("03-changed-punch.png", "After the photo's bytes changed on this device: T9 is counted open, and both reasons are said", form.locator('[data-construction-section="punch-list"]'));
    await shot("04-changed-dsr.png", "After the bytes changed: DSR-1 counts 0 attachments, and the reason is said", form.locator('[data-construction-section="daily-site-reports"]'));
    await shot("05-changed-safety.png", "After the bytes changed: O1 is not closed (review finding 6, as before)", form.locator('[data-construction-section="site-safety"]'));

    // 4. The photo is removed from the project with the app's own Remove button; nothing in the worksheet is retyped.
    await openEvidence();
    await press(page.getByRole("button", { name: `Remove ${PNG_NAME}`, exact: true }));
    await poll("return s.job.photos.length === 0", null, "photo removed");
    await openWorksheet();
    await calculate();
    const removedChecks = async (when) => {
      seen = await read();
      has(`${when}: T9 counted open`, seen.punch, "As of 2026-10-22: 1 open, 0 in progress, 0 closed.");
      has(`${when}: T9's removed photo not counted, said`, seen.punch, `Task T9's evidence photo ${PNG_NAME} is no longer in the project, so it is not counted as evidence.`);
      has(`${when}: T9 not closed, said`, seen.punch, "Task T9 is marked closed, but none of its evidence counts, so it is counted as open.");
      has(`${when}: DSR-1 counts 0 attachments`, seen.dsr, "DSR-1 SITE-A 2026-10-20 Foreman 0 0 Unknown 0");
      has(`${when}: DSR-1's removed photo not counted, said`, seen.dsr, `Report DSR-1's attachment ${PNG_NAME} is no longer in the project, so it is not counted as an attachment.`);
      has(`${when}: O1's removed photo closes nothing, said`, seen.safety, "Observation O1's closing photo is no longer in the project, so the observation is not closed.");
      has(`${when}: O1 open`, seen.safety, "1 open and 0 closed observations.");
      has(`${when}: O1 flagged high severity and open`, seen.safety, "Observation O1 is high severity and still open.");
    };
    await removedChecks("removed");
    await shot("06-removed-punch.png", "After the photo is removed from the project: T9 is counted open, and the photo is said to be gone", form.locator('[data-construction-section="punch-list"]'));
    await shot("07-removed-dsr.png", "After the photo is removed: DSR-1 counts 0 attachments, and the photo is said to be gone", form.locator('[data-construction-section="daily-site-reports"]'));
    await shot("08-removed-safety.png", "After the photo is removed: O1 is not closed, said in words, and flagged as high severity and open", form.locator('[data-construction-section="site-safety"]'));

    // 5. Reload: the same.
    await afterReload(0);
    await removedChecks("after reload");
    await shot("09-after-reload-safety.png", "After a reload: O1 is still not closed and the sentence is the same", form.locator('[data-construction-section="site-safety"]'));
  } finally {
    await context.close();
  }
  const failed = run.checks.filter((c) => !c.pass);
  if (failed.length > 0) throw new Error(`${spec.name}: ${failed.length} of ${run.checks.length} checks failed: ${failed.map((c) => c.id).join("; ")}`);
}

let failure = null;
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of RUNS) {
    try { await runOne(browser, spec); } catch (error) { failure ??= error; evidence.runs.at(-1).error = String(error.message ?? error).slice(0, 2000); }
  }
  if (!failure) assert.deepEqual(evidence.browserErrors.filter((e) => !/Failed to load resource/.test(e)), [], "no browser errors");
} catch (error) {
  failure = error;
} finally { await browser.close(); }
evidence.completedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : "PASS";
if (failure) evidence.failure = String(failure.stack ?? failure).split("\n").slice(0, 6).join("\n");
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}: ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks`).join("; ")}${failure ? `\n${evidence.failure}` : ""}`);
process.exit(failure ? 1 : 0);
