// B-02: the header never says "Saved on this device" while the bill of materials state or the fencing recipes of the open project did not save.
// Real headless Chromium, fresh context, desktop 1280x800 and tablet 834x1112, real clicks and typing.
//
//   node b02-bom-recipes-save-status.mjs <base url> [--expect-red] [--viewport=desktop|tablet]
//
// A synthetic drawing is opened, a fence run is traced, fully specified and approved, and the Materials / BOM panel is opened. Then the
// browser's own storage is filled to its quota for real (localStorage filler keys written until the browser refuses even one more character)
// and three cases are run:
//   R  a fencing recipe decision (Accept assumption) cannot be stored: the header must say "Not saved: needs attention (the fencing recipes)";
//      after the filler is removed the same decision is accepted again, lands, and the header says "Saved on this device".
//   B  a bill of materials state write ("Check again", which in the web host records the attempt and that the desktop engine is needed) cannot
//      be stored: the header must say "Not saved: needs attention (the bill of materials)".
//   X  still full: a recipe write that lands (Reopen, which makes the record shorter) must not clear it; the storage is filled again and the
//      decision accepted again is refused: the header names both. After the filler is removed the decision lands (the header still names the
//      bill of materials), then "Retry build" lands and the header says "Saved on this device".
// In every failing step the project record must be byte-identical, so the header's "Not saved" can only come from the module.
// The header checks are collected rather than thrown at once, so a red run reports every case the broken header gets wrong.
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openDrawing } from "../../2026-10-27-storage-proof/browser/lib.mjs";
import { traceRun } from "../../2026-10-27-storage-proof/browser/recipes.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b02-bom-recipes-save-status${red ? "-red" : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.b02.bom-recipes-save-status/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/Studio.tsx", "src/studio/projectIdentity.ts", "src/studio/persistence/moduleSaveStatus.ts", "src/studio/bomPersistence.ts", "src/studio/fencingRecipePersistence.ts", "src/studio/BomPanel.tsx", "src/studio/store.ts"] });
const shot = shotWriter({ packageDir, evidence, red });

const REVIEWER = "Synthetic Reviewer";
const SAVED = "Saved on this device";
const RECIPES_TITLE = /^The project record is saved, but the fencing recipes was not: The fencing recipes were not saved\. .*storage is full/;
const BOM_TITLE = /The project record is saved, but the bill of materials was not: The bill of materials was not saved\. .*storage is full/;

