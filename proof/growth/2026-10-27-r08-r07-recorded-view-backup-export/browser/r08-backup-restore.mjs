// R-08(b): a recorded synthetic plan-trace view and note travel in a v3 backup,
// show as an add during impact review, and return after the workspace is restored.
//   node r08-backup-restore.mjs <base url> [--expect-red] [--tag=<name>]
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, openPlanTrace, repoRootOf, scrollCanvasIntoView, sha, shotWriter, SYNTHETIC_PDF, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find(value => value.startsWith("http")) ?? "http://127.0.0.1:8123/";
const red = process.argv.includes("--expect-red"), tag = (process.argv.find(value => value.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `r08-backup-restore-red${tag ? `-${tag}` : ""}.json` : "r08-backup-restore.json");
const evidence = makeEvidence({ schema: "xray.r08.backup-restore/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/modelViewSnapshot.ts", "src/studio/projectBackup.ts", "src/studio/projectBackupStorage.ts", "src/studio/ProjectBackups.tsx", "src/studio/BackupRestoreReview.tsx", "src/studio/backupRestorePreflight.ts", "src/studio/workspaceRestorePlan.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const selector = "section.live-wireframe canvas", recordPrefix = "xray:model-view-record:v2:", note = "T7 backup note: north corner";
const backupName = "T7 Synthetic Recorded View";

let browser = null, failure = null, redReason = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const viewport of viewports) {
    const errors = [], run = { name: viewport.name, viewport, model: "synthetic printed-scale plan trace", steps: [] };
    evidence.runs.push(run);
    const check = (id, text, pass = true) => {
      run.steps.push({ id, pass, text });
      if (!pass) {
        const reason = `${viewport.name}: ${id}: ${text}`;
        if (red) redReason ??= reason;
        else throw Error(reason);
      }
      return pass;
    };
    const { context, page } = await boot(browser, viewport, baseUrl, errors);
    try {
      await openPlanTrace(page, repoRoot);
      await scrollCanvasIntoView(page, selector);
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
      const backupPath = join(packageDir, "exports", `${viewport.name}-project-backup.json`);
      mkdirSync(join(packageDir, "exports"), { recursive: true });
      await download.saveAs(backupPath);
      const backupBytes = readFileSync(backupPath), backup = JSON.parse(backupBytes.toString("utf8"));
      const bundledViews = JSON.parse(backup.records.modelViews ?? "null");
      check("backup-contains-the-exact-record", `${backup.format}; ${bundledViews?.length ?? 0} source-bound view(s)`, backup.format === "xray.workspace-backup/v3" && Array.isArray(bundledViews) && bundledViews.length === 1 && bundledViews[0] === recordRaw);
      check("backup-view-retains-the-note-and-source-identity", `${recorded.annotation}; ${recorded.projectId}/${recorded.documentId}/${recorded.sourceSha256}`, bundledViews?.[0] === recordRaw && recorded.annotation === note && recorded.sourceSha256 === keyIdentity[2]);
      evidence.exports.push({ viewport: viewport.name, path: `exports/${viewport.name}-project-backup.json`, sha256: sha(backupBytes), format: backup.format, modelViewCount: bundledViews?.length ?? 0, recordKey: keyIdentity });
      if (red && redReason) continue;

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
      const restoredCard = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      check("restored-project-shows-the-recorded-note", restoredCard.slice(0, 240), restoredCard.includes(`Note: ${note}`));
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
      check("restored-camera-matches-the-recorded-camera-and-source", JSON.stringify({ camera: liveView.latest?.camera, view: liveView.latest?.view, pixelComparison }), cameraMatches);
      await shot(page, viewport.name, "08-restored-view-in-model.png", "The backed-up plan-trace view is restored in Model");
      if (errors.length) throw Error(`${viewport.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map(error => `${viewport.name}: ${error}`));
      await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
const expectedRed = red && !failure && redReason;
if (expectedRed) failure = Error(redReason);
finish(evidence, resultPath, failure);
if (red) {
  if (expectedRed) { console.log(`R-08 backup/restore red run failed as expected at both viewports: ${redReason}`); process.exitCode = 0; }
  else { console.error(failure ? `R-08 red run hit an unexpected error: ${evidence.failure}` : "R-08 backup/restore red run passed; the expected missing-backup-view defect is absent"); process.exitCode = 1; }
}
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`R-08 backup/restore PASS: ${evidence.walks.length} viewport walks, ${evidence.walks.reduce((total, run) => total + run.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
