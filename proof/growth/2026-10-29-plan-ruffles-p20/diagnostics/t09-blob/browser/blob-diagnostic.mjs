// DIAGNOSTIC copy (2026-10-29, w-plan) of proof/growth/2026-10-29-wave11-reprove-T-09/browser/browser-check.mjs, for the T-09 "Failed to load resource:
// net::ERR_FILE_NOT_FOUND". Its steps and assertions are T-09's, unchanged; added: an init script that logs every blob: URL created and revoked (with the code
// that did it and whether an <img> still showed it), every <img> that takes a blob: src (when it took it, when it left the page and whether it had finished,
// when it loaded or failed, with listeners on the image itself so a removed image still reports), and every failed blob: request. The fixture is read from the
// wave 11 T-09 package. Run once per output folder: OUT=<folder> VW=834 VH=1112 BASE=http://127.0.0.1:8139/ node <this file>. Not row evidence.
// The copy's own history:
// Re-run copy (2026-10-29, w-lifecycle, B-02 branch) of proof/growth/2026-10-29-wave9-reprove-T-09/browser/browser-check.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-T-09/browser/browser-check.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-19-revision-quantity-comparison/evidence-r4/browser-check.mjs. Changes: fixture from this package (fixture/make-synthetic-ui-fixture.mjs: count markers moved 100 units apart so they are not held as possible duplicates); outputs to OUT; viewport VW/VH and app URL BASE from the environment; installed Chrome; the 390x844 overflow check runs at each run size instead. Assertions otherwise unchanged.
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(readFileSync(resolve(here, "..", "..", "..", "..", "2026-10-29-wave11-reprove-T-09", "fixture", "synthetic-ui-fixture.json"), "utf8"));
const outputPath = resolve(process.env.OUT, "browser-results.json");
const screenshots = {
  desktop: resolve(process.env.OUT, "revision-comparison.png"),
  mobile: resolve(process.env.OUT, "revision-comparison-full.png"),
  mobileTop: resolve(process.env.OUT, "revision-comparison-top.png"),
  mobileBottom: resolve(process.env.OUT, "revision-comparison-bottom.png"),
  measureP1: resolve(process.env.OUT, "review-prior-issue-measure.png"),
};

const evidence = {
  projectId: fixture.expected.projectId,
  drawingId: fixture.expected.drawingId,
  sourceDocumentIds: [fixture.expected.baseDocumentId, fixture.expected.revisedDocumentId],
  assertions: [],
  consoleErrors: [],
  pageErrors: [],
};

function assert(condition, label, details = undefined) {
  if (!condition) throw new Error(`${label}${details === undefined ? "" : `: ${JSON.stringify(details)}`}`);
  evidence.assertions.push({ label, passed: true, ...(details === undefined ? {} : { details }) });
}

const browser = await chromium.launch({ headless: true, channel: "chrome" });
const context = await browser.newContext({ viewport: { width: Number(process.env.VW), height: Number(process.env.VH) }, deviceScaleFactor: 1 });
const page = await context.newPage();
// DIAGNOSTIC (not evidence): every blob: URL created and revoked, with who revoked it and whether an <img> still used it; every failed blob request.
evidence.blobLog = []; evidence.failedBlobs = [];
await page.addInitScript(() => {
  const created = URL.createObjectURL.bind(URL), revoked = URL.revokeObjectURL.bind(URL);
  window.__blobLog = [];
  const stack = () => (new Error().stack || "").split("\n").slice(2, 6).map(l => l.trim().replace(/https?:\/\/[^/]+/, "").replace(/\?[^:]*:/, ":")).join(" | ");
  URL.createObjectURL = (obj) => { const url = created(obj); window.__blobLog.push({ op: "create", url, t: performance.now(), stack: stack() }); return url; };
  URL.revokeObjectURL = (url) => {
    const imgs = [...document.querySelectorAll("img")].filter(img => img.getAttribute("src") === url);
    window.__blobLog.push({ op: "revoke", url, t: performance.now(), stack: stack(), imgsUsing: imgs.length, imgsComplete: imgs.map(img => img.complete), imgsNaturalWidth: imgs.map(img => img.naturalWidth) });
    return revoked(url);
  };
  // Every <img> that takes a blob: src: when it took it, when it left the page, and when it loaded or failed (listeners on the element itself, so a detached image still reports).
  const watched = new WeakSet();
  const watch = (img) => {
    const src = img.getAttribute("src");
    if (!src || !src.startsWith("blob:")) return;
    window.__blobLog.push({ op: "img-src", url: src, t: performance.now(), connected: img.isConnected });
    if (watched.has(img)) return;
    watched.add(img);
    img.addEventListener("load", () => window.__blobLog.push({ op: "img-load", url: img.getAttribute("src"), t: performance.now(), connected: img.isConnected }));
    img.addEventListener("error", () => window.__blobLog.push({ op: "img-error", url: img.getAttribute("src"), t: performance.now(), connected: img.isConnected }));
  };
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes" && record.target.tagName === "IMG") watch(record.target);
      for (const node of record.addedNodes ?? []) { if (node.tagName === "IMG") watch(node); node.querySelectorAll?.("img").forEach(watch); }
      for (const node of record.removedNodes ?? []) { const imgs = node.tagName === "IMG" ? [node] : [...(node.querySelectorAll?.("img") ?? [])]; for (const img of imgs) { const src = img.getAttribute("src"); if (src?.startsWith("blob:")) window.__blobLog.push({ op: "img-removed", url: src, t: performance.now(), complete: img.complete }); } }
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
});
page.on("requestfailed", (r) => { if (r.url().startsWith("blob:")) evidence.failedBlobs.push({ url: r.url(), failure: r.failure()?.errorText, type: r.resourceType() }); });
page.on("console", (m) => { if (m.type() === "error") evidence.consoleErrorLocations = [...(evidence.consoleErrorLocations ?? []), m.location()]; });
page.on("console", (message) => { if (message.type() === "error") evidence.consoleErrors.push(message.text()); });
page.on("pageerror", (error) => evidence.pageErrors.push(error.message));

