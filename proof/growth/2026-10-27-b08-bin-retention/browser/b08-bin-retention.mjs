// B-08: the recycle bin removes everything for a project, shows a retention period, and expired projects go only on a typed phrase.
// Real headless Chromium, fresh profile, real clicks and typing.
//
//   node b08-bin-retention.mjs <base url> [--expect-red] [--tag=name]
//
// "Doomed" gets real work (a drawing opened through the file chooser, a sheet renamed, an evidence photo), so the drawing and the photo
// are real IndexedDB rows. The other record families are written through each owning module's own save function (the app has no screen
// for them in this build): connection review, industry drafts, takeoff, reference rates, framing defaults, project materials, an
// assistant conversation, an assistant file, an assistant task record and a saved site model. Neighbour keys that merely START with the
// project id (id + "-copy", id + "0") are planted to show a delete never takes a prefix match.
// "Aged" is binned and then its bin date is moved 31 days back (the clock cannot be waited out), "Young" is binned now.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, viewports, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8121/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b08-bin-retention${red ? "-red" + (tag ? "-" + tag : "") : ""}${vpSuffix}.json`);
const PLAN = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const evidence = makeEvidence({ schema: "xray.b08.bin-retention/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { plan: PLAN },
  sourcePaths: ["src/studio/projectRecycleBin.ts", "src/studio/projectData.ts", "src/studio/projectDataBrowser.ts", "src/studio/ProjectLibrary.tsx", "src/studio/persistence/retention.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const jobNow = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name, documents: j.documents.map((d) => ({ id: d.id, name: d.name })) }; });
const localKeys = (page, id) => page.evaluate(async (jobId) => (await import("/src/studio/projectData.ts")).projectLocalKeys(localStorage, jobId), id);
const registryRaw = (page) => page.evaluate(() => localStorage.getItem("xray:projects:v1"));
const registryEntries = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("xray:projects:v1") || '{"entries":[]}').entries);
const idbCounts = (page, id, doc) => page.evaluate(async ({ id, doc }) => {
  const { browserProjectRecordStores } = await import("/src/studio/projectDataBrowser.ts");
  const { createBrowserPhotoStore } = await import("/src/studio/evidence.ts");
  const { createBrowserPlanStore } = await import("/src/studio/documents.ts");
  const out = {};
  for (const store of browserProjectRecordStores()) out[store.id] = await store.count(id);
  out.photos = (await createBrowserPhotoStore().list(id)).length;
  out.plans = doc ? (await createBrowserPlanStore().getReadOnly(id, doc) ? 1 : 0) : 0;
  return out;
}, { id, doc });
// A minimal valid GLB site file (the same shape src/studio/siteFile.test.ts builds): 12 byte header, one JSON chunk, no resources.
const glb = () => {
  const json = JSON.stringify({ scene: 0, scenes: [{ extras: { loopletSite: { schema: "looplet.site/v1", address: "Test", center: [153, -27], coordinateSystem: { unit: "metre", verticalScale: 1 }, terrain: { source: { label: "Test" } } } } }] });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4, " ")), bytes = new ArrayBuffer(20 + text.length), view = new DataView(bytes);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, bytes.byteLength, true); view.setUint32(12, text.length, true); view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(bytes, 20).set(text);
  return [...new Uint8Array(bytes)];
};

