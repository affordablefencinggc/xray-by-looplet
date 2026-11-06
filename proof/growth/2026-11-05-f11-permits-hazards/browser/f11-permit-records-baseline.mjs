// F-11 permits resting on their documents in the project and observations closed with stored photos.
// Journey: a synthetic permit file is imported as the fixture; then, with real events, it is added under Project > Supporting
// documents as an Approval "Hot work permit P1" (Needs review), and a synthetic PNG is added under Checks > Evidence & exports
// through the photo file picker. In the construction worksheet hot work permit P1 rests on that document, welding W1 needs a hot
// work permit, and high-severity observation O1 is closed with the stored photo. While the permit document is not confirmed the
// permit covers no work: both are reported. The operator confirms the document current; with nothing retyped the permit covers
// the welding, the observation stays closed with its photo and nothing is reported. Kept after reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node f11-permit-records.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f11-permit-records";
const runsRoot = outName === "f11-permit-records" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const FILE = "Synthetic-P1-hot-work.svg", TITLE = "Hot work permit P1";
const TEXT = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><text x="20" y="40">SYNTHETIC HOT WORK PERMIT P1</text><text x="20" y="80">2026-10-20 to 2026-10-22 - for proof only</text></svg>`;
const FILE_SHA = createHash("sha256").update(Buffer.from(TEXT, "utf8")).digest("hex");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PNG_NAME = "Synthetic-cable-fixed.png", PNG_SHA = createHash("sha256").update(PNG).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f11-permit-records/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { permit: { file: FILE, sha256: FILE_SHA }, photo: { name: PNG_NAME, bytes: PNG.length, sha256: PNG_SHA }, note: "synthetic files written by this script; the permit imported through the app's import function, the photo through its photo file picker" },
  input: "Playwright locator clicks (trusted mouse events), typing, native select choice and the photo file chooser; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f11-profile-"));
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

    await page.goto(baseUrl);
    await settle();
    const docId = await page.evaluate(async ([name, text]) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      return useStudio.getState().job.documents.find((d) => d.name === name)?.id ?? null;
    }, [FILE, TEXT]);
    assert.ok(docId);

    // 1. The permit document in the project's supporting documents, and the closing photo stored in the project.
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
    await press(page.getByRole("button", { name: "Close Project", exact: true }));
    const entryId = await state("return s.job.supportingDocumentRegister.entries[0].id");
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
    await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
    await page.getByLabel("Choose site evidence photos").setInputFiles({ name: PNG_NAME, mimeType: "image/png", buffer: PNG });
    await poll("return s.job.photos.length === 1", null, "photo stored");
    const stored = await state("const p = s.job.photos[0]; return { id: p.id, sha256: p.sha256 };");
    assert.equal(stored.sha256, PNG_SHA);
    check("permit-document-and-photo-in-project", { title: TITLE, photo: PNG_NAME });

    // 2. The worksheet: P1 resting on its document, W1 needing hot work, O1 closed with the stored photo.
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
    const safetyText = async () => flat(await form.locator('[data-construction-section="site-safety"]').innerText());
    await openWorksheet();
    await fill(form.getByLabel("Site safety as-of date", { exact: true }), "2026-10-22");
    const p1 = await add("Add permit", "Permit 1", [["Permit", "P1"], ["Permit type", "hot work"], ["Permit holder", "Welder"], ["Permit issued by", "Supervisor"], ["Permit valid from", "2026-10-20"], ["Permit valid to", "2026-10-22"], ["Permit conditions", "fire watch; extinguisher"], ["Permit conditions acknowledged", "fire watch; extinguisher"]]);
    await pick(p1.getByLabel("Permit document", { exact: true }), entryId);
    await add("Add work", "Work 1", [["Work", "W1"], ["Work description", "Weld brackets"], ["Work date", "2026-10-21"], ["Work permit types needed", "hot work"]]);
    const o1 = await add("Add observation", "Observation 1", [["Observation", "O1"], ["Observation raised date", "2026-10-18"], ["Observation raised by", "Inspector"], ["Observation description", "Loose cable"], ["Observation closed date", "2026-10-21"], ["Observation closed by", "Supervisor"]]);
    await pick(o1.getByLabel("Observation severity", { exact: true }), "high");
    await pick(o1.getByLabel("Observation closing photo", { exact: true }), stored.id);
    assert.equal(await o1.getByLabel("Observation closing evidence fingerprint (SHA-256)", { exact: true }).count(), 0, "the typed fingerprint is replaced by the stored photo");
    check("permit-and-observation-linked", {});
    await shot("01-permit-and-observation.png", "Permit P1 resting on its document and observation O1 closed with the stored photo", o1, "center");

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let text = await safetyText();
    assert.match(text, /As of 2026-10-22: 1 permit, 0 open and 1 closed observations\./, text);
    assert.ok(text.includes(`Permit P1 rests on ${TITLE}, which is not confirmed as current in the project's supporting documents, so it covers no work.`), text);
    assert.match(text, /Work W1 needs a hot work permit, but none of that type covers its date\./, text);
    assert.ok(text.includes(`Permit P1: ${TITLE} (${FILE}), fingerprint ${FILE_SHA.slice(0, 12)}...: covers no work until it is confirmed current and unchanged.`), text);
    assert.ok(text.includes(`Observation O1 was closed with stored photo ${PNG_NAME} (fingerprint ${PNG_SHA.slice(0, 12)}...).`), text);
    check("unconfirmed-permit-covers-no-work", {});
    await shot("02-not-confirmed.png", "While the permit document is not confirmed, P1 covers no work and the welding is reported; O1 closed with its stored photo", form.locator('[data-construction-section="site-safety"]'));

    // 3. The operator confirms the permit document current; nothing in the worksheet is retyped.
    supporting = await openSupporting();
    await choose(entry().locator("label:has(> span:text-is('Review state')) select"), "confirmed-current");
    await press(entry().getByRole("button", { name: "Save document details", exact: true }));
    await page.waitForFunction((title) => [...document.querySelectorAll("article.sdr-support-entry")].some((a) => a.querySelector("h4")?.textContent === title && a.querySelector(".sdr-support-status")?.textContent?.trim() === "Confirmed current"), TITLE);
    await press(page.getByRole("button", { name: "Close Project", exact: true }));
    await openWorksheet();
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await safetyText();
    assert.ok(text.includes(`Permit P1: ${TITLE} (${FILE}), fingerprint ${FILE_SHA.slice(0, 12)}...: confirmed current and unchanged.`), text);
    assert.match(text, /No issues reported by this check\./, text);
    check("confirmed-permit-covers-the-work", {});
    await shot("03-confirmed.png", "With the permit document confirmed current, P1 covers the welding and nothing is reported", form.locator('[data-construction-section="site-safety"]'));

    // 4. Reload: the same.
    await page.reload();
    await settle();
    await openWorksheet();
    assert.equal(await section("Permit 1").getByLabel("Permit document", { exact: true }).inputValue(), entryId);
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    assert.match(await safetyText(), /No issues reported by this check\./);
    check("survives-reload", {});
    await shot("04-after-reload.png", "After a reload: the same", form.locator('[data-construction-section="site-safety"]'));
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
