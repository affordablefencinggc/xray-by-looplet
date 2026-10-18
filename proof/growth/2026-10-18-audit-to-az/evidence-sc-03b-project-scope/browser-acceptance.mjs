import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = dirname(fileURLToPath(import.meta.url));
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const evidence = {
  schema: "xray.sc03b.browser-acceptance/v1",
  baseUrl,
  fixturePolicy: "Synthetic SVG drawings only; fresh isolated browser context.",
  setupNotes: "Project A is imported through the UI. Project B's synthetic SVG is imported through the app store action with Project A's document ID to exercise the collision case; project switching, archive review, and restore use the Project Library UI.",
  checks: [],
  browserErrors: [],
};
const svgA = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic Project A</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/><text x="16" y="36">SYNTHETIC-A-ONLY</text></svg>`;
const svgB = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic Project B</title><rect x="24" y="18" width="180" height="84" fill="none" stroke="#68492c" stroke-width="3"/><text x="16" y="36">SYNTHETIC-B-ONLY</text></svg>`;
const sharedDocumentId = "document-synthetic-same-id-sc03b";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
});
let page = null;

try {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 720 } });
  page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(`page: ${error.message}`));

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.hydrationStatus === "ready" && state.persistenceHydrated;
  });

  const readState = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return {
      projectId: state.job.id,
      projectName: state.job.name,
      jobRevision: state.job.revision,
      lastSavedJobRevision: state.lastSavedJobRevision,
      persistenceError: state.persistenceError,
      hydrationStatus: state.hydrationStatus,
      persistenceHydrated: state.persistenceHydrated,
      persistenceRecoveryBlocked: state.persistenceRecoveryBlocked,
      documents: state.job.documents.map((revision) => ({ ...revision })),
      activeProjectId: state.activePlanProjectId,
      activePlan: state.activePlanBinary
        ? {
            documentId: state.activePlanBinary.documentId,
            name: state.activePlanBinary.name,
            sha256: state.activePlanBinary.sha256,
            bytesText: new TextDecoder().decode(state.activePlanBinary.bytes),
          }
        : null,
    };
  });
  const waitForState = (expected) => page.waitForFunction(async (condition) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return (!condition.projectId || state.job.id === condition.projectId)
      && (!condition.projectName || state.job.name === condition.projectName)
      && (!condition.projectIdDifferent || state.job.id !== condition.projectIdDifferent)
      && (!condition.activeProjectId || state.activePlanProjectId === condition.activeProjectId)
      && (!condition.activePlan || state.activePlanBinary !== null);
  }, expected);
  const waitForSavedJob = () => page.waitForFunction(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.lastSavedJobRevision === state.job.revision && state.persistenceError === null;
  });

  const firstProjectId = (await readState()).projectId;
  const [firstChooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Open drawing", exact: true }).click(),
  ]);
  await firstChooser.setFiles({
    name: "Synthetic-Project-A.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(svgA),
  });
  await waitForState({ activeProjectId: firstProjectId, activePlan: true });
  await waitForSavedJob();
  const first = await readState();
  const firstRevision = first.documents.find((revision) => revision.id === first.activePlan?.documentId);
  assert.ok(firstRevision, "the first synthetic drawing should be registered on Project A");
  assert.equal(first.activePlan?.bytesText, svgA, "Project A should expose its own uploaded source bytes");
  evidence.checks.push({
    id: "synthetic-import-project-a",
    pass: true,
    projectId: first.projectId,
    documentId: firstRevision.id,
    sourceSha256: firstRevision.sha256,
  });
  await page.screenshot({ path: join(root, "synthetic-project-a.png"), fullPage: false });

  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.getByLabel("New project name").fill("Synthetic Project B");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await waitForState({ projectName: "Synthetic Project B", projectIdDifferent: firstProjectId });
  const secondProjectId = (await readState()).projectId;

  const second = await page.evaluate(async ({ documentId, sourceText }) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { inspectPlanBytes } = await import("/src/studio/documents.ts");
    const imported = await inspectPlanBytes({
      name: "Synthetic-Project-B.svg",
      bytes: new TextEncoder().encode(sourceText),
      source: "web",
    });
    imported.revision.id = documentId;
    imported.binary.documentId = documentId;
    await useStudio.getState().importPlan(imported);
    const state = useStudio.getState();
    return {
      projectId: state.job.id,
      projectName: state.job.name,
      documents: state.job.documents.map((revision) => ({ ...revision })),
      activeProjectId: state.activePlanProjectId,
      activePlan: state.activePlanBinary
        ? {
            documentId: state.activePlanBinary.documentId,
            name: state.activePlanBinary.name,
            sha256: state.activePlanBinary.sha256,
            bytesText: new TextDecoder().decode(state.activePlanBinary.bytes),
          }
        : null,
    };
  }, { documentId: firstRevision.id, sourceText: svgB });
  const secondRevision = second.documents.find((revision) => revision.id === firstRevision.id);
  assert.equal(second.projectId, secondProjectId, "the second source belongs to Project B");
  assert.notEqual(second.projectId, first.projectId, "project identities must differ");
  assert.ok(secondRevision, "the second project should accept the same document ID");
  assert.equal(secondRevision.id, firstRevision.id, "the fixture must reuse the same document ID");
  assert.notEqual(secondRevision.sha256, firstRevision.sha256, "same ID across projects must retain different source hashes");
  assert.equal(second.activeProjectId, second.projectId, "the active bytes must be scoped to Project B");
  assert.equal(second.activePlan?.bytesText, svgB, "Project B should expose only its own source bytes");
  await waitForSavedJob();

  const scopedRead = await page.evaluate(async ({ firstProjectId, secondProjectId, firstRevision, secondRevision }) => {
    const { createBrowserPlanStore } = await import("/src/studio/documents.ts");
    const plans = createBrowserPlanStore();
    const [a, b] = await Promise.all([
      plans.get(firstProjectId, firstRevision),
      plans.get(secondProjectId, secondRevision),
    ]);
    return {
      a: a ? new TextDecoder().decode(new Uint8Array(a.bytes)) : null,
      b: b ? new TextDecoder().decode(new Uint8Array(b.bytes)) : null,
    };
  }, {
    firstProjectId,
    secondProjectId,
    firstRevision,
    secondRevision,
  });
  assert.deepEqual(scopedRead, { a: svgA, b: svgB }, "composite project/document storage must keep both same-ID sources separate");
  evidence.checks.push({
    id: "same-document-id-isolated-by-project",
    pass: true,
    projectIds: [first.projectId, second.projectId],
    documentId: firstRevision.id,
    sourceHashes: [firstRevision.sha256, secondRevision.sha256],
  });

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor();
  await page.getByText("Synthetic Project B", { exact: true }).first().waitFor();
  const afterReload = await readState();
  await page.screenshot({ path: join(root, "synthetic-project-b-after-reload.png"), fullPage: false });
  assert.equal(afterReload.projectId, second.projectId, "reload should keep Project B selected");
  assert.equal(afterReload.activeProjectId, second.projectId, "reload should restore bytes for the selected project");
  assert.equal(afterReload.activePlan?.bytesText, svgB, "reload should restore Project B's matching bytes");
  evidence.checks.push({ id: "reload-restores-selected-project-source", pass: true, projectId: afterReload.projectId });

  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Export Portable Archive/ }).click(),
  ]);
  const archivePath = await download.path();
  assert.ok(archivePath, "the synthetic project archive should download");
  await page.getByRole("status").filter({ hasText: "Archive prepared for Synthetic Project B" }).waitFor();
  evidence.checks.push({ id: "portable-archive-exported", pass: true, filename: download.suggestedFilename() });

  const firstRow = page.locator(`li[data-project-id="${first.projectId}"]`);
  await firstRow.getByRole("button", { name: "Open", exact: true }).click();
  await waitForState({ projectId: first.projectId, activePlan: true });
  const beforeRestore = await readState();
  assert.equal(beforeRestore.activePlan?.bytesText, svgA, "switching back should restore Project A's distinct source");
  const archiveInput = page.getByLabel("Import portable archive file");
  await archiveInput.setInputFiles(archivePath);
  await page.getByText("Archive verified. Review the restore impact before replacing saved work.").waitFor();
  await page.getByRole("button", { name: "Review restore impact", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Integrity review complete. Workspace unchanged." }).waitFor();
  const snapshotStatus = await page.locator(".restore-review-result").innerText();
  assert.match(snapshotStatus, /Integrity review complete/);
  await page.screenshot({ path: join(root, "synthetic-restore-review.png"), fullPage: false });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: "Restore this snapshot and reload", exact: true }).click(),
  ]);
  await page.getByRole("heading", { name: "Restore project", exact: true }).waitFor();
  await page.getByText("Restored project and original files verified. Open the workspace to continue.", { exact: true }).waitFor();
  await page.screenshot({ path: join(root, "synthetic-restore-complete.png"), fullPage: false });
  await page.getByRole("button", { name: "Open workspace", exact: true }).click();
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor();
  await page.getByText("Synthetic Project B", { exact: true }).first().waitFor();
  const afterRestore = await readState();
  assert.equal(afterRestore.projectId, second.projectId, "restore should make the archive's project active");
  assert.equal(afterRestore.activeProjectId, second.projectId, "restored plan bytes should belong to the restored project");
  assert.equal(afterRestore.activePlan?.documentId, firstRevision.id, "restore should retain the shared synthetic document ID");
  assert.equal(afterRestore.activePlan?.bytesText, svgB, "restore should recover Project B's source rather than Project A's same-ID source");
  evidence.checks.push({ id: "archive-restore-keeps-source-project-bound", pass: true, projectId: afterRestore.projectId, documentId: afterRestore.activePlan?.documentId });

  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.locator(`li[data-project-id="${first.projectId}"]`).getByRole("button", { name: "Open", exact: true }).click();
  await waitForState({ projectId: first.projectId, activePlan: true });
  await page.getByRole("button", { name: "Project", exact: true }).waitFor();
  await page.getByText("New project", { exact: true }).first().waitFor();
  const finalA = await readState();
  assert.equal(finalA.activePlan?.documentId, firstRevision.id);
  assert.equal(finalA.activePlan?.bytesText, svgA, "Project A should remain intact after restoring Project B");
  evidence.checks.push({ id: "sibling-project-survives-restore", pass: true, projectId: finalA.projectId, documentId: finalA.activePlan?.documentId });
  await page.screenshot({ path: join(root, "synthetic-project-switch-final.png"), fullPage: false });

  assert.deepEqual(evidence.browserErrors, [], "the browser should not log console or page errors");
  evidence.checks.push({ id: "browser-errors", pass: true, count: 0 });
  evidence.result = "PASS";
  evidence.finalState = {
    projectA: { id: first.projectId, documentId: firstRevision.id, sha256: firstRevision.sha256 },
    projectB: { id: second.projectId, documentId: secondRevision.id, sha256: secondRevision.sha256 },
    restoredProject: afterRestore.projectId,
    preservedProjectA: finalA.projectId,
  };
  writeFileSync(join(root, "browser-acceptance.json"), `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify(evidence, null, 2));
  await context.close();
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (page) {
    evidence.failureUrl = page.url();
    await page.screenshot({ path: join(root, "synthetic-restore-failure.png"), fullPage: false }).catch(() => {});
  }
  writeFileSync(join(root, "browser-acceptance.json"), `${JSON.stringify(evidence, null, 2)}\n`);
  console.error(JSON.stringify(evidence, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
