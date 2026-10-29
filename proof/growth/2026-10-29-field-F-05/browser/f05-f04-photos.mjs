// F-05 punch tasks located by a mark on the project's drawing and closed with a photo stored in the project; F-04 daily site
// report attachments from the same stored photos.
// Journey: a synthetic drawing is imported as the fixture; then, with real events, it is registered as A-201 P1 under Project,
// opened in Measure from the register, its scale locked and a Marker placed where the defect is. A synthetic PNG is added under
// Checks > Evidence & exports through the photo file picker. In the construction worksheet task T9 is located on A-201 P1 by that
// mark and closed with the stored photo as its evidence; daily site report DSR-1 attaches the same photo. The result names the
// location (the mark's point in the drawing's units) and the photo by its name and fingerprint, which is checked against the
// SHA-256 of the PNG's bytes computed here. The photo is then removed from the project: with nothing retyped the worksheet says the
// photo is no longer in the project for both the task and the report, and (since the chief's points 1 and 2, 2026-10-29) counts it
// for neither: T9 is counted open and DSR-1 counts no attachment. The records survive a reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f05-f04-photos.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f05-f04-photos";
const runsRoot = outName === "f05-f04-photos" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const PAGE = { w: 600, h: 400 }, BAR = [[100, 60], [500, 60]], BAR_M = 10, DEFECT = [260, 240];
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}" height="${PAGE.h}" viewBox="0 0 ${PAGE.w} ${PAGE.h}"><rect width="${PAGE.w}" height="${PAGE.h}" fill="white"/><line x1="100" y1="60" x2="500" y2="60" stroke="black" stroke-width="2"/><text x="100" y="50" font-size="12">Scale bar: 400 units = 10 m</text><rect x="150" y="120" width="300" height="200" fill="none" stroke="black" stroke-width="3"/><rect x="240" y="316" width="40" height="8" fill="black"/><text x="20" y="380" font-size="14">SYNTHETIC A-201 LEVEL 1 P1</text></svg>`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PNG_NAME = "Synthetic-door-fixed.png", PNG_SHA = createHash("sha256").update(PNG).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f05-f04-photos/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { drawing: "Synthetic-L1-Plan.svg, written by this script and imported through the app's own import function", photo: { name: PNG_NAME, bytes: PNG.length, sha256: PNG_SHA, note: "a 1 x 1 synthetic PNG added through the app's photo file picker" } },
  input: "Playwright page.mouse (trusted pointer events) on the drawing; locator clicks, typing, native select choice and the photo file chooser; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f05-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
    const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
    const shot = async (file, label, target, block = "start") => {
      if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(250); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
    const state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
    const poll = async (body, arg, label) => { for (let i = 0; i < 100; i += 1) { if (await state(body, arg)) return; await page.waitForTimeout(200); } throw new Error(`timed out: ${label}`); };
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
    const tapAll = async (pts) => { await focusSheet(); for (const pt of pts) await tap(pt); };

    await page.goto(baseUrl);
    await settle();
    const docId = await page.evaluate(async (text) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      await useStudio.getState().importPlan(await inspectPlanBytes({ name: "Synthetic-L1-Plan.svg", bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      return useStudio.getState().job.documents.find((d) => d.name === "Synthetic-L1-Plan.svg")?.id ?? null;
    }, SVG);
    assert.ok(docId);

    // 1. Register A-201 P1, confirm it, open it in Measure, lock the scale and mark the defect.
    await press(page.getByRole("button", { name: "Project", exact: true }));
    const register = page.locator('dialog[aria-label="Project"] section[aria-label="Project source drawing register"]');
    await register.waitFor();
    const field = (label) => register.locator(`.sdr-source-form label.sdr-field:has(> span:text-matches("^${label}", "i"))`).locator("input, select").first();
    await choose(field("Source file name"), docId);
    await press(register.getByRole("radio", { name: "Register as a new drawing" }));
    await fill(field("Drawing title"), "Level 1 plan");
    await fill(field("Drawing number"), "A-201");
    await fill(field("Revision label"), "P1");
    await fill(field("Issue date"), "2026-10-01");
    await press(register.getByRole("button", { name: "Register source drawing", exact: true }));
    const issue = register.locator(".sdr-issue").first();
    await issue.waitFor();
    await press(issue.getByRole("button", { name: "Confirm source metadata", exact: true }));
    await issue.getByRole("button", { name: "Reopen metadata review", exact: true }).waitFor();
    assert.equal(await issue.locator(".sdr-status").getAttribute("aria-label"), "Revision status: Current");
    await press(issue.getByRole("button", { name: "Review this issue in Measure", exact: true }));
    await poll("return s.pane === 'measure' && s.job.activeDocumentId === arg", docId, "A-201 P1 open in Measure");
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    await focusSheet();
    await fill(page.getByPlaceholder("e.g. 5.4"), String(BAR_M));
    await press(page.getByRole("button", { name: "Pick two points", exact: true }));
    await tapAll(BAR);
    await press(page.getByRole("button", { name: "Lock scale", exact: true }));
    await poll("return s.currentCalibration.locked", null, "scale locked");
    await press(page.getByRole("button", { name: /^Marker/ }).first());
    await tapAll([DEFECT]);
    await poll("return (s.job.annotations ?? []).some((a) => a.kind === 'marker')", null, "defect marked");
    const marker = await state("const m = s.job.annotations.find((a) => a.kind === 'marker'); return { id: m.id, label: m.label, first: m.points[0] };");
    assert.ok(Math.abs(marker.first.x - DEFECT[0]) <= 3 && Math.abs(marker.first.y - DEFECT[1]) <= 3, JSON.stringify(marker.first));
    check("defect-marked-on-a201-p1", { marker });
    await shot("01-defect-marked.png", "A-201 P1 in Measure: scale locked and a marker placed in the room where the defect is", page.locator(".measure-document-preview").first(), "center");

    // 2. Add the synthetic photo through the photo file picker under Checks > Evidence & exports.
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
    await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
    await page.getByLabel("Choose site evidence photos").setInputFiles({ name: PNG_NAME, mimeType: "image/png", buffer: PNG });
    await poll("return s.job.photos.length === 1", null, "photo stored");
    const stored = await state("const p = s.job.photos[0]; return { id: p.id, name: p.name, sha256: p.sha256, capturedAt: p.capturedAt };");
    assert.equal(stored.sha256, PNG_SHA, "the stored photo's fingerprint is the SHA-256 of the bytes chosen");
    check("photo-stored-in-project", { name: stored.name, sha256: stored.sha256, capturedAt: stored.capturedAt });
    // The panel sits low in its own scroller: bring it into view there, then put the window back at the top before the capture.
    await page.locator(".photo-evidence-panel").evaluate((e) => e.scrollIntoView({ block: "start" }));
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("02-photo-stored.png", "Checks > Evidence & exports: the synthetic photo stored in the project, its SHA-256 shown");

    // 3. The worksheet: punch task T9 located by the mark and closed with the stored photo; report DSR-1 attaches it.
    let form;
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      const workbench = page.locator(".industry-workbench");
      await workbench.waitFor({ timeout: 20_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      await page.keyboard.press("Escape");
      form = workbench.locator("form[data-construction-worksheet]");
      await form.waitFor();
    };
    const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    const pick = async (locator, value) => { await choose(locator, value); await locator.press("Escape"); };
    const calculate = () => press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    const sectionText = async (name) => flat(await form.locator(`[data-construction-section="${name}"]`).innerText());
    await openWorksheet();
    await fill(form.getByLabel("Punch list as-of date", { exact: true }), "2026-10-22");
    await press(form.getByRole("button", { name: "Add task", exact: true }));
    const taskRow = section("Task 1");
    for (const [label, value] of [["Task", "T9"], ["Task title", "Fix door"], ["Task area", "Level 1"], ["Task assigned to (optional)", "Sam"]]) await fill(taskRow.getByLabel(label, { exact: true }), value);
    await pick(taskRow.getByLabel("Task drawing issue", { exact: true }), docId);
    await pick(taskRow.getByLabel("Task location mark", { exact: true }), `marker:${marker.id}`);
    await pick(taskRow.getByLabel("Task status", { exact: true }), "closed");
    await fill(taskRow.getByLabel("Task closed by", { exact: true }), "Foreman");
    await fill(taskRow.getByLabel("Task closed at", { exact: true }), "2026-10-20T15:00:00+10:00");
    assert.equal(await taskRow.getByLabel("Task plan x (optional)", { exact: true }).count(), 0, "the typed plan point is replaced once located on a drawing");
    await press(form.getByRole("button", { name: "Add evidence", exact: true }));
    const evidenceRow = section("Evidence 1");
    await fill(evidenceRow.getByLabel("Evidence task", { exact: true }), "T9");
    const photoOptions = (await evidenceRow.getByLabel("Evidence stored photo", { exact: true }).locator("option").allInnerTexts()).map(flat);
    assert.deepEqual(photoOptions, ["Typed (no photo stored in the project)", PNG_NAME], JSON.stringify(photoOptions));
    await pick(evidenceRow.getByLabel("Evidence stored photo", { exact: true }), stored.id);
    assert.equal(await evidenceRow.getByLabel("Evidence", { exact: true }).inputValue(), PNG_NAME, "the evidence takes the photo's name");
    assert.equal(await evidenceRow.getByLabel("Evidence fingerprint (SHA-256)", { exact: true }).count(), 0, "the typed fingerprint is replaced by the stored photo");
    await fill(evidenceRow.getByLabel("Evidence author", { exact: true }), "Foreman");
    await fill(evidenceRow.getByLabel("Evidence captured at", { exact: true }), "2026-10-20T14:50:00+10:00");
    await shot("03-task-and-evidence.png", "Task T9 located by the mark on A-201 P1 and its evidence chosen from the photos stored in the project", evidenceRow, "center");

    await press(form.getByRole("button", { name: "Add report", exact: true }));
    const report = section("Report 1");
    for (const [label, value] of [["Report", "DSR-1"], ["Report site", "SITE-A"], ["Report date", "2026-10-20"], ["Report author", "Foreman"], ["Report author role", "Site supervisor"], ["Report created at", "2026-10-20T17:00:00+10:00"]]) await fill(report.getByLabel(label, { exact: true }), value);
    await press(form.getByRole("button", { name: "Add work record", exact: true }));
    await fill(section("Work record 1").getByLabel("Work record report", { exact: true }), "DSR-1");
    await fill(section("Work record 1").getByLabel("Work record description", { exact: true }), "Rehang door D1");
    await press(form.getByRole("button", { name: "Add attachment", exact: true }));
    const attachmentRow = section("Attachment 1");
    await fill(attachmentRow.getByLabel("Attachment report", { exact: true }), "DSR-1");
    await pick(attachmentRow.getByLabel("Attachment stored photo", { exact: true }), stored.id);
    await fill(attachmentRow.getByLabel("Attachment author", { exact: true }), "Foreman");
    await fill(attachmentRow.getByLabel("Attachment captured at", { exact: true }), "2026-10-20T14:50:00+10:00");
    check("task-evidence-and-attachment-linked", { photoOptions });

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let punch = await sectionText("punch-list");
    const where = `Task T9 is on drawing A-201 revision P1 (Synthetic-L1-Plan.svg) at (${Number(marker.first.x.toFixed(1))}, ${Number(marker.first.y.toFixed(1))}), as marked by ${marker.label}.`;
    const closedWith = `Task T9 was closed with stored photo ${PNG_NAME} (fingerprint ${PNG_SHA.slice(0, 12)}...), captured 2026-10-20T14:50:00+10:00.`;
    assert.match(punch, /As of 2026-10-22: 0 open, 0 in progress, 1 closed\./, punch);
    assert.ok(punch.includes(where), `location in: ${punch}`);
    assert.ok(punch.includes(closedWith), `photo in: ${punch}`);
    assert.match(punch, /No issues reported by this check\./, punch);
    let dsr = await sectionText("daily-site-reports");
    const attached = `Report DSR-1: stored photo ${PNG_NAME} (fingerprint ${PNG_SHA.slice(0, 12)}...), captured 2026-10-20T14:50:00+10:00.`;
    assert.ok(dsr.includes(attached), `attachment in: ${dsr}`);
    assert.match(dsr, /DSR-1 SITE-A 2026-10-20 Foreman 0 0 Unknown 1/, dsr);
    assert.match(dsr, /No issues reported by this check\./, dsr);
    check("located-and-photographed", { where, closedWith, attached });
    await shot("04-punch-result.png", "Punch list: T9 located on A-201 P1 by the mark and closed with the stored photo, fingerprint matching the bytes", form.locator('[data-construction-section="punch-list"]'));
    await shot("05-dsr-result.png", "Daily site report DSR-1 with the stored photo as its attachment", form.locator('[data-construction-section="daily-site-reports"]'));

    // 4. The photo is removed from the project; nothing in the worksheet is retyped.
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
    await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
    await press(page.getByRole("button", { name: `Remove ${PNG_NAME}`, exact: true }));
    await poll("return s.job.photos.length === 0", null, "photo removed");
    await openWorksheet();
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    punch = await sectionText("punch-list");
    dsr = await sectionText("daily-site-reports");
    // Chief points 1 and 2 (2026-10-29, proof/growth/2026-10-29-field-photo-bytes): a removed photo proves nothing, so it is not
    // counted and T9, left with no evidence that counts, is counted open. Runs pinned to 5a9029f0 asserted the earlier sentences
    // ("... so the fingerprint stored when it was chosen is kept instead.").
    assert.ok(punch.includes(`Task T9's evidence photo ${PNG_NAME} is no longer in the project, so it is not counted as evidence.`), punch);
    assert.ok(punch.includes("Task T9 is marked closed, but none of its evidence counts, so it is counted as open."), punch);
    assert.match(punch, /As of 2026-10-22: 1 open, 0 in progress, 0 closed\./, punch);
    assert.ok(dsr.includes(`Report DSR-1's attachment ${PNG_NAME} is no longer in the project, so it is not counted as an attachment.`), dsr);
    assert.match(dsr, /DSR-1 SITE-A 2026-10-20 Foreman 0 0 Unknown 0/, dsr);
    assert.ok(!punch.includes(closedWith), "the photo line is gone once the photo is not in the project");
    check("photo-removed-is-said", {});
    await shot("06-photo-removed.png", "After the photo is removed from the project: the task and the report say so, with nothing retyped, and T9 is counted open", form.locator('[data-construction-section="punch-list"]'));

    // 5. Reload: the links and the result are the same.
    await page.reload();
    await settle();
    await openWorksheet();
    assert.equal(await section("Task 1").getByLabel("Task location mark", { exact: true }).inputValue(), `marker:${marker.id}`);
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    assert.ok((await sectionText("punch-list")).includes(where), "the location is the same after reload");
    check("survives-reload", {});
    await shot("07-after-reload.png", "After a reload: the location and the missing-photo sentence are the same", form.locator('[data-construction-section="punch-list"]'));
  } finally {
    await context.close();
  }
}

let failure = null;
try {
  for (const spec of RUNS) await runOne(spec);
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
} catch (error) {
  failure = error;
}
evidence.completedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : "PASS";
if (failure) evidence.failure = String(failure.stack ?? failure).split("\n").slice(0, 6).join("\n");
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}: ${evidence.runs.map((r) => `${r.name} ${r.checks.length} checks`).join("; ")}${failure ? `\n${evidence.failure}` : ""}`);
process.exit(failure ? 1 : 0);
