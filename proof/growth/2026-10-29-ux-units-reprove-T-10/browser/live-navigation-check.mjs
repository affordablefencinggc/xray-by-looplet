// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-T-10/browser/live-navigation-check.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-18-audit-to-az/evidence-sc-04c-source-region-live-20261019/live-navigation-check.mjs. Changes: output folder, viewport and app URL come from OUT, VW/VH and BASE; installed Chrome instead of Edge. Nothing else changed.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const output = resolve(process.env.OUT);
mkdirSync(output, { recursive: true });
const startedAt = new Date().toISOString();
const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const checkout = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const labels = ["Synthetic source page 1", "Synthetic source page 2", "Synthetic source page 3"];
for (const [index, label] of labels.entries()) {
  const page = pdf.addPage([612, 792]);
  page.drawText(label, { x: 54, y: 738, size: 16, font, color: rgb(0.12, 0.16, 0.2) });
  page.drawRectangle({ x: 74 + index * 6, y: 160 + index * 10, width: 460, height: 440, borderColor: rgb(0.28, 0.36, 0.39), borderWidth: 2 });
  page.drawLine({ start: { x: 95, y: 450 }, end: { x: 510, y: 450 }, thickness: 1, color: rgb(0.48, 0.58, 0.59) });
  page.drawText(`TEST FIXTURE ${index + 1} · NOT A CUSTOMER DRAWING`, { x: 100, y: 120, size: 10, font, color: rgb(0.35, 0.4, 0.43) });
}
const pdfBytes = await pdf.save();
const sourceSha256 = createHash("sha256").update(pdfBytes).digest("hex");

const browser = await chromium.launch({ headless: true, channel: "chrome" });
const context = await browser.newContext({ viewport: { width: Number(process.env.VW), height: Number(process.env.VH) }, deviceScaleFactor: 1 });
const page = await context.newPage();
const browserErrors = [];
page.on("pageerror", error => browserErrors.push(error.message));
page.on("console", message => { if (message.type() === "error") browserErrors.push(message.text()); });
page.on("requestfailed", request => browserErrors.push(`request failed: ${request.url()} (${request.failure()?.errorText ?? "unknown"})`));

