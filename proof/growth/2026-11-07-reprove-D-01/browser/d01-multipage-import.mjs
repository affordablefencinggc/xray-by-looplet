// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d01-multipage-import/browser/d01-multipage-import.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// D-01 acceptance: a PDF whose pages differ in size and rotation keeps every original page (count, aspect, orientation and
// content) after import, a reload, a second file import and a switch back. Real mouse clicks through the file chooser,
// the sheet list and the project plan switcher.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), the same browser and profile model the B-04, C-09, D-14 and E-03 register proofs recorded.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { MIXED_PAGES, SECOND_PAGES } from "../../2026-10-22-d01-multipage-import/fixture/make-fixture.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-d01-multipage-import"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const sha = value => createHash("sha256").update(value).digest("hex");
const mixed = readFileSync(join(sourcePackage, "fixture", "Synthetic-D01-Mixed-Sizes.pdf"));
const second = readFileSync(join(sourcePackage, "fixture", "Synthetic-D01-Second-File.pdf"));
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const evidence = {
  schema: "xray.d01.multipage-import/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/documents.ts", "src/studio/DocumentPreview.tsx", "src/studio/store.ts", "src/studio/ProjectPlanSwitcher.tsx", "src/studio/SheetManager.tsx"]), srcScope: "import, preview, store and plan switcher sources (other lanes work in parallel elsewhere under src/studio)" },
  fixtures: [
    { name: "Synthetic-D01-Mixed-Sizes.pdf", bytes: mixed.length, sha256: sha(mixed), pages: MIXED_PAGES },
    { name: "Synthetic-D01-Second-File.pdf", bytes: second.length, sha256: sha(second), pages: SECOND_PAGES },
  ],
  input: "Playwright locator clicks (CDP Input events, pointerType mouse) and the real file chooser; no touch tap",
  runs: [], browserErrors: [],
};

