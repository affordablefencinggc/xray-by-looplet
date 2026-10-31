import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => /^https?:/.test(arg)) ?? "http://127.0.0.1:8133/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "i10-external-references.red.json" : "i10-external-references.json");
const sourcePaths = [
  "src/studio/architect/model.ts",
  "src/studio/architect/externalReferences.ts",
  "src/studio/architect/ArchitectExternalReferences.tsx",
  "src/studio/architect/ArchitectCadExchange.tsx",
  "src/studio/architect/ArchitectWorkspace.tsx",
  "src/studio/architect/ArchitectSheets.tsx",
  "src/studio/architect/externalReferences.css",
  "src/studio/architect/ArchitectCadExchange.scope.test.ts",
  "src/studio/persistence/adversarialCancelFiles.test.ts",
];
const evidence = makeEvidence({
  schema: "xray.i10.external-references/v1",
  baseUrl,
  mode: red ? "expected-red" : "green",
  repoRoot,
  sourcePaths,
});
const shot = shotWriter({ packageDir, evidence, red, redDir: "runs-red-stale-check-broken" });
const dxf = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n0\nEOF\n";
const viewRuns = [...viewports, { name: "phone-390x844", width: 390, height: 844 }];
let browser = await chromium.launch({ headless: true });
evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
let failure = null;
const redFailures = [];

async function openWorkspaceWithoutReplacingDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
  await page.waitForTimeout(900);
}

async function loadReference(page, name) {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Link external source", { exact: true }).click(),
  ]);
  await chooser.setFiles({ name, mimeType: "application/dxf", buffer: Buffer.from(dxf) });
}

async function corruptStoredBytes(page, documentId) {
  return page.evaluate(async (docId) => {
    const jobId = (await import("/src/studio/store.ts")).useStudio.getState().job.id;
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("xray-plan-content-v1", 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("projectDocuments", "readwrite");
      const store = transaction.objectStore("projectDocuments");
      const request = store.get([jobId, docId]);
      request.onsuccess = () => {
        const row = request.result;
        if (!row) return reject(new Error("The linked source row was not found for the tamper fixture."));
        const bytes = new Uint8Array(row.bytes);
        bytes[bytes.length - 1] ^= 1;
        row.bytes = bytes.buffer;
        store.put(row);
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error("The tamper fixture was aborted."));
    });
    db.close();
    return { jobId, documentId: docId };
  }, documentId);
}

