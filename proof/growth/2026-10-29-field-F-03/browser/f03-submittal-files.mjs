// F-03 submittal history read from the project's own files.
// Journey: two synthetic submitted files are imported as the fixture; then, with real events, both are added under Project >
// Supporting documents (Specification). In the construction worksheet submittal SUB-1 (route Architect, Engineer) gets revision 0
// with the rev 0 file, a revise-and-resubmit review, and revision 1 that is first linked to the same rev 0 file: the worksheet
// reports that the file did not change, from the project's own fingerprint. Revision 1 is then linked to the rev 1 file and the
// finding goes, with each file listed by its fingerprint (checked against the SHA-256 of the bytes computed here). The history
// survives a reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f03-submittal-files.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f03-submittal-files";
const runsRoot = outName === "f03-submittal-files" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const fileText = (rev) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><text x="20" y="40">SYNTHETIC SUB-1 WINDOW SHOP DRAWINGS</text><text x="20" y="80">Revision ${rev} - for proof only</text></svg>`;
const FILES = [["Synthetic-SUB1-r0.svg", fileText(0), "Window shop drawings rev 0"], ["Synthetic-SUB1-r1.svg", fileText(1), "Window shop drawings rev 1"]];
const SHA = Object.fromEntries(FILES.map(([name, text]) => [name, createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex")]));
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f03-submittal-files/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { files: FILES.map(([name]) => ({ name, sha256: SHA[name] })), note: "synthetic SVG files written by this script and imported through the app's own import function" },
  input: "Playwright locator clicks (trusted mouse events), typing and native select choice; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f03-profile-"));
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
    const docIds = await page.evaluate(async (files) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      for (const [name, text] of files) await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      const docs = useStudio.getState().job.documents;
      return Object.fromEntries(files.map(([name]) => [name, { id: docs.find((d) => d.name === name)?.id, sha256: docs.find((d) => d.name === name)?.sha256 }]));
    }, FILES);
    for (const [name] of FILES) assert.equal(docIds[name].sha256, SHA[name], `${name}: the project's fingerprint is the SHA-256 of the bytes`);
    check("synthetic-files-imported", { files: Object.keys(docIds) });

    // 1. Both files added to the project's supporting documents.
    await press(page.getByRole("button", { name: "Project", exact: true }));
    const dialog = page.locator('dialog[aria-label="Project"]');
    const details = dialog.locator("details.project-supporting-documents");
    if (!(await details.evaluate((el) => el.hasAttribute("open")))) await press(details.locator("> summary"));
    const supporting = details.locator(".supporting-document-register");
    for (const [name, , title] of FILES) {
      // The add form is in its own region; a registered entry's edit form shares the class, so it is not used to find it.
      const addForm = supporting.getByRole("region", { name: "Add a supporting document" }).locator("form");
      await choose(addForm.locator("label:has(> span:text-is('Imported source file')) select"), docIds[name].id);
      await choose(addForm.locator("label:has(> span:text-is('Document type')) select"), "specification");
      await fill(addForm.locator("label:has(> span:text-is('Title as shown on the source')) input"), title);
      await press(addForm.getByRole("button", { name: "Add supporting document", exact: true }));
      await supporting.locator("article.sdr-support-entry", { has: page.locator(`h4:text-is("${title}")`) }).waitFor();
    }
    check("files-in-supporting-documents", { titles: FILES.map((f) => f[2]) });
    await shot("01-files-registered.png", "Project > Supporting documents: the two submitted files added as specifications", supporting.locator("article.sdr-support-entry").first().locator("header"), "center");
    await press(page.getByRole("button", { name: "Close Project", exact: true }));
    const entries = await state("return Object.fromEntries(s.job.supportingDocumentRegister.entries.map((e) => [e.title, e.id]));");

    // 2. The worksheet: SUB-1 with revision 0, a revise-and-resubmit review, and revision 1 linked first to the same file.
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
    const add = async (button, legend, fields) => {
      await press(form.getByRole("button", { name: button, exact: true }));
      const row = section(legend);
      for (const [label, value] of fields) await fill(row.getByLabel(label, { exact: true }), value);
      return row;
    };
    const calculate = () => press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    const submittalText = async () => flat(await form.locator('[data-construction-section="submittal-register"]').innerText());
    await openWorksheet();
    assert.match(flat(await form.locator("[data-submittal-files-note]").innerText()), /one of the 2 documents in this project's supporting documents/);
    await fill(form.getByLabel("Submittal as-of date", { exact: true }), "2026-10-20");
    await add("Add submittal", "Submittal 1", [["Submittal", "SUB-1"], ["Submittal title", "Window shop drawings"], ["Submittal review route", "Architect, Engineer"]]);
    const s1 = await add("Add submission", "Submission 1", [["Submission submittal", "SUB-1"], ["Submission revision", "0"], ["Submission submitted date", "2026-10-01"]]);
    await pick(s1.getByLabel("Submission file", { exact: true }), entries["Window shop drawings rev 0"]);
    assert.equal(await s1.getByLabel("Submission file fingerprint (SHA-256)", { exact: true }).count(), 0, "the typed fingerprint is replaced once linked");
    const r1 = await add("Add review", "Review 1", [["Review submittal", "SUB-1"], ["Review revision", "0"], ["Reviewer", "Architect"], ["Review date", "2026-10-03"]]);
    await pick(r1.getByLabel("Review outcome", { exact: true }), "revise-and-resubmit");
    const s2 = await add("Add submission", "Submission 2", [["Submission submittal", "SUB-1"], ["Submission revision", "1"], ["Submission submitted date", "2026-10-08"]]);
    await pick(s2.getByLabel("Submission file", { exact: true }), entries["Window shop drawings rev 0"]);
    await shot("02-submissions-linked.png", "Submission 2 (revision 1) linked to a file from the project's supporting documents: the same rev 0 file as revision 0", s2, "center");

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let text = await submittalText();
    assert.match(text, /Submittal SUB-1 revision 1 has the same file fingerprint as the one before it, so the file did not change\./, text);
    const line = (rev, title, name) => `Submittal SUB-1 revision ${rev}: ${title} (${name}), fingerprint ${SHA[name].slice(0, 12)}..., from the project's supporting documents.`;
    assert.ok(text.includes(line(0, "Window shop drawings rev 0", "Synthetic-SUB1-r0.svg")) && text.includes(line(1, "Window shop drawings rev 0", "Synthetic-SUB1-r0.svg")), text);
    check("same-project-file-resubmitted-is-caught", {});
    await shot("03-same-file.png", "Revision 1 linked to the same project file as revision 0: the worksheet says the file did not change", form.locator('[data-construction-section="submittal-register"]'));

    // 3. Revision 1 linked to the rev 1 file: the finding goes, nothing typed.
    await pick(section("Submission 2").getByLabel("Submission file", { exact: true }), entries["Window shop drawings rev 1"]);
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await submittalText();
    assert.ok(!/same file fingerprint/.test(text), `no same-file finding: ${text}`);
    assert.ok(text.includes(line(1, "Window shop drawings rev 1", "Synthetic-SUB1-r1.svg")), text);
    assert.match(text, /SUB-1 2 In review/, text);
    check("changed-file-clears-the-finding", {});
    await shot("04-changed-file.png", "Revision 1 linked to the rev 1 file: each file listed by its own fingerprint and no same-file finding", form.locator('[data-construction-section="submittal-register"]'));

    // 4. Reload: the history is the same.
    await page.reload();
    await settle();
    await openWorksheet();
    assert.equal(await section("Submission 2").getByLabel("Submission file", { exact: true }).inputValue(), entries["Window shop drawings rev 1"]);
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    assert.ok((await submittalText()).includes(line(1, "Window shop drawings rev 1", "Synthetic-SUB1-r1.svg")));
    check("survives-reload", {});
    await shot("05-after-reload.png", "After a reload: the same history", form.locator('[data-construction-section="submittal-register"]'));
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
