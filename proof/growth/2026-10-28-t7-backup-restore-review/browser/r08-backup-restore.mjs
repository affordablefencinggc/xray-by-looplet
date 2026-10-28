// R-08(b): a recorded synthetic plan-trace view and note travel in a v3 backup,
// show as an add during impact review, and return after the workspace is restored.
//   node r08-backup-restore.mjs <base url> [--expect-red] [--tag=<name>]
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, openPlanTrace, repoRootOf, scrollCanvasIntoView, sha, shotWriter, SYNTHETIC_PDF, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), proofDir = join(repoRoot, "proof/growth/2026-10-28-t7-backup-restore-review");
const packageDir = join(proofDir, "r08-cross-project");
const browserDir = join(proofDir, "browser");
mkdirSync(browserDir, { recursive: true });
const baseUrl = process.argv.find(value => value.startsWith("http")) ?? "http://127.0.0.1:8123/";
const red = process.argv.includes("--expect-red"), tag = (process.argv.find(value => value.startsWith("--tag=")) ?? "").slice(6);
const runTag = tag || "omitted-records";
const resultPath = join(browserDir, red ? `r08-cross-project-red-${runTag}.json` : `r08-cross-project-${runTag}.json`);
const evidence = makeEvidence({ schema: "xray.r08.backup-restore-review-fix/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/modelViewSnapshot.ts", "src/studio/projectBackup.ts", "src/studio/projectBackupStorage.ts", "src/studio/ProjectBackups.tsx", "src/studio/BackupRestoreReview.tsx", "src/studio/backupRestorePreflight.ts", "src/studio/workspaceRestorePlan.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: `runs-red-${runTag}` });
const selector = "section.live-wireframe canvas", recordPrefix = "xray:model-view-record:v2:", note = "T7 backup note: north corner";
const backupName = "T7 Synthetic Recorded View";
const ascii = value => String(value).replace(/[^\x00-\x7F]/g, "?");
const asciiTree = value => Array.isArray(value) ? value.map(asciiTree) : value && typeof value === "object"
  ? Object.fromEntries(Object.entries(value).map(([key, item]) => [ascii(key), asciiTree(item)]))
  : typeof value === "string" ? ascii(value) : value;

let browser = null, failure = null;
const redReasons = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const viewport of viewports) {
    const redState = { reason: null };
    const errors = [], run = { name: viewport.name, viewport, model: "synthetic printed-scale plan trace", steps: [] };
    evidence.runs.push(run);
    const check = (id, text, pass = true) => {
      const safeText = ascii(text);
      run.steps.push({ id, pass, text: safeText });
      if (!pass) {
        const reason = `${viewport.name}: ${id}: ${safeText}`;
        if (red) redState.reason ??= reason;
        else throw Error(reason);
      }
      return pass;
    };
    const { context, page } = await boot(browser, viewport, baseUrl, errors);
    try {
      await openPlanTrace(page, repoRoot);
      await scrollCanvasIntoView(page, selector);
      const omissionPlan = await page.evaluate(async () => {
        const [{ useStudio }, { BACKUP_PREVIOUS_FORMAT, emptyBackupRecords }, { FENCING_JOB_STORAGE_KEY }, { priceBookKey, emptyPriceBookLibrary },
          { createSheetLifecycle, sheetLifecycleStorageKey, sheetSourceIdentity }, { planRestoreMutations }] = await Promise.all([
          import("/src/studio/store.ts"), import("/src/studio/projectBackup.ts"), import("/src/studio/persistence.ts"),
          import("/src/studio/pricing/priceBooks.ts"), import("/src/studio/sheetLifecycle.ts"), import("/src/studio/workspaceRestorePlan.ts"),
        ]);
        const job = useStudio.getState().job, document = useStudio.getState().job.documents.find(value => value.sha256);
        if (!document) throw Error("The synthetic trace has no saved source document.");
        const records = emptyBackupRecords();
        delete records.priceBooks; delete records.sheetMetadata; delete records.modelViews;
        const backup = { format: BACKUP_PREVIOUS_FORMAT, createdAt: new Date().toISOString(), name: "Legacy synthetic snapshot", job, records, assets: [] };
        const priceKey = priceBookKey(job.id), identity = sheetSourceIdentity(job.id, document), sheetKey = sheetLifecycleStorageKey(identity);
        const priceValue = JSON.stringify(emptyPriceBookLibrary(job.id)), sheetValue = JSON.stringify(createSheetLifecycle(identity));
        const mutations = await planRestoreMutations(backup, false, async (_storage, key) => key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(job) :
          key === priceKey ? priceValue : key === sheetKey ? sheetValue : null);
        return { priceBookMutation: mutations.some(value => value.key === priceKey), sheetMetadataMutation: mutations.some(value => value.key === sheetKey), format: backup.format };
      });
      check("legacy-v2-omitted-price-books-and-sheets-are-preserved", JSON.stringify(omissionPlan),
        omissionPlan.format === "xray.workspace-backup/v2" && !omissionPlan.priceBookMutation && !omissionPlan.sheetMetadataMutation);
      await page.locator("section.live-wireframe").getByRole("button", { name: "Roof", exact: true }).click();
      await dragOn(page, selector, -118, 42);
      await scrollCanvasIntoView(page, selector);
      const atRecord = await modelPixels(page, selector, { tolerance: 60 });
      check("synthetic-plan-trace-is-visible", `canvas ${atRecord.w}x${atRecord.h}; model pixels ${atRecord.count}`, !!atRecord.box && atRecord.count > 0);
      await shot(page, viewport.name, "01-view-to-back-up.png", "Synthetic plan trace view before recording");

      const goRender = async () => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.waitForTimeout(1100); };
      const openBackups = async () => {
        await page.getByRole("button", { name: "Project", exact: true }).click();
        await page.getByRole("button", { name: "Backups", exact: true }).click();
        await page.getByRole("heading", { name: /Project backups/ }).waitFor();
      };
      await goRender();
      await page.getByLabel("Snapshot note").fill(note);
      await page.getByRole("button", { name: "Record camera", exact: true }).click();
      await page.waitForTimeout(700);
      const card = page.locator("section", { hasText: "Model camera snapshot" }).first();
      const cardText = (await card.innerText()).replace(/\s+/g, " ");
      check("view-and-note-are-recorded", cardText, cardText.includes(`Note: ${note}`));
      const recordPairs = await page.evaluate(prefix => Object.entries(localStorage).filter(([key]) => key.startsWith(prefix)), recordPrefix);
      check("one-source-bound-view-is-saved", `${recordPairs.length} view record(s)`, recordPairs.length === 1);
      const [recordKey, recordRaw] = recordPairs[0] ?? [];
      const recorded = JSON.parse(recordRaw ?? "{}");
      const keyIdentity = JSON.parse((recordKey ?? "").slice(recordPrefix.length));
      check("record-key-matches-project-document-and-source", JSON.stringify(keyIdentity), Array.isArray(keyIdentity) && keyIdentity[0] === recorded.projectId && keyIdentity[1] === recorded.documentId && keyIdentity[2] === recorded.sourceSha256);
      await shot(page, viewport.name, "02-recorded-view-on-render.png", "Render page shows the recorded camera and note");

      await openBackups();
      await page.getByLabel("Backup name").fill(backupName);
      await page.getByRole("button", { name: "Save project backup" }).click();
      await page.getByRole("status").filter({ hasText: "saved and verified on this device" }).waitFor({ timeout: 30000 });
      const item = page.locator(".backup-item").filter({ hasText: backupName });
      await item.waitFor({ timeout: 30000 });
      await shot(page, viewport.name, "03-backup-saved.png", "The synthetic project backup is saved in the local backup library");
      const [download] = await Promise.all([page.waitForEvent("download"), item.getByRole("button", { name: "Download", exact: true }).click()]);
      const backupExportName = `${red ? `red-${runTag}` : `green-cross-project-${runTag}`}-${viewport.name}-project-backup.json`;
      const backupPath = join(packageDir, "exports", backupExportName);
      mkdirSync(join(packageDir, "exports"), { recursive: true });
      await download.saveAs(backupPath);
      const backupBytes = readFileSync(backupPath), backup = JSON.parse(backupBytes.toString("utf8"));
      const bundledViews = JSON.parse(backup.records.modelViews ?? "null");
      check("backup-contains-the-exact-record", `${backup.format}; ${bundledViews?.length ?? 0} source-bound view(s)`, backup.format === "xray.workspace-backup/v3" && Array.isArray(bundledViews) && bundledViews.length === 1 && bundledViews[0] === recordRaw);
      check("backup-view-retains-the-note-and-source-identity", `${recorded.annotation}; ${recorded.projectId}/${recorded.documentId}/${recorded.sourceSha256}`, bundledViews?.[0] === recordRaw && recorded.annotation === note && recorded.sourceSha256 === keyIdentity[2]);
      evidence.exports.push({ viewport: viewport.name, path: `exports/${backupExportName}`, sha256: sha(backupBytes), format: backup.format, modelViewCount: bundledViews?.length ?? 0, recordKey: keyIdentity });
      if (red && redState.reason) { redReasons.push(redState.reason); continue; }

      // Simulate a clean profile that has the same source drawing but lost its local view record.
      await page.evaluate(key => localStorage.removeItem(key), recordKey);
      const afterRemoval = await page.evaluate(key => localStorage.getItem(key), recordKey);
      check("view-record-is-absent-before-restore", String(afterRemoval), afterRemoval === null);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(1600);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await goRender();
      const emptyCard = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      check("removed-view-is-not-shown-before-restore", emptyCard.slice(0, 180), emptyCard.includes("No camera recorded"));

      await openBackups();
      const savedItem = page.locator(".backup-item").filter({ hasText: backupName });
      await savedItem.getByRole("button", { name: "Inspect", exact: true }).click();
      const reviewButton = page.getByRole("button", { name: "Review restore impact", exact: true });
      await reviewButton.scrollIntoViewIfNeeded();
      await reviewButton.click();
      const impact = page.locator(".restore-impact-list article").filter({ hasText: "Recorded model view" }).first();
      await impact.waitFor({ timeout: 30000 });
      const impactText = (await impact.innerText()).replace(/\s+/g, " ");
      check("impact-review-shows-view-as-add", impactText, /Recorded model view/.test(impactText) && /\badd\b/.test(impactText));
      await impact.scrollIntoViewIfNeeded();
      await shot(page, viewport.name, "04-restore-impact-adds-view.png", "Restore review identifies the recorded view that will be added");

      const restore = page.getByRole("button", { name: "Restore this snapshot and reload", exact: true });
      await restore.scrollIntoViewIfNeeded();
      await restore.click();
      const openWorkspace = page.getByRole("button", { name: "Open workspace", exact: true });
      await openWorkspace.waitFor({ timeout: 60000 });
      await shot(page, viewport.name, "05-restore-verified-open-workspace.png", "Restore verified the package and asks the person to open the workspace");
      await openWorkspace.click();
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(2200);
      const restoredRaw = await page.evaluate(key => localStorage.getItem(key), recordKey);
      check("restore-writes-back-the-exact-view-record", restoredRaw === recordRaw ? "exact source-bound bytes restored" : "record missing or different", restoredRaw === recordRaw);

      const restoredWorkspace = await page.evaluate(async () => {
        const { useStudio } = await import("/src/studio/store.ts");
        const state = useStudio.getState();
        return { pane: state.pane, hydration: state.hydrationStatus, project: state.job.name,
          buttons: [...document.querySelectorAll("button")].filter(button => button.getClientRects().length).map(button => button.innerText.replace(/\s+/g, " ").trim()).slice(0, 36),
          pageText: document.body.innerText.replace(/\s+/g, " ").slice(0, 1200) };
      });
      check("restored-workspace-is-ready", JSON.stringify(restoredWorkspace), restoredWorkspace.hydration === "ready");
      await shot(page, viewport.name, "06-after-restore-open-workspace.png", "The restored project is open and ready");
      const visualiseButton = page.getByRole("button", { name: "Visualise", exact: true }).first();
      const visualiseCount = await visualiseButton.count();
      check("visualise-navigation-is-available-after-restore", `${visualiseCount}; ${restoredWorkspace.pageText}`, visualiseCount > 0);
      await visualiseButton.click();
      await goRender();
      const restoredSnapshot = page.getByText("Model camera snapshot", { exact: true }).locator("xpath=../..");
      const restoredNote = restoredSnapshot.getByText(note, { exact: false });
      await restoredNote.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
      await page.waitForTimeout(200);
      const restoredCard = (await restoredSnapshot.innerText()).replace(/\s+/g, " ");
      check("restored-project-shows-the-recorded-note", restoredCard, restoredCard.includes(`Note: ${note}`));
      const noteBox = await restoredNote.boundingBox();
      check("restored-note-is-visible-in-the-capture", JSON.stringify(noteBox), Boolean(noteBox && noteBox.x >= 0 && noteBox.y >= 0 && noteBox.x + noteBox.width <= viewport.width && noteBox.y + noteBox.height <= viewport.height));
      await shot(page, viewport.name, "07-restored-record-and-note.png", "The restored project shows its recorded camera and note");
      await page.getByRole("button", { name: "Restore camera in Model" }).click();
      await page.locator(selector).first().waitFor({ timeout: 90000 });
      await page.waitForFunction(() => { const section = document.querySelector("section.live-wireframe"); return section && section.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await scrollCanvasIntoView(page, selector);
      await page.waitForTimeout(1100);
      const restoredPixels = await modelPixels(page, selector, { tolerance: 60 });
      const liveView = await page.evaluate(async () => {
        const views = await import("/src/studio/modelViewSnapshot.ts");
        const latest = views.latestModelView(), saved = views.recordedModelView();
        return { latest, saved, matchesForExport: views.recordedViewForExport() === saved, pending: !!views.pendingViewRestore() };
      });
      const cameraClose = (left, right) => Array.isArray(left) && Array.isArray(right) && left.length === right.length && left.every((value, index) => Math.abs(value - right[index]) <= 0.001);
      const cameraMatches = liveView.latest?.projectId === recorded.projectId && liveView.latest?.documentId === recorded.documentId &&
        liveView.latest?.sourceSha256 === recorded.sourceSha256 && liveView.latest?.sceneId === recorded.sceneId &&
        liveView.latest?.sceneSha256 === recorded.sceneSha256 && liveView.latest?.selection === recorded.selection &&
        JSON.stringify(liveView.latest?.view) === JSON.stringify(recorded.view) &&
        cameraClose(liveView.latest?.camera?.position, recorded.camera.position) && cameraClose(liveView.latest?.camera?.target, recorded.camera.target) &&
        cameraClose(liveView.latest?.camera?.up, recorded.camera.up) && Math.abs((liveView.latest?.camera?.zoom ?? Infinity) - recorded.camera.zoom) <= 0.001 &&
        liveView.matchesForExport && !liveView.pending;
      const pixelComparison = { recorded: { width: atRecord.w, height: atRecord.h, box: atRecord.box, hash: atRecord.hash },
        restored: { width: restoredPixels.w, height: restoredPixels.h, box: restoredPixels.box, hash: restoredPixels.hash } };
      check("restored-camera-matches-the-recorded-camera-and-source", JSON.stringify({ camera: liveView.latest?.camera, savedCamera: recorded.camera,
        view: liveView.latest?.view, matchesForExport: liveView.matchesForExport, pixelComparison }), cameraMatches);
      await shot(page, viewport.name, "08-restored-view-in-model.png", "The backed-up plan-trace view is restored in Model");

      // A different-project restore still has to inspect the currently open project's records.
      const otherProject = JSON.parse(JSON.stringify(backup));
      otherProject.name = "Cross-project damaged-view check";
      otherProject.job.id = `other-${recorded.projectId}`;
      otherProject.job.name = "Other synthetic project";
      otherProject.records = Object.fromEntries(Object.keys(otherProject.records).map(key => [key, null]));
      otherProject.records.modelViews = "[]";
      otherProject.assets = otherProject.assets.map(asset => ({ ...asset, projectId: otherProject.job.id }));
      const otherProjectPath = join(packageDir, `${viewport.name}-other-project-backup.json`);
      mkdirSync(packageDir, { recursive: true });
      writeFileSync(otherProjectPath, JSON.stringify(otherProject) + "\n");
      await page.evaluate(key => localStorage.setItem(key, "{"), recordKey);
      const damagedBytesBefore = await page.evaluate(key => localStorage.getItem(key), recordKey);
      await openBackups();
      const importControls = { buttonCount: await page.getByRole("button", { name: "Import backup", exact: true }).count(),
        fileInputCount: await page.locator('input[aria-label="Import project backup file"]').count() };
      check("backup-library-import-controls-are-available", JSON.stringify(importControls), importControls.buttonCount === 1 && importControls.fileInputCount === 1);
      await shot(page, viewport.name, "09-cross-project-backup-library-ready.png", "The verified backup library offers its local JSON import control");
      await page.locator('input[aria-label="Import project backup file"]').setInputFiles(otherProjectPath);
      await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 30000 });
      await page.getByRole("button", { name: "Review restore impact", exact: true }).click();
      const reviewResult = page.locator(".restore-review-result");
      await reviewResult.waitFor({ timeout: 30000 });
      await page.waitForFunction(() => {
        const value = document.querySelector(".restore-review-result")?.textContent ?? "";
        return value.includes("Integrity review complete") || value.includes("Conflicts need attention");
      }, null, { timeout: 30000 });
      const directReview = await page.evaluate(async ({ backup, key }) => {
        const [{ useStudio }, { modelViewRecordKey }, { assessBackupRestore }, { createBrowserPlanStore }, { createBrowserPhotoStore }, { restoreMaterialDatabase }] = await Promise.all([
          import("/src/studio/store.ts"), import("/src/studio/modelViewSnapshot.ts"), import("/src/studio/backupRestorePreflight.ts"),
          import("/src/studio/documents.ts"), import("/src/studio/evidence.ts"), import("/src/studio/projectMaterialsPersistence.ts"),
        ]);
        const plans = createBrowserPlanStore(), photos = createBrowserPhotoStore(), job = useStudio.getState().job;
        const doc = job.documents.find(value => modelViewRecordKey(job.id, value.id, value.sha256 ?? "") === key);
        const review = await assessBackupRestore(backup, {
          currentJob: () => useStudio.getState().job,
          readLocal: storageKey => localStorage.getItem(storageKey),
          readMaterials: async jobId => {
            const result = await restoreMaterialDatabase(jobId);
            if (result.blocked || result.error) throw Error(result.error ?? "Material inventory is unreadable.");
            return result.raw;
          },
          plan: (projectId, revision) => plans.get(projectId, revision),
          photo: (projectId, id, expected) => photos.get(projectId, id, expected),
        });
        const row = review.rows.find(value => value.key === key);
        return { currentProjectId: job.id, docMatches: !!doc, expectedKey: doc ? modelViewRecordKey(job.id, doc.id, doc.sha256 ?? "") : null,
          storedBytes: localStorage.getItem(key), blockingIssues: review.blockingIssues, currentViewRow: row ? { scope: row.scope, action: row.action, message: row.message } : null };
      }, { backup: otherProject, key: recordKey });
      check("cross-project-review-addresses-current-source-record", JSON.stringify(directReview), directReview.docMatches && directReview.expectedKey === recordKey && directReview.storedBytes === "{");
      const conflict = page.locator('[aria-label="Restore conflicts"]').getByText(/existing recorded view failed source validation/i);
      const conflictCount = await conflict.count();
      const summaryText = (await reviewResult.innerText()).replace(/\s+/g, " ");
      const conflictText = conflictCount ? (await page.locator('[aria-label="Restore conflicts"]').innerText()).replace(/\s+/g, " ") : "No current-project recorded-view validation issue was shown.";
      check("cross-project-review-blocks-damaged-current-view", `${summaryText} ${conflictText} Direct: ${JSON.stringify(directReview.blockingIssues)}`,
        /Conflicts need attention/i.test(summaryText) && /existing recorded view failed source validation/i.test(conflictText) && directReview.blockingIssues.some(value => /existing recorded view failed source validation/i.test(value)));
      const crossProjectRestore = page.getByRole("button", { name: "Restore this snapshot and reload", exact: true });
      check("cross-project-restore-stays-disabled", `disabled=${await crossProjectRestore.isDisabled()}`, await crossProjectRestore.isDisabled());
      const damagedBytesAfter = await page.evaluate(key => localStorage.getItem(key), recordKey);
      check("cross-project-review-leaves-damaged-view-bytes-untouched", String(damagedBytesAfter), damagedBytesAfter === damagedBytesBefore && damagedBytesAfter === "{");
      if (conflictCount) await conflict.scrollIntoViewIfNeeded(); else await crossProjectRestore.scrollIntoViewIfNeeded();
      await shot(page, viewport.name, "10-cross-project-review-blocks-damaged-current-view.png", "A cross-project restore is blocked while a current-project saved view is unreadable");
      if (errors.length) throw Error(`${viewport.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map(error => `${viewport.name}: ${error}`));
      await context.close();
    }
    if (redState.reason) redReasons.push(redState.reason);
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
const expectedRed = red && !failure && redReasons.length === viewports.length;
if (expectedRed) failure = Error(redReasons.join(" | "));
evidence.expectation = red ? (expectedRed ? "expected-red" : "unexpected") : "green";
if (red) evidence.expectedRedReasons = redReasons;
finish(asciiTree(evidence), resultPath, failure ? Error(ascii(failure.message)) : null);
if (red) {
  if (expectedRed) { console.log(`R-08 backup/restore red run failed as expected at both viewports: ${redReasons.join(" | ")}`); process.exitCode = 0; }
  else { console.error(failure ? `R-08 red run hit an unexpected error: ${evidence.failure}` : "R-08 backup/restore red run passed; the expected missing-backup-view defect is absent"); process.exitCode = 1; }
}
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`R-08 backup/restore PASS: ${evidence.runs.length} viewport walks, ${evidence.runs.reduce((total, run) => total + run.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