const until = async (page, what, probe, timeout = 20000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await probe()) return; await page.waitForTimeout(150); }
  throw new Error("timed out waiting for " + what);
};
/** The header chip: its words, its state and its hover text, read after a real pointer hover over it. */
const chip = async (page) => {
  const node = page.locator(".save-chip").first();
  await node.hover();
  return { label: clean(await node.innerText()).trim(), state: await node.getAttribute("data-save-state"), title: clean(await node.getAttribute("title")) };
};
const stored = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const s = useStudio.getState(), id = encodeURIComponent(s.job.id);
  const recipeRaw = localStorage.getItem("xray:fencing-recipe-state:v1:" + id), bomRaw = localStorage.getItem("xray:bom-state:v1:" + id);
  const recipe = recipeRaw && JSON.parse(recipeRaw).recipeSet;
  const bom = bomRaw && JSON.parse(bomRaw);
  return {
    job: localStorage.getItem("xray:fencing-job:v2"),
    recipeRaw, bomRaw,
    recipeRevision: recipe?.revision ?? null,
    acceptedBy: recipe ? recipe.recipes.flatMap((r) => r.assumptions.filter((a) => a.status === "accepted").map((a) => a.acceptedBy)) : [],
    bomRevision: bom?.stateRevision ?? null, bomFailure: bom?.lastFailure?.message ?? null,
    memoryBomRevision: s.bomState.stateRevision, bomPersistenceError: s.bomPersistenceError,
  };
});
const fill = (page) => page.evaluate(() => {
  let n = 0, chars = 0, step = 1 << 20;
  while (step >= 1) {
    try { localStorage.setItem("b02-filler-" + n, "x".repeat(step)); n += 1; chars += step; } catch { step = step >> 1; }
  }
  return { keys: n, chars };
});
const unfill = (page) => page.evaluate(() => { let n = 0; for (const k of Object.keys(localStorage)) if (k.startsWith("b02-filler-")) { localStorage.removeItem(k); n += 1; } return n; });
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const bomPanel = (page) => page.locator("section.bom-panel").first();
const recipeNotice = (page) => page.locator(".integrity-notice, [role=alert]").filter({ hasText: "Recipe decisions need attention" }).first();
const noticeText = async (page) => { const n = recipeNotice(page); return (await n.count()) ? squash(await n.innerText()) : ""; };
const reviewerField = (page) => page.getByPlaceholder("Name required to accept or reopen assumptions");
const acceptButtons = (page) => bomPanel(page).getByRole("button", { name: "Accept assumption", exact: true });
const reopenButtons = (page) => bomPanel(page).getByRole("button", { name: "Reopen", exact: true });
const field = (page, label, tag) => page.locator("label", { hasText: label }).locator(tag).first();

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  const headerProblems = [];
  /** A header check that is collected, so a red run names every case it gets wrong. */
  const expectHeader = (vp, step, got, label, title) => {
    const wrong = [];
    if (got.label !== label) wrong.push(`says "${got.label}"`);
    if (label !== SAVED && got.state !== "error") wrong.push(`is in the "${got.state}" state`);
    if (label === SAVED && got.state !== "saved") wrong.push(`is in the "${got.state}" state`);
    if (title && !title.test(got.title)) wrong.push(`hover text is "${got.title.slice(0, 160)}"`);
    evidence.checks.push({ viewport: vp, step, expected: label, got, pass: wrong.length === 0 });
    if (wrong.length) headerProblems.push(`${vp} ${step}: the header ${wrong.join(", ")} (expected "${label}")`);
  };

  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    found.start = await chip(page);
    assert.equal(found.start.label, SAVED);

    // ---- set-up, with storage free: a synthetic drawing, one traced fence run, fully specified and approved
    await openDrawing(page, "b02-bom-recipes.svg");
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
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await page.locator('section[aria-label="Fencing bay layout"]').waitFor({ timeout: 20000 });
    await bomPanel(page).waitFor();
    // In the web host the panel offers no Generate button. "Accept assumption" pressed before a reviewer is entered shows "Retry build";
    // pressed, it lists the open issues with "Check again", which runs the same build request as Generate.
    await acceptButtons(page).first().click();
    await until(page, "Retry build", async () => (await bomPanel(page).getByRole("button", { name: "Retry build", exact: true }).count()) > 0);
    found.noReviewerCard = squash(await bomPanel(page).locator("[role=alert]").first().innerText()).slice(0, 220);
    await bomPanel(page).getByRole("button", { name: "Retry build", exact: true }).click();
    await until(page, "Check again", async () => (await bomPanel(page).getByRole("button", { name: "Check again", exact: true }).count()) > 0);
    await reviewerField(page).fill(REVIEWER);
    found.assumptions = await acceptButtons(page).count();
    assert.ok(found.assumptions >= 2, "the recipe lists at least two assumptions to accept (found " + found.assumptions + ")");
    while ((await acceptButtons(page).count()) > 1) {
      const before = await acceptButtons(page).count();
      await acceptButtons(page).first().click();
      await until(page, "the assumption to be accepted", async () => (await acceptButtons(page).count()) < before);
    }
    found.setup = await stored(page);
    assert.equal(found.setup.acceptedBy.length, found.assumptions - 1, "all but one assumption accepted and stored");
    assert.equal(found.setup.bomRevision, 0, "the stored bill of materials state is the empty one");
    found.afterSetup = await chip(page);
    assert.equal(found.afterSetup.label, SAVED);
    await bomPanel(page).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "00-ready-header-saved.png", "set-up done with storage free: one assumption left, Check again offered, header Saved on this device");

    // ---- R: a fencing recipe decision cannot be stored
    found.fillR = await fill(page);
    assert.ok(found.fillR.chars > 1000000, "the browser refused more writes after about " + found.fillR.chars + " characters");
    await acceptButtons(page).first().click();
    await until(page, "the recipe notice", async () => /storage is full/.test(await noticeText(page)));
    await page.waitForTimeout(400);
    found.recipeNotice = (await noticeText(page)).slice(0, 300);
    found.afterRecipeFailure = await stored(page);
    assert.equal(found.afterRecipeFailure.job, found.setup.job, "the project record was not touched");
    assert.equal(found.afterRecipeFailure.recipeRaw, found.setup.recipeRaw, "the stored recipes are as they were");
    found.headerR = await chip(page);
    await recipeNotice(page).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-recipes-not-saved-header-says-so.png", "storage full: the recipe decision did not save; the header says Not saved, naming the fencing recipes");
    expectHeader(vp.name, "R recipes not saved", found.headerR, "Not saved: needs attention (the fencing recipes)", RECIPES_TITLE);

    found.unfillR = await unfill(page);
    await acceptButtons(page).first().click();
    await until(page, "the recipe decision to be stored", async () => (await stored(page)).acceptedBy.length === found.assumptions);
    found.afterRecipeRecovery = await stored(page);
    found.headerRSaved = await chip(page);
    await bomPanel(page).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-recipes-saved-header-saved.png", "storage free again: the same decision accepted and stored; the header says Saved on this device");
    assert.ok(found.afterRecipeRecovery.acceptedBy.every((name) => name === REVIEWER), "every stored decision names the reviewer");
    expectHeader(vp.name, "R recipes saved", found.headerRSaved, SAVED);

    // ---- B: a bill of materials state write cannot be stored
    found.fillB = await fill(page);
    const jobBeforeB = (await stored(page)).job, bomBeforeB = (await stored(page)).bomRaw;
    await bomPanel(page).getByRole("button", { name: "Check again", exact: true }).click();
    await until(page, "the build attempt to end", async () => (await bomPanel(page).getByRole("button", { name: "Retry build", exact: true }).count()) > 0);
    await page.waitForTimeout(400);
    found.bomCard = squash(await bomPanel(page).locator("[role=alert]").first().innerText()).slice(0, 220);
    found.afterBomFailure = await stored(page);
    assert.match(found.bomCard, /BOM generation requires the X-Ray desktop quantity engine/);
    assert.ok(found.afterBomFailure.memoryBomRevision > 0, "the build attempt changed the bill of materials state in memory");
    assert.equal(found.afterBomFailure.bomRaw, bomBeforeB, "the stored bill of materials state is as it was");
    assert.match(String(found.afterBomFailure.bomPersistenceError), /storage is full/, "the store says the bill of materials state was not saved");
    assert.equal(found.afterBomFailure.job, jobBeforeB, "the project record was not touched");
    found.headerB = await chip(page);
    await bomPanel(page).locator("[role=alert]").first().scrollIntoViewIfNeeded();
    await shot(page, vp.name, "03-bom-not-saved-header-says-so.png", "storage full: the bill of materials state did not save; the header says Not saved, naming the bill of materials");
    expectHeader(vp.name, "B bill of materials not saved", found.headerB, "Not saved: needs attention (the bill of materials)", BOM_TITLE);

    // ---- X: both at once, while the bill of materials is still not saved. A recipe write that lands must not clear it.
    // Reopen removes the reviewer name and time from one decision: the record gets shorter, and a write that needs no more room lands
    // even in a full browser.
    const reopenBefore = found.afterBomFailure.recipeRevision;
    await reopenButtons(page).first().click();
    await until(page, "the reopen to be stored", async () => (await stored(page)).recipeRevision === reopenBefore + 1);
    found.headerXAfterReopen = await chip(page);
    expectHeader(vp.name, "X reopen landed, bill of materials still not saved", found.headerXAfterReopen, "Not saved: needs attention (the bill of materials)", BOM_TITLE);
    // The reopen gave back a little room; fill it again, then accept the decision again: that write needs more room and is refused.
    found.fillX = await fill(page);
    await acceptButtons(page).first().click();
    await until(page, "the recipe notice", async () => /storage is full/.test(await noticeText(page)));
    await page.waitForTimeout(400);
    found.afterBothFailures = await stored(page);
    assert.equal(found.afterBothFailures.job, jobBeforeB, "the project record was not touched");
    assert.equal(found.afterBothFailures.recipeRevision, reopenBefore + 1, "the stored recipes are as the reopen left them");
    assert.equal(found.afterBothFailures.bomRaw, bomBeforeB, "the stored bill of materials state is still as it was");
    found.headerX = await chip(page);
    await recipeNotice(page).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "04-both-not-saved-header-names-both.png", "storage full: neither the recipe decision nor the bill of materials state saved; the header names both");
    expectHeader(vp.name, "X both not saved", found.headerX, "Not saved: needs attention (the bill of materials, the fencing recipes)",
      /The project record is saved, but the bill of materials was not: .*storage is full.* The project record is saved, but the fencing recipes was not: .*storage is full/);

    // ---- room again: the recipe decision lands first (the header still names the bill of materials), then Retry build lands
    found.unfill = await unfill(page);
    await acceptButtons(page).first().click();
    await until(page, "the decision to be stored", async () => (await stored(page)).acceptedBy.length === found.assumptions);
    found.afterRecipeRecovery2 = await stored(page);
    found.headerRecipesBack = await chip(page);
    await bomPanel(page).locator("[role=alert]").first().scrollIntoViewIfNeeded();
    await shot(page, vp.name, "05-recipes-saved-bom-still-not-saved.png", "storage free: the recipe decision stored; the header still names the bill of materials");
    expectHeader(vp.name, "recipes landed, bill of materials still not saved", found.headerRecipesBack, "Not saved: needs attention (the bill of materials)", BOM_TITLE);
    await bomPanel(page).getByRole("button", { name: "Retry build", exact: true }).click();
    await until(page, "the bill of materials state to be stored", async () => { const s = await stored(page); return s.bomRevision !== null && s.bomRevision > 0 && s.bomRevision === s.memoryBomRevision && s.bomPersistenceError === null; });
    found.afterBomRecovery = await stored(page);
    found.headerSaved = await chip(page);
    await bomPanel(page).locator("[role=alert]").first().scrollIntoViewIfNeeded();
    await shot(page, vp.name, "06-bom-saved-header-saved.png", "storage free: Retry build recorded and stored; the header says Saved on this device");
    assert.match(String(found.afterBomRecovery.bomFailure), /requires the X-Ray desktop quantity engine/, "the stored state records the attempt");
    assert.ok(found.afterBomRecovery.acceptedBy.every((name) => name === REVIEWER), "every stored decision names the reviewer");
    expectHeader(vp.name, "bill of materials saved", found.headerSaved, SAVED);

    for (const key of ["job", "recipeRaw", "bomRaw"]) for (const s of ["setup", "afterRecipeFailure", "afterRecipeRecovery", "afterBomFailure", "afterBothFailures", "afterRecipeRecovery2", "afterBomRecovery"]) {
      if (found[s] && typeof found[s][key] === "string") found[s][key] = { chars: found[s][key].length };
    }
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 4000));
  }
  if (headerProblems.length) throw new Error(headerProblems.join(" | "));
  assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `B-02 red run failed as expected: ${evidence.failure}` : "B-02 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("B-02 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`B-02 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