try {
  const response = await page.goto(process.env.BASE, { waitUntil: "domcontentloaded" });
  if (response?.status() !== 200) throw new Error(`Workbench returned HTTP ${response?.status() ?? "no response"}`);
  await page.waitForFunction(() => document.querySelector(".workbench")?.dataset.hydrationStatus === "ready");

  const setup = await page.evaluate(async ({ bytesBase64, sourceSha256 }) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { inspectPlanBytes } = await import("/src/studio/documents.ts");
    const { createDefaultJob, createGateSpecification, createNewRunSpecification, createReviewDecision, fencingJobSchema } = await import("/src/studio/domain.ts");
    const { createUnverifiedCalibration } = await import("/src/studio/calibration.ts");
    await useStudio.getState().hydratePersistence();
    const binary = Uint8Array.from(atob(bytesBase64), character => character.charCodeAt(0));
    const imported = await inspectPlanBytes({ name: "Synthetic-T10-Three-Sheet-Set.pdf", bytes: binary, source: "web" }, "2026-10-19T00:00:00.000Z");
    if (imported.revision.pageCount !== 3 || imported.revision.sha256 !== sourceSha256) throw new Error("Synthetic three-page source identity check failed");
    await useStudio.getState().importPlan(imported);
    const state = useStudio.getState();
    const importedJob = structuredClone(state.job);
    const documentId = importedJob.activeDocumentId;
    if (!documentId) throw new Error("Synthetic document did not become active");
    const job = createDefaultJob("2026-10-19T00:00:00.000Z");
    job.documents = importedJob.documents;
    job.activeDocumentId = documentId;
    job.name = "Synthetic T-10 verification project";
    job.runs = [{
      id: "synthetic-run-page-1", revision: 1, sourceRef: { documentId, sourceSha256 }, sheet: 0, label: "Synthetic boundary run",
      points: [{ x: 110, y: 250 }, { x: 510, y: 250 }], lengthM: 40,
      specification: createNewRunSpecification(job), photoIds: [], review: createReviewDecision(),
    }];
    job.gates = [{
      ...createGateSpecification(), id: "synthetic-gate-page-2", revision: 1, sourceRef: { documentId, sourceSha256 }, sheet: 1,
      label: "Synthetic access gate", point: { x: 300, y: 350 }, runId: null, photoIds: [], review: createReviewDecision(),
    }];
    job.annotations = [
      { id: "synthetic-area-page-2", kind: "area", label: "Synthetic slab area", value: 0, unit: "m²", sheet: 1,
        points: [{ x: 130, y: 210 }, { x: 250, y: 210 }, { x: 250, y: 360 }, { x: 130, y: 360 }], documentId, sourceSha256, coordinateSpace: "source-page-v1" },
      { id: "synthetic-sketch-page-3", kind: "sketch", label: "Synthetic service route", value: 0, unit: "m", sheet: 2,
        points: [{ x: 120, y: 500 }, { x: 420, y: 500 }], documentId, sourceSha256, coordinateSpace: "source-page-v1" },
      { id: "synthetic-marker-page-3", kind: "marker", label: "Synthetic marker", value: 1, unit: "ea", sheet: 2,
        points: [{ x: 430, y: 300 }], documentId, sourceSha256, coordinateSpace: "source-page-v1" },
    ];
    // A blank/default calibration is legacy-unverified, which correctly blocks
    // old geometry from being drawn over a different source. This synthetic
    // fixture explicitly uses source-page coordinates on every sheet.
    job.calibrations = Array.from({ length: 3 }, (_, sheet) => ({
      ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1",
    }));
    const validation = fencingJobSchema.safeParse(job);
    if (!validation.success) throw new Error(`Synthetic project fixture failed schema validation: ${JSON.stringify(validation.error.issues)}`);
    const markups = [
      { id: "synthetic-run-page-1", kind: "length", label: "Synthetic boundary run", value: 40, unit: "m", sheet: 0, points: [{ x: 110, y: 250 }, { x: 510, y: 250 }] },
      { id: "synthetic-gate-page-2", kind: "count", label: "Synthetic access gate", value: 1, unit: "ea", sheet: 1, points: [{ x: 300, y: 350 }] },
      ...job.annotations,
    ];
    useStudio.setState({ job, markups, currentCalibration: job.calibrations[0], activePlanProjectId: job.id, pane: "measure", sheet: 0, multiSelectedIds: [], selectedRunId: null, selectedGateId: null, selectedAreaId: null,
      sourceFocusRequest: null, sourceFocusOutcome: null, projectWriteStale: false, persistenceRecoveryBlocked: false,
      assetReadiness: { document: { state: "ready", message: null }, photos: {} } });
    return { projectId: job.id, documentId, sourceSha256, pageCount: job.documents.find(document => document.id === documentId)?.pageCount, pane: useStudio.getState().pane };
  }, { bytesBase64: Buffer.from(pdfBytes).toString("base64"), sourceSha256 });

  await page.locator(".measure-document-preview").waitFor({ state: "visible" });
  await page.waitForFunction(() => document.querySelector(".measure-document-preview")?.dataset.sourceReady === "true", null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll(".takeoff-source-link").length === 6, null, { timeout: 15000 });
  await page.waitForFunction(() => !document.querySelector('[data-project-save="unsaved"]'), null, { timeout: 10000 });
  await page.screenshot({ path: resolve(output, "source-links-before-navigation.png"), fullPage: false });

  const cases = [
    { type: "run", id: "synthetic-run-page-1", name: "Synthetic boundary run", page: 0, selected: "selectedRunId" },
    { type: "gate", id: "synthetic-gate-page-2", name: "Synthetic access gate", page: 1, selected: "selectedGateId" },
    { type: "area", id: "synthetic-area-page-2", name: "Synthetic slab area", page: 1, selected: "selectedAreaId" },
    { type: "perimeter", id: "synthetic-area-page-2", name: "Synthetic slab area perimeter", page: 1, selected: "selectedAreaId" },
    { type: "sketch", id: "synthetic-sketch-page-3", name: "Synthetic service route", page: 2, selected: "multiSelectedIds" },
    { type: "marker", id: "synthetic-marker-page-3", name: "Synthetic marker", page: 2, selected: "multiSelectedIds" },
  ];
  const results = [];
  let previousRegionKey = null;
  for (const item of cases) {
    const button = page.getByRole("button", { name: `Open source page ${item.page + 1} region for ${item.name}`, exact: true });
    await button.waitFor({ state: "visible" });
    const before = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const state = useStudio.getState();
      return { sheet: state.sheet, zoom: state.zoom2d, pan: state.pan2d, previousOutcomeId: state.sourceFocusOutcome?.requestId ?? null };
    });
    await button.click();
    await page.waitForFunction(async ({ targetPage, previousOutcomeId }) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const state = useStudio.getState();
      return state.sheet === targetPage && state.sourceFocusOutcome?.result === "focused" &&
        Boolean(state.sourceFocusOutcome.requestId) && state.sourceFocusOutcome.requestId !== previousOutcomeId;
    }, { targetPage: item.page, previousOutcomeId: before.previousOutcomeId }, { timeout: 12000 });
    const expectedStatus = `Showing source region on page ${item.page + 1} · current revision verified.`;
    await page.waitForFunction((text) => document.querySelector(".takeoff-source-status")?.textContent?.trim() === text, expectedStatus, { timeout: 5000 });
    await page.waitForFunction(() => {
      const preview = document.querySelector(".measure-document-preview");
      if (!preview) return false;
      const rect = preview.getBoundingClientRect();
      return rect.top >= 120 && rect.top < 220 && rect.bottom <= innerHeight - 80;
    }, null, { timeout: 8000 });
    const after = await page.evaluate(async ({ selectionField, entityId }) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const state = useStudio.getState();
      const selected = selectionField === "multiSelectedIds" ? state.multiSelectedIds.includes(entityId) : state[selectionField] === entityId;
      return {
        sheet: state.sheet,
        sourceFocusOutcome: state.sourceFocusOutcome,
        selected,
        zoom: state.zoom2d,
        pan: state.pan2d,
      };
    }, { selectionField: item.selected, entityId: item.id });
    const status = await page.locator(".takeoff-source-status").textContent().catch(() => "");
    const pageTitle = await page.locator(".measure-document-preview .document-preview-page").textContent().catch(() => null);
    const selectionOverlay = await page.locator('.measure-document-preview canvas[aria-label="Plan drawing canvas"]').evaluate(async canvas => {
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Source overlay canvas has no 2D context");
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let orangePixels = 0;
      let visiblePixels = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset] > 210 && pixels[offset + 1] > 120 && pixels[offset + 1] < 210 && pixels[offset + 2] < 80 && pixels[offset + 3] > 0) orangePixels++;
        if (pixels[offset + 3] > 0) visiblePixels++;
      }
      const { useStudio } = await import("/src/studio/store.ts");
      const state = useStudio.getState();
      return { orangePixels, visiblePixels, canvasWidth: canvas.width, canvasHeight: canvas.height,
        showMan: state.showMan, selectedRunId: state.selectedRunId, selectedGateId: state.selectedGateId,
        selectedAreaId: state.selectedAreaId, multiSelectedIds: state.multiSelectedIds };
    });
    const previewBounds = await page.locator(".measure-document-preview").evaluate(element => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, sourceReady: element.getAttribute("data-source-ready") };
    });
    if (!after.selected) throw new Error(`${item.type} ${item.id} did not select the linked entity`);
    if (after.sheet !== item.page) throw new Error(`${item.type} opened sheet ${after.sheet + 1}, expected ${item.page + 1}`);
    if (after.sourceFocusOutcome?.result !== "focused" || after.sourceFocusOutcome?.requestId === before.previousOutcomeId) {
      throw new Error(`${item.type} did not finish its new source-focus request: ${JSON.stringify(after.sourceFocusOutcome)}`);
    }
    const regionKey = `${item.page}:${item.id}`;
    const sameRegionAsPrevious = previousRegionKey === regionKey;
    const viewportChanged = after.zoom !== before.zoom || after.pan?.x !== before.pan?.x || after.pan?.y !== before.pan?.y;
    // `focused` is emitted only after the canvas has computed and applied a
    // valid transform. Reusing the same region (area/perimeter) may correctly
    // leave zoom and pan unchanged, so the boolean is recorded rather than
    // treated as the success criterion.
    if (!status?.includes(`Showing source region on page ${item.page + 1} · current revision verified.`)) {
      throw new Error(`${item.type} did not confirm the current source revision: ${status}`);
    }
    if (selectionOverlay.orangePixels < 5) throw new Error(`${item.type} source selection is not visibly painted on the drawing canvas: ${JSON.stringify(selectionOverlay)}`);
    const expectedFocusId = item.type === "perimeter" ? item.id : item.id;
    const highlightedId = await page.locator('.measure-document-preview canvas[aria-label="Plan drawing canvas"]').getAttribute("data-highlighted-entity").catch(() => null);
    if (item.type === "run" || item.type === "area" || item.type === "perimeter") {
      if (highlightedId !== expectedFocusId) throw new Error(`${item.type} source region was not highlighted in the drawing canvas`);
    }
    if (pageTitle !== `Page ${item.page + 1}`) throw new Error(`${item.type} preview shows ${pageTitle}, expected source page ${item.page + 1}`);
    await page.screenshot({ path: resolve(output, `focused-${item.type}-page-${item.page + 1}.png`), fullPage: false });
    results.push({ type: item.type, entityId: item.id, expectedPage: item.page + 1, actualSheet: after.sheet + 1, selected: after.selected,
      sourceFocusOutcome: after.sourceFocusOutcome, sourceRevisionStatus: status, viewportChanged, sameRegionAsPrevious, zoom: after.zoom, pan: after.pan,
      highlightedId, selectionOverlay, previewPageIndex: pageTitle, previewBounds });
    previousRegionKey = regionKey;
  }

  await page.setViewportSize({ width: Number(process.env.VW), height: Number(process.env.VH) }); // was a 1024x768 resize; each run now stays at its own size
  await page.locator(".measure-document-preview").scrollIntoViewIfNeeded();
  const tablet = await page.evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    linkCount: document.querySelectorAll(".takeoff-source-link").length,
    measureWidth: document.querySelector(".measure-workspace")?.scrollWidth ?? null,
    measureClientWidth: document.querySelector(".measure-workspace")?.clientWidth ?? null,
  }));
  if (tablet.documentWidth > tablet.viewportWidth || tablet.measureWidth > tablet.measureClientWidth + 1 || tablet.linkCount !== 6) {
    throw new Error(`Tablet layout or link visibility failed: ${JSON.stringify(tablet)}`);
  }
  await page.screenshot({ path: resolve(output, "tablet-last-region.png"), fullPage: false });
  if (browserErrors.length) throw new Error(`Browser errors: ${browserErrors.join(" | ")}`);

  const report = {
    result: "PASS", startedAt, completedAt: new Date().toISOString(), checkout: { root: checkout, branch, head },
    route: process.env.BASE, syntheticFixture: "Synthetic-T10-Three-Sheet-Set.pdf", sourceSha256,
    documentId: setup.documentId, pageCount: setup.pageCount, fixtureProjectId: setup.projectId,
    fixtureIsolation: "fresh synthetic project, generated three-page PDF, source-page-v1 geometry; no customer or previously persisted project data",
    browserErrors, links: results,
    tablet,
  };
  writeFileSync(resolve(output, "browser-results.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  const report = { result: "FAIL", startedAt, completedAt: new Date().toISOString(), checkout: { root: checkout, branch, head }, browserErrors, error: error instanceof Error ? error.stack : String(error) };
  writeFileSync(resolve(output, "browser-results.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stderr.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
