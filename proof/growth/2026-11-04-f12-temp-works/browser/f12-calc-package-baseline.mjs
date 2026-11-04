// F-12 temporary works linked to the project's own checked calculation package.
// Journey: a synthetic calculation package file is imported as the fixture; then, with real events, it is added under Project >
// Supporting documents as an Engineering report "TW-1 propping calculations" (Needs review). In the construction worksheet the
// temporary works item TW-1 (designed, independently checked and approved before first use) is linked to that package by choosing
// it from a list. The worksheet says the package is not yet confirmed current. The operator then sets the package's review state
// to Confirmed current in the register; with nothing retyped the worksheet shows it as checked and reports nothing. The link
// survives a reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f12-calc-package.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f12-calc-package";
const runsRoot = outName === "f12-calc-package" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const FILE = "Synthetic-TW1-Propping-Calcs.svg", TITLE = "TW-1 propping calculations";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f12-calc-package/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: `${FILE}: a synthetic SVG written by this script and imported through the app's own import function; no customer document.`,
  input: "Playwright locator clicks (trusted mouse events), typing and native select choice; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f12-profile-"));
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
    // No Escape here: inside the Project dialog it would close the dialog. The worksheet presses Escape after its own choices,
    // and in the dialog the next click closes the list before any capture.
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };

    await page.goto(baseUrl);
    await settle();
    const docId = await page.evaluate(async (name) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      const bytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><text x="20" y="40">SYNTHETIC TW-1 PROPPING CALCULATIONS</text><text x="20" y="80">Rev A - for proof only</text></svg>');
      await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes, source: "web" }, "2026-10-29T00:00:00.000Z"));
      return useStudio.getState().job.documents.find((d) => d.name === name)?.id ?? null;
    }, FILE);
    assert.ok(docId, "synthetic calculation package imported");
    check("synthetic-fixture-imported", { file: FILE });

    // 1. Add the calculation package to the project's supporting documents.
    const openProject = async () => {
      await press(page.getByRole("button", { name: "Project", exact: true }));
      const dialog = page.locator('dialog[aria-label="Project"]');
      await dialog.waitFor();
      const details = dialog.locator("details.project-supporting-documents");
      if (!(await details.evaluate((el) => el.hasAttribute("open")))) await press(details.locator("> summary"));
      return details.locator(".supporting-document-register");
    };
    const closeProject = async () => { await press(page.getByRole("button", { name: "Close Project", exact: true })); await page.locator('dialog[aria-label="Project"]').waitFor({ state: "detached" }); };
    let register = await openProject();
    const addForm = register.locator("form.sdr-support-form");
    await choose(addForm.locator("label:has(> span:text-is('Imported source file')) select"), docId);
    await choose(addForm.locator("label:has(> span:text-is('Document type')) select"), "engineering-report");
    await fill(addForm.locator("label:has(> span:text-is('Title as shown on the source')) input"), TITLE);
    await press(addForm.getByRole("button", { name: "Add supporting document", exact: true }));
    const entry = register.locator("article.sdr-support-entry", { has: page.locator(`h4:text-is("${TITLE}")`) });
    await entry.waitFor();
    assert.equal(flat(await entry.locator(".sdr-support-status").innerText()), "Needs review");
    check("package-registered-needs-review", { title: TITLE, type: "Engineering report" });
    await shot("01-package-registered.png", "Project > Supporting documents: the synthetic calculation package added as an Engineering report, Needs review", entry.locator("header.sdr-support-entry-heading"), "center");
    await closeProject();

    // 2. The worksheet: temporary works item TW-1 linked to the package by choosing it.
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
    const packageRow = async () => (await form.locator('[data-tw-package="TW-1"] td').allInnerTexts()).map(flat);
    const packageIssues = async () => flat(await form.locator("[data-tw-package-issues]").innerText());
    await openWorksheet();
    assert.match(flat(await form.locator("[data-tw-package-note]").innerText()), /among the 1 document in this project's supporting documents/);
    await press(form.getByRole("button", { name: "Add temporary works item", exact: true }));
    const item = section("Temporary works item 1");
    for (const [label, value] of [["Temporary works item", "TW-1"], ["Temporary works description", "Slab edge propping"], ["Temporary works designed by", "Designer"],
      ["Temporary works checked by (optional)", "Checker"], ["Temporary works approved by (optional)", "Engineer"], ["Temporary works approval date (optional)", "2026-10-18"],
      ["Temporary works first used on", "2026-10-20"]]) await fill(item.getByLabel(label, { exact: true }), value);
    const link = item.getByLabel("Temporary works calculation package", { exact: true });
    const options = (await link.locator("option").allInnerTexts()).map(flat);
    assert.deepEqual(options, ["Not linked", `${TITLE} - ${FILE} (needs review)`], JSON.stringify(options));
    const entryId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.supportingDocumentRegister.entries[0].id);
    await choose(link, entryId);
    await link.press("Escape");
    check("item-linked-by-choice", { options });
    await shot("02-item-linked.png", "Temporary works item TW-1 with its calculation package chosen from the project's supporting documents", link, "center");

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    assert.deepEqual(await packageRow(), ["TW-1", `${TITLE} (${FILE})`, "Needs review", "Not yet confirmed"]);
    assert.match(await packageIssues(), new RegExp(`Temporary works item TW-1 relies on ${TITLE}, which is not yet confirmed as current in the project's supporting documents\\.`));
    check("not-yet-confirmed-reported", {});
    await shot("03-not-confirmed.png", "The package is in the project but not yet confirmed current: reported", form.locator('[data-construction-section="temporary-works-lifts"]'));

    // 3. The operator confirms the package current in the register; nothing in the worksheet is retyped.
    register = await openProject();
    const editEntry = register.locator("article.sdr-support-entry", { has: page.locator(`h4:text-is("${TITLE}")`) });
    await choose(editEntry.locator("label:has(> span:text-is('Review state')) select"), "confirmed-current");
    await press(editEntry.getByRole("button", { name: "Save document details", exact: true }));
    await page.waitForFunction((title) => [...document.querySelectorAll("article.sdr-support-entry")].some((a) => a.querySelector("h4")?.textContent === title && a.querySelector(".sdr-support-status")?.textContent?.trim() === "Confirmed current"), TITLE);
    await shot("04-package-confirmed.png", "The operator sets the package's review state to Confirmed current in the register", editEntry);
    await closeProject();
    await openWorksheet();
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    assert.deepEqual(await packageRow(), ["TW-1", `${TITLE} (${FILE})`, "Confirmed current", "Checked: confirmed current, file unchanged"]);
    assert.equal(await packageIssues(), "No issues reported by this check.");
    check("checked-once-confirmed", {});
    await shot("05-checked.png", "With the package confirmed current and its file unchanged, TW-1 shows it as checked and nothing is reported", form.locator('[data-construction-section="temporary-works-lifts"]'));

    // 4. Reload: the link is kept and the result is the same.
    await page.reload();
    await settle();
    await openWorksheet();
    assert.equal(await section("Temporary works item 1").getByLabel("Temporary works calculation package", { exact: true }).inputValue(), entryId);
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    assert.deepEqual(await packageRow(), ["TW-1", `${TITLE} (${FILE})`, "Confirmed current", "Checked: confirmed current, file unchanged"]);
    check("survives-reload", {});
    await shot("06-after-reload.png", "After a reload: the same", form.locator('[data-construction-section="temporary-works-lifts"]'));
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
