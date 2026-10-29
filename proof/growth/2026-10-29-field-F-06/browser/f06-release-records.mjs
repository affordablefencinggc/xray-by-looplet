// F-06 hold point releases resting on the project's own inspection records.
// Journey: a synthetic release record file is imported as the fixture; then, with real events, it is added under Project >
// Supporting documents as an Approval (Needs review). In the construction worksheet ITP-1's hold point H1 is completed and released
// by the Engineer, its release resting on that record, and the pour S2 is done after it. While the record is not confirmed the
// release does not count: the plan reads as blocked at H1 and the pour is reported as done past an unreleased hold. The operator
// confirms the record current in the register; with nothing retyped the release counts and nothing is reported. Kept after reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f06-release-records.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f06-release-records";
const runsRoot = outName === "f06-release-records" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const FILE = "Synthetic-H1-release.svg", TITLE = "H1 pre-pour inspection record";
const TEXT = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><text x="20" y="40">SYNTHETIC ITP-1 H1 PRE-POUR INSPECTION</text><text x="20" y="80">Released - for proof only</text></svg>`;
const FILE_SHA = createHash("sha256").update(Buffer.from(TEXT, "utf8")).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f06-release-records/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { file: FILE, sha256: FILE_SHA, note: "a synthetic SVG written by this script and imported through the app's own import function" },
  input: "Playwright locator clicks (trusted mouse events), typing and native select choice; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f06-profile-"));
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

    await page.goto(baseUrl);
    await settle();
    const docId = await page.evaluate(async ([name, text]) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      return useStudio.getState().job.documents.find((d) => d.name === name)?.id ?? null;
    }, [FILE, TEXT]);
    assert.ok(docId);

    // 1. The release record added to the project's supporting documents (Needs review).
    const openSupporting = async () => {
      await press(page.getByRole("button", { name: "Project", exact: true }));
      const details = page.locator('dialog[aria-label="Project"] details.project-supporting-documents');
      if (!(await details.evaluate((el) => el.hasAttribute("open")))) await press(details.locator("> summary"));
      return details.locator(".supporting-document-register");
    };
    let supporting = await openSupporting();
    const addForm = supporting.getByRole("region", { name: "Add a supporting document" }).locator("form");
    await choose(addForm.locator("label:has(> span:text-is('Imported source file')) select"), docId);
    await choose(addForm.locator("label:has(> span:text-is('Document type')) select"), "approval");
    await fill(addForm.locator("label:has(> span:text-is('Title as shown on the source')) input"), TITLE);
    await press(addForm.getByRole("button", { name: "Add supporting document", exact: true }));
    const entry = () => supporting.locator("article.sdr-support-entry", { has: page.locator(`h4:text-is("${TITLE}")`) });
    await entry().waitFor();
    assert.equal(flat(await entry().locator(".sdr-support-status").innerText()), "Needs review");
    await press(page.getByRole("button", { name: "Close Project", exact: true }));
    const entryId = await state("return s.job.supportingDocumentRegister.entries[0].id");
    check("record-in-supporting-documents", { title: TITLE, state: "Needs review" });

    // 2. The worksheet: ITP-1 with H1 released on that record, and the pour after it.
    let form;
    const workbench = page.locator(".industry-workbench");
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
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
    const itpText = async () => flat(await form.locator('[data-construction-section="inspection-test-plan"]').innerText());
    await openWorksheet();
    await fill(form.getByLabel("Inspection plan", { exact: true }), "ITP-1");
    await fill(form.getByLabel("People who may release a hold", { exact: true }), "Engineer");
    const addStep = async (n, id, description, kind, completedAt, completedBy) => {
      await press(form.getByRole("button", { name: "Add step", exact: true }));
      const row = section(`Step ${n}`);
      await fill(row.getByLabel("Step", { exact: true }), id);
      await fill(row.getByLabel("Step description", { exact: true }), description);
      await pick(row.getByLabel("Step type", { exact: true }), kind);
      await fill(row.getByLabel("Step completed at", { exact: true }), completedAt);
      await fill(row.getByLabel("Step completed by", { exact: true }), completedBy);
      return row;
    };
    const h1 = await addStep(1, "H1", "Pre-pour hold", "hold", "2026-10-20T08:00:00+10:00", "Foreman");
    await fill(h1.getByLabel("Step released by", { exact: true }), "Engineer");
    await fill(h1.getByLabel("Step released at", { exact: true }), "2026-10-20T09:00:00+10:00");
    const recordOptions = (await h1.getByLabel("Step release record", { exact: true }).locator("option").allInnerTexts()).map(flat);
    assert.deepEqual(recordOptions, ["None (the typed release only)", `${TITLE} - ${FILE} (needs review)`], JSON.stringify(recordOptions));
    await pick(h1.getByLabel("Step release record", { exact: true }), entryId);
    await addStep(2, "S2", "Pour", "surveillance", "2026-10-20T10:00:00+10:00", "Foreman");
    check("hold-released-on-record", { recordOptions });
    await shot("01-hold-on-record.png", "Hold point H1 released by the Engineer, its release resting on the inspection record from the project's supporting documents", h1.getByLabel("Step release record", { exact: true }), "center");

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let text = await itpText();
    assert.match(text, /2 steps, 1 hold point\. Work after hold point H1 is blocked until it is completed and released\./, text);
    assert.ok(text.includes(`Hold point H1's release rests on ${TITLE}, which is not confirmed as current in the project's supporting documents, so the release is not counted.`), text);
    assert.match(text, /Step S2 is recorded as done while hold point H1 before it has not been released\./, text);
    assert.ok(text.includes(`Hold point H1: release record ${TITLE} (${FILE}), fingerprint ${FILE_SHA.slice(0, 12)}...: the release does not count.`), text);
    check("unconfirmed-record-holds-the-work", {});
    await shot("02-not-confirmed.png", "While the record is not confirmed the release does not count: blocked at H1 and the pour reported as past an unreleased hold", form.locator('[data-construction-section="inspection-test-plan"]'));

    // 3. The operator confirms the record current; nothing in the worksheet is retyped.
    supporting = await openSupporting();
    await choose(entry().locator("label:has(> span:text-is('Review state')) select"), "confirmed-current");
    await press(entry().getByRole("button", { name: "Save document details", exact: true }));
    await page.waitForFunction((title) => [...document.querySelectorAll("article.sdr-support-entry")].some((a) => a.querySelector("h4")?.textContent === title && a.querySelector(".sdr-support-status")?.textContent?.trim() === "Confirmed current"), TITLE);
    await shot("03-record-confirmed.png", "The operator confirms the inspection record current in the project's supporting documents", entry().locator("header"), "center");
    await press(page.getByRole("button", { name: "Close Project", exact: true }));
    await openWorksheet();
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await itpText();
    assert.match(text, /2 steps, 1 hold point\. No hold point is blocking later work\./, text);
    assert.ok(text.includes(`Hold point H1: release record ${TITLE} (${FILE}), fingerprint ${FILE_SHA.slice(0, 12)}...: confirmed current and unchanged, so the release counts.`), text);
    assert.match(text, /No issues reported by this check\./, text);
    check("confirmed-record-releases-the-hold", {});
    await shot("04-confirmed.png", "With the record confirmed current and unchanged the release counts and nothing is reported", form.locator('[data-construction-section="inspection-test-plan"]'));

    // 4. Reload: the same.
    await page.reload();
    await settle();
    await openWorksheet();
    assert.equal(await section("Step 1").getByLabel("Step release record", { exact: true }).inputValue(), entryId);
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    assert.match(await itpText(), /No hold point is blocking later work\./);
    check("survives-reload", {});
    await shot("05-after-reload.png", "After a reload: the same", form.locator('[data-construction-section="inspection-test-plan"]'));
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