/** Records with no screen in this build, written through each module's own save function for the given project id. */
async function seedModules(page, id, name, full) {
  await page.evaluate(async ({ id, name, full, glbBytes }) => {
    const [{ createTrial, trialKey }, { createAltitudeTakeoff, takeoffKey }, { industryDraftKey }, { referencePriceSheetKey }, { saveFramingDefaults, researchedFramingDefaults }, { createProjectMaterials },
      { saveMaterialDatabase, restoreMaterialDatabase }, { saveChatArchive }, { storeAssistantFile }, { createWorkPacket, projectSnapshotSchema }, { saveWorkEvent }, { saveSite }] = await Promise.all([
      import("/src/studio/construction/connectionTrial.ts"), import("/src/studio/construction/altitudeTakeoff.ts"), import("/src/studio/industries/draftStorage.ts"), import("/src/studio/pricing/referencePriceSheet.ts"),
      import("/src/studio/framingDefaults.ts"), import("/src/studio/construction/projectMaterials.ts"), import("/src/studio/projectMaterialsPersistence.ts"), import("/src/studio/assistant/chatHistory.ts"),
      import("/src/studio/assistant/attachmentFiles.ts"), import("/src/studio/assistant/workPacket.ts"), import("/src/studio/assistant/workPacketStore.ts"), import("/src/studio/siteLibrary.ts")]);
    localStorage.setItem(trialKey(id), JSON.stringify(createTrial(id)));
    localStorage.setItem(industryDraftKey(id), JSON.stringify({ format: "xray.industry-drafts/1", projectId: id, revision: 1, drafts: { roofing: { revision: 1, form: { pitch: "22" } } } }));
    if (full) {
      localStorage.setItem(takeoffKey(id), JSON.stringify(createAltitudeTakeoff(id)));
      localStorage.setItem(referencePriceSheetKey(id), JSON.stringify({ currency: "AUD", rows: [{ id: "r1", description: "Post", unit: "ea", rate: "12.50" }] }));
      saveFramingDefaults(id, { ...researchedFramingDefaults(), noggingRowsAuto: false, noggingRows: 3 });
    }
    const written = await saveMaterialDatabase(await restoreMaterialDatabase(id), createProjectMaterials(id));
    if (written.error) throw Error(written.error);
    const now = new Date().toISOString();
    await saveChatArchive({ projectId: id, revision: 0, activeId: "t1", threads: [{ id: "t1", updatedAt: now, entries: [], contents: [], error: null, busy: false }] }, 0);
    await storeAssistantFile(id, new File(["synthetic note for " + name], "note.txt", { type: "text/plain" }));
    const packet = createWorkPacket("Synthetic task for " + name, projectSnapshotSchema.parse({ projectId: id, projectName: name, projectRevision: 1, designRevision: null, site: null, activeDocumentId: null, page: 1, sources: [], recoveryBlocked: false }));
    await saveWorkEvent(packet, "note", { text: "synthetic" });
    await saveSite(id, { bytes: new Uint8Array(glbBytes).buffer, name: "Synthetic site" });
  }, { id, name, full, glbBytes: glb() });
}
const SEEDED_STORES = { materials: 1, chat: 1, "assistant-files": 1, "work-packets": 1, sites: 1 };
const NO_ROWS = { materials: 0, chat: 0, "assistant-files": 0, "work-packets": 0, sites: 0, photos: 0, plans: 0 };
const ONLY_SEEDED = { ...SEEDED_STORES, photos: 0, plans: 0 };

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
const row = (page, id) => page.locator(".project-library li", { has: page.locator("code", { hasText: id }) });
const tab = (page, name) => page.locator('.project-library [aria-label="Project list"]').getByRole("button", { name, exact: true });
async function createProject(page, name) {
  await openLibrary(page);
  const before = (await jobNow(page)).id;
  await page.getByLabel("New project name").fill(name);
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id !== id; }, before, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return jobNow(page);
}
async function openProject(page, id) {
  await openLibrary(page);
  await tab(page, "Active").click();
  await row(page, id).getByRole("button", { name: "Open", exact: true }).click();
  await page.waitForFunction(async (want) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id === want; }, id, { timeout: 60000 });
  await page.waitForTimeout(1200);
}

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);

    // ---- Doomed: real drawing, sheet rename and photo, then the seeded record families
    const doomed = await jobNow(page);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Doomed-plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.some((d) => d.source !== "sample"); }, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    if (!(await page.locator('button[aria-label^="Rename "]').first().isVisible().catch(() => false))) await page.getByRole("button", { name: "Sheet controls", exact: true }).first().click();
    await page.getByRole("button", { name: "Rename Sheet 1", exact: true }).click();
    await page.getByLabel("Sheet name", { exact: true }).fill("Doomed site plan");
    await page.getByRole("button", { name: "Save name", exact: true }).click();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Checks", exact: true }).first().click();
    await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
    await page.locator('input[aria-label="Choose site evidence photos"]').setInputFiles({ name: "gate-post.png", mimeType: "image/png", buffer: PNG });
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.photos.length === 1; }, null, { timeout: 30000 });
    const doomedJob = await jobNow(page);
    await seedModules(page, doomed.id, "Doomed", true);
    // The plan store needs the whole document revision to look a plan up.
    const docRevision = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.find((d) => d.source !== "sample"); });

    // ---- Aged and Young: smaller projects of their own, then the project that stays open
    const aged = await createProject(page, "Aged project");
    await seedModules(page, aged.id, "Aged", false);
    const young = await createProject(page, "Young project");
    await seedModules(page, young.id, "Young", false);
    const open = await createProject(page, "B08 Open");
    await seedModules(page, open.id, "Open", false);
    // Neighbour keys that only START with the doomed id must survive its delete.
    await page.evaluate((id) => { localStorage.setItem("xray:price-books:v1:" + id + "-copy", "neighbour-a"); localStorage.setItem("xray.industry-drafts.v1:" + id + "0", "neighbour-b"); }, doomed.id);

    const doomedKeys = await localKeys(page, doomed.id);
    for (const family of ["xray:connection-trial:", "xray.industry-drafts.v1:", "xray.sheet-lifecycle.v1:", "xray:source-takeoff:v1:", "xray:reference-price-sheet:v2:", "xray:framing-defaults:v3:", "xray:project-shelf:v1:"])
      assert.ok(doomedKeys.some((k) => k.startsWith(family)), "Doomed has a " + family + " record: " + doomedKeys.join(" | "));
    const before = await idbCounts(page, doomed.id, docRevision);
    assert.deepEqual({ ...before }, { ...SEEDED_STORES, photos: 1, plans: 1 }, "Doomed holds one row in every IndexedDB store");
    found.before = doomedKeys.length + " local keys; IndexedDB " + JSON.stringify(before);
    const openBefore = await idbCounts(page, open.id, null);

    // ---- bin Doomed, Aged and Young
    await openLibrary(page);
    for (const id of [doomed.id, aged.id, young.id]) { await row(page, id).getByRole("button", { name: "Move to bin", exact: true }).click(); await page.waitForTimeout(700); }
    await tab(page, "Recycle bin").click(); await page.waitForTimeout(400);
    const registryBinned = await registryRaw(page);
    for (const id of [doomed.id, aged.id, young.id]) {
      const text = clean(await row(page, id).innerText()).replace(/\s+/g, " ");
      assert.match(text, /In bin since/);
      assert.match(text, /Kept until .*: 30 days left/, "a project binned just now is kept 30 days: " + text);
    }
    await shot(page, vp.name, "01-bin-with-retention.png", "the recycle bin: each project shows how long it is kept", ".project-library-list");
    found.retention = "binned today: 'Kept until <date>: 30 days left'";

    // ---- restore is exact, then bin again
    await row(page, doomed.id).getByRole("button", { name: "Restore", exact: true }).click(); await page.waitForTimeout(700);
    await tab(page, "Active").click();
    await row(page, doomed.id).getByRole("button", { name: "Move to bin", exact: true }).click(); await page.waitForTimeout(700);
    await tab(page, "Recycle bin").click(); await page.waitForTimeout(400);
    assert.deepEqual(await localKeys(page, doomed.id), doomedKeys, "binning and restoring removed or added no stored key");

    // ---- delete Doomed: the review counts, the typed name unlocks it
    await row(page, doomed.id).getByRole("button", { name: "Delete permanently", exact: true }).click();
    const review = page.locator('section[aria-label="Delete project permanently"]');
    await review.waitFor();
    await page.waitForSelector("[data-delete-counts]");
    const counts = clean(await review.locator("[data-delete-counts]").innerText()).replace(/\s+/g, " ");
    assert.match(counts, new RegExp(`This will remove ${doomedKeys.length} saved records, 1 source drawing, 1 evidence photo`), "the review counts the stored keys, drawing and photo: " + counts);
    for (const label of ["project materials", "assistant conversations", "assistant files", "assistant task records", "saved site models"]) assert.ok(counts.includes(label + " (1)"), label + " (1) in: " + counts);
    const confirm = review.getByRole("button", { name: "Delete permanently", exact: true });
    assert.equal(await confirm.isDisabled(), true);
    await review.getByLabel("Type the project name to confirm").fill(doomed.name.toLowerCase());
    assert.equal(await confirm.isDisabled(), true, "a wrong-case name does not unlock it");
    await review.getByLabel("Type the project name to confirm").fill(doomed.name);
    await shot(page, vp.name, "02-delete-review-counts.png", "the delete review counts exactly what will be removed", 'section[aria-label="Delete project permanently"]');
    assert.equal(await confirm.isDisabled(), false);
    await confirm.click();
    await page.waitForTimeout(1500);
    assert.equal(await row(page, doomed.id).count(), 0, "gone from the bin");
    const noticeText = clean(await page.locator(".project-library [role=status]").last().innerText()).replace(/\s+/g, " ");
    assert.match(noticeText, /deleted permanently/);
    assert.match(noticeText, /Saved backups of the project were kept/);
    assert.deepEqual(await localKeys(page, doomed.id), [], "no stored key of the deleted project remains, of any shape");
    const after = await idbCounts(page, doomed.id, docRevision);
    assert.deepEqual(after, NO_ROWS, "no IndexedDB row of the deleted project remains");
    const neighbours = await page.evaluate((id) => [localStorage.getItem("xray:price-books:v1:" + id + "-copy"), localStorage.getItem("xray.industry-drafts.v1:" + id + "0")], doomed.id);
    assert.deepEqual(neighbours, ["neighbour-a", "neighbour-b"], "keys that only start with the project id are untouched");
    assert.deepEqual(await idbCounts(page, open.id, null), openBefore, "the open project's IndexedDB rows are untouched");
    assert.deepEqual(await idbCounts(page, aged.id, null), ONLY_SEEDED, "a project still in the bin keeps its rows");
    assert.equal((await jobNow(page)).id, open.id, "the open project is untouched");
    await page.evaluate(() => document.querySelector(".project-library")?.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "03-deleted-everything-gone.png", "after the delete: the notice names what was removed and the bin keeps the others");
    found.delete = "typed-name delete removed all " + doomedKeys.length + " local keys and every IndexedDB row (drawing, photo, materials, conversation, file, task, site); neighbour keys and other projects untouched";

    // ---- retention: Aged is moved 31 days back; the purge section appears, and only Aged goes
    await page.evaluate((id) => {
      const reg = JSON.parse(localStorage.getItem("xray:projects:v1"));
      reg.entries = reg.entries.map((e) => e.id === id ? { ...e, deletedAt: new Date(Date.now() - 31 * 86400000).toISOString() } : e);
      localStorage.setItem("xray:projects:v1", JSON.stringify(reg));
    }, aged.id);
    await page.getByRole("button", { name: "Refresh", exact: true }).click(); await page.waitForTimeout(500);
    await tab(page, "Active").click(); await tab(page, "Recycle bin").click(); await page.waitForTimeout(500);
    const agedText = clean(await row(page, aged.id).innerText()).replace(/\s+/g, " ");
    assert.match(agedText, /retention period has passed/i);
    assert.match(agedText, /Nothing is deleted until you choose/);
    assert.match(clean(await row(page, young.id).innerText()), /30 days left/);
    const purge = page.locator('section[aria-label="Delete expired projects"]');
    await purge.waitFor();
    assert.match(clean(await purge.innerText()), /Nothing is deleted automatically/);
    assert.match(clean(await purge.innerText()), /Aged project/);
    assert.doesNotMatch(clean(await purge.innerText()), /Young project/, "the young project is not on the expired list");
    const purgeButton = purge.getByRole("button", { name: "Delete expired projects permanently" });
    assert.equal(await purgeButton.isDisabled(), true, "disabled until the phrase is typed");
    await purge.getByLabel("Delete expired confirmation").fill("Delete expired");
    assert.equal(await purgeButton.isDisabled(), true, "a wrong-case phrase does not unlock it");
    await purge.getByLabel("Delete expired confirmation").fill("delete expired");
    await shot(page, vp.name, "04-expired-purge-review.png", "the expired list: one project, a typed phrase, nothing automatic", 'section[aria-label="Delete expired projects"]');
    assert.equal(await purgeButton.isDisabled(), false);
    await purgeButton.click();
    await page.waitForTimeout(1800);
    assert.equal(await row(page, aged.id).count(), 0, "Aged is gone");
    assert.equal(await row(page, young.id).count(), 1, "Young is still in the bin");
    assert.deepEqual(await localKeys(page, aged.id), []);
    assert.deepEqual(await idbCounts(page, aged.id, null), NO_ROWS);
    assert.deepEqual(await idbCounts(page, young.id, null), ONLY_SEEDED, "Young keeps its rows");
    assert.equal(await purge.count(), 0, "the purge section is gone when nothing is expired");
    assert.ok((await registryEntries(page)).some((e) => e.id === young.id && e.deletedAt), "Young is still binned in the registry");
    await page.evaluate(() => document.querySelector(".project-library")?.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "05-after-purge-young-kept.png", "after the purge: the expired project is gone and the young one stays with its full period");
    found.purge = "purge removed only the project past 30 days after the typed phrase; the young project and the open project kept every record";
    void registryBinned;

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    evidence.checks.push({ viewport: vp.name, found });
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 700));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { await browser?.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `B-08 red run failed as expected: ${evidence.failure}` : "B-08 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`B-08 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
