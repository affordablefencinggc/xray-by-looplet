// F-10 approved crew hours reconciled with the work package quantity measured in the project's takeoff.
// Journey: the synthetic T-11 room drawing (400 pt scale bar = 10 m; 10 m x 7.5 m room) is opened through Open drawing, the scale
// is picked and locked, a takeoff item "Framing installed" (length) is named and Runs are traced along the 10 m top wall and the
// 7.5 m right wall and assigned to it - real pointer events on the drawing. In the construction worksheet four timesheet entries
// for cost code FRAME are typed (Sam 8 h approved by Foreman on the day, Alex 6 h approved the next day, Jo 3 h "approved" by Jo,
// Kim 2 h not approved) and cost code FRAME is linked to the takeoff item by choosing it. The result shows 19 hours, 14 approved,
// 5 not approved, 17.5 m installed from the takeoff and 1.25 m per approved hour, and reports Jo's self-approval. Approving Kim's
// entry moves it to 16 approved hours and 1.094 m per approved hour. The links and approvals survive a reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f10-approved-hours.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { BAR_PT, BAR_Y, BAR_M, M_PER_PT, OUTER, PAGE } from "../../2026-10-22-t11-stock-lengths-packs/fixture/geometry.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const fixturePath = resolve(packageDir, "..", "2026-10-22-t11-stock-lengths-packs", "fixture", "Synthetic-T11-Room.pdf");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f10-approved-hours";
const runsRoot = outName === "f10-approved-hours" ? "runs" : `runs-${outName}`;
const pdf = readFileSync(fixturePath), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const TOP = [OUTER[0], OUTER[1]], RIGHT = [OUTER[1], OUTER[2]];
const lengthM = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) * M_PER_PT;
const INSTALLED = lengthM(TOP) + lengthM(RIGHT);
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f10-approved-hours/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { name: "Synthetic-T11-Room.pdf", from: "proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/", bytes: pdf.length, sha256: pdfSha, mPerPt: M_PER_PT, installedM: INSTALLED },
  input: "Playwright page.mouse (trusted pointer events) on the drawing for the scale and the runs; locator clicks, typing and native select choice for the forms; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f10-profile-"));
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
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(80); };
    // The click opens the native list; Escape closes it after the choice so no capture shows it hanging open.
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await locator.press("Escape"); await page.waitForTimeout(150); };
    const poll = async (body, arg, label) => {
      for (let i = 0; i < 100; i += 1) {
        const ok = await page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
        if (ok) return;
        await page.waitForTimeout(200);
      }
      throw new Error(`timed out: ${label}`);
    };
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
    const tapAll = async (pts) => { await focusSheet(); for (const pt of pts) await tap(pt); };
    const assignRun = async (runLabel, itemName) => {
      const select = page.locator(`select[aria-label="Item for ${runLabel}"]`);
      const options = await select.locator("option").evaluateAll((list) => list.map((o) => ({ value: o.value, text: o.textContent })).filter((o) => o.value));
      await choose(select, options.find((o) => o.text === itemName).value);
    };
    const traceRun = async (points, count) => {
      await press(page.getByRole("button", { name: /^Run/ }).first());
      await tapAll(points);
      await press(page.getByRole("button", { name: "Finish trace", exact: true }));
      await poll("return s.job.runs.length === arg", count, `run ${count} traced`);
    };

    // 1. Measure the installed work: lock the scale, name the takeoff item, trace both walls into it.
    await page.goto(baseUrl);
    await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: "Synthetic-T11-Room.pdf", mimeType: "application/pdf", buffer: pdf });
    await poll("return s.activePlanBinary?.sha256 === arg && s.lastSavedJobRevision === s.job.revision", pdfSha, "drawing opened and saved");
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }));
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    await focusSheet();
    await fill(page.getByPlaceholder("e.g. 5.4"), String(BAR_M));
    await press(page.getByRole("button", { name: "Pick two points", exact: true }));
    await tapAll([[100, BAR_Y], [100 + BAR_PT, BAR_Y]]);
    await press(page.getByRole("button", { name: "Lock scale", exact: true }));
    await poll("return s.currentCalibration.locked", null, "scale locked");
    await fill(page.getByPlaceholder("e.g. Boundary fence"), "Framing installed");
    await choose(page.locator('select:has(option[value="area"])').first(), "length");
    await press(page.getByRole("button", { name: "Add item", exact: true }));
    await poll("return (s.job.takeoffItems ?? []).some((i) => i.name === 'Framing installed')", null, "takeoff item added");
    await traceRun(TOP, 1);
    await traceRun(RIGHT, 2);
    const runLabels = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.label));
    for (const label of runLabels) await assignRun(label, "Framing installed");
    await poll("return (s.job.takeoffAssignments ?? []).length === 2", null, "both runs assigned");
    check("installed-work-measured", { runs: runLabels, expectedM: INSTALLED });
    await shot("01-takeoff-measured.png", "Takeoff: scale locked, Run 01 (10 m) and Run 02 (7.5 m) traced on the synthetic room and assigned to Framing installed", page.locator(".measure-document-preview").first(), "center");

    // 2. Timesheets with approvals, and the cost code's installed quantity linked to the takeoff item.
    let form;
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      const workbench = page.locator(".industry-workbench");
      await workbench.waitFor({ timeout: 20_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      form = workbench.locator("form[data-construction-worksheet]");
      await form.waitFor();
    };
    const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    const calculate = () => press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    const sheetText = async () => flat(await form.locator('[data-construction-section="crew-timesheets"]').innerText());
    const frameRow = async () => (await form.locator('[data-timesheet-code="FRAME"] td').allInnerTexts()).map(flat);
    await openWorksheet();
    assert.match(flat(await form.locator("[data-timesheet-takeoff-note]").innerText()), /A cost code can take its installed quantity from one of the 1 takeoff item in this project, as measured on Synthetic-T11-Room\.pdf\./);
    const entries = [
      ["E1", "Sam", "8", "Foreman", "2026-10-20"],
      ["E2", "Alex", "6", "Foreman", "2026-10-21"],
      ["E3", "Jo", "3", "Jo", "2026-10-20"],
      ["E4", "Kim", "2", "", ""],
    ];
    for (const [index, [id, worker, hours, by, on]] of entries.entries()) {
      await press(form.getByRole("button", { name: "Add timesheet entry", exact: true }));
      const row = section(`Timesheet entry ${index + 1}`);
      await fill(row.getByLabel("Timesheet entry", { exact: true }), id);
      await fill(row.getByLabel("Timesheet worker", { exact: true }), worker);
      await fill(row.getByLabel("Timesheet date", { exact: true }), "2026-10-20");
      await fill(row.getByLabel("Timesheet cost code", { exact: true }), "FRAME");
      await fill(row.getByLabel("Timesheet hours", { exact: true }), hours);
      if (by) await fill(row.getByLabel("Timesheet approved by", { exact: true }), by);
      if (on) await fill(row.getByLabel("Timesheet approved date", { exact: true }), on);
    }
    await press(form.getByRole("button", { name: "Add output", exact: true }));
    const output = section("Output 1");
    await fill(output.getByLabel("Output cost code", { exact: true }), "FRAME");
    const link = output.getByLabel("Output measured by", { exact: true });
    const options = (await link.locator("option").allInnerTexts()).map(flat);
    assert.deepEqual(options, ["Typed below (not from the project's takeoff)", "Framing installed (m)"], JSON.stringify(options));
    const itemId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems[0].id);
    await choose(link, itemId);
    assert.equal(await output.getByLabel("Output installed quantity (optional)", { exact: true }).count(), 0, "the installed quantity is not typed once linked");
    assert.equal(flat(await output.locator("[data-output-linked]").innerText()), "Unit m and the installed quantity come from the linked takeoff item.");
    check("entries-and-linked-output", { entries: entries.length, options });
    await shot("02-entries-and-link.png", "Timesheet entry 4 (Kim, not approved) and Output 1: FRAME measured by the project's takeoff item Framing installed", output, "end");

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let text = await sheetText();
    assert.match(text, /19 hours in total, 14 approved\./, text);
    assert.deepEqual(await frameRow(), ["FRAME", "19", "14", "5", "m", "17.5 (measured: Framing installed)", "1.25"]);
    assert.match(text, /Timesheet entry E3 is approved by Jo, the worker it is for\. Its hours are not counted as approved\./, text);
    assert.ok(!/self-approved|\{|undefined|NaN/.test(text), "no raw issue kind or JSON");
    check("approved-hours-against-measured", { total: 19, approved: 14, notApproved: 5, installed: INSTALLED, perApprovedHour: 1.25 });
    await shot("03-result.png", "19 hours, 14 approved, 5 not approved; 17.5 m installed from the takeoff; 1.25 m per approved hour; Jo's self-approval reported", form.locator('[data-construction-section="crew-timesheets"]'));

    // 3. Kim's entry is approved: 16 approved hours, 17.5 / 16 = 1.09375 m per approved hour, shown to 3 places.
    const kim = section("Timesheet entry 4");
    await fill(kim.getByLabel("Timesheet approved by", { exact: true }), "Foreman");
    await fill(kim.getByLabel("Timesheet approved date", { exact: true }), "2026-10-22");
    assert.equal(await form.locator("[data-construction-result]").count(), 0, "the result is cleared once an input changes");
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await sheetText();
    assert.match(text, /19 hours in total, 16 approved\./, text);
    assert.deepEqual(await frameRow(), ["FRAME", "19", "16", "3", "m", "17.5 (measured: Framing installed)", "1.094"]);
    check("approval-moves-productivity", { approved: 16, perApprovedHour: 1.094 });
    await shot("04-after-approval.png", "Kim's 2 hours approved: 16 approved, 3 not approved (Jo), 1.094 m per approved hour", form.locator('[data-construction-section="crew-timesheets"]'));

    // 4. Reload: approvals and the link are kept, and the result is the same.
    await page.reload();
    await settle();
    await poll("return s.activePlanBinary?.sha256 === arg", pdfSha, "drawing reopened after reload");
    await openWorksheet();
    assert.equal(await section("Output 1").getByLabel("Output measured by", { exact: true }).inputValue(), itemId);
    assert.equal(await section("Timesheet entry 4").getByLabel("Timesheet approved by", { exact: true }).inputValue(), "Foreman");
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    for (let i = 0; i < 25 && (await frameRow())[5] !== "17.5 (measured: Framing installed)"; i += 1) await page.waitForTimeout(200);
    assert.deepEqual(await frameRow(), ["FRAME", "19", "16", "3", "m", "17.5 (measured: Framing installed)", "1.094"]);
    check("survives-reload", {});
    await shot("05-after-reload.png", "After a reload: approvals and the takeoff link kept; the same result", form.locator('[data-construction-section="crew-timesheets"]'));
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
