// B-09 (with V-03 and Z-07): a complete project, backed up as a downloaded package and restored into a fresh browser profile.
// Real headless Chromium, desktop 1280x800 and tablet 834x1112, real clicks, typing, the real file chooser and the real download.
//
//   node b09-complete-restore.mjs <base url> [--expect-red] [--tag=name] [--viewport=desktop|tablet] [--discover]
//
// Profile A (the sender) gets real work through the screen: a drawing opened through the file chooser, a sheet renamed, an evidence
// photo, the demonstration design (the model), a supplier price book with a priced line (rates), the Charcoal workspace colour. Records
// with no screen in this build are seeded from the page (said exactly in the README). Then Backups > Save project backup > Download.
// Profile B (the recipient, a fresh browser profile with nothing in it) imports that downloaded file through Backups > Import backup,
// reviews it and restores it. Every stored record of the project in A is then compared with B, byte for byte, and every record family
// A holds that B does not is listed: those must be exactly the families the Backups screen names as not included.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const discover = process.argv.includes("--discover");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b09-complete-restore${discover ? "-discover" : ""}${red ? "-red" + (tag ? "-" + tag : "") : ""}${vpSuffix}.json`);
const RATES = "proof/growth/2026-10-22-b03-duplicate-price-books/fixtures/b03-rates.csv";
const PLAN = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const evidence = makeEvidence({ schema: "xray.b09.complete-restore/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { rates: RATES, plan: PLAN },
  sourcePaths: ["src/studio/projectBackup.ts", "src/studio/projectBackupStorage.ts", "src/studio/ProjectBackups.tsx", "src/studio/workspaceRestorePlan.ts", "src/studio/workspaceRestoreStorage.ts", "src/studio/BackupRestoreReview.tsx"] });
const shot = shotWriter({ packageDir, evidence, red });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const glb = () => {
  const json = JSON.stringify({ scene: 0, scenes: [{ extras: { loopletSite: { schema: "looplet.site/v1", address: "Test", center: [153, -27], coordinateSystem: { unit: "metre", verticalScale: 1 }, terrain: { source: { label: "Test" } } } } }] });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4, " ")), bytes = new ArrayBuffer(20 + text.length), view = new DataView(bytes);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, bytes.byteLength, true); view.setUint32(12, text.length, true); view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(bytes, 20).set(text);
  return [...new Uint8Array(bytes)];
};
// Each family a backup leaves behind, and the words on the Backups screen that must name it.
const NAMED = [
  [/^(chat|context-log|assistant-files|work-packets)/, /assistant conversations, tool history, task records, attached files and context notes/i],
  [/^sites/, /saved site models/i],
  [/framing-defaults/, /framing defaults/i],
  [/project-workspace-settings|top-row|last-pane|design-mode/, /workspace colour, panel layout and the last screen shown/i],
  [/model-section|model-visibility/, /3D view display settings/i],
  [/architect:history/, /undo history/i],
  [/reference-price-sheet/, /reference rates, unless you choose to restore them/i],
];
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);

const jobNow = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name, revision: j.revision }; });
async function openSheets(page) {
  const visible = () => page.locator('button[aria-label^="Rename "]').first().isVisible().catch(() => false);
  if (await visible()) return;
  const controls = page.getByRole("button", { name: "Sheet controls", exact: true });
  if (!(await controls.count())) { await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(600); }
  await controls.first().click();
  await page.locator('button[aria-label^="Rename "]').first().waitFor({ state: "visible" });
}
async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}

/** Everything stored for one project in this profile: its localStorage keys (by the delete's own key matcher) and its IndexedDB rows. */
const projectState = (page, id) => page.evaluate(async (jobId) => {
  const { projectLocalKeys } = await import("/src/studio/projectData.ts");
  const { browserProjectRecordStores } = await import("/src/studio/projectDataBrowser.ts");
  const { createBrowserPhotoStore } = await import("/src/studio/evidence.ts");
  const { createBrowserPlanStore } = await import("/src/studio/documents.ts");
  const { useStudio } = await import("/src/studio/store.ts");
  const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const keys = projectLocalKeys(localStorage, jobId);
  const local = Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)]));
  const rows = {};
  for (const store of browserProjectRecordStores()) rows[store.id] = await store.count(jobId);
  const photos = await createBrowserPhotoStore().list(jobId);
  const job = useStudio.getState().job;
  const plans = [];
  for (const doc of job.documents.filter((d) => d.source !== "sample")) {
    const binary = await createBrowserPlanStore().getReadOnly(jobId, doc).catch(() => null);
    plans.push({ name: doc.name, sha256: binary ? await hex(binary.bytes ?? binary.data ?? binary) : null });
  }
  return { local, rows, photos: await Promise.all(photos.map(async (p) => ({ name: p.name, sha256: await hex(p.bytes) }))), plans, job: { id: job.id, name: job.name, revision: job.revision } };
}, id);

