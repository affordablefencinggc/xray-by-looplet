// R-10 re-proof copy (w-services, 2026-10-29) of proof/growth/2026-10-28-r10-issues/browser/r10-issues.mjs (codex-b).
// Additions, so every part of the acceptance sentence ("Issue preserves author, status, due date and model references") is
// checked after a clear, reload and backup restore, not only status and due date:
// - the North issue's due date is CHANGED after it was created (2026-11-04 -> 2026-11-06), and the change is what comes back;
// - after restore the issue still shows its author (Alex Builder), its object reference (the picked ID), its model revision (the
//   exact hash saved with it) and the comment's author (Sam Reviewer);
// - a capture is taken of the restored list before those checks, so a red run pictures what came back;
// - an evidence JSON records the commit and source tree state.
// Everything else is unchanged.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, openPlanTrace, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const DOT = String.fromCharCode(0xb7); // the middle dot after the author in an issue row
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const baseUrl = process.argv.find(value => value.startsWith("http")) ?? "http://127.0.0.1:8214/";
const expectRed = process.argv.includes("--expect-red");
const runViewports = process.argv.includes("--desktop-only") ? [viewports[0]] : viewports;
const browser = await chromium.launch({ headless: true });
const screenshots = [];
const exportsSeen = [];
const errorsSeen = [];
const restoredChecks = [];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const stamp = (value) => createHash("sha256").update(value).digest("hex");
const output = join(packageDir, expectRed ? "runs-red" : "runs");
mkdirSync(output, { recursive: true });