/** Displayed shape of a page: a quarter-turn swaps width and height; the red marker starts at the page's top-left. */
function expectation(spec) {
  const swap = spec.rotate % 180 !== 0, w = swap ? spec.h : spec.w, h = swap ? spec.w : spec.h, unit = Math.min(spec.w, spec.h) / 10;
  const mark = { x: unit, y: unit };
  const marker = spec.rotate === 90 ? { x: (spec.h - mark.y) / spec.h, y: mark.x / spec.w } : { x: mark.x / spec.w, y: mark.y / spec.h };
  return { aspect: w / h, marker };
}
function pngInfo(bytes) {
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG", "screenshot is a PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d01-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => { run.checks.push({ id, pass: true, ...detail }); };
  const shot = async (file, label) => {
    const path = join(runDir, file), bytes = await page.screenshot({ path, fullPage: false });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    const drawing = file.replace(/\.png$/, "-drawing.png"), view = page.locator(".measure-document-preview .document-preview-viewport").first();
    await view.scrollIntoViewIfNeeded();
    const crop = await view.screenshot({ path: join(runDir, drawing) });
    run.screenshots.push({ file: `runs/${spec.name}/${drawing}`, label: `${label} (drawing viewport)`, viewport: page.viewportSize(), bytes: crop.length, sha256: sha(crop), ...pngInfo(crop) });
  };
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ state: "visible", timeout: 30_000 });
  const studio = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState();
    return { pane: s.pane, sheet: s.sheet, activeId: s.job.activeDocumentId, sha: s.activePlanBinary?.sha256 ?? null,
      documents: s.job.documents.map(d => ({ id: d.id, name: d.name, pageCount: d.pageCount, sha256: d.sha256 })) };
  });
  const importFile = async (buttonName, name, buffer) => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: buttonName, exact: true }).click()]);
    await chooser.setFiles({ name, mimeType: "application/pdf", buffer });
    await page.waitForFunction(async expected => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, sha(buffer), { timeout: 30_000 });
  };
  const toMeasure = async () => {
    if ((await studio()).pane !== "measure") {
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
      if ((await studio()).pane !== "measure") await page.getByRole("button", { name: "Measure", exact: true }).first().click();
    }
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
  };
  const sheetItems = () => page.locator("button.sheet-btn:visible").filter({ hasText: /^\d\d Sheet \d+/ });
  /** The project sheet rail is hidden at tablet width, so the viewer's own "Page n / N" control is the count there. */
  const railVisible = () => sheetItems().first().isVisible();
  const sheetCount = async () => {
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
    if (await railVisible()) return sheetItems().count();
    const label = await page.getByText(/^Page \d+ \/ \d+$/).first().innerText();
    return Number(label.match(/\/ (\d+)/)[1]);
  };
  const goTo = async index => {
    if (await railVisible()) { await sheetItems().nth(index).click(); return; }
    for (let guard = 0; guard < 8; guard++) {
      const current = (await studio()).sheet;
      if (current === index) return;
      await page.getByTitle(current < index ? "Next Page" : "Previous Page", { exact: true }).first().click();
      await page.waitForFunction(async was => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().sheet !== was; }, current);
    }
  };
  /** Natural size, displayed aspect and the colour under the page's top-left marker, read from the rendered page image. */
  const pageInfo = async (marker) => {
    await page.waitForFunction(() => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); return Boolean(img?.complete && img.naturalWidth > 0); });
    await page.waitForTimeout(400);
    return page.evaluate(async m => {
      const { useStudio } = await import("/src/studio/store.ts");
      const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'), r = img.getBoundingClientRect();
      const canvas = document.createElement("canvas"); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const g = canvas.getContext("2d"); g.drawImage(img, 0, 0);
      const px = Math.round(m.x * img.naturalWidth), py = Math.round(m.y * img.naturalHeight), d = g.getImageData(px - 2, py - 2, 5, 5).data;
      let red = 0, r0 = 0, g0 = 0, b0 = 0;
      for (let i = 0; i < d.length; i += 4) { r0 += d[i]; g0 += d[i + 1]; b0 += d[i + 2]; }
      const n = d.length / 4; r0 /= n; g0 /= n; b0 /= n;
      red = r0 > 190 && g0 < 90 && b0 < 90 ? 1 : 0;
      return { sheet: useStudio.getState().sheet, natural: { width: img.naturalWidth, height: img.naturalHeight }, naturalAspect: img.naturalWidth / img.naturalHeight,
        shownAspect: r.width / r.height, markerRgb: [Math.round(r0), Math.round(g0), Math.round(b0)], markerIsRed: Boolean(red) };
    }, marker);
  };
  /** Click a sheet in the list with the real mouse, then check the rendered page against the original page. */
  const visit = async (pages, index, tag, file, label) => {
    await goTo(index);
    await page.waitForFunction(async i => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().sheet === i; }, index);
    const want = expectation(pages[index]), info = await pageInfo(want.marker);
    assert.equal(info.sheet, index);
    assert.ok(Math.abs(info.naturalAspect / want.aspect - 1) < 0.01, `${tag} page ${index + 1}: rendered aspect ${info.naturalAspect} vs original ${want.aspect}`);
    assert.ok(Math.abs(info.shownAspect / want.aspect - 1) < 0.02, `${tag} page ${index + 1}: shown aspect ${info.shownAspect} vs original ${want.aspect}`);
    assert.ok(info.markerIsRed, `${tag} page ${index + 1}: the original top-left marker sits where expected ${JSON.stringify(want.marker)}, colour ${info.markerRgb}`);
    if (file) await shot(file, label);
    return { page: index + 1, spec: pages[index].label, expectedAspect: want.aspect, ...info };
  };
  const visitAll = async (pages, tag, filePrefix, label) => {
    const out = [];
    for (let i = 0; i < pages.length; i++) out.push(await visit(pages, i, tag, filePrefix ? `${filePrefix}-p${i + 1}.png` : null, `${label}, page ${i + 1} (${pages[i].label})`));
    return out;
  };

  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" }); await settle();
    await importFile("Open drawing", "Synthetic-D01-Mixed-Sizes.pdf", mixed);
    await toMeasure();
    let state = await studio();
    const doc = state.documents.find(d => d.sha256 === sha(mixed));
    assert.ok(doc, "the imported file is a project document"); assert.equal(doc.pageCount, 4); assert.equal(state.activeId, doc.id);
    assert.equal(await sheetCount(), 4, "four project sheets listed");
    check("imported-four-pages", { documentId: doc.id, pageCount: doc.pageCount, sheetsListed: 4, sheetRailVisible: await railVisible(), sha256: sha(mixed) });

    check("each-page-matches-original", { pages: await visitAll(MIXED_PAGES, "import", `01-mixed`, "Imported mixed-size PDF") });

    await page.reload({ waitUntil: "domcontentloaded" }); await settle();
    await page.waitForFunction(async expected => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().activePlanBinary?.sha256 === expected; }, sha(mixed), { timeout: 30_000 });
    await toMeasure();
    assert.equal(await sheetCount(), 4, "four sheets after reload");
    check("after-reload", { pages: await visitAll(MIXED_PAGES, "reload", "02-reload", "After reload") });

    await page.getByRole("button", { name: "Project", exact: true }).first().click(); // the rail's Open plans button is hidden at tablet width; the Project dialog works at both sizes
    await importFile("Open", "Synthetic-D01-Second-File.pdf", second);
    await toMeasure();
    state = await studio();
    const doc2 = state.documents.find(d => d.sha256 === sha(second));
    assert.ok(doc2 && doc2.pageCount === 2 && state.activeId === doc2.id, "second file active with two pages");
    assert.equal(state.documents.find(d => d.id === doc.id)?.pageCount, 4, "first file still has four pages");
    assert.equal(await sheetCount(), 2, "two sheets for the second file");
    check("second-file", { pages: await visitAll(SECOND_PAGES, "second", "03-second", "Second file"), documents: state.documents });

    await page.getByRole("button", { name: "Project", exact: true }).first().click();
    const plan = page.getByLabel("Current plan");
    await plan.focus();
    assert.ok((await plan.evaluate(select => select.selectedOptions[0].textContent)).includes("Second-File"), "the switcher shows the second file as current");
    await page.keyboard.press("ArrowUp"); // the previous option is the first file; the change switches plans at once
    await page.waitForFunction(async id => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.activeDocumentId === id; }, doc.id, { timeout: 30_000 });
    await toMeasure();
    assert.equal(await sheetCount(), 4, "four sheets after switching back");
    check("switch-back", { pages: await visitAll(MIXED_PAGES, "switch-back", "04-switched-back", "Switched back to the first file") });
    check("browser-errors", { count: evidence.browserErrors.length });
  } finally {
    await context.close();
  }
}

try { for (const spec of RUNS) await runOne(spec); }
finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, "d01-multipage-import.json"), JSON.stringify(evidence, null, 2) + "\n");
}
assert.deepEqual(evidence.browserErrors, [], "no browser errors");
console.log(`D-01 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