// The key family of a key: the key with the project's id taken out.
const family = (key, id) => key.split(encodeURIComponent(id)).join("<id>").split(id).join("<id>").replace(/\[\\?"<id>\\?".*$/, "[<id>,...]").replace(/<id>:.*$/, "<id>:...");

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    // ================================================================ profile A: the sender
    const A = await bootPage(browser, vp, baseUrl, errors);
    let page = A.page;
    const source = await jobNow(page);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Garden-plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.some((d) => d.source !== "sample"); }, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await openSheets(page);
    await page.getByRole("button", { name: "Rename Sheet 1", exact: true }).click();
    await page.getByLabel("Sheet name", { exact: true }).fill("Garden site plan");
    await page.getByRole("button", { name: "Save name", exact: true }).click(); await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Checks", exact: true }).first().click();
    await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
    await page.locator('input[aria-label="Choose site evidence photos"]').setInputFiles({ name: "gate-post.png", mimeType: "image/png", buffer: PNG });
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.photos.length === 1; }, null, { timeout: 30000 });
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Charcoal", exact: true }).click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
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
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-29");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic B-09 fixture");
    await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
    await section.getByRole("button", { name: /^Library/ }).click();
    const card = section.locator("article", { hasText: "QA supplier rates" });
    await card.getByText(/^Browse \d+ rates/).click(); await page.waitForTimeout(250);
    await card.getByRole("button", { name: "Use rate" }).first().click(); await page.waitForTimeout(400);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("2"); await page.waitForTimeout(300);
    await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(900);
    step(vp.name + " sender: real work done");

    // Records with no screen in this build, seeded from the page through each owning module's function (or its factory, said in the README).
    await page.evaluate(async ({ id, glbBytes }) => {
      const [{ createEmptyInventory }, { inventoryStorageKey }, { createAltitudeTakeoff, takeoffKey }, { createTrial, trialKey }, { createProjectMaterials }, { createCandidateFencingRecipeSet },
        { saveFencingRecipeSet }, { industryDraftKey }, { referencePriceSheetKey }, { saveFramingDefaults, researchedFramingDefaults }, { saveMaterialDatabase, restoreMaterialDatabase },
        { saveChatArchive }, { storeAssistantFile }, { appendContextLogEntry }, { createWorkPacket, projectSnapshotSchema }, { saveWorkEvent }, { saveSite }] = await Promise.all([
        import("/src/studio/construction/inventory.ts"), import("/src/studio/construction/inventoryPersistence.ts"), import("/src/studio/construction/altitudeTakeoff.ts"), import("/src/studio/construction/connectionTrial.ts"),
        import("/src/studio/construction/projectMaterials.ts"), import("/src/studio/fencingRecipes.ts"), import("/src/studio/fencingRecipePersistence.ts"),
        import("/src/studio/industries/draftStorage.ts"), import("/src/studio/pricing/referencePriceSheet.ts"), import("/src/studio/framingDefaults.ts"), import("/src/studio/projectMaterialsPersistence.ts"),
        import("/src/studio/assistant/chatHistory.ts"), import("/src/studio/assistant/attachmentFiles.ts"), import("/src/studio/assistant/contextLogStore.ts"),
        import("/src/studio/assistant/workPacket.ts"), import("/src/studio/assistant/workPacketStore.ts"), import("/src/studio/siteLibrary.ts")]);
      localStorage.setItem(inventoryStorageKey(id), JSON.stringify(createEmptyInventory(id)));
      localStorage.setItem(takeoffKey(id), JSON.stringify(createAltitudeTakeoff(id)));
      localStorage.setItem(trialKey(id), JSON.stringify(createTrial(id)));
      localStorage.setItem(industryDraftKey(id), JSON.stringify({ format: "xray.industry-drafts/1", projectId: id, revision: 3, drafts: { roofing: { revision: 2, form: { pitch: "22" } } } }));
      localStorage.setItem(referencePriceSheetKey(id), JSON.stringify({ currency: "AUD", rows: [{ id: "r1", description: "Post 100x100", unit: "ea", rate: "12.50" }] }));
      if (!saveFramingDefaults(id, { ...researchedFramingDefaults(), noggingRowsAuto: false, noggingRows: 3 })) throw Error("framing defaults were not saved");
      const saved = await saveFencingRecipeSet(id, await createCandidateFencingRecipeSet());
      if (!saved.ok) throw Error("recipes were not saved: " + saved.reason);
      const written = await saveMaterialDatabase(await restoreMaterialDatabase(id), createProjectMaterials(id));
      if (written.error) throw Error(written.error);
      const now = new Date().toISOString();
      await saveChatArchive({ projectId: id, revision: 0, activeId: "t1", threads: [{ id: "t1", updatedAt: now, entries: [], contents: [], error: null, busy: false }] }, 0);
      await storeAssistantFile(id, new File(["synthetic note"], "note.txt", { type: "text/plain" }));
      await appendContextLogEntry(id, { id: "ctx-b09", at: now, topic: "Synthetic topic", summary: "Synthetic note", evidence: "stated", tools: [] });
      const packet = createWorkPacket("Synthetic task", projectSnapshotSchema.parse({ projectId: id, projectName: "B-09", projectRevision: 1, designRevision: null, site: null, activeDocumentId: null, page: 1, sources: [], recoveryBlocked: false }));
      await saveWorkEvent(packet, "note", { text: "synthetic" });
      await saveSite(id, { bytes: new Uint8Array(glbBytes).buffer, name: "Synthetic site" });
    }, { id: source.id, glbBytes: glb() });
    await page.waitForTimeout(800);
    const sent = await projectState(page, source.id);
    found.sender = { keys: Object.keys(sent.local).length, rows: sent.rows, plans: sent.plans, photos: sent.photos, job: sent.job };

    // Backups > Save project backup > Download
    await openBackups(page);
    await page.getByLabel("Backup name", { exact: true }).fill("Handoff package B-09");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    const notIncluded = clean(await page.locator("details.backup-scope").evaluate((d) => { d.open = true; return d.innerText; })).replace(/\s+/g, " ");
    found.screenNotIncluded = notIncluded;
    await shot(page, vp.name, "01-sender-backup-saved-and-scope.png", "sender: the backup saved and what the package includes and does not", "details.backup-scope");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).first().click()]);
    const packagePath = join(packageDir, ".tmp-" + vp.name + "-package.json");
    await download.saveAs(packagePath);
    const packageBytes = readFileSync(packagePath);
    found.package = { file: download.suggestedFilename().replace(/[^\x20-\x7e]/g, "?"), bytes: packageBytes.length, sha256: sha(packageBytes) };
    step("sender: package downloaded " + packageBytes.length + " bytes");
    await A.context.close();

    // ================================================================ profile B: the recipient, a fresh profile
    const B = await bootPage(browser, vp, baseUrl, errors);
    page = B.page;
    const recipientOwn = await jobNow(page);
    await openBackups(page);
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(packagePath);
    await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
    found.contentsList = (await page.locator('[aria-label="Backup contents review"] > ul > li').allInnerTexts()).map((t) => clean(t).trim());
    assert.ok(found.contentsList.length >= 10 && found.contentsList.every((t) => t.length > 0), "every record in the package is named in the contents list: " + JSON.stringify(found.contentsList));
    assert.ok(found.contentsList.includes("Industry drafts"), "the industry drafts are named");
    // A handoff wants the rates too: the person ticks the reference rates box (it is off by default).
    await page.getByLabel("Restore this project's reference rates from this snapshot").check();
    await page.getByRole("button", { name: "Review restore impact" }).click();
    const restore = page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60000 });
    await shot(page, vp.name, "02-recipient-imported-package-reviewed.png", "recipient (fresh profile): the downloaded package imported and reviewed before restoring", '[aria-label="Backup contents review"]');
    await restore.click();
    await page.waitForLoadState("domcontentloaded");
    const open = page.getByRole("button", { name: "Open workspace" });
    await open.waitFor({ timeout: 90000 });
    found.recipientScreen = clean(await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300);
    await open.click();
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 }); await page.waitForTimeout(2500);
    const received = await projectState(page, source.id);
    step("recipient: restored and opened");

    // ---- the comparison
    found.recipient = { keys: Object.keys(received.local).length, rows: received.rows, plans: received.plans, photos: received.photos, job: received.job, ownProjectKept: recipientOwn.id };
    const sentFamilies = Object.keys(sent.local).map((k) => family(k, source.id)), gotFamilies = Object.keys(received.local).map((k) => family(k, source.id));
    found.familiesNotCarried = [...new Set(sentFamilies.filter((f) => !gotFamilies.includes(f)))].sort();
    found.rowsNotCarried = Object.entries(sent.rows).filter(([k, n]) => n > 0 && (received.rows[k] ?? 0) === 0).map(([k, n]) => k + " (" + n + ")");
    found.differentBytes = Object.keys(sent.local).filter((k) => k in received.local && received.local[k] !== sent.local[k]).map((k) => family(k, source.id));
    found.identical = Object.keys(sent.local).filter((k) => received.local[k] === sent.local[k]).map((k) => family(k, source.id));
    console.log(JSON.stringify({ notCarried: found.familiesNotCarried, rowsNotCarried: found.rowsNotCarried, differentBytes: found.differentBytes, identical: found.identical, plans: [sent.plans, received.plans], photos: [sent.photos, received.photos] }, null, 1));
    found.recipientLibraryKeepsOwnProject = await page.evaluate((own) => (localStorage.getItem("xray:projects:v1") ?? "").includes(own), recipientOwn.id);
    found.notCarriedNamedBy = [...found.familiesNotCarried, ...found.rowsNotCarried].map((f) => {
      const rule = NAMED.find(([pattern]) => pattern.test(f));
      return { family: f, named: rule ? rule[1].source : null, onScreen: rule ? rule[1].test(found.screenNotIncluded) : false };
    });
    if (!discover) {
      assert.equal(received.job.id, source.id, "the recipient has the sender's project open");
      assert.equal(received.job.name, sent.job.name);
      assert.deepEqual(received.plans, sent.plans, "the source drawing's original bytes arrived (SHA-256)");
      assert.deepEqual(received.photos, sent.photos, "the evidence photo's original bytes arrived (SHA-256)");
      for (const fam of ["xray:architect:v1:<id>", "xray:price-books:v1:<id>", "xray.sheet-lifecycle.v1:[<id>,...]", "xray:bom-state:v1:<id>", "xray:component-inventory:v1:<id>", "xray:fencing-recipe-state:v1:<id>",
        "xray:source-takeoff:v1:<id>:...", "xray:connection-trial:<id>:...", "xray:reference-price-sheet:v2:<id>"])
        assert.ok(found.identical.includes(fam), fam + " arrived byte for byte (identical: " + found.identical.join(", ") + ")");
      const draftKey = Object.keys(sent.local).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      const { generation: g1, ...sentDraft } = JSON.parse(sent.local[draftKey]), { generation: g2, ...gotDraft } = JSON.parse(received.local[draftKey]);
      assert.deepEqual(gotDraft, sentDraft, "the industry drafts arrived (a restore gives them a new generation tag by design)");
      assert.equal(received.rows.materials, sent.rows.materials, "the project materials arrived");
      for (const item of found.notCarriedNamedBy) assert.ok(item.named && item.onScreen, "what the backup left behind is named on the Backups screen: " + item.family + " (screen: " + found.screenNotIncluded.slice(0, 400) + ")");
      assert.equal(found.recipientLibraryKeepsOwnProject, true, "the recipient's own project is still in its library");
    }
    await shot(page, vp.name, "03-recipient-project-open.png", "recipient: the restored project open");
    await B.context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `B-09 red run failed as expected: ${evidence.failure}` : "B-09 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("B-09 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`B-09 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