try {
  for (const viewport of runViewports) {
    const errors = [];
    const { context, page } = await boot(browser, viewport, baseUrl, errors);
    try {
      const canvas = await openPlanTrace(page, repoRoot);
      const controls = page.locator('[data-testid="model-review-issues"]');
      await controls.waitFor({ timeout: 30000 });
      await controls.scrollIntoViewIfNeeded();

      if (expectRed) {
        await page.addStyleTag({ content: '[data-testid="model-review-issues"] { display: none !important; }' });
        let expectedFailure = false;
        try { assert.equal(await controls.isVisible(), true, "R-10 issue controls should be visible"); } catch { expectedFailure = true; }
        assert.equal(expectedFailure, true, "the issue-control presence assertion fails under the expected-red missing-control mutation");
        const path = join(output, `${viewport.name}.png`);
        await page.screenshot({ path }); screenshots.push(path);
        console.log(`${viewport.name} expected-red: issue-control assertion failed as expected; visible=${await controls.isVisible()}.`);
        continue;
      }

      await dragOn(page, canvas, 44, -18);
      const objectIds = await page.locator(canvas).first().evaluate(element => JSON.parse(element.dataset.visibleObjectIds ?? "[]"));
      assert.ok(objectIds.length >= 2, `synthetic trace exposes at least two visible model identities: ${objectIds.length}`);
      const chooseObject = async (id) => {
        await page.getByLabel("Find a source element").fill(id);
        const result = page.locator('[aria-label="Matching source components"] button').first();
        await result.waitFor({ timeout: 30000 });
        await result.click();
        await page.waitForFunction(expected => document.querySelector('[data-testid="model-issue-references"]')?.value === expected, id);
      };
      const summary = controls.locator("summary").filter({ hasText: "3D issues" });
      assert.equal(await summary.count(), 1, "the issue disclosure is distinct from the R-11 to R-13 review panels");
      await summary.focus(); await page.keyboard.press("Enter");
      await page.getByRole("form", { name: "Create a 3D model issue" }).waitFor();
      await chooseObject(objectIds[0]);
      await page.getByTestId("model-issue-title").fill("North wall review");
      await page.getByTestId("model-issue-author").fill("Alex Builder");
      await page.getByTestId("model-issue-due-date").fill("2026-11-04");
      await page.getByTestId("model-issue-references").fill(objectIds[0]);
      await page.waitForFunction(() => { const button = document.querySelector('[data-testid="model-issue-create"]'); return button && !button.disabled; });
      await page.getByTestId("model-issue-create").click();
      await page.waitForFunction(() => document.querySelector('[data-testid="model-review-issues"]')?.getAttribute("data-issue-count") === "1");

      const north = page.locator('[data-testid="model-issue-item"]').filter({ hasText: "North wall review" });
      await north.getByRole("combobox", { name: "Status for North wall review" }).selectOption("in-progress");
      await north.getByLabel("Comment author").fill("Sam Reviewer");
      await north.getByLabel("Add comment").fill("Check the opening junction against the saved view.");
      await north.getByRole("button", { name: "Add threaded comment" }).click();
      await north.getByText("Check the opening junction against the saved view.").waitFor();
      // R-10 re-proof: change the due date after creation; the changed date is what must survive.
      await north.getByLabel("Due date for North wall review").fill("2026-11-06");
      await page.waitForFunction(() => { const input = document.querySelector('[aria-label="Due date for North wall review"]'); return input && input.value === "2026-11-06"; });

      await chooseObject(objectIds[1]);
      await page.getByTestId("model-issue-title").fill("Roof edge review");
      await page.getByTestId("model-issue-author").fill("Alex Builder");
      await page.getByTestId("model-issue-due-date").fill("2026-11-01");
      await page.getByTestId("model-issue-references").fill(objectIds[1]);
      await page.getByTestId("model-issue-create").click();
      await page.waitForFunction(() => document.querySelector('[data-testid="model-review-issues"]')?.getAttribute("data-issue-count") === "2");

      const filter = page.getByTestId("model-issue-filter");
      const status = controls.locator("label").filter({ hasText: "Status" }).first().locator("select");
      const sort = controls.locator("label").filter({ hasText: "Sort" }).first().locator("select");
      await filter.fill("roof");
      assert.equal(await page.locator('[data-testid="model-issue-item"]').count(), 1, "text filter returns only the roof issue");
      assert.match(await page.locator('[data-testid="model-issue-item"]').first().innerText(), /Roof edge review/);
      await filter.fill(""); await status.selectOption("in-progress");
      assert.equal(await page.locator('[data-testid="model-issue-item"]').count(), 1, "status filter returns only the active issue");
      assert.match(await page.locator('[data-testid="model-issue-item"]').first().innerText(), /North wall review/);
      await status.selectOption("all"); await sort.selectOption("due-ascending");
      const dueOrder = await page.locator('[data-testid="model-issue-item"] h3').allTextContents();
      assert.deepEqual(dueOrder, ["Roof edge review", "North wall review"], "due-date sorting is ascending and stable (11-01 before the changed 11-06)");
      await sort.selectOption("recent-first");

      const projectId = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id; });
      const issueKey = `xray:model-issues:v1:${projectId}`;
      const savedRaw = await page.evaluate(key => localStorage.getItem(key), issueKey);
      assert.ok(savedRaw, "issues are stored under the active project key");
      const savedArchive = JSON.parse(savedRaw);
      assert.equal(savedArchive.issues.length, 2);
      assert.equal(savedArchive.issues.find(issue => issue.title === "North wall review").status, "in-progress");
      assert.equal(savedArchive.issues.find(issue => issue.title === "North wall review").comments[0].author, "Sam Reviewer");
      assert.ok(savedArchive.issues.every(issue => issue.modelView && issue.modelRevision), "each issue carries its exact saved view and model revision");
      const northSaved = savedArchive.issues.find(issue => issue.title === "North wall review");
      assert.equal(northSaved.dueDate, "2026-11-06", "the changed due date is saved");
      assert.equal(northSaved.author, "Alex Builder");
      assert.deepEqual(northSaved.references, [objectIds[0]]);

      const tempStem = join(tmpdir(), `xray-r10-${viewport.name}`);
      const [jsonDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
      const jsonPath = `${tempStem}.json`; await jsonDownload.saveAs(jsonPath);
      const jsonText = readFileSync(jsonPath, "utf8"), exported = JSON.parse(jsonText);
      assert.equal(exported.issues.length, 2); assert.ok(exported.issues[0].modelView);
      exportsSeen.push({ viewport: viewport.name, kind: "JSON", sha256: stamp(jsonText) });
      const [csvDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
      const csvPath = `${tempStem}.csv`; await csvDownload.saveAs(csvPath);
      const csvText = readFileSync(csvPath, "utf8");
      assert.match(csvText, /"title","author","status","dueDate","modelRevision","references","comments"/);
      assert.match(csvText, /"savedView"/); assert.match(csvText, /North wall review/);
      exportsSeen.push({ viewport: viewport.name, kind: "CSV", sha256: stamp(csvText) });

      await dragOn(page, canvas, -28, 22);
      await page.getByRole("button", { name: "Project", exact: true }).click();
      await page.getByRole("button", { name: "Backups", exact: true }).click();
      await page.getByLabel("Backup name").fill("Synthetic R-10 issue backup");
      await page.getByRole("button", { name: "Save project backup" }).click();
      await page.getByRole("status").filter({ hasText: "saved and verified on this device" }).waitFor({ timeout: 60000 });
      const backupCard = page.locator(".backup-item").filter({ hasText: "Synthetic R-10 issue backup" });
      await backupCard.waitFor();
      const [backupDownload] = await Promise.all([page.waitForEvent("download"), backupCard.getByRole("button", { name: /Download/ }).click()]);
      const backupPath = `${tempStem}.xray-backup.json`; await backupDownload.saveAs(backupPath);
      const backup = JSON.parse(readFileSync(backupPath, "utf8"));
      assert.equal(backup.format, "xray.workspace-backup/v4");
      assert.equal(JSON.parse(backup.records.modelIssues).issues.length, 2, "the project backup contains both issues and their threads");

      await page.evaluate(key => localStorage.removeItem(key), issueKey);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      const visualiseTab = page.getByRole("button", { name: "Visualise", exact: true });
      if (await visualiseTab.getAttribute("aria-current") !== "page") await visualiseTab.click();
      const traceTab = page.getByRole("tab", { name: "Existing building visualisation" });
      if (await traceTab.getAttribute("aria-selected") !== "true") await traceTab.click();
      await page.locator(canvas).first().waitFor({ timeout: 90000 });
      const cleanControls = page.locator('[data-testid="model-review-issues"]');
      await page.waitForFunction(() => document.querySelector('[data-testid="model-review-issues"]')?.getAttribute("data-issue-count") === "0");

      await page.getByRole("button", { name: "Project", exact: true }).click();
      await page.getByRole("button", { name: "Backups", exact: true }).click();
      await page.getByLabel("Import project backup file").setInputFiles(backupPath);
      await page.getByRole("heading", { name: "Review imported backup" }).waitFor();
      await page.getByRole("button", { name: "Review restore impact" }).click();
      await page.getByRole("status").filter({ hasText: "Integrity review complete" }).waitFor({ timeout: 60000 });
      assert.match(await page.locator(".restore-impact-list").innerText(), /Model review issues[\s\S]*add/);
      const restoreButton = page.getByRole("button", { name: "Restore this snapshot and reload" });
      await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 120000 }), restoreButton.click()]);
      await page.getByRole("heading", { name: "Restore project" }).waitFor({ timeout: 60000 });
      await page.getByRole("status").filter({ hasText: "Restored project and original files verified" }).waitFor({ timeout: 60000 });
      const openRestoredWorkspace = page.getByRole("button", { name: "Open workspace", exact: true });
      await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 120000 }), openRestoredWorkspace.click()]);
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      const activeVisualiseTab = page.getByRole("button", { name: "Visualise", exact: true });
      if (await activeVisualiseTab.count() === 0) {
        console.log("post-restore URL:", page.url());
        console.log("post-restore body:", (await page.locator("body").innerText()).slice(0, 3000));
        await page.screenshot({ path: join(tmpdir(), `xray-r10-post-restore-${viewport.name}.png`) });
        throw Error("Visualise navigation is missing after backup restore reload.");
      }
      if (await activeVisualiseTab.getAttribute("aria-current") !== "page") await activeVisualiseTab.click();
      const activeTraceTab = page.getByRole("tab", { name: "Existing building visualisation" });
      if (await activeTraceTab.count() === 0) {
        console.log("post-restore tabs:", await page.getByRole("tab").allTextContents());
        console.log("post-restore body:", (await page.locator("body").innerText()).slice(0, 3000));
        await page.screenshot({ path: join(tmpdir(), `xray-r10-post-restore-${viewport.name}.png`) });
        throw Error("Existing building visualisation tab is missing after backup restore reload.");
      }
      if (await activeTraceTab.getAttribute("aria-selected") !== "true") await activeTraceTab.click();
      await page.locator(canvas).first().waitFor({ timeout: 90000 });
      const restoredControls = page.locator('[data-testid="model-review-issues"]');
      await page.waitForFunction(() => document.querySelector('[data-testid="model-review-issues"]')?.getAttribute("data-issue-count") === "2", null, { timeout: 30000 });
      await restoredControls.scrollIntoViewIfNeeded();
      const restoredSummary = restoredControls.locator("summary").filter({ hasText: "3D issues" });
      assert.equal(await restoredSummary.count(), 1, "the restored issue disclosure is distinct from the review panels");
      if (!(await restoredSummary.evaluate(element => element.parentElement?.tagName === "DETAILS" && element.parentElement.open))) { await restoredSummary.focus(); await page.keyboard.press("Enter"); }
      const northRestored = page.locator('[data-testid="model-issue-item"]').filter({ hasText: "North wall review" });
      await northRestored.scrollIntoViewIfNeeded();
      const restoredShot = join(output, `${viewport.name}-restored-issue.png`);
      await page.screenshot({ path: restoredShot }); screenshots.push(restoredShot);
      const restoredText = (await northRestored.innerText()).replace(/\s+/g, " ");
      assert.equal(await northRestored.getByRole("combobox", { name: "Status for North wall review" }).inputValue(), "in-progress");
      assert.equal(await northRestored.getByLabel("Due date for North wall review").inputValue(), "2026-11-06", "the due date changed after creation is what came back");
      assert.ok(restoredText.includes(`Alex Builder ${DOT}`), `author after restore: ${restoredText}`);
      assert.ok(restoredText.includes(`Objects: ${objectIds[0]}`), `object reference after restore: ${restoredText}`);
      assert.ok(restoredText.includes(`Model revision: ${northSaved.modelRevision}`), `model revision after restore: ${restoredText}`);
      assert.ok(restoredText.includes("Sam Reviewer"), `comment author after restore: ${restoredText}`);
      restoredChecks.push({ viewport: viewport.name, author: "Alex Builder", references: [objectIds[0]], modelRevision: northSaved.modelRevision, dueDate: "2026-11-06", status: "in-progress", commentAuthor: "Sam Reviewer" });
      await northRestored.getByText("Check the opening junction against the saved view.").waitFor();
      const savedView = JSON.parse(savedArchive.issues.find(issue => issue.title === "North wall review").modelView);
      const beforeRestore = await page.evaluate(async () => (await import("/src/studio/modelViewSnapshot.ts")).latestModelView()?.camera.position ?? null);
      assert.ok(beforeRestore && beforeRestore.some((value, index) => Math.abs(value - savedView.camera.position[index]) > 0.01), "reload starts at a camera different from the saved issue view");
      await northRestored.getByRole("button", { name: "Open saved issue view" }).click();
      await page.waitForFunction(async expected => {
        const { latestModelView } = await import("/src/studio/modelViewSnapshot.ts");
        const current = latestModelView()?.camera.position;
        return Boolean(current && current.every((value, index) => Math.abs(value - expected[index]) < 0.01));
      }, savedView.camera.position, { timeout: 30000 });
      await restoredControls.scrollIntoViewIfNeeded();
      const path = join(output, `${viewport.name}.png`);
      await page.screenshot({ path }); screenshots.push(path);
      console.log(`${viewport.name} green: selected ${objectIds[0]} and ${objectIds[1]} with real pointer clicks; created two issues, threaded comment, status/due updates, filters/sort, JSON/CSV exports, reload and v4 backup restore; saved issue camera restored.`);
    } finally {
      errorsSeen.push(...errors.map(error => `${viewport.name}: ${error}`));
      await context.close();
    }
  }
  assert.equal(errorsSeen.length, 0, `browser errors: ${errorsSeen.join(" | ")}`);
  const evidence = { result: "PASS", mode: expectRed ? "expected-red" : "green", baseUrl, commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]), screenshots: screenshots.map(path => path.slice(packageDir.length + 1).replaceAll("\\", "/")), exports: exportsSeen, restoredChecks, browserErrors: errorsSeen };
  writeFileSync(join(packageDir, expectRed ? "r10-red.json" : "r10-green.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify(evidence, null, 2));
} finally {
  await browser.close();
}
