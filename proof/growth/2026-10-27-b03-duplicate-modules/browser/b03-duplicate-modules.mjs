// B-03: Save As and duplicate carries the module workspaces. Real headless Chromium, fresh profile, real clicks and typing.
//
//   node b03-duplicate-modules.mjs <base url> [--expect-red] [--tag=name]
//
// The source project gets real work: a drawing opened through the file chooser, a sheet renamed, an evidence photo added, a design
// loaded, a supplier price book with a priced line, a workspace setting changed. Records the app has no screen for in a public
// build (recipes, industry drafts, framing defaults, reference rates, inventory, takeoff, connection review, materials, BOM state)
// are written through the owning module's own save function, which is how the app itself would store them; the README says which.
// Then Project library > Duplicate > name the copy > Create copy, and every stored record of the copy is checked against its source.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, viewports, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8121/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b03-duplicate-modules${red ? "-red" + (tag ? "-" + tag : "") : ""}${vpSuffix}.json`);
const RATES = "proof/growth/2026-10-22-b03-duplicate-price-books/fixtures/b03-rates.csv";
const PLAN = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const evidence = makeEvidence({ schema: "xray.b03.duplicate-modules/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { rates: RATES, plan: PLAN },
  sourcePaths: ["src/studio/projectDuplicateModules.ts", "src/studio/ProjectLibrary.tsx", "src/studio/projectDataBrowser.ts", "src/studio/pricing/projectDuplicatePriceBooks.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const jobNow = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name, documents: j.documents.length, imported: j.documents.filter((d) => d.source !== "sample").length, photos: j.photos.length }; });
const projectKeys = (page, id) => page.evaluate(async (jobId) => {
  const { projectLocalKeys } = await import("/src/studio/projectData.ts");
  return projectLocalKeys(localStorage, jobId);
}, id);
const snapshot = (page, keys) => page.evaluate((list) => Object.fromEntries(list.map((k) => [k, localStorage.getItem(k)])), keys);
async function openLibrary(page) {
  if (await page.locator(".project-library").count()) return;
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.waitForSelector(".project-library");
}
async function closeDialog(page) {
  if (await page.locator("dialog[open]").count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  assert.equal(await page.locator("dialog[open]").count(), 0, "the project dialog must be closed");
}
async function openSheets(page) {
  const visible = () => page.locator('button[aria-label^="Rename "]').first().isVisible().catch(() => false);
  if (await visible()) return;
  const controls = page.getByRole("button", { name: "Sheet controls", exact: true });
  if (!(await controls.count())) { await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(600); }
  await controls.first().click();
  await page.locator('button[aria-label^="Rename "]').first().waitFor({ state: "visible" });
}
const sheetNames = (page) => page.evaluate(() => [...document.querySelectorAll(".sheet-manager-page, .sheet-manager li, [class*=sheet-manager] strong")].map((e) => e.innerText.trim().split("\n")[0]).filter(Boolean));
async function renameSheet(page, from, to) {
  await page.getByRole("button", { name: `Rename ${from}`, exact: true }).click();
  const input = page.getByLabel("Sheet name", { exact: true });
  await input.fill(to);
  await page.getByRole("button", { name: "Save name", exact: true }).click();
  await page.waitForTimeout(800);
}
const failNow = async (page, label, fn) => { try { return await fn(); } catch (error) { evidence.stepFailed = label; throw error; } };

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    const source = await jobNow(page);

    // ---- real work in the source project
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Garden-plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.some((d) => d.source !== "sample"); }, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await openSheets(page);
    await renameSheet(page, "Sheet 1", "Garden site plan");
    found.sheet = "sheet renamed to 'Garden site plan' through Sheets & files";

    await page.getByRole("button", { name: "Checks", exact: true }).first().click();
    await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
    await page.locator('input[aria-label="Choose site evidence photos"]').setInputFiles({ name: "gate-post.png", mimeType: "image/png", buffer: PNG });
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.photos.length === 1; }, null, { timeout: 30000 });
    found.photo = "one evidence photo added through Checks > Evidence & exports";

    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
    found.design = "demonstration design loaded in Design > Architectural workspace";

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Charcoal", exact: true }).click();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    found.workspaceSetting = "workspace colour set to Charcoal in Settings > Appearance";

    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60000 });
    const section = page.locator('section[aria-label="Project price books"]');
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, RATES));
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-27");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic B-03 fixture");
    await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
    await section.getByRole("button", { name: /^Library/ }).click();
    const card = section.locator("article", { hasText: "QA supplier rates" });
    await card.getByText(/^Browse \d+ rates/).click(); await page.waitForTimeout(250);
    await card.getByRole("button", { name: "Use rate" }).first().click(); await page.waitForTimeout(400);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("2"); await page.waitForTimeout(300);
    await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(900);
    found.priceBook = "supplier price book imported with one priced line (2 ea)";

    // Records with no screen in this build: written through each module's own save function.
    await page.evaluate(async (id) => {
      const [{ createEmptyInventory }, { inventoryStorageKey }, { createAltitudeTakeoff, takeoffKey }, { createTrial, trialKey }, { createProjectMaterials }, { createCandidateFencingRecipeSet },
        { saveFencingRecipeSet }, { createBomState }, { bomStorageKey }, { industryDraftKey }, { referencePriceSheetKey }, { saveFramingDefaults, researchedFramingDefaults }, { saveMaterialDatabase, restoreMaterialDatabase }] = await Promise.all([
        import("/src/studio/construction/inventory.ts"), import("/src/studio/construction/inventoryPersistence.ts"), import("/src/studio/construction/altitudeTakeoff.ts"), import("/src/studio/construction/connectionTrial.ts"),
        import("/src/studio/construction/projectMaterials.ts"), import("/src/studio/fencingRecipes.ts"), import("/src/studio/fencingRecipePersistence.ts"), import("/src/studio/bomState.ts"), import("/src/studio/bomPersistence.ts"),
        import("/src/studio/industries/draftStorage.ts"), import("/src/studio/pricing/referencePriceSheet.ts"), import("/src/studio/framingDefaults.ts"), import("/src/studio/projectMaterialsPersistence.ts")]);
      localStorage.setItem(inventoryStorageKey(id), JSON.stringify(createEmptyInventory(id)));
      localStorage.setItem(takeoffKey(id), JSON.stringify(createAltitudeTakeoff(id)));
      localStorage.setItem(trialKey(id), JSON.stringify(createTrial(id)));
      // stateRevision 7 makes the source's BOM state recognisable: the copy must not carry it (the app may open its own empty one).
      localStorage.setItem(bomStorageKey(id), JSON.stringify({ ...createBomState(id), stateRevision: 7 }));
      localStorage.setItem(industryDraftKey(id), JSON.stringify({ format: "xray.industry-drafts/1", projectId: id, revision: 3, generation: crypto.randomUUID(), drafts: { roofing: { revision: 2, form: { pitch: "22" } } } }));
      localStorage.setItem(referencePriceSheetKey(id), JSON.stringify({ currency: "AUD", rows: [{ id: "r1", description: "Post 100x100", unit: "ea", rate: "12.50" }] }));
      const values = { ...researchedFramingDefaults(), noggingRowsAuto: false, noggingRows: 3 };
      if (!saveFramingDefaults(id, values)) throw Error("framing defaults were not saved");
      const saved = await saveFencingRecipeSet(id, await createCandidateFencingRecipeSet());
      if (!saved.ok) throw Error("recipes were not saved: " + saved.reason);
      const session = await restoreMaterialDatabase(id);
      const written = await saveMaterialDatabase(session, createProjectMaterials(id));
      if (written.error) throw Error(written.error);
    }, source.id);
    await page.waitForTimeout(500);

    // ---- the source project's stored state, before anything is duplicated
    // Panel positions and the last pane visited are screen preferences that change whenever the project is looked at: not records.
    const isRecord = (key) => !/^xray:(last-pane|top-row|design-mode):/.test(key);
    const sourceKeys = (await projectKeys(page, source.id)).filter(isRecord);
    const sourceBefore = await snapshot(page, sourceKeys);
    for (const family of ["xray:architect:v1:", "xray:price-books:v1:", "xray:component-inventory:v1:", "xray:fencing-recipe-state:v1:", "xray:source-takeoff:v1:", "xray:connection-trial:", "xray:bom-state:v1:",
      "xray.industry-drafts.v1:", "xray:reference-price-sheet:v2:", "xray:framing-defaults:v3:", "xray:project-workspace-settings:v1:", "xray.sheet-lifecycle.v1:"])
      assert.ok(sourceKeys.some((k) => k.startsWith(family)), "the source has a " + family + " record: " + sourceKeys.join(" | "));
    found.sourceKeys = sourceKeys.length + " stored keys for the source project";

    // ---- Save As: Project library > Duplicate > name the copy > Create copy
    const sourceBeforeCopy = await jobNow(page);
    assert.equal(sourceBeforeCopy.imported, 1);
    await openLibrary(page);
    await page.locator(".project-library li", { has: page.locator("code", { hasText: source.id }) }).getByRole("button", { name: "Duplicate", exact: true }).click();
    const review = page.locator('section[aria-label="Save a copy"]');
    await review.waitFor();
    assert.equal(await review.getByLabel("Name for the copy").inputValue(), source.name + " copy", "the copy's name starts as '<name> copy'");
    await review.getByLabel("Name for the copy").fill("Garden room - revised");
    const reviewText = clean(await review.innerText()).replace(/\s+/g, " ");
    assert.match(reviewText, /new project identity and its own stored records/);
    assert.match(reviewText, /Not carried over: .*bom/i);
    await shot(page, vp.name, "01-save-a-copy-review.png", "Save a copy: the name typed, what is copied and what is not", 'section[aria-label="Save a copy"]');
    await review.getByRole("button", { name: "Create copy", exact: true }).click();
    await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id !== id || document.querySelector(".project-library [role=alert]") !== null; }, source.id, { timeout: 90000 });
    await page.waitForTimeout(2500);
    const libraryAlerts = await page.locator(".project-library [role=alert]").allInnerTexts().catch(() => []);
    assert.deepEqual(libraryAlerts.map(clean), [], "the duplicate reported no error");
    const copy = await jobNow(page);
    assert.notEqual(copy.id, source.id, "the copy has a new project identity");
    assert.equal(copy.name, "Garden room - revised", "the copy has the name that was typed");
    assert.equal(copy.imported, 1, "the copy lists the one imported drawing, not " + copy.imported); assert.equal(copy.documents, sourceBeforeCopy.documents, "the copy lists the same documents as the source"); assert.equal(copy.photos, 1, "the copy lists one photo, not " + copy.photos);
    // The project dialog closes when the copy opens, so the summary is a note over the page.
    assert.equal(await page.locator(".project-library").count(), 0, "the project dialog has closed");
    const noteBox = page.locator('[aria-label="Project note"]');
    await noteBox.waitFor({ timeout: 10000 });
    const notice = clean(await noteBox.innerText()).replace(/\s+/g, " ");
    assert.match(notice, /Created Garden room - revised with a new project identity/);
    assert.match(notice, /architectural design/i);
    assert.match(notice, /sheet organisation/i);
    assert.match(notice, /Not carried over: .*bom/i);
    await shot(page, vp.name, "02-copy-created-notice.png", "the copy is open; the note over the page says what was copied and what was not");
    await noteBox.getByRole("button", { name: "Got it" }).click();
    assert.equal(await noteBox.count(), 0, "the note can be dismissed");
    await openLibrary(page);
    found.notice = notice.slice(0, 320);

    // ---- every stored record of the copy against its source
    const copyKeys = await projectKeys(page, copy.id);
    const families = (keys, id) => keys.map((k) => k.split(id).join("<ID>").split(encodeURIComponent(id)).join("<ID>")).sort();
    const expectedFamilies = ["xray:architect:v1:", "xray:price-books:v1:", "xray:component-inventory:v1:", "xray:fencing-recipe-state:v1:", "xray:source-takeoff:v1:", "xray:connection-trial:", "xray.industry-drafts.v1:",
      "xray:reference-price-sheet:v2:", "xray:framing-defaults:v3:", "xray:project-workspace-settings:v1:", "xray.sheet-lifecycle.v1:"];
    for (const family of expectedFamilies) assert.ok(copyKeys.some((k) => k.startsWith(family)), "the copy has a " + family + " record: " + copyKeys.join(" | "));
    const copyNow = await snapshot(page, copyKeys);
    const copyBomKey = copyKeys.find((k) => k.startsWith("xray:bom-state:v1:"));
    found.bomInCopy = copyBomKey ? "the copy has its own BOM state (the app's empty one)" : "the copy has no BOM state key";
    if (copyBomKey) { const bom = JSON.parse(copyNow[copyBomKey]); assert.equal(bom.jobId, copy.id); assert.equal(bom.stateRevision, 0, "the BOM state is not copied: the copy's is the app's own empty one, not the source's revision 7"); }
    assert.equal(JSON.parse(sourceBefore[sourceKeys.find((k) => k.startsWith("xray:bom-state:v1:"))]).stateRevision, 7, "the source's BOM state is the one with revision 7");
    for (const [key, value] of Object.entries(copyNow)) {
      if (key.startsWith("xray:project-shelf:")) continue;
      assert.equal(value.includes(source.id), false, key + " still mentions the source project");
    }
    const idOf = (key, text) => { const o = JSON.parse(text); return o.id ?? o.projectId ?? o.jobId ?? (o.jobId) ?? (Array.isArray(o) ? o[0]?.identity?.jobId : undefined); };
    for (const key of copyKeys.filter((k) => /architect:v1|component-inventory|fencing-recipe|source-takeoff|connection-trial|industry-drafts|framing-defaults|workspace-settings/.test(k))) assert.equal(idOf(key, copyNow[key]), copy.id, key + " carries the copy's identity");
    const sheetKey = copyKeys.find((k) => k.startsWith("xray.sheet-lifecycle.v1:"));
    assert.equal(JSON.parse(copyNow[sheetKey]).identity.jobId, copy.id);
    assert.equal(JSON.parse(copyNow[sheetKey]).pages[0].name, "Garden site plan", "the sheet name travelled");
    const settings = JSON.parse(copyNow[copyKeys.find((k) => k.startsWith("xray:project-workspace-settings:"))]);
    assert.equal(settings.skin, "navy", "the Charcoal workspace setting travelled");
    const framing = JSON.parse(copyNow[copyKeys.find((k) => k.startsWith("xray:framing-defaults:"))]);
    assert.equal(framing.values.noggingRows, 3, "the framing default travelled");
    const store = await page.evaluate(async (ids) => {
      const { createBrowserPhotoStore } = await import("/src/studio/evidence.ts");
      const { browserMaterialsPort } = await import("/src/studio/projectDataBrowser.ts");
      const { useStudio } = await import("/src/studio/store.ts");
      const photos = await createBrowserPhotoStore().list(ids.copy), sourcePhotos = await createBrowserPhotoStore().list(ids.source);
      const port = browserMaterialsPort();
      return { photos: photos.length, sourcePhotos: sourcePhotos.length, materialsCopy: JSON.parse((await port.read(ids.copy)) ?? "null")?.projectId ?? null, materialsSource: JSON.parse((await port.read(ids.source)) ?? "null")?.projectId ?? null,
        assetReadiness: useStudio.getState().assetReadiness.document.state, photoStates: Object.values(useStudio.getState().assetReadiness.photos).map((p) => p.state) };
    }, { copy: copy.id, source: source.id });
    assert.deepEqual({ photos: store.photos, sourcePhotos: store.sourcePhotos }, { photos: 1, sourcePhotos: 1 }, "each project owns one stored photo original");
    assert.equal(store.materialsCopy, copy.id, "the project materials database holds a record for the copy");
    assert.equal(store.materialsSource, source.id, "and still one for the source");
    assert.equal(store.assetReadiness, "ready", "the copy's drawing original is ready"); assert.deepEqual(store.photoStates, ["ready"]);
    found.records = copyKeys.length + " stored keys for the copy; every module record carries the copy's identity and none mentions the source id";

    // ---- the source is byte for byte what it was
    const sourceAfter = await snapshot(page, sourceKeys);
    assert.deepEqual(sourceAfter, sourceBefore, "every stored record of the source is untouched by the duplicate");
    found.sourceUntouched = "all " + sourceKeys.length + " source keys are byte-identical after the duplicate";

    // ---- independence: edit the copy, then look at the source
    await closeDialog(page);
    await openSheets(page);
    assert.match(clean(await page.locator("body").innerText()), /Garden site plan/, "the copy shows the copied sheet name");
    await renameSheet(page, "Garden site plan", "Copy only name");
    await shot(page, vp.name, "03-copy-sheet-renamed.png", "the copy after its sheet is renamed");
    await openLibrary(page);
    await page.locator(".project-library li", { has: page.locator("code", { hasText: source.id }) }).getByRole("button", { name: "Open", exact: true }).click();
    await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id === id; }, source.id, { timeout: 90000 });
    await page.waitForTimeout(2500);
    await closeDialog(page);
    await openSheets(page);
    const sourceBody = clean(await page.locator("body").innerText());
    assert.match(sourceBody, /Garden site plan/, "the source still has its own sheet name");
    assert.doesNotMatch(sourceBody, /Copy only name/, "the copy's rename did not reach the source");
    await shot(page, vp.name, "04-source-sheet-unchanged.png", "the source project, reopened: its sheet keeps its own name");
    const sourceFinal = await snapshot(page, sourceKeys);
    assert.deepEqual(sourceFinal, sourceBefore, "the source's stored records are still byte-identical after the copy was edited");
    found.independence = "the copy's sheet rename never reached the source; the source reopened with its own name";

    // ---- the copy survives a reload
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.waitForTimeout(2000);
    await openLibrary(page);
    await page.locator(".project-library li", { has: page.locator("code", { hasText: copy.id }) }).getByRole("button", { name: "Open", exact: true }).click();
    await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id === id; }, copy.id, { timeout: 90000 });
    await page.waitForTimeout(2000);
    await closeDialog(page);
    await openSheets(page);
    assert.match(clean(await page.locator("body").innerText()), /Copy only name/, "the copy keeps its own sheet name after a reload");
    found.reload = "after a reload the copy opens with its own sheet name";

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, source: { id: source.id }, copy, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    evidence.checks.push({ viewport: vp.name, found });
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 700));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { await browser?.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `B-03 red run failed as expected: ${evidence.failure}` : "B-03 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`B-03 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