try {
  await page.goto(process.env.BASE, { waitUntil: "domcontentloaded" });
  await page.evaluate(async ({ job, sources }) => {
    localStorage.setItem("xray:fencing-job:v2", JSON.stringify(job));
    const request = indexedDB.open("xray-plan-content-v1", 2);
    const database = await new Promise((resolve, reject) => {
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("projectDocuments"))
          request.result.createObjectStore("projectDocuments", { keyPath: ["projectId", "documentId"] });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = database.transaction("projectDocuments", "readwrite");
      const store = transaction.objectStore("projectDocuments");
      for (const source of sources) {
        const bytes = Uint8Array.from(atob(source.bytesBase64), (char) => char.charCodeAt(0));
        store.put({
          projectId: source.projectId,
          documentId: source.documentId,
          name: source.name,
          kind: source.kind,
          mimeType: source.mimeType,
          sizeBytes: source.sizeBytes,
          sha256: source.sha256,
          bytes: bytes.buffer,
        });
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error("Fixture source storage aborted."));
    });
    database.close();
  }, { job: fixture.job, sources: fixture.sources });

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector('[data-hydration-status="ready"]'), null, { timeout: 30000 });
  assert(await page.locator(".project-menu-trigger").count() === 1, "Studio hydrated with the synthetic project");

  await page.locator(".project-menu-trigger").click();
  await page.getByRole("heading", { name: "Source drawing register" }).waitFor();
  await page.locator(".sdr-compare-controls").scrollIntoViewIfNeeded();
  assert(await page.locator(".sdr-issue").count() === 2, "Both linked revision issues are visible");
  assert(await page.locator(".sdr-completeness-row").count() === 2, "Each source issue has a separate takeoff coverage review");

  for (const label of ["P1", "P2"]) {
    const row = page.locator(".sdr-completeness-row").filter({ hasText: label });
    await row.waitFor();
    const checks = row.locator('input[type="checkbox"]');
    assert(await checks.count() === 9, `${label} requires explicit review of every named quantity, including zeroes`, await checks.count());
    for (let index = 0; index < await checks.count(); index += 1) await checks.nth(index).check();
    await row.getByRole("button", { name: "Confirm reviewed item coverage" }).click();
    await row.getByRole("button", { name: "Takeoff coverage confirmed" }).waitFor();
    assert(true, `${label} exact source takeoff coverage was confirmed`);
  }

  await page.getByRole("button", { name: "Compare quantities" }).click();
  const result = page.getByRole("region", { name: "Revision quantity comparison result" });
  await result.waitFor({ timeout: 30000 });
  const resultText = (await result.innerText()).replace(/\s+/g, " ");
  assert(resultText.includes("Boundary fence") && resultText.includes("10 m") && resultText.includes("12 m") && resultText.includes("+2 m"), "Changed length reconciles 10 m to 12 m", resultText);
  assert(resultText.includes("New divider 0 m 3 m added +3 m"), "Added length reconciles 0 m to 3 m", resultText);
  assert(resultText.includes("Removed return 4 m 0 m removed -4 m"), "Removed length reconciles 4 m to 0 m", resultText);
  assert(resultText.includes("Unchanged run 5 m 5 m unchanged 0 m"), "Unchanged length remains stable", resultText);
  assert(resultText.includes("Yard area 20 m² 24 m² changed +4 m²"), "Area reconciles 20 m² to 24 m²", resultText);
  assert(resultText.includes("Yard perimeter 18 m 20 m changed +2 m"), "Area-derived perimeter reconciles 18 m to 20 m", resultText);
  assert(resultText.includes("New fixtures 0 ea 2 ea added +2 ea"), "Count addition reconciles zero to two", resultText);
  assert(resultText.includes("Removed fixtures 3 ea 0 ea removed -3 ea"), "Count removal reconciles three to zero", resultText);
  assert(resultText.includes("Unchanged fixtures 2 ea 2 ea unchanged 0 ea"), "Unchanged count remains stable", resultText);
  const baseSha256 = fixture.sources.find((source) => source.documentId === fixture.expected.baseDocumentId)?.sha256;
  const revisedSha256 = fixture.sources.find((source) => source.documentId === fixture.expected.revisedDocumentId)?.sha256;
  assert(
    resultText.includes(fixture.expected.baseDocumentId) && resultText.includes(fixture.expected.revisedDocumentId) &&
      Boolean(baseSha256 && resultText.includes(baseSha256)) && Boolean(revisedSha256 && resultText.includes(revisedSha256)),
    "Result names both exact source issue IDs and matches their fixture SHA-256 values",
  );
  await result.scrollIntoViewIfNeeded();
  await page.screenshot({ path: screenshots.desktop, fullPage: true });

  // (the original also checked 390x844 here; this re-proof checks each run at its own size)
  await result.scrollIntoViewIfNeeded();
  const mobileCompare = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert(mobileCompare.document <= mobileCompare.viewport, "Revision comparison has no horizontal overflow at this run size", mobileCompare);
  await result.evaluate((node) => node.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" }));
  await page.screenshot({ path: screenshots.mobileTop });
  await result.evaluate((node) => node.scrollIntoView({ block: "end", inline: "nearest", behavior: "instant" }));
  await page.screenshot({ path: screenshots.mobileBottom });
  await page.screenshot({ path: screenshots.mobile, fullPage: true });
  

  await page.getByRole("button", { name: /Review prior issue in Measure/ }).click();
  await page.waitForFunction((documentId) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") ?? "null");
    return job?.activeDocumentId === documentId && job?.id === "synthetic-revision-ui-project";
  }, fixture.expected.baseDocumentId, { timeout: 30000 });
  const afterPriorReview = await page.evaluate(() => JSON.parse(localStorage.getItem("xray:fencing-job:v2")));
  assert(afterPriorReview.id === fixture.expected.projectId, "Historical review stays in the same project", afterPriorReview.id);
  assert(afterPriorReview.activeDocumentId === fixture.expected.baseDocumentId, "Measure opens the exact prior issue", afterPriorReview.activeDocumentId);
  assert(afterPriorReview.sourceDrawingRegister.drawings[0].currentDocumentId === fixture.expected.revisedDocumentId, "Review navigation does not change which issue is registered as current", afterPriorReview.sourceDrawingRegister.drawings[0].currentDocumentId);
  await page.screenshot({ path: screenshots.measureP1, fullPage: true });

  await page.locator(".project-menu-trigger").click();
  await page.getByRole("heading", { name: "Source drawing register" }).waitFor();
  await page.locator(".sdr-compare-controls").scrollIntoViewIfNeeded();
  assert(await page.locator(".sdr-compare-result").count() === 0, "Old comparison result is cleared after changing the active issue");
  const p2 = page.locator(".sdr-issue").filter({ hasText: "P2" });
  assert((await p2.innerText()).includes("Current"), "P2 remains marked as current after reviewing P1");
  await page.getByRole("button", { name: "Compare quantities" }).click();
  await result.waitFor({ timeout: 30000 });
  await result.getByRole("button", { name: /Review current issue in Measure/ }).click();
  await page.waitForFunction((documentId) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") ?? "null");
    return job?.activeDocumentId === documentId && job?.id === "synthetic-revision-ui-project";
  }, fixture.expected.revisedDocumentId, { timeout: 30000 });
  const afterCurrentReview = await page.evaluate(() => JSON.parse(localStorage.getItem("xray:fencing-job:v2")));
  assert(afterCurrentReview.id === fixture.expected.projectId, "Current issue review stays in the same project", afterCurrentReview.id);
  assert(afterCurrentReview.activeDocumentId === fixture.expected.revisedDocumentId, "Measure opens the exact current issue", afterCurrentReview.activeDocumentId);
  assert(afterCurrentReview.sourceDrawingRegister.drawings[0].currentDocumentId === fixture.expected.revisedDocumentId, "Current issue review preserves the registered current pointer", afterCurrentReview.sourceDrawingRegister.drawings[0].currentDocumentId);

  assert(evidence.consoleErrors.length === 0, "No browser console errors", evidence.consoleErrors);
  assert(evidence.pageErrors.length === 0, "No uncaught browser page errors", evidence.pageErrors);
  evidence.result = "PASS";
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = error instanceof Error ? error.stack ?? error.message : String(error);
} finally {
  evidence.blobLog = await page.evaluate(() => window.__blobLog).catch(() => []);
  await page.close().catch(() => {});
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
  writeFileSync(outputPath, JSON.stringify(evidence, null, 2));
}

console.log(JSON.stringify(evidence, null, 2));
if (evidence.result !== "PASS") process.exitCode = 1;
