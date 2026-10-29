// F-13 progress claims reconciled with the project's own measured takeoff.
// Journey: the synthetic T-11 room drawing (a 400 pt scale bar = 10 m; a 10 m x 7.5 m room) is opened through Open drawing, the
// scale is picked and locked, a takeoff item "Pipe installed" (length) is named, and a Run is traced along the 10 m top wall and
// assigned to it - all with real pointer events on the drawing. In the construction worksheet a contract item PIPE (40 m at 12.50)
// is linked to that takeoff item by choosing it from a list, and two cumulative claims are entered: 6 m, then 12 m. The worksheet
// reports claim 2 (12 m) as more than the 10 m measured. A second Run along the 7.5 m right wall is then traced and assigned; with
// nothing in the worksheet retyped, claim 2 is within the 17.5 m now measured and nothing is reported. The link survives a reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f13-claims-measured.mjs [baseUrl] [outName]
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
const outName = process.argv[3] ?? "f13-claims-measured";
const runsRoot = outName === "f13-claims-measured" ? "runs" : `runs-${outName}`;
const pdf = readFileSync(fixturePath), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
// Expected lengths are computed from the fixture geometry, never read from the app.
const TOP = [OUTER[0], OUTER[1]], RIGHT = [OUTER[1], OUTER[2]];
const lengthM = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) * M_PER_PT;
const TOP_M = lengthM(TOP), RIGHT_M = lengthM(RIGHT);
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f13-claims-measured/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { name: "Synthetic-T11-Room.pdf", from: "proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/", bytes: pdf.length, sha256: pdfSha, mPerPt: M_PER_PT, topWallM: TOP_M, rightWallM: RIGHT_M },
  input: "Playwright page.mouse (trusted pointer events) on the drawing for the scale and the runs; locator clicks, typing and native select choice for the forms; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f13-profile-"));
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
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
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
    const openTakeoff = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }));
      await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    };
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

    // 1. Open the synthetic drawing, lock its scale, name a takeoff item and trace the 10 m top wall into it.
    await page.goto(baseUrl);
    await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: "Synthetic-T11-Room.pdf", mimeType: "application/pdf", buffer: pdf });
    await poll("return s.activePlanBinary?.sha256 === arg && s.lastSavedJobRevision === s.job.revision", pdfSha, "drawing opened and saved");
    await openTakeoff();
    await focusSheet();
    await fill(page.getByPlaceholder("e.g. 5.4"), String(BAR_M));
    await press(page.getByRole("button", { name: "Pick two points", exact: true }));
    await tapAll([[100, BAR_Y], [100 + BAR_PT, BAR_Y]]);
    await press(page.getByRole("button", { name: "Lock scale", exact: true }));
    await poll("return s.currentCalibration.locked", null, "scale locked");
    await fill(page.getByPlaceholder("e.g. Boundary fence"), "Pipe installed");
    await choose(page.locator('select:has(option[value="area"])').first(), "length");
    await press(page.getByRole("button", { name: "Add item", exact: true }));
    await poll("return (s.job.takeoffItems ?? []).some((i) => i.name === 'Pipe installed')", null, "takeoff item added");
    await traceRun(TOP, 1);
    const runLabels = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.label));
    await assignRun(runLabels[0], "Pipe installed");
    await poll("return (s.job.takeoffAssignments ?? []).length === 1", null, "run assigned");
    check("top-wall-measured-and-assigned", { run: runLabels[0], expectedM: TOP_M });
    await shot("01-takeoff-top-wall.png", "Takeoff: the scale locked on the synthetic room drawing and Run 1 traced along the 10 m top wall, assigned to Pipe installed", page.locator(".measure-document-preview").first(), "center");

    // 2. The construction worksheet: link contract item PIPE to the takeoff item and enter two cumulative claims.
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
    const claimsText = async () => flat(await form.locator('[data-construction-section="progress-claims"]').innerText());
    const measuredRow = async () => (await form.locator('[data-claim-measured-item="PIPE"] td').allInnerTexts()).map(flat);
    await openWorksheet();
    const note = flat(await form.locator("[data-claim-takeoff-note]").innerText());
    assert.match(note, /A contract item can be measured by one of the 1 takeoff item in this project/, note);
    assert.match(note, /on Synthetic-T11-Room\.pdf\./, note);
    await press(form.getByRole("button", { name: "Add contract item", exact: true }));
    const item = section("Contract item 1");
    await fill(item.getByLabel("Contract item", { exact: true }), "PIPE");
    const link = item.getByLabel("Contract item measured by", { exact: true });
    const options = (await link.locator("option").allInnerTexts()).map(flat);
    assert.deepEqual(options, ["Not linked to the project's takeoff", "Pipe installed (m)"], JSON.stringify(options));
    const itemId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems[0].id);
    await choose(link, itemId);
    assert.equal(await item.getByLabel("Contract item unit", { exact: true }).count(), 0, "the unit comes from the takeoff item once linked");
    assert.equal(flat(await item.locator("[data-claim-item-linked]").innerText()), "Unit m, from the linked takeoff item.");
    await fill(item.getByLabel("Contract item contract quantity", { exact: true }), "40");
    await fill(item.getByLabel("Contract item rate", { exact: true }), "12.50");
    for (const [n, end] of [["1", "2026-09-30"], ["2", "2026-10-31"]]) {
      await press(form.getByRole("button", { name: "Add claim", exact: true }));
      const claim = section(`Claim ${n}`);
      await fill(claim.getByLabel("Claim number", { exact: true }), n);
      await fill(claim.getByLabel("Claim period end", { exact: true }), end);
    }
    for (const [n, qty] of [["1", "6"], ["2", "12"]]) {
      await press(form.getByRole("button", { name: "Add claim line", exact: true }));
      const line = section(`Claim line ${n}`);
      await fill(line.getByLabel("Claim line claim", { exact: true }), n);
      await fill(line.getByLabel("Claim line item", { exact: true }), "PIPE");
      await fill(line.getByLabel("Claim line cumulative quantity", { exact: true }), qty);
    }
    check("contract-item-linked-by-choice", { options, unit: "m" });
    await shot("02-contract-item-linked.png", "Contract item PIPE linked to the project's takeoff item Pipe installed by choosing it; its unit comes from the takeoff", item);

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let text = await claimsText();
    assert.match(text, /Claim 1, to 2026-09-30: this claim 75\.00, cumulative 75\.00/, text);
    assert.match(text, /Claim 2, to 2026-10-31: this claim 75\.00, cumulative 150\.00/, text);
    assert.deepEqual(await measuredRow(), ["PIPE", "Pipe installed", "m", "12 (claim 2)", "10", "1", "0"]);
    assert.match(text, /Claim 2 claims 12 m of item PIPE to date, more than the 10 m measured for takeoff item Pipe installed in the project's takeoff\./, text);
    assert.ok(!/claimed-more-than-measured|\{|undefined|NaN/.test(text), "no raw issue kind or JSON");
    check("over-claim-against-measured", { claimed: 12, measured: TOP_M, claim2: "75.00 this claim, 150.00 cumulative" });
    await shot("03-over-claim.png", "Claim 2 (12 m to date) is reported as more than the 10 m measured for Pipe installed; the claim arithmetic is unchanged", form.locator('[data-construction-section="progress-claims"]'));

    // 3. Trace the 7.5 m right wall into the same takeoff item; nothing in the worksheet is retyped.
    await openTakeoff();
    await traceRun(RIGHT, 2);
    const labels2 = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.label));
    await assignRun(labels2[1], "Pipe installed");
    await poll("return (s.job.takeoffAssignments ?? []).length === 2", null, "second run assigned");
    await shot("04-takeoff-right-wall.png", "Takeoff: Run 2 traced along the 7.5 m right wall and assigned to Pipe installed", page.locator(".measure-document-preview").first(), "center");
    await openWorksheet();
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await claimsText();
    assert.deepEqual(await measuredRow(), ["PIPE", "Pipe installed", "m", "12 (claim 2)", "17.5", "2", "0"]);
    assert.ok(!/more than the .* measured/.test(text), `no over-claim once 17.5 m is measured: ${text}`);
    check("claim-within-measured-after-more-evidence", { claimed: 12, measured: TOP_M + RIGHT_M });
    await shot("05-within-measured.png", "With the right wall measured too, Pipe installed measures 17.5 m and claim 2 (12 m) raises nothing", form.locator('[data-construction-section="progress-claims"]'));

    // 4. Reload: the link is kept and the comparison is the same.
    await page.reload();
    await settle();
    await poll("return s.activePlanBinary?.sha256 === arg", pdfSha, "drawing reopened after reload");
    await openWorksheet();
    assert.equal(await section("Contract item 1").getByLabel("Contract item measured by", { exact: true }).inputValue(), itemId);
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    for (let i = 0; i < 25 && (await measuredRow())[4] !== "17.5"; i += 1) await page.waitForTimeout(200);
    assert.deepEqual(await measuredRow(), ["PIPE", "Pipe installed", "m", "12 (claim 2)", "17.5", "2", "0"]);
    check("link-survives-reload", { measured: 17.5 });
    await shot("06-after-reload.png", "After a reload: PIPE is still measured by Pipe installed and the comparison is the same", form.locator('[data-construction-section="progress-claims"]'));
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
