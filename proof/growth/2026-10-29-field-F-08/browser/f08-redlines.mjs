// F-08 as-built redlines linked to the project's records: the drawing register, an object recorded on the issue's plan and a mark
// drawn on the plan.
// Journey: two synthetic issues of drawing S-101 (P1, then P2 explicitly superseding P1) are imported as the fixture; then, with
// real pointer and keyboard events, both are registered under Project, confirmed and P2 set current; P2 is opened in Measure from
// the register, its scale is locked from the drawn scale bar, a Run is traced along the room's top wall and a Marker is placed
// where the wall was actually built. In the construction worksheet redline R1 is linked to "S-101 revision P2", its object chosen
// as Run 01 from what is recorded on that issue and its position as the Marker: the result says R1 moves Run 01 from the run's
// first point to the marker. A second redline R2 removing the same run is reported as conflicting, never merged. The links
// survive a reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f08-redlines.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f08-redlines";
const runsRoot = outName === "f08-redlines" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
// Synthetic sheet in its own units: a 400-unit scale bar marked 10 m, and a 300 x 200 room. Expected positions come from here.
const PAGE = { w: 600, h: 400 }, BAR = [[100, 60], [500, 60]], BAR_M = 10;
const WALL = [[150, 120], [450, 120]], MARK = [300, 200];
const svg = (label) => `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}" height="${PAGE.h}" viewBox="0 0 ${PAGE.w} ${PAGE.h}"><rect width="${PAGE.w}" height="${PAGE.h}" fill="white"/><line x1="${BAR[0][0]}" y1="${BAR[0][1]}" x2="${BAR[1][0]}" y2="${BAR[1][1]}" stroke="black" stroke-width="2"/><text x="100" y="50" font-size="12">Scale bar: 400 units = 10 m</text><rect x="150" y="120" width="300" height="200" fill="none" stroke="black" stroke-width="3"/><text x="20" y="380" font-size="14">SYNTHETIC S-101 ${label}</text></svg>`;
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f08-redlines/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: "Two synthetic SVG issues of drawing S-101 (a scale bar and a room outline), written by this script and imported through the app's own import function; no customer plan.",
  input: "Playwright page.mouse (trusted pointer events) on the drawing for the scale, the run and the marker; locator clicks, typing and native select choice for the forms; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f08-profile-"));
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
    const state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
    const poll = async (body, arg, label) => { for (let i = 0; i < 100; i += 1) { if (await state(body, arg)) return; await page.waitForTimeout(200); } throw new Error(`timed out: ${label}`); };
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
    const tapAll = async (pts) => { await focusSheet(); for (const pt of pts) await tap(pt); };

    await page.goto(baseUrl);
    await settle();
    const ids = await page.evaluate(async (files) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      for (const [name, text] of files) await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      const docs = useStudio.getState().job.documents;
      return { p1: docs.find((d) => d.name === files[0][0])?.id, p2: docs.find((d) => d.name === files[1][0])?.id };
    }, [["Synthetic-S101-P1.svg", svg("P1")], ["Synthetic-S101-P2.svg", svg("P2")]]);
    assert.ok(ids.p1 && ids.p2);
    check("synthetic-fixture-imported", { files: ["Synthetic-S101-P1.svg", "Synthetic-S101-P2.svg"] });

    // 1. Register S-101 P1 and P2 (P2 supersedes P1), confirm both, set P2 current.
    await press(page.getByRole("button", { name: "Project", exact: true }));
    const register = page.locator('dialog[aria-label="Project"] section[aria-label="Project source drawing register"]');
    await register.waitFor();
    const field = (label) => register.locator(`.sdr-source-form label.sdr-field:has(> span:text-matches("^${label}", "i"))`).locator("input, select").first();
    await choose(field("Source file name"), ids.p1);
    await press(register.getByRole("radio", { name: "Register as a new drawing" }));
    await fill(field("Drawing title"), "Ground floor services");
    await fill(field("Drawing number"), "S-101");
    await fill(field("Revision label"), "P1");
    await fill(field("Issue date"), "2026-10-01");
    await press(register.getByRole("button", { name: "Register source drawing", exact: true }));
    await register.locator(".sdr-issue").first().waitFor();
    await choose(field("Source file name"), ids.p2);
    await press(register.getByRole("radio", { name: "Add as a revision to an existing drawing" }));
    await choose(field("Drawing family"), await state("return s.job.sourceDrawingRegister.drawings[0].id"));
    await choose(field("Existing issue this source supersedes"), ids.p1);
    await fill(field("New revision label"), "P2");
    await fill(field("Issue date"), "2026-10-15");
    await press(register.getByRole("button", { name: "Add linked revision", exact: true }));
    await page.waitForFunction(() => document.querySelectorAll('section[aria-label="Project source drawing register"] .sdr-issue').length === 2);
    const issue = (fileName) => register.locator(".sdr-issue", { has: page.locator(`.sdr-issue-file strong:text-is("${fileName}")`) });
    for (const name of ["Synthetic-S101-P1.svg", "Synthetic-S101-P2.svg"]) {
      await press(issue(name).getByRole("button", { name: "Confirm source metadata", exact: true }));
      await issue(name).getByRole("button", { name: "Reopen metadata review", exact: true }).waitFor();
    }
    await press(issue("Synthetic-S101-P2.svg").getByRole("button", { name: "Set as current issue", exact: true }));
    await issue("Synthetic-S101-P2.svg").getByRole("button", { name: "Selected as current issue", exact: true }).waitFor();
    assert.equal(await issue("Synthetic-S101-P2.svg").locator(".sdr-status").getAttribute("aria-label"), "Revision status: Current");
    assert.equal(await issue("Synthetic-S101-P1.svg").locator(".sdr-status").getAttribute("aria-label"), "Revision status: Superseded");
    check("register-p2-current", {});

    // 2. Open P2 in Measure from the register, lock its scale, trace the top wall and place a marker where it was built.
    await press(issue("Synthetic-S101-P2.svg").getByRole("button", { name: "Review this issue in Measure", exact: true }));
    await poll("return s.pane === 'measure' && s.job.activeDocumentId === arg", ids.p2, "P2 open in Measure");
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    await focusSheet();
    await fill(page.getByPlaceholder("e.g. 5.4"), String(BAR_M));
    await press(page.getByRole("button", { name: "Pick two points", exact: true }));
    await tapAll(BAR);
    await press(page.getByRole("button", { name: "Lock scale", exact: true }));
    await poll("return s.currentCalibration.locked", null, "scale locked");
    await press(page.getByRole("button", { name: /^Run/ }).first());
    await tapAll(WALL);
    await press(page.getByRole("button", { name: "Finish trace", exact: true }));
    await poll("return s.job.runs.length === 1", null, "run traced");
    await press(page.getByRole("button", { name: /^Marker/ }).first());
    await tapAll([MARK]);
    await poll("return (s.job.annotations ?? []).some((a) => a.kind === 'marker')", null, "marker placed");
    const drawn = await state("const r = s.job.runs[0]; const m = s.job.annotations.find((a) => a.kind === 'marker'); return { run: { id: r.id, label: r.label, first: r.points[0], sourceRef: r.sourceRef }, marker: { id: m.id, label: m.label, first: m.points[0], documentId: m.documentId } };");
    assert.equal(drawn.run.sourceRef.documentId, ids.p2, "the run is recorded on P2");
    assert.equal(drawn.marker.documentId, ids.p2, "the marker is recorded on P2");
    const near = (a, b, tol = 3) => Math.abs(a.x - b[0]) <= tol && Math.abs(a.y - b[1]) <= tol;
    assert.ok(near(drawn.run.first, WALL[0]), `run starts at the wall corner: ${JSON.stringify(drawn.run.first)}`);
    assert.ok(near(drawn.marker.first, MARK), `marker at the as-built point: ${JSON.stringify(drawn.marker.first)}`);
    check("run-and-marker-on-p2", { run: drawn.run.first, marker: drawn.marker.first });
    await shot("01-measure-run-and-marker.png", "P2 in Measure: scale locked, Run 01 along the top wall and a marker inside the room where the wall was built", page.locator(".measure-document-preview").first(), "center");

    // 3. The worksheet: redline R1 linked to S-101 P2, object Run 01, position the marker.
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
    const calculate = () => press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    const asBuiltText = async () => flat(await form.locator('[data-construction-section="as-built-markup"]').innerText());
    const pick = async (locator, value) => { await choose(locator, value); await locator.press("Escape"); };
    const addRedline = async (n, id, change, target, mark) => {
      await press(form.getByRole("button", { name: "Add redline", exact: true }));
      const row = section(`Redline ${n}`);
      await fill(row.getByLabel("Redline", { exact: true }), id);
      await pick(row.getByLabel("Redline project drawing issue", { exact: true }), ids.p2);
      await pick(row.getByLabel("Redline change", { exact: true }), change);
      if (target) await pick(row.getByLabel("Redline object on the drawing", { exact: true }), target);
      if (mark) await pick(row.getByLabel("Redline position mark", { exact: true }), mark);
      await fill(row.getByLabel("Redline captured by", { exact: true }), "Site");
      await fill(row.getByLabel("Redline captured at", { exact: true }), "2026-10-20T08:00:00+10:00");
      return row;
    };
    await openWorksheet();
    assert.match(flat(await form.locator("[data-redline-register-note]").innerText()), /A redline can be linked to a drawing issue in this project's drawing register/);
    const r1 = await addRedline(1, "R1", "move", `run:${drawn.run.id}`, `marker:${drawn.marker.id}`);
    const objectOptions = (await r1.getByLabel("Redline object on the drawing", { exact: true }).locator("option").allInnerTexts()).map(flat);
    const markLabel = drawn.marker.label || "Marker";
    assert.deepEqual(objectOptions, ["None (a new object)", `${drawn.run.label} (run, sheet 1)`, `${markLabel} (marker, sheet 1)`], JSON.stringify(objectOptions));
    assert.equal(await r1.getByLabel("Redline drawing", { exact: true }).count(), 0, "the typed drawing is replaced once linked");
    assert.equal(await r1.getByLabel("Redline to x", { exact: true }).count(), 0, "typed positions are replaced once linked");
    check("redline-linked-by-choice", { objectOptions });
    await shot("02-redline-linked.png", "Redline R1 linked to S-101 revision P2, its object Run 01 and its position the marker, all chosen from the project", r1.getByLabel("Redline position mark", { exact: true }), "center");

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let text = await asBuiltText();
    const fmt = (p) => `(${Number(p.x.toFixed(1))}, ${Number(p.y.toFixed(1))})`;
    const r1Line = `Redline R1 on drawing S-101 revision P2 (Synthetic-S101-P2.svg), the current issue: moves ${drawn.run.label} from ${fmt(drawn.run.first)} to ${fmt(drawn.marker.first)}, as marked by ${markLabel}.`;
    assert.ok(text.includes(r1Line), `R1 link in: ${text}`);
    assert.match(text, /1 redlines, 1 linked to a current drawing and object\./, text);
    assert.match(text, /No issues reported by this check\./, text);
    check("move-from-run-to-marker", { line: r1Line });
    await shot("03-r1-linked.png", "R1 moves Run 01 from the run's first point to the marker on the current issue; no issues", form.locator('[data-construction-section="as-built-markup"]'));

    // 4. A second redline removing the same run conflicts; nothing is merged.
    await addRedline(2, "R2", "remove", `run:${drawn.run.id}`, null);
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await asBuiltText();
    assert.match(text, /2 redlines, 2 linked to a current drawing and object\./, text);
    assert.match(text, new RegExp(`Redline R2 on drawing S-101 revision P2 \\(Synthetic-S101-P2\\.svg\\), the current issue: removes Run 01\\.`), text);
    assert.ok(text.includes(`Redlines R1, R2 all change ${drawn.run.label}. They are reported, not merged.`), `conflict sentence in: ${text}`);
    assert.ok(!/run:run-|marker:|\{|undefined|NaN/.test(text), "no internal key, raw kind or JSON in the result");
    check("two-redlines-on-one-object-conflict", {});
    await shot("04-conflict.png", "R2 removes the same Run 01: the two redlines are reported as conflicting, not merged", form.locator('[data-construction-section="as-built-markup"]'));

    // 5. Reload: the links are kept and the result is the same.
    await page.reload();
    await settle();
    await openWorksheet();
    assert.equal(await section("Redline 1").getByLabel("Redline position mark", { exact: true }).inputValue(), `marker:${drawn.marker.id}`);
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    for (let i = 0; i < 25 && !(await asBuiltText()).includes(r1Line); i += 1) await page.waitForTimeout(200);
    assert.ok((await asBuiltText()).includes(r1Line), "the R1 link is the same after reload");
    check("survives-reload", {});
    await shot("05-after-reload.png", "After a reload: the same links and the same conflict", form.locator('[data-construction-section="as-built-markup"]'));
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
