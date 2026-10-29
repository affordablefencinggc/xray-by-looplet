// F-02 RFIs linked to the project's own drawing register (not typed text).
// Journey: two synthetic drawing files are imported as the fixture; then, by real pointer and keyboard events, drawing A-101 is
// registered under Project with issue P1, issue P2 is added as explicitly superseding P1, both issues are confirmed, and two RFIs in
// the construction worksheet are linked to P1 and P2 by choosing the project's issue from a list. Before the operator selects a
// current issue the worksheet says it cannot tell whether a question is on the current revision; after P2 is set as current in the
// register, the worksheet reports RFI-1 as asked on the superseded P1 (current P2) with nothing retyped. The linked issue opens in
// Measure, and the link survives a reload.
// Installed Chrome, headless, isolated on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f02-rfi-register.mjs [baseUrl] [outName]   (outName defaults to f02-rfi-register; the expected-red run passes another)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f02-rfi-register";
const runsRoot = outName === "f02-rfi-register" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f02-rfi-register/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src"]),
  },
  input: "Playwright locator clicks (trusted mouse events at the control's position), keyboard typing via fill, and selectOption on native selects; no touch events; installed Chrome, headless, a fresh on-disk profile per run.",
  fixture: "Two synthetic SVG drawings (Synthetic-A101-P1.svg, Synthetic-A101-P2.svg) written by this script and imported through the app's own import function; no customer plan, address or image.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f02-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, {
    headless: true, channel: "chrome", viewport: spec.viewport,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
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
    const store = (fn, arg) => page.evaluate(async ({ body, arg }) => {
      const { useStudio } = await import("/src/studio/store.ts");
      return new Function("s", "arg", body)(useStudio.getState(), arg);
    }, { body: fn, arg });

    await page.goto(baseUrl);
    await settle();

    // Fixture: two different synthetic drawing files, imported through the app's own import path.
    const ids = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      const svg = (label) => new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect x="10" y="10" width="180" height="100" fill="none" stroke="black"/><text x="20" y="60">SYNTHETIC A-101 ${label}</text></svg>`);
      for (const [name, label] of [["Synthetic-A101-P1.svg", "P1"], ["Synthetic-A101-P2.svg", "P2"]]) {
        const imported = await inspectPlanBytes({ name, bytes: svg(label), source: "web" }, "2026-10-29T00:00:00.000Z");
        await useStudio.getState().importPlan(imported);
      }
      const docs = useStudio.getState().job.documents;
      return { p1: docs.find((d) => d.name === "Synthetic-A101-P1.svg")?.id, p2: docs.find((d) => d.name === "Synthetic-A101-P2.svg")?.id, names: docs.filter((d) => d.source !== "sample").map((d) => d.name) };
    });
    assert.ok(ids.p1 && ids.p2 && ids.p1 !== ids.p2, "both synthetic issues imported");
    assert.ok(ids.names.every((n) => n.startsWith("Synthetic-")), `only synthetic files: ${ids.names}`);
    check("synthetic-fixture-imported", { files: ids.names });

    // 1. Register A-101 issue P1, then P2 as explicitly superseding P1, under Project.
    const openProject = async () => {
      await press(page.getByRole("button", { name: "Project", exact: true }));
      const dialog = page.locator('dialog[aria-label="Project"]');
      await dialog.locator('section[aria-label="Project source drawing register"]').waitFor();
      return dialog.locator('section[aria-label="Project source drawing register"]');
    };
    const closeProject = async () => { await press(page.getByRole("button", { name: "Close Project", exact: true })); await page.locator('dialog[aria-label="Project"]').waitFor({ state: "detached" }); };
    let register = await openProject();
    const field = (label) => register.locator(`.sdr-source-form label.sdr-field:has(> span:text-matches("^${label}", "i"))`).locator("input, select").first();
    await choose(field("Source file name"), ids.p1);
    await press(register.getByRole("radio", { name: "Register as a new drawing" }));
    await fill(field("Drawing title"), "Ground floor plan");
    await fill(field("Drawing number"), "A-101");
    await fill(field("Revision label"), "P1");
    await fill(field("Issue date"), "2026-10-01");
    await press(register.getByRole("button", { name: "Register source drawing", exact: true }));
    await register.locator(".sdr-issue").first().waitFor();
    await choose(field("Source file name"), ids.p2);
    await press(register.getByRole("radio", { name: "Add as a revision to an existing drawing" }));
    const drawingId = await store("return s.job.sourceDrawingRegister.drawings[0].id");
    await choose(field("Drawing family"), drawingId);
    await choose(field("Existing issue this source supersedes"), ids.p1);
    await fill(field("New revision label"), "P2");
    await fill(field("Issue date"), "2026-10-15");
    await press(register.getByRole("button", { name: "Add linked revision", exact: true }));
    await page.waitForFunction(() => document.querySelectorAll('section[aria-label="Project source drawing register"] .sdr-issue').length === 2);
    const issue = (fileName) => register.locator(".sdr-issue", { has: page.locator(`.sdr-issue-file strong:text-is("${fileName}")`) });
    for (const name of ["Synthetic-A101-P1.svg", "Synthetic-A101-P2.svg"]) {
      await press(issue(name).getByRole("button", { name: "Confirm source metadata", exact: true }));
      await issue(name).getByRole("button", { name: "Reopen metadata review", exact: true }).waitFor();
    }
    const statusOf = async (name) => (await issue(name).locator(".sdr-status").getAttribute("aria-label"));
    assert.equal(await statusOf("Synthetic-A101-P1.svg"), "Revision status: Needs review");
    assert.equal(await statusOf("Synthetic-A101-P2.svg"), "Revision status: Needs review");
    check("register-p1-p2-confirmed-no-current-selected", { p1: "Needs review", p2: "Needs review", why: "P1 is still the selected current issue but P2 supersedes it, so the register holds both in review" });
    await shot("01-register-before-current.png", "the project's drawing register: A-101 with P1 and P2 (P2 supersedes P1), both in review because no current issue is selected yet", register.locator(".sdr-families"));
    await shot("01b-register-p2-before-current.png", "issue P2 of A-101 in the register: it explicitly supersedes P1 and is in review until a current issue is selected", issue("Synthetic-A101-P2.svg").locator(".sdr-issue-heading"), "center");
    await closeProject();

    // 2. The construction worksheet: link two RFIs to the project's issues by choosing them from the register list.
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
    const rfiText = async () => flat(await form.locator('[data-construction-section="rfi-register"]').innerText());
    await openWorksheet();
    const note = flat(await form.locator("p.industry-note").nth(1).innerText());
    assert.match(note, /An RFI can be linked to one of the 1 drawing in this project's drawing register/, `register note: ${note}`);
    check("worksheet-sees-project-register", { note });

    await fill(form.getByLabel("RFI as-of date", { exact: true }), "2026-10-20");
    await press(form.getByRole("button", { name: "Add RFI", exact: true }));
    const rfi1 = section("RFI 1");
    await fill(rfi1.getByLabel("RFI", { exact: true }), "RFI-1");
    await fill(rfi1.getByLabel("RFI subject", { exact: true }), "Slab edge detail");
    await fill(rfi1.getByLabel("RFI raised by", { exact: true }), "Site");
    await fill(rfi1.getByLabel("RFI raised date", { exact: true }), "2026-10-01");
    const link1 = rfi1.getByLabel("RFI project drawing issue", { exact: true });
    const optionTexts = (await link1.locator("option").allInnerTexts()).map(flat);
    assert.deepEqual(optionTexts, [
      "Typed below (not in the project's drawing register)",
      "A-101 revision P1 (needs review) - Synthetic-A101-P1.svg",
      "A-101 revision P2 (needs review) - Synthetic-A101-P2.svg",
    ], `register options: ${JSON.stringify(optionTexts)}`);
    await choose(link1, ids.p1);
    assert.equal(await rfi1.getByLabel("RFI drawing", { exact: true }).count(), 0, "typed drawing field is replaced once linked");
    assert.equal(flat(await rfi1.locator("[data-rfi-linked]").innerText()), "Drawing A-101 revision P1, linked to the project's drawing register.");
    await fill(rfi1.getByLabel("RFI due date (optional)", { exact: true }), "2026-10-10");
    await press(form.getByRole("button", { name: "Add RFI", exact: true }));
    const rfi2 = section("RFI 2");
    await fill(rfi2.getByLabel("RFI", { exact: true }), "RFI-2");
    await fill(rfi2.getByLabel("RFI subject", { exact: true }), "Door schedule");
    await fill(rfi2.getByLabel("RFI raised by", { exact: true }), "Site");
    await fill(rfi2.getByLabel("RFI raised date", { exact: true }), "2026-10-02");
    await choose(rfi2.getByLabel("RFI project drawing issue", { exact: true }), ids.p2);
    await choose(rfi2.getByLabel("RFI status", { exact: true }), "answered");
    await fill(rfi2.getByLabel("RFI answered by", { exact: true }), "Architect");
    await fill(rfi2.getByLabel("RFI answered date", { exact: true }), "2026-10-05");
    await fill(rfi2.getByLabel("RFI response", { exact: true }), "See detail 4");
    check("rfis-linked-by-choosing-project-issue", { options: optionTexts, rfi1: "A-101 P1", rfi2: "A-101 P2" });
    await shot("02-rfis-linked.png", "two RFIs linked to the project's drawing issues by choosing them from the register list; the typed drawing fields are replaced by the linked issue", rfi1);

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let text = await rfiText();
    assert.match(text, /As of 2026-10-20: 1 open, 1 answered, 0 closed\./, text);
    assert.match(text, /RFI RFI-1 is about drawing A-101, which has no confirmed current issue in the project's drawing register, so it cannot say whether the question is on the current revision\./, text);
    assert.match(text, /RFI RFI-2 is about drawing A-101, which has no confirmed current issue in the project's drawing register/, text);
    assert.match(text, /RFI RFI-1: drawing A-101 revision P1 \(Synthetic-A101-P1\.svg\), not confirmed in the project's drawing register\./, text);
    assert.match(text, /RFI RFI-1 was due on 2026-10-10 and is still open, 10 days overdue\./, text);
    assert.ok(!/but the current revision is/.test(text), "no current revision is guessed while the register has none");
    assert.ok(!/current-revision-unconfirmed|linked-revision-missing|\{|undefined|NaN/.test(text), "no raw issue kind or JSON");
    check("no-current-issue-is-not-guessed", { rfi1: "unconfirmed + 10 days overdue", rfi2: "unconfirmed" });
    await shot("03-result-unconfirmed.png", "before a current issue is selected: both linked RFIs are reported as unable to tell whether they are on the current revision; RFI-1 is 10 days overdue", form.locator('[data-construction-section="rfi-register"]'));

    // 3. The operator selects P2 as the current issue in the register; nothing in the worksheet is retyped.
    register = await openProject();
    await press(issue("Synthetic-A101-P2.svg").getByRole("button", { name: "Set as current issue", exact: true }));
    await issue("Synthetic-A101-P2.svg").getByRole("button", { name: "Selected as current issue", exact: true }).waitFor();
    assert.equal(await statusOf("Synthetic-A101-P1.svg"), "Revision status: Superseded");
    assert.equal(await statusOf("Synthetic-A101-P2.svg"), "Revision status: Current");
    check("register-p2-current-p1-superseded", {});
    await shot("04-register-p2-current.png", "the register after the operator selects P2 as current: P2 Current, P1 Superseded", register.locator(".sdr-families"));
    await shot("04b-register-p2-current.png", "issue P2 after the operator selects it: Current, Selected as current issue", issue("Synthetic-A101-P2.svg").locator(".sdr-issue-heading"), "center");
    await closeProject();
    await openWorksheet();
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await rfiText();
    assert.match(text, /As of 2026-10-20: 1 open, 1 answered, 0 closed\./, text);
    assert.match(text, /RFI RFI-1 was asked on drawing A-101 revision P1, but the current revision is P2\./, text);
    assert.match(text, /RFI RFI-1 was due on 2026-10-10 and is still open, 10 days overdue\./, text);
    assert.match(text, /RFI RFI-1: drawing A-101 revision P1 \(Synthetic-A101-P1\.svg\), superseded in the project's drawing register\./, text);
    assert.match(text, /RFI RFI-2: drawing A-101 revision P2 \(Synthetic-A101-P2\.svg\), the current issue\./, text);
    assert.ok(!/RFI RFI-2 (was|is about)/.test(text), "the RFI on the current issue has no finding");
    assert.ok(!/no confirmed current issue/.test(text), "the unconfirmed sentence is gone once the register has a current issue");
    const linkStatuses = await form.locator("[data-rfi-link]").evaluateAll((els) => els.map((e) => [e.getAttribute("data-rfi-link"), e.getAttribute("data-rfi-link-status")]));
    assert.deepEqual(linkStatuses, [["RFI-1", "superseded"], ["RFI-2", "current"]]);
    const options1 = (await section("RFI 1").getByLabel("RFI project drawing issue", { exact: true }).locator("option").allInnerTexts()).map(flat);
    assert.ok(options1.includes("A-101 revision P1 (superseded) - Synthetic-A101-P1.svg") && options1.includes("A-101 revision P2 (current) - Synthetic-A101-P2.svg"), JSON.stringify(options1));
    check("register-decides-current-without-retyping", { rfi1: "asked on P1, current P2, 10 days overdue", rfi2: "on the current issue P2, no finding", linkStatuses });
    await shot("05-result-superseded.png", "after P2 is set current in the register: RFI-1 is reported as asked on superseded P1 (current P2) and 10 days overdue; RFI-2 is on the current issue", form.locator('[data-construction-section="rfi-register"]'));

    // 4. The linked issue opens in Measure.
    await press(section("RFI 1").getByRole("button", { name: "Open RFI 1 drawing issue in Measure", exact: true }));
    // Polled from node: an async waitForFunction predicate returns a promise, which counts as truthy at once.
    for (let i = 0; i < 50; i += 1) {
      const ok = await store("return s.pane === 'measure' && s.job.activeDocumentId === arg", ids.p1);
      if (ok) break;
      await page.waitForTimeout(200);
      if (i === 49) throw new Error("RFI 1's issue did not open in Measure");
    }
    const sourceRow = flat(await page.locator(".rail-register").first().innerText().catch(() => ""));
    check("linked-issue-opens-in-measure", { pane: "measure", activeDocument: "Synthetic-A101-P1.svg", sourceRow });
    await shot("06-measure-p1.png", "Open RFI 1 drawing issue in Measure: the Measure pane with the synthetic A-101 P1 drawing active");

    // 5. Reload: the link is kept and the result is the same.
    await page.reload();
    await settle();
    await openWorksheet();
    const kept = await section("RFI 1").getByLabel("RFI project drawing issue", { exact: true }).inputValue();
    assert.equal(kept, ids.p1, "RFI 1 is still linked to P1 after a reload");
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await rfiText();
    assert.match(text, /RFI RFI-1 was asked on drawing A-101 revision P1, but the current revision is P2\./, text);
    assert.match(text, /RFI RFI-2: drawing A-101 revision P2 \(Synthetic-A101-P2\.svg\), the current issue\./, text);
    check("link-survives-reload", { rfi1Link: "P1", result: "same superseded finding" });
    await shot("07-after-reload.png", "after a reload: RFI 1 is still linked to P1 and the result is the same", section("RFI 1"));
  } finally {
    await context.close();
    // The throwaway profile is removed once the browser has closed (added 2026-10-29 after leftover profiles filled the disk).
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { console.warn(`profile not removed: ${profile}`); }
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