for (const vp of viewRuns) {
  const errors = [];
  const run = { name: vp.name, viewport: vp, steps: [] };
  evidence.runs.push(run);
  const step = (name, detail, ok = true) => {
    run.steps.push({ name, ok, detail: clean(detail).slice(0, 900) });
    if (!ok) throw Error(`${vp.name}: ${name}: ${clean(detail).slice(0, 400)}`);
  };
  let context = null;
  let page = null;
  try {
    ({ context, page } = await boot(browser, vp, baseUrl, errors));
    await openDesignWorkspace(page);
    const panel = page.locator("section.arch-external-references");
    await panel.waitFor({ timeout: 30000 });
    await panel.scrollIntoViewIfNeeded();
    await loadReference(page, "Synthetic-External-CAD-Reference.dxf");
    const status = panel.locator(".arch-external-status").first();
    await status.waitFor({ timeout: 60000 });
    await page.waitForFunction(() => {
      const value = document.querySelector("section.arch-external-references .arch-external-status")?.textContent?.trim().toLowerCase();
      return value === "present";
    }, null, { timeout: 60000 });
    const linked = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { architectKey } = await import("/src/studio/architect/persistence.ts");
      const job = useStudio.getState().job;
      const saved = JSON.parse(localStorage.getItem(architectKey(job.id)) ?? "null");
      return { projectId: job.id, reference: saved?.externalReferences?.[0] ?? null, savedDesign: !!saved };
    });
    step("link-stores-the-exact-file-revision-in-the-design", JSON.stringify(linked), !!linked.reference?.revision?.sha256 && linked.reference.sizeBytes === Buffer.byteLength(dxf) && linked.savedDesign);
    step("stored-original-is-verified", clean(await panel.innerText()), /Synthetic-External-CAD-Reference\.dxf/.test(await panel.innerText()) && /present/i.test(await panel.innerText()));
    await panel.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-source-linked-and-current.png", "linked original and saved SHA-256 revision are current", panel);

    // Reload proves the record and the original bytes survive a page lifecycle.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await openWorkspaceWithoutReplacingDesign(page);
    const reloadedPanel = page.locator("section.arch-external-references");
    await reloadedPanel.waitFor({ timeout: 30000 });
    await reloadedPanel.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector("section.arch-external-references .arch-external-status")?.textContent?.trim().toLowerCase() === "present", null, { timeout: 60000 });
    const afterReload = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { architectKey } = await import("/src/studio/architect/persistence.ts");
      const project = JSON.parse(localStorage.getItem(architectKey(useStudio.getState().job.id)) ?? "null");
      return project?.externalReferences?.map((item) => ({ id: item.id, sourceId: item.revision.id, sha256: item.revision.sha256 })) ?? [];
    });
    step("reload-retains-the-linked-source-record-and-verified-bytes", JSON.stringify(afterReload), afterReload.length === 1 && afterReload[0].id === linked.reference.id && afterReload[0].sha256 === linked.reference.revision.sha256);

    if (vp.name === "desktop-1280x800" && !red) {
      const mvaSource = readFileSync("C:/Users/danie/.codex/skills/multi-view-audit/inject.js", "utf8");
      const injected = await page.evaluate((source) => (0, eval)(source), mvaSource);
      step("multi-view-audit-overlay-injected", injected, /Phone/.test(injected));
      await page.evaluate(() => window.__mva.moveTo(920, 14));
      const phoneFrame = page.frameLocator('iframe[title="Multi-view audit device frame"]');
      await page.waitForTimeout(3500);
      const phoneText = clean(await phoneFrame.locator("body").innerText());
      const phoneOverflow = await phoneFrame.locator("html").evaluate((el) => ({ width: el.clientWidth, scrollWidth: el.scrollWidth }));
      step("mva-phone-frame-rendered-and-inspected", `${JSON.stringify(phoneOverflow)} | ${phoneText.slice(0, 240)}`, phoneText.length > 0 && phoneOverflow.scrollWidth <= phoneOverflow.width);
      const mvaReadonly = /Project is currently open in another window/i.test(phoneText);
      evidence.multiViewSessionGuard = mvaReadonly ? "same-origin phone frame is read-only because it shares the live project's single-writer lock; direct phone viewport is checked separately" : "phone frame rendered without the project read-only notice";
      await shot(page, "multi-view", "desktop-with-phone-frame.png", "1280x800 desktop with the same design in the 390x844 phone frame");
      await page.evaluate(() => { window.__mva.tablet(); window.__mva.moveTo(748, 14); });
      await page.waitForTimeout(3500);
      const tabletText = clean(await phoneFrame.locator("body").innerText());
      const tabletOverflow = await phoneFrame.locator("html").evaluate((el) => ({ width: el.clientWidth, scrollWidth: el.scrollWidth }));
      step("mva-tablet-frame-rendered-and-inspected", `${JSON.stringify(tabletOverflow)} | ${tabletText.slice(0, 240)}`, tabletText.length > 0 && tabletOverflow.scrollWidth <= tabletOverflow.width);
      await shot(page, "multi-view", "desktop-with-tablet-frame.png", "1280x800 desktop with the same design in the 820x1180 tablet frame");
      await page.evaluate(() => window.__mva.close());
    }

    // A real pointer click downloads the current sheet PDF while the linked source is intact.
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click();
    const pdfButton = page.getByRole("button", { name: "Export sheet as PDF", exact: true });
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), pdfButton.click()]);
    const pdfPath = await download.path();
    const pdfBytes = readFileSync(pdfPath);
    step("current-reference-allows-sheet-pdf-export", `${download.suggestedFilename()} ${pdfBytes.subarray(0, 5).toString("ascii")} ${pdfBytes.length} bytes`, pdfBytes.subarray(0, 5).toString("ascii") === "%PDF-" && pdfBytes.length > 1000);

    const sheetPanel = page.locator("fieldset.arch-sheet-layout");
    const issueSet = sheetPanel.locator("details.arch-issue-set");
    if (!(await issueSet.evaluate((element) => element.open))) await issueSet.locator("summary").click();
    const firstSheet = issueSet.locator("ol.arch-issue-list li input[type=checkbox]").first();
    if (!(await firstSheet.isChecked())) await firstSheet.check();
    await issueSet.getByLabel("Issue purpose", { exact: true }).fill("For tender - external references verified");
    await issueSet.getByRole("button", { name: "Review issue", exact: true }).click();
    const issueReview = issueSet.locator('[aria-label="Review drawing issue"]');
    await issueReview.waitFor({ timeout: 30000 });
    const [issueDownload] = await Promise.all([
      page.waitForEvent("download", { timeout: 60000 }),
      issueReview.getByRole("button", { name: "Export issue PDF", exact: true }).click(),
    ]);
    const issuePdf = readFileSync(await issueDownload.path());
    const issuedCount = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { architectKey } = await import("/src/studio/architect/persistence.ts");
      return JSON.parse(localStorage.getItem(architectKey(useStudio.getState().job.id)) ?? "null")?.issues?.length ?? 0;
    });
    step("current-reference-allows-issue-pdf-and-records-issue", `${issueDownload.suggestedFilename()} ${issuePdf.subarray(0, 5).toString("ascii")} · issues=${issuedCount}`, issuePdf.subarray(0, 5).toString("ascii") === "%PDF-" && issuedCount === 1);

    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    const livePanel = page.locator("section.arch-external-references");
    await livePanel.waitFor({ timeout: 30000 });
    await livePanel.scrollIntoViewIfNeeded();
    const corrupted = await corruptStoredBytes(page, linked.reference.revision.id);
    await livePanel.getByRole("button", { name: "Check again", exact: true }).click();
    await page.waitForFunction(
      (expected) => document.querySelector("section.arch-external-references .arch-external-status")?.textContent?.trim().toLowerCase() === expected,
      red ? "present" : "stale",
      { timeout: 60000 },
    );
    const staleText = await livePanel.innerText();
    const stale = /stale/i.test(staleText);
    step("changed-bytes-are-reported-stale", `${JSON.stringify(corrupted)} | ${staleText}`, stale);
    if (red) {
      await livePanel.scrollIntoViewIfNeeded();
      await shot(page, vp.name, "red-at-stale-check.png", "broken hash guard says corrupted bytes are still present", livePanel);
      throw Error(`${vp.name}: expected stale source status after stored byte corruption, got ${clean(staleText).slice(-300)}`);
    }

    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click();
    const stalePdf = page.waitForEvent("download", { timeout: 1800 }).then(() => true).catch(() => false);
    await page.getByRole("button", { name: "Export sheet as PDF", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: /Cannot export or issue this design/ }).waitFor({ timeout: 30000 });
    const downloadedStalePdf = await stalePdf;
    const refusal = clean(await page.getByRole("alert").filter({ hasText: /Cannot export or issue this design/ }).innerText());
    step("stale-source-blocks-pdf-without-a-download", `${refusal} | download=${downloadedStalePdf}`, !downloadedStalePdf && /Synthetic-External-CAD-Reference\.dxf is stale/.test(refusal));

    const staleIssueSet = page.locator("details.arch-issue-set");
    if (!(await staleIssueSet.evaluate((element) => element.open))) await staleIssueSet.locator("summary").click();
    const staleIssueCheckbox = staleIssueSet.locator("ol.arch-issue-list li input[type=checkbox]").first();
    if (!(await staleIssueCheckbox.isChecked())) await staleIssueCheckbox.check();
    await staleIssueSet.getByLabel("Issue purpose", { exact: true }).fill("For construction - stale source fixture");
    await staleIssueSet.getByRole("button", { name: "Review issue", exact: true }).click();
    const staleReview = staleIssueSet.locator('[aria-label="Review drawing issue"]');
    await staleReview.waitFor({ timeout: 30000 });
    const issueCountBeforeRefusal = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { architectKey } = await import("/src/studio/architect/persistence.ts");
      return JSON.parse(localStorage.getItem(architectKey(useStudio.getState().job.id)) ?? "null")?.issues?.length ?? 0;
    });
    const staleIssueDownload = page.waitForEvent("download", { timeout: 1800 }).then(() => true).catch(() => false);
    await staleReview.getByRole("button", { name: "Export issue PDF", exact: true }).click();
    const issueRefusal = await page.getByRole("alert").filter({ hasText: /Cannot export or issue this design/ }).last().innerText();
    const downloadedIssue = await staleIssueDownload;
    const issueCountAfterRefusal = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { architectKey } = await import("/src/studio/architect/persistence.ts");
      return JSON.parse(localStorage.getItem(architectKey(useStudio.getState().job.id)) ?? "null")?.issues?.length ?? 0;
    });
    step("stale-source-blocks-issue-pdf-without-recording-an-issue", `${clean(issueRefusal)} | download=${downloadedIssue} | issues=${issueCountBeforeRefusal}->${issueCountAfterRefusal}`, !downloadedIssue && issueCountAfterRefusal === issueCountBeforeRefusal && /is stale/.test(issueRefusal));
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await openWorkspaceWithoutReplacingDesign(page);
    const repairPanel = page.locator("section.arch-external-references");
    await repairPanel.waitFor({ timeout: 30000 });
    await page.waitForFunction(() => document.querySelector("section.arch-external-references .arch-external-status")?.textContent?.trim().toLowerCase() === "stale", null, { timeout: 60000 });
    await shot(page, vp.name, "02-stale-source-blocks-export.png", "after reload the byte-tampered source remains visibly stale, with exports and issue creation blocked", repairPanel);
    const [repairChooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      repairPanel.getByText("Verify / relink / reload", { exact: true }).click(),
    ]);
    await repairChooser.setFiles({ name: "Synthetic-External-CAD-Reference.dxf", mimeType: "application/dxf", buffer: Buffer.from(dxf) });
    await page.waitForFunction(() => document.querySelector("section.arch-external-references .arch-external-status")?.textContent?.trim().toLowerCase() === "present", null, { timeout: 60000 });
    const repaired = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { architectKey } = await import("/src/studio/architect/persistence.ts");
      const project = JSON.parse(localStorage.getItem(architectKey(useStudio.getState().job.id) ?? "null") ?? "null");
      return { reference: project?.externalReferences?.[0] ?? null, notice: document.querySelector("section.arch-external-references .arch-note")?.textContent ?? "" };
    });
    const repairedStatus = clean(await repairPanel.innerText());
    step(
      "exact-relink-repairs-stale-bytes-and-retains-the-saved-hash",
      JSON.stringify({ ...repaired, status: repairedStatus }),
      repaired.reference?.revision?.sha256 === linked.reference.revision.sha256 &&
        repaired.reference?.revision?.id !== linked.reference.revision.id &&
        /Repaired the stored/.test(repaired.notice) && /Present/.test(repairedStatus),
    );
    await shot(page, vp.name, "03-exact-relink-repairs-source.png", "selecting the exact original stores a verified source revision and restores the current status", repairPanel);

    const directOverflow = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
    step("viewport-has-no-horizontal-overflow", JSON.stringify(directOverflow), directOverflow.scrollWidth <= directOverflow.width + 1);
    const unexpected = errors.filter((error) => !/Failed to load resource|plan bytes|source bytes|unavailable/i.test(error));
    step("no-unexpected-browser-errors", unexpected.slice(0, 5).join(" | ") || "none", unexpected.length === 0);
    evidence.browserErrors.push(...errors);
  } catch (error) {
    const message = clean(error instanceof Error ? error.message : error);
    if (red && /changed-bytes-are-reported-stale/.test(message)) redFailures.push(vp.name);
    else if (!failure) failure = error;
    if (page) {
      try { await shot(page, vp.name, red ? "red-at-failed-boundary.png" : "failed.png", message); } catch { /* Preserve the original browser failure. */ }
    }
    if (!red && !failure) failure = error;
  } finally {
    await context?.close();
  }
}

if (browser) await browser.close();
if (red) {
  const required = viewRuns.map((vp) => vp.name);
  if (required.some((name) => !redFailures.includes(name)))
    failure = Error(`RED RUN INVALID: expected the stale-check assertion to fail at every viewport; failed as expected at ${redFailures.join(", ") || "none"}.`);
  else evidence.expectedFailures = redFailures;
}
finish(evidence, resultPath, failure);
if (red && !failure) {
  evidence.result = "EXPECTED_RED";
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
}
if (failure) {
  console.error(clean(failure instanceof Error ? failure.message : failure));
  process.exitCode = 1;
} else {
  console.log(red
    ? `I-10 stale-check regression detected at ${redFailures.join(", ")}`
    : `I-10 external references PASS: ${(evidence.walks ?? []).reduce((n, run) => n + run.steps.length, 0)} checks, ${(evidence.screenshots ?? []).length} captures`);
}
