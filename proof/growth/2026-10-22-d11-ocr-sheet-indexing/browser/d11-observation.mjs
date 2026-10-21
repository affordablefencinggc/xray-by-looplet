// D-11 observation: does the app suggest sheet names from the drawing text (OCR), with reviewable suggestions and visible uncertainty?
// The synthetic plan carries a printed title on every page ("SYNTHETIC D-14 PLAN - PAGE n OF 3"). After a real import the sheet names, the
// sheet register, the rename form and the Takeoff sheet rail are read for any suggestion, OCR, detect or confidence control.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(join(packageDir, "fixture", "Synthetic-D11-Plan.pdf")), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d11.observation/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]) }, fixture: { name: "Synthetic-D11-Plan.pdf", bytes: pdf.length, sha256: pdfSha, printedTitles: ["SYNTHETIC D-14 PLAN - PAGE 1 OF 3", "SYNTHETIC D-14 PLAN - PAGE 2 OF 3", "SYNTHETIC D-14 PLAN - PAGE 3 OF 3"] },
  input: "Playwright locator clicks (CDP input, pointerType mouse)", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const SUGGEST = /suggest|ocr|detect|read (the )?(title|text)|recogni[sz]e|confidence|uncertain/i;

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d11-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const controls = scope => scope.evaluate(root => [...root.querySelectorAll("button, input, select, a, [role=button]")].map(e => (e.getAttribute("aria-label") || e.getAttribute("placeholder") || e.getAttribute("title") || e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean));
  await page.goto(baseUrl); await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-D11-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async expected => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  // 1. The page itself carries the printed title.
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await shot("01-measure-page-1.png", "Page 1 shows its printed title SYNTHETIC D-14 PLAN - PAGE 1 OF 3", page.locator(".measure-document-preview"));
  // 2. The sheet register offers generic names and no suggestion or confidence controls.
  await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
  await page.getByRole("button", { name: /Sheets/ }).first().click();
  const summary = page.locator("details.drawing-sheet-manager > summary"); await summary.waitFor();
  if (!(await page.locator("details.drawing-sheet-manager").evaluate(d => d.open))) await summary.click();
  const manager = page.locator("section.sheet-manager"); await manager.waitFor();
  const names = await manager.locator("ol.sheet-manager-list .sheet-manager-title strong").allInnerTexts();
  assert.deepEqual(names, ["Sheet 1", "Sheet 2", "Sheet 3"], "imported pages carry generic names, not the printed titles");
  const managerControls = await controls(manager);
  assert.ok(!managerControls.some(c => SUGGEST.test(c)), "the sheet register has no suggestion, OCR or confidence control: " + JSON.stringify(managerControls));
  assert.ok(!SUGGEST.test(await manager.innerText()), "the sheet register text mentions no suggestion, OCR, detection or confidence");
  await shot("02-sheet-register.png", "Sheet register: generic names Sheet 1 to 3 and no suggestion, OCR or confidence control", manager);
  // 3. Rename form: no suggested value, no uncertainty marker.
  await manager.locator("ol.sheet-manager-list > li").first().getByRole("button", { name: /^Rename / }).click();
  const form = manager.locator("form.sheet-manager-rename"); await form.waitFor();
  const formText = await form.innerText(), formControls = await controls(form);
  assert.equal(await form.getByLabel("Sheet name").inputValue(), "Sheet 1");
  assert.ok(!SUGGEST.test(formText + " " + formControls.join(" ")), "the rename form offers no suggestion");
  await shot("03-rename-form.png", "Rename form for page 1 shows the generic name Sheet 1 and no suggestion", form);
  // 4. The Takeoff sheet rail (visible on desktop only) has none either.
  const rail = page.locator("aside.studio-left-rail").first();
  const railVisible = (await rail.count()) > 0 && await rail.isVisible();
  const railControls = railVisible ? await controls(rail) : null;
  if (railControls) assert.ok(!railControls.some(c => SUGGEST.test(c)));
  check("no-suggestion-controls", { sheetNames: names, managerControls, formControls, railControls, railVisible });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d11-observation.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-11 observation done at ${RUNS.map(r => r.name).join(" and ")}: no sheet-name suggestion or confidence control exists.`);
