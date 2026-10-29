// D-09 re-proof (2026-10-28, w-reprove): an old drawing revision remains retrievable and visibly superseded.
// New Playwright harness. The 2026-10-18 proof imported SVGs through the store API and filled the register with
// programmatic value setting; this one uses the real file chooser, mouse clicks, keyboard typing and keyboard choice in
// the native selects, at 1280x800 and 834x1112, with two synthetic PDFs (fixture/make-fixture.mjs).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { ISSUES } from "../fixture/make-fixture.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const sha = v => createHash("sha256").update(v).digest("hex");
const [P1, P2] = ISSUES.map(spec => { const bytes = readFileSync(join(packageDir, "fixture", spec.file)); return { ...spec, bytes, sha256: sha(bytes) }; });
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const evidence = { schema: "xray.d09.revisions-reprove/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixtures: [P1, P2].map(f => ({ file: f.file, bytes: f.bytes.length, sha256: f.sha256, revision: f.rev })),
  input: "real file chooser; Playwright locator clicks (CDP mouse); keyboard typing; keyboard Arrow keys in native selects", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d09-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const store = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState();
    return { activeId: s.job.activeDocumentId, activeSha: s.activePlanBinary?.sha256 ?? null, docs: s.job.documents.filter(d => d.source !== "sample").map(d => ({ id: d.id, name: d.name, sha256: d.sha256 })) }; });
  const waitActive = shaWanted => page.waitForFunction(async w => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === w && s.lastSavedJobRevision === s.job.revision; }, shaWanted, { timeout: 30_000 });
  const dialog = page.getByRole("dialog", { name: "Project" });
  const register = dialog.locator("section.source-drawing-register");
  const openProject = async () => { if (!(await dialog.isVisible().catch(() => false))) await page.getByRole("button", { name: "Project", exact: true }).first().click(); await register.waitFor(); };
  /** Choose an option in a native select with the keyboard: focus it, then Arrow keys until the wanted option is selected. */
  const choose = async (select, match) => {
    await select.focus();
    for (let i = 0; i < 12; i++) {
      const text = await select.evaluate(s => s.selectedOptions[0]?.textContent ?? "");
      if (match(text)) return text;
      await page.keyboard.press("ArrowDown"); await page.waitForTimeout(120);
    }
    throw new Error("option not reachable by keyboard");
  };
  const typeInto = async (locator, text) => { await locator.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(text); };
  const issue = file => register.locator("article.sdr-issue").filter({ has: page.locator(".sdr-issue-file strong", { hasText: file }) });
  const status = file => issue(file).locator(".sdr-status").innerText();
  const statuses = async () => ({ p1: (await status(P1.file)).trim(), p2: (await status(P2.file)).trim() });

  try {
    await page.goto(baseUrl); await settle();
    const [c1] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await c1.setFiles({ name: P1.file, mimeType: "application/pdf", buffer: P1.bytes }); await waitActive(P1.sha256);
    await openProject();
    const [c2] = await Promise.all([page.waitForEvent("filechooser"), dialog.getByRole("button", { name: "Open", exact: true }).click()]);
    await c2.setFiles({ name: P2.file, mimeType: "application/pdf", buffer: P2.bytes }); await waitActive(P2.sha256);
    const ids = await store();
    const p1Id = ids.docs.find(d => d.sha256 === P1.sha256)?.id, p2Id = ids.docs.find(d => d.sha256 === P2.sha256)?.id;
    assert.ok(p1Id && p2Id && p1Id !== p2Id, "both issues imported as separate project documents");
    check("imported", { documents: ids.docs, active: ids.activeId });

    // Register P1 as a new drawing, entering the details printed on the source.
    await openProject();
    const form = register.locator("form.sdr-source-form");
    await choose(form.locator("select").first(), t => t.includes(P1.file));
    await typeInto(form.getByLabel("Drawing title"), "Synthetic boundary plan");
    await typeInto(form.getByLabel(/^Drawing number/), "A-101");
    await typeInto(form.getByLabel(/^Discipline/), "Architectural");
    await typeInto(form.getByLabel("Revision label"), P1.rev);
    await typeInto(form.getByLabel("Issue date"), P1.date);
    await form.getByRole("button", { name: "Register source drawing", exact: true }).click();
    await issue(P1.file).waitFor();
    await issue(P1.file).getByRole("button", { name: "Confirm source metadata", exact: true }).click();
    await page.waitForFunction(f => [...document.querySelectorAll("article.sdr-issue")].some(a => a.querySelector(".sdr-issue-file strong")?.textContent === f && a.querySelector(".sdr-status")?.textContent.trim() === "Current"), P1.file);
    check("p1-registered-current", { p1: (await status(P1.file)).trim() });

    // Add P2 as a linked revision that explicitly supersedes P1.
    const form2 = register.locator("form.sdr-source-form");
    await choose(form2.locator("select").first(), t => t.includes(P2.file));
    await form2.getByText("Add as a revision to an existing drawing", { exact: true }).click();
    await choose(form2.getByLabel("Drawing family"), t => t.includes("Synthetic boundary plan"));
    await choose(form2.getByLabel("Existing issue this source supersedes"), t => t.includes(P1.file));
    await typeInto(form2.getByLabel("New revision label"), P2.rev);
    await typeInto(form2.getByLabel("Issue date"), P2.date);
    await form2.getByRole("button", { name: "Add linked revision", exact: true }).click();
    await issue(P2.file).waitFor();
    const review = await statuses();
    assert.deepEqual(review, { p1: "Needs review", p2: "Needs review" }, "a new linked issue keeps both in review until an operator confirms and selects the current one");
    await shot("01-both-need-review.png", "P2 linked as superseding P1: both issues read Needs review", issue(P1.file).locator("header.sdr-issue-heading"));
    check("linked-needs-review", { ...review, p2Lineage: await issue(P2.file).locator(".sdr-issue-context").innerText() });

    await issue(P2.file).getByRole("button", { name: "Confirm source metadata", exact: true }).click();
    await page.waitForTimeout(300);
    await issue(P2.file).getByRole("button", { name: "Set as current issue", exact: true }).click();
    await page.waitForFunction(([a, b]) => { const read = f => [...document.querySelectorAll("article.sdr-issue")].find(x => x.querySelector(".sdr-issue-file strong")?.textContent === f)?.querySelector(".sdr-status")?.textContent.trim(); return read(a) === "Superseded" && read(b) === "Current"; }, [P1.file, P2.file]);
    const selected = await statuses();
    await shot("02-p1-superseded-p2-current.png", "P1 visibly Superseded, P2 Current", issue(P1.file).locator("header.sdr-issue-heading"));
    check("p1-superseded", { ...selected, p1Context: await issue(P1.file).locator(".sdr-issue-context").innerText(), p2Context: await issue(P2.file).locator(".sdr-issue-context").innerText() });

    // Retrieve the old revision: switch the workspace to P1 with the Current plan selector (keyboard).
    const plan = dialog.getByLabel("Current plan");
    await plan.focus();
    for (let i = 0; i < 4 && (await store()).activeId !== p1Id; i++) {
      const before = (await store()).activeId;
      await page.keyboard.press("ArrowUp");
      await page.waitForFunction(async b => (await import("/src/studio/store.ts")).useStudio.getState().job.activeDocumentId !== b, before, { timeout: 15_000 }).catch(() => {});
      if ((await store()).activeId !== p1Id && await dialog.isVisible().catch(() => false)) await plan.focus();
    }
    await waitActive(P1.sha256);
    assert.equal((await store()).activeId, p1Id, "the superseded issue opens in the workspace");
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    const lineage = page.locator("section.calibration-lineage").first();
    const lineageText = await lineage.innerText();
    assert.match(lineageText, /Revision P1/, "Measure names revision P1 for the open drawing");
    assert.doesNotMatch(lineageText, /lineage . current\b/i, "the old issue is not shown as current");
    const fileBar = await page.locator(".measure-document-preview").first().innerText();
    assert.ok(fileBar.includes(P1.file), "the P1 file is the one shown");
    await shot("03-p1-retrieved-in-measure.png", "Superseded P1 retrieved and shown in Measure; lineage names revision P1", lineage);
    check("p1-retrieved", { activeDocumentId: p1Id, lineage: lineageText });

    await openProject();
    const whileOpen = await statuses();
    assert.deepEqual(whileOpen, { p1: "Superseded", p2: "Current" }, "opening P1 does not change which issue is current");
    assert.match(await issue(P1.file).locator(".sdr-issue-context").innerText(), /Active in workspace/);
    await shot("04-register-with-p1-active.png", "Register while P1 is active: P1 Superseded and Active in workspace, P2 Current", issue(P1.file).locator("header.sdr-issue-heading"));
    check("register-while-p1-active", whileOpen);

    await page.reload(); await settle(); await openProject();
    const reloaded = await statuses();
    assert.deepEqual(reloaded, { p1: "Superseded", p2: "Current" });
    await shot("05-after-reload.png", "After a reload: P1 Superseded, P2 Current", issue(P1.file).locator("header.sdr-issue-heading"));
    check("after-reload", { ...reloaded, active: (await store()).activeId });
    check("browser-errors", { count: evidence.browserErrors.length });
  } finally { await context.close(); }
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d09-revisions.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-09 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
