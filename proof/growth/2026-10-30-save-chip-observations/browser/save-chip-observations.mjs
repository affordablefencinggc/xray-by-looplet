// B-02 follow-up (chief's four observations, 2026-10-30): the header save chip and the Materials / BOM panel, in the browser.
// Real headless Chromium, fresh context, desktop 1280x800 and tablet 834x1112, real clicks and keys.
//
//   node save-chip-observations.mjs <base url> [--expect-red] [--viewport=desktop|tablet]
//   node save-chip-observations.mjs <base url> --look=<folder outside the repository> --sizes=390x844,820x1180
//
// Journey (synthetic drawing, one traced fence run, specified and approved; the browser's storage filled for real where it says so):
//   1  "Accept assumption" pressed before a reviewer is named says plainly that a name is needed, and offers no build retry.
//   R  a fencing recipe decision that cannot be stored: the header names the fencing recipes; the hover text says "were not".
//   B  the bill of materials state that cannot be stored. In the web host a person reaches a build attempt only from a build the
//      desktop app left unfinished, so that is set up with the app's own functions (a pending build, then a reload, which the app records
//      as interrupted and offers "Retry build"). Retry build with storage full: the header names the bill of materials.
//   4  both at once: the header says "Not saved: 2 parts need attention" and stays on one row; the hover text gives both sentences, and the
//      chip takes focus (a click, then the keyboard) and shows a details box with both. Storage freed: both land, the header says Saved.
// Header and panel checks are collected rather than thrown at once, so a red run reports every one the build under test gets wrong.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openDrawing } from "../../2026-10-27-storage-proof/browser/lib.mjs";
import { traceRun } from "../../2026-10-27-storage-proof/browser/recipes.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const look = (process.argv.find((a) => a.startsWith("--look=")) ?? "").slice(7);
const sizes = (process.argv.find((a) => a.startsWith("--sizes=")) ?? "").slice(8);
const packageDir = look || join(import.meta.dirname, ".."), repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
if (look) mkdirSync(look, { recursive: true });
const resultPath = look ? join(look, "look.json") : join(import.meta.dirname, `save-chip-observations${red ? "-red" : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.b02.save-chip-observations/v1", baseUrl, mode: look ? "look" : red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/Studio.tsx", "src/studio/projectIdentity.ts", "src/studio/persistence/moduleSaveStatus.ts", "src/studio/saveChip.ts", "src/studio/saveChip.css", "src/studio/bomCurrentIssues.ts", "src/studio/BomPanel.tsx", "src/studio/store.ts"] });
const shot = shotWriter({ packageDir, evidence, red });
const viewportsToRun = sizes ? sizes.split(",").map((s) => { const [w, h] = s.split("x").map(Number); return { name: `look-${w}x${h}`, width: w, height: h }; }) : selectedViewports();

const REVIEWER = "Synthetic Reviewer";
const SAVED = "Saved on this device";
const RECIPES_SENTENCE = /The project record is saved, but the fencing recipes were not: The fencing recipes were not saved\. .*storage is full/;
const BOM_SENTENCE = /The project record is saved, but the bill of materials was not: The bill of materials was not saved\. .*storage is full/;

const until = async (page, what, probe, timeout = 20000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await probe()) return; await page.waitForTimeout(150); }
  throw new Error("timed out waiting for " + what);
};
const chipNode = (page) => page.locator(".save-chip").first();
/** The header chip: its words, its state and its hover text, read after a real pointer hover over it. */
const chip = async (page) => {
  await chipNode(page).hover();
  return { label: clean(await chipNode(page).innerText()).trim(), state: await chipNode(page).getAttribute("data-save-state"), title: clean(await chipNode(page).getAttribute("title")) };
};
/** Where the header's pieces sit: one row means the Project button and the header actions share a top edge. */
const headerLayout = (page) => page.evaluate(() => {
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height) }; };
  return { header: box(".studio-header"), project: box(".project-menu-trigger"), actions: box(".studio-header-actions"), chip: box(".save-chip") };
});
const details = (page) => page.evaluate(() => {
  const d = document.querySelector(".save-chip-details"), c = document.querySelector(".save-chip");
  const shown = !!d && getComputedStyle(d).display !== "none" && d.getBoundingClientRect().height > 0;
  return { exists: !!d, shown, text: d ? d.textContent : "", chipFocused: document.activeElement === c, describedBy: c?.getAttribute("aria-describedby") ?? null, tabIndex: c?.getAttribute("tabindex") ?? null };
});
const stored = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const s = useStudio.getState(), id = encodeURIComponent(s.job.id);
  const recipeRaw = localStorage.getItem("xray:fencing-recipe-state:v1:" + id), bomRaw = localStorage.getItem("xray:bom-state:v1:" + id);
  const recipe = recipeRaw && JSON.parse(recipeRaw).recipeSet;
  const bom = bomRaw && JSON.parse(bomRaw);
  return {
    job: localStorage.getItem("xray:fencing-job:v2"), recipeRaw, bomRaw,
    recipeRevision: recipe?.revision ?? null,
    acceptedBy: recipe ? recipe.recipes.flatMap((r) => r.assumptions.filter((a) => a.status === "accepted").map((a) => a.acceptedBy)) : [],
    bomRevision: bom?.stateRevision ?? null, bomPending: !!bom?.pending, bomFailure: bom?.lastFailure?.message ?? null,
    memoryBomRevision: s.bomState.stateRevision, bomPersistenceError: s.bomPersistenceError,
  };
});
const fill = (page) => page.evaluate(() => {
  let n = 0, chars = 0, step = 1 << 20;
  while (step >= 1) { try { localStorage.setItem("b02-filler-" + n, "x".repeat(step)); n += 1; chars += step; } catch { step = step >> 1; } }
  return { keys: n, chars };
});
const unfill = (page) => page.evaluate(() => { let n = 0; for (const k of Object.keys(localStorage)) if (k.startsWith("b02-filler-")) { localStorage.removeItem(k); n += 1; } return n; });
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const bomPanel = (page) => page.locator("section.bom-panel").first();
const notice = (page, title) => page.locator(".integrity-notice, [role=alert]").filter({ hasText: title }).first();
const noticeText = async (page, title) => { const n = notice(page, title); return (await n.count()) ? squash(await n.innerText()) : ""; };
const reviewerField = (page) => page.getByPlaceholder("Name required to accept or reopen assumptions");
const acceptButtons = (page) => bomPanel(page).getByRole("button", { name: "Accept assumption", exact: true });
const reopenButtons = (page) => bomPanel(page).getByRole("button", { name: "Reopen", exact: true });
const retryButton = (page) => bomPanel(page).getByRole("button", { name: "Retry build", exact: true });
const field = (page, label, tag) => page.locator("label", { hasText: label }).locator(tag).first();
const openEstimate = async (page) => {
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.locator('section[aria-label="Fencing bay layout"]').waitFor({ timeout: 20000 });
  await bomPanel(page).waitFor();
};

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  const problems = [];
  /** A collected check: a red run names every one the build under test gets wrong. */
  const check = (vp, step, pass, got) => {
    evidence.checks.push({ viewport: vp, step, pass: !!pass, got });
    if (!pass) problems.push(`${vp} ${step}: ${typeof got === "string" ? got : JSON.stringify(got)}`.slice(0, 400));
  };
  const expectHeader = (vp, step, got, label, title) => {
    const ok = got.label === label && got.state === (label === SAVED ? "saved" : "error") && (!title || title.every((re) => re.test(got.title)));
    check(vp, step, ok, ok ? got.label : `the header says "${got.label}" (${got.state}); hover "${got.title.slice(0, 220)}"; expected "${label}"`);
  };

  for (const vp of viewportsToRun) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    found.start = await chip(page);
    assert.equal(found.start.label, SAVED);

    // ---- set-up, storage free: a synthetic drawing, one traced fence run, fully specified and approved
    await openDrawing(page, "save-chip-observations.svg");
    await traceRun(page);
    await field(page, "Takeoff type", "select").selectOption("fencing"); await page.waitForTimeout(500);
    await field(page, "Assembly / system", "select").selectOption("colorbond"); await page.waitForTimeout(300);
    await field(page, "Profile / product", "input").fill("Good Neighbour"); await page.waitForTimeout(300);
    await field(page, "Height (m)", "input").fill("1.8"); await page.waitForTimeout(250);
    await field(page, "Bay width (m)", "input").fill("2.4"); await page.waitForTimeout(250);
    for (const [label, value] of [["Ground", "soil"], ["Slope", "level"], ["Access", "clear"], ["Sleepers", "none"]]) {
      await page.getByLabel(label, { exact: true }).selectOption(value); await page.waitForTimeout(250);
    }
    await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(1000);
    await page.getByPlaceholder("Required for approve or reject").fill(REVIEWER);
    await page.locator(".review-entity-list article").first().getByRole("button", { name: "Approve", exact: true }).click();
    await until(page, "the run to be approved", () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs[0]?.review.status === "approved"));
    await openEstimate(page);
    found.headerSaved = await headerLayout(page);

    // ---- 1: Accept assumption before a reviewer is named
    found.assumptions = await acceptButtons(page).count();
    assert.ok(found.assumptions >= 2, "the recipe lists at least two assumptions to accept (found " + found.assumptions + ")");
    await acceptButtons(page).first().click();
    await page.waitForTimeout(900);
    found.reviewerNotice = await noticeText(page, "Recipe decisions need attention");
    found.retryAfterNoReviewer = await retryButton(page).count();
    found.panelAfterNoReviewer = squash(await bomPanel(page).innerText()).slice(0, 200);
    found.acceptedAfterNoReviewer = (await stored(page)).acceptedBy.length;
    await (found.reviewerNotice ? notice(page, "Recipe decisions need attention") : bomPanel(page)).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-reviewer-needed.png", "Accept assumption before a reviewer is named: the notice says a name is needed; no build retry");
    check(vp.name, "1 the notice says plainly that a reviewer name is needed", /Enter your name under Responsible estimator first/.test(found.reviewerNotice), found.reviewerNotice || "no recipe notice");
    check(vp.name, "1 no build retry is offered", found.retryAfterNoReviewer === 0 && !/BOM could not be generated/.test(found.panelAfterNoReviewer), found.panelAfterNoReviewer);
    assert.equal(found.acceptedAfterNoReviewer, 0, "nothing was accepted without a reviewer");

    await reviewerField(page).fill(REVIEWER);
    while ((await acceptButtons(page).count()) > 1) {
      const before = await acceptButtons(page).count();
      await acceptButtons(page).first().click();
      await until(page, "the assumption to be accepted", async () => (await acceptButtons(page).count()) < before);
    }
    found.setup = await stored(page);
    assert.equal(found.setup.acceptedBy.length, found.assumptions - 1, "all but one assumption accepted and stored");
    found.afterSetup = await chip(page);
    assert.equal(found.afterSetup.label, SAVED);

    // ---- R: a fencing recipe decision cannot be stored
    found.fillR = await fill(page);
    assert.ok(found.fillR.chars > 1000000, "the browser refused more writes after about " + found.fillR.chars + " characters");
    await acceptButtons(page).first().click();
    await until(page, "the recipe notice", async () => /storage is full/.test(await noticeText(page, "Recipe decisions need attention")));
    await page.waitForTimeout(400);
    found.afterRecipeFailure = await stored(page);
    assert.equal(found.afterRecipeFailure.job, found.setup.job, "the project record was not touched");
    assert.equal(found.afterRecipeFailure.recipeRaw, found.setup.recipeRaw, "the stored recipes are as they were");
    found.headerR = await chip(page);
    await notice(page, "Recipe decisions need attention").scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-recipes-not-saved.png", "storage full: the recipe decision did not save; the header names the fencing recipes, the hover text says were not");
    expectHeader(vp.name, "R recipes not saved", found.headerR, "Not saved: needs attention (the fencing recipes)", [RECIPES_SENTENCE]);
    found.unfillR = await unfill(page);
    await acceptButtons(page).first().click();
    await until(page, "the recipe decision to be stored", async () => (await stored(page)).acceptedBy.length === found.assumptions);
    found.headerRSaved = await chip(page);
    expectHeader(vp.name, "R recipes saved", found.headerRSaved, SAVED);

    // ---- a build the desktop app left unfinished: a pending build recorded with the app's own functions, then a reload
    found.seed = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { loadFencingRecipeSet } = await import("/src/studio/fencingRecipePersistence.ts");
      const { compileBomRequest } = await import("/src/studio/bomCompiler.ts");
      const s = useStudio.getState();
      const loaded = await loadFencingRecipeSet(s.job.id);
      if (!loaded.ok) return { error: "recipes " + loaded.reason };
      const compiled = await compileBomRequest({ job: s.job, runtimeAssets: s.assetReadiness, hydrationSettled: s.persistenceHydrated, recipeSet: loaded.recipeSet, requestId: crypto.randomUUID() });
      if (!compiled.ok) return { error: compiled.issues.map((i) => i.code + ": " + i.message).join(" | ") };
      useStudio.getState().beginBomGeneration(compiled.request);
      return { pending: !!useStudio.getState().bomState.pending };
    });
    assert.equal(found.seed.pending, true, "the pending build was recorded: " + JSON.stringify(found.seed));
    await until(page, "the pending build to be stored", async () => (await stored(page)).bomPending);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.waitForTimeout(1500);
    if (!(await bomPanel(page).count())) await openEstimate(page);
    await until(page, "Retry build", async () => (await retryButton(page).count()) > 0);
    found.interrupted = squash(await bomPanel(page).locator("[role=alert]").first().innerText()).slice(0, 200);
    assert.match(found.interrupted, /BOM generation was interrupted before reload/);
    await reviewerField(page).fill(REVIEWER);

    // ---- B: the bill of materials state cannot be stored
    found.fillB = await fill(page);
    const before = await stored(page);
    await retryButton(page).click();
    await until(page, "the build attempt to end", async () => { const s = await stored(page); return s.memoryBomRevision >= before.memoryBomRevision + 2 && s.bomPersistenceError !== null; });
    await page.waitForTimeout(400);
    found.bomCard = squash(await bomPanel(page).locator("[role=alert]").first().innerText()).slice(0, 200);
    found.afterBomFailure = await stored(page);
    assert.match(found.bomCard, /BOM generation requires the X-Ray desktop quantity engine/);
    assert.equal(found.afterBomFailure.bomRaw, before.bomRaw, "the stored bill of materials state is as it was");
    assert.equal(found.afterBomFailure.job, before.job, "the project record was not touched");
    found.headerB = await chip(page);
    await bomPanel(page).locator("[role=alert]").first().scrollIntoViewIfNeeded();
    await shot(page, vp.name, "03-bom-not-saved.png", "storage full: Retry build did not save; the header names the bill of materials");
    expectHeader(vp.name, "B bill of materials not saved", found.headerB, "Not saved: needs attention (the bill of materials)", [BOM_SENTENCE]);

    // ---- 4: both at once. Reopen makes the stored decisions shorter and lands even while full; then fill again and accept again: refused.
    const reopenBefore = found.afterBomFailure.recipeRevision;
    await reopenButtons(page).first().click();
    await until(page, "the reopen to be stored", async () => (await stored(page)).recipeRevision === reopenBefore + 1);
    found.fillX = await fill(page);
    await acceptButtons(page).first().click();
    await until(page, "the recipe notice", async () => /storage is full/.test(await noticeText(page, "Recipe decisions need attention")));
    await page.waitForTimeout(400);
    found.afterBoth = await stored(page);
    assert.equal(found.afterBoth.job, before.job, "the project record was not touched");
    assert.equal(found.afterBoth.recipeRevision, reopenBefore + 1, "the stored recipes are as the reopen left them");
    found.headerX = await chip(page);
    found.headerBoth = await headerLayout(page);
    await notice(page, "Recipe decisions need attention").scrollIntoViewIfNeeded();
    await shot(page, vp.name, "04-two-parts-header-one-row.png", "storage full: both not saved; the header says 2 parts need attention and stays on one row");
    expectHeader(vp.name, "4 both not saved, short label", found.headerX, "Not saved: 2 parts need attention", [BOM_SENTENCE, RECIPES_SENTENCE]);
    const sameRow = (l) => l.actions && l.project && Math.abs(l.actions.top - l.project.top) <= 12;
    check(vp.name, "4 the header stays on one row", found.headerBoth.header.height === found.headerSaved.header.height && (!sameRow(found.headerSaved) || sameRow(found.headerBoth)),
      { savedHeight: found.headerSaved.header.height, bothHeight: found.headerBoth.header.height, project: found.headerBoth.project, actions: found.headerBoth.actions });
    check(vp.name, "4 the chip is inside the viewport", found.headerBoth.chip.right <= vp.width && found.headerBoth.chip.left >= 0, found.headerBoth.chip);
    // focus by a click, then away and back by the keyboard: the details box lists both sentences while the chip has focus
    await chipNode(page).click();
    await page.waitForTimeout(250);
    found.detailsClick = await details(page);
    await shot(page, vp.name, "05-two-parts-details-on-focus.png", "the chip clicked: it has focus and its details box lists both parts with their sentences");
    await page.keyboard.press("Tab"); await page.waitForTimeout(200);
    found.detailsAway = await details(page);
    await page.keyboard.press("Shift+Tab"); await page.waitForTimeout(200);
    found.detailsKeyboard = await details(page);
    const both = (d) => d.shown && /the bill of materials was not: The bill of materials was not saved/.test(d.text) && /the fencing recipes were not: The fencing recipes were not saved/.test(d.text);
    check(vp.name, "4 a click gives the chip focus and shows both sentences", found.detailsClick.chipFocused && both(found.detailsClick), found.detailsClick);
    check(vp.name, "4 focus moved away hides the details", !found.detailsAway.shown && !found.detailsAway.chipFocused, found.detailsAway);
    check(vp.name, "4 the keyboard reaches the chip and shows both sentences", found.detailsKeyboard.chipFocused && both(found.detailsKeyboard), found.detailsKeyboard);
    found.detailsBox = await page.evaluate(() => { const d = document.querySelector(".save-chip-details"); if (!d) return null; const r = d.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
    check(vp.name, "4 the details box is inside the viewport", !!found.detailsBox && found.detailsBox.left >= 0 && found.detailsBox.right <= vp.width, found.detailsBox);
    await page.keyboard.press("Tab");

    // ---- storage free: the decision lands (the bill of materials is still named), then Retry build lands and the header says Saved
    found.unfill = await unfill(page);
    await acceptButtons(page).first().click();
    await until(page, "the decision to be stored", async () => (await stored(page)).acceptedBy.length === found.assumptions);
    found.headerRecipesBack = await chip(page);
    expectHeader(vp.name, "recipes landed, bill of materials still not saved", found.headerRecipesBack, "Not saved: needs attention (the bill of materials)", [BOM_SENTENCE]);
    await retryButton(page).click();
    await until(page, "the bill of materials state to be stored", async () => { const s = await stored(page); return s.bomRevision === s.memoryBomRevision && s.bomPersistenceError === null; });
    found.afterAll = await stored(page);
    found.headerSaved2 = await chip(page);
    found.detailsSaved = await details(page);
    await bomPanel(page).locator("[role=alert]").first().scrollIntoViewIfNeeded();
    await shot(page, vp.name, "06-all-saved.png", "storage free: both stored; the header says Saved on this device");
    expectHeader(vp.name, "all saved", found.headerSaved2, SAVED);
    check(vp.name, "saved: no details box and the chip is not a tab stop", !found.detailsSaved.exists && found.detailsSaved.tabIndex === null, found.detailsSaved);
    assert.match(String(found.afterAll.bomFailure), /requires the X-Ray desktop quantity engine/, "the stored state records the attempt");

    for (const s of ["setup", "afterRecipeFailure", "afterBomFailure", "afterBoth", "afterAll"]) for (const key of ["job", "recipeRaw", "bomRaw"]) {
      if (found[s] && typeof found[s][key] === "string") found[s][key] = { chars: found[s][key].length };
    }
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 3000));
  }
  if (problems.length) throw new Error(problems.join(" | "));
  assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `red run failed as expected: ${evidence.failure}` : "red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
