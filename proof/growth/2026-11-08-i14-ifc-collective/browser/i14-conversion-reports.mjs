// ---- UPDATED 2026-11-08 (w-editor, the IFC report's collective line): this file is proof/growth/2026-11-08-i14-analysis-conversion-reports-derived/browser/i14-conversion-reports.mjs with THREE changes for the IFC report's new first loss, "the editable X-Ray design" (conversionReport.ts): expectIfcLost lists it (count null), a new step checks that the line shown on the page names the seven kinds of design information an IFC does not hold, and the notice expected after Export IFC now begins "does not carry: the editable X-Ray design, ...". Everything else is the file it was copied from; that file run unchanged on the changed code fails at its first IFC check (../2026-11-08-i14-ifc-collective-as-was/). The exact `diff -u` is in diffs/. ----
// ---- DERIVED 2026-11-08 (w-editor, the I-14 analysis): this file is proof/growth/2026-10-30-w-editor-d03-i14-unicode/browser/i14-conversion-reports.mjs (the 2026-10-29 I-14 journey as corrected for the Unicode PDF font) with ONLY the two lines that find the CAD report changed. Since wave 89 (2026-11-06) the CAD exchange footer holds a SECOND "What ... keeps and does not carry" disclosure (GeoJSON), so `details.conversion-report > summary` matched two and the journey's own count check (exactly one) failed. The two lines now pick the disclosure that lists the DXF (data-conversion-report contains "dxf"). The app is right; the journey's locator was one disclosure short. `diff -u` against the 2026-10-30 file is in diffs/. ----
// I-14: every design conversion lists its supported scope and the losses it detects for THIS design, before and after the export.
// Journey, at 1280x800 and 834x1112, with real pointer and keyboard events:
//   Design > Architectural workspace > Load demonstration; open "What each export keeps and does not carry" in the CAD exchange footer;
//   click Export IFC and Export DXF; type a design name with a macron in the inspector; open Drawing sheets, open "What the PDF keeps and
//   does not carry" and click Export vector PDF.
// Expected counts come from the design record the app saved (read by this harness), never from the app's report code. Each downloaded file is
// read by a reader that is not X-Ray's: web-ifc for the IFC, ezdxf for the DXF, PyMuPDF for the PDF. The check is two-sided: what the report
// says the file keeps is in the file, and what it says the file does not carry is absent from it (or, for the PDF, prints as the report says).
//   node i14-conversion-reports.mjs [--base=...] [--expect-red] [--tag=name]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { assert, boot, clean, conclude, eachViewport, finish, makeEvidence, openDesignWithDemonstration, repoRootOf, shotWriter, startApp, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, ".."), verifyDir = join(packageDir, "verify");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `i14-conversion-reports-red${tag ? "-" + tag : ""}.json` : "i14-conversion-reports.json");
const evidence = makeEvidence({ schema: "xray.i14.conversion-reports/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/architect/conversionReport.ts", "src/studio/architect/ConversionReportDetails.tsx", "src/studio/architect/conversionReport.css", "src/studio/architect/ArchitectCadExchange.tsx", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/ifc.ts", "src/studio/architect/exchange.ts", "src/studio/architect/sheets.ts", "src/studio/architect/pdfText.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const readJson = (command, args) => JSON.parse(execFileSync(command, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26, timeout: 120000 }).trim().split("\n").at(-1));
// 2026-10-30 (w-editor): the sheet PDF has drawn a macron since the Unicode PDF font (wave 10), so the design name is no longer reported as printing with a question mark. The checks below say the
// report lists only the editable design as lost, and that the exported file prints the name as typed; the rest of this harness is the 2026-10-29 one.
const NAME = "K\u014dwhai studio";

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.readers = {};
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    // Evidence text stays ASCII: a character outside it (the macron of the test name) is written as its \u escape.
    const ascii = (t) => String(t).replace(/[^\x20-\x7e\n]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: ascii(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${ascii(text).slice(0, 400)}`); };
    const filesDir = join(packageDir, (red ? `runs-red-${tag || "x"}` : "runs") + "/" + vp.name + "/files");
    mkdirSync(filesDir, { recursive: true });
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const download = async (click, file) => {
      const [d] = await Promise.all([page.waitForEvent("download"), click()]);
      const path = join(filesDir, file); await d.saveAs(path);
      evidence.exports.push({ viewport: vp.name, file: path.slice(packageDir.length + 1).replace(/\\/g, "/"), suggested: d.suggestedFilename(), bytes: readFileSync(path).length });
      return path;
    };
    const design = () => page.evaluate(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
    /** The report as the page shows it: per format, the kept and lost entries with their counts. */
    const shown = (root) => page.locator(root).evaluate((el) => Object.fromEntries([...el.querySelectorAll("section[data-format]")].map((s) => [s.dataset.format, {
      scope: s.querySelector("p")?.textContent ?? "",
      kept: Object.fromEntries([...s.querySelectorAll("ul:not([data-lost]) li")].map((li) => [li.dataset.entry, li.textContent])),
      lost: Object.fromEntries([...s.querySelectorAll("ul[data-lost] li")].map((li) => [li.dataset.entry, { count: li.dataset.count === "" ? null : Number(li.dataset.count), text: li.textContent }])),
    }])));
    const lostCounts = (r) => Object.fromEntries(Object.entries(r?.lost ?? {}).map(([k, v]) => [k, v.count]));
    const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

    // 1. The demonstration design, saved by the app; every expectation below is derived from this record.
    await openDesignWithDemonstration(page);
    const p = await design();
    step("the-demonstration-design-is-saved", p ? `${p.walls.length} walls, ${p.openings.length} openings` : "no design record", !!p && p.walls.length >= 5);
    const doors = p.openings.filter((o) => o.kind === "door").length, windows = p.openings.filter((o) => o.kind === "window").length;
    const dims = p.dimensions.length + (p.freeDimensions?.length ?? 0);
    const expectIfcLost = { "editable-design": null, rooms: p.roomTags.length, dimensions: dims, grids: p.grids.length, "door-operation": doors, drawings: 1 };
    const expectDrawingLost = { heights: p.walls.length, roofs: p.roofs.length, linetypes: p.grids.length + 1, dimensions: dims, fills: p.walls.length + p.slabs.length, drawings: 1 };

    // 2. Before any export: the report in the CAD exchange footer.
    const footer = page.locator("footer.arch-exchange");
    await footer.scrollIntoViewIfNeeded();
    const summary = footer.locator('details.conversion-report[data-conversion-report~="dxf"] > summary');
    step("the-report-is-offered-before-export", `${await summary.count()} report control(s)`, (await summary.count()) === 1);
    await summary.click();
    const before = await shown('footer.arch-exchange details.conversion-report[data-conversion-report~="dxf"]');
    step("ifc-report-names-each-loss-with-its-count", JSON.stringify(lostCounts(before.ifc)) + " expected " + JSON.stringify(expectIfcLost), same(lostCounts(before.ifc), expectIfcLost));
    const editable = before.ifc?.lost?.["editable-design"]?.text ?? "";
    step("ifc-report-ends-its-losses-with-the-editable-design-line-naming-the-seven-kinds", editable.slice(0, 600), /^The editable X-Ray design/.test(editable) && ["drawing layers", "parameters and constraints", "project and local origins", "issued drawing set", "alteration drafts", "free-text design notes", "project address and design revision", "cannot be opened as a design"].every((w) => editable.includes(w)));
    step("dxf-report-names-each-loss-with-its-count", JSON.stringify(lostCounts(before.dxf)) + " expected " + JSON.stringify(expectDrawingLost), same(lostCounts(before.dxf), expectDrawingLost));
    step("dwg-report-adds-the-editable-design", JSON.stringify(lostCounts(before.dwg)), same(lostCounts(before.dwg), { "editable-design": null, ...expectDrawingLost }) && /desktop app/.test(before.dwg.scope));
    await page.locator('footer.arch-exchange section[data-format="dxf"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "01-report-dxf-and-dwg.png", "the footer report, DXF and DWG: what each keeps and does not carry");
    await page.locator('footer.arch-exchange section[data-format="ifc"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "02-report-ifc.png", "the footer report, IFC: what it keeps and does not carry");

    // 3. IFC: the real button, the file read by web-ifc. Kept means present in the file; lost means absent from it.
    const ifcPath = await download(() => footer.getByRole("button", { name: "Export IFC", exact: true }).click(), "architect-design.ifc");
    const ifc = readJson("node", [join(verifyDir, "read-ifc.mjs"), ifcPath]);
    evidence.readers.ifc = ifc.reader;
    const keptText = (k) => before.ifc.kept[k] ?? "";
    const keptN = (k) => Number((keptText(k).match(/^\d+/) ?? ["0"])[0]);
    step("ifc-file-holds-what-the-report-keeps", JSON.stringify(ifc.counts),
      ifc.schema === "IFC4" && ifc.counts.storeys === keptN("storeys") && ifc.counts.walls === keptN("walls") && ifc.counts.doors === keptN("doors") && ifc.counts.windows === keptN("windows")
      && ifc.counts.slabs === keptN("slabs") && ifc.counts.roofs === keptN("roofs") && ifc.counts.materialLayerSets === keptN("walls") && ifc.counts.voids === doors + windows + keptN("voids")
      && keptN("walls") === p.walls.length && keptN("doors") === doors && keptN("windows") === windows);
    step("ifc-file-lacks-what-the-report-says-it-does-not-carry", JSON.stringify({ spaces: ifc.counts.spaces, grids: ifc.counts.grids, annotations: ifc.counts.annotations, doorOperationTypes: ifc.doorOperationTypes }),
      ifc.counts.spaces === 0 && ifc.counts.grids === 0 && ifc.counts.annotations === 0 && ifc.doorOperationTypes.length === doors && ifc.doorOperationTypes.every((t) => t === "NOTDEFINED"));
    const notice = footer.locator("p.arch-note[role=status]");
    const ifcNotice = clean(await notice.innerText());
    const expectIfcNotice = `Exported architect-design.ifc. IFC export does not carry: the editable X-Ray design, ${p.roomTags.length} room tags, ${dims} dimensions, ${p.grids.length} grid lines, hinge side and swing of ${doors} doors, 1 drawing sheet. The full list is under What each export keeps and does not carry.`;
    step("ifc-notice-names-the-losses-after-export", ifcNotice, ifcNotice === expectIfcNotice);
    await notice.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "03-after-ifc-export.png", "the notice after Export IFC names each loss with its count");

    // 4. DXF: the real button, the file read by ezdxf.
    const dxfPath = await download(() => footer.getByRole("button", { name: "Export DXF", exact: true }).click(), "architect-design.dxf");
    const dxf = readJson("python", ["-I", join(verifyDir, "read_dxf.py"), dxfPath]);
    evidence.readers.dxf = dxf.reader;
    step("dxf-file-lacks-what-the-report-says-another-cad-application-will-not-see", JSON.stringify({ types: dxf.entityTypes, linetypes: dxf.resolvedLinetypes, colours: dxf.colours }),
      dxf.insunits === 4 && dxf.auditErrors === 0 && !("DIMENSION" in dxf.entityTypes) && JSON.stringify(dxf.resolvedLinetypes) === '["CONTINUOUS"]' && dxf.colours.every((c) => c === 7 || c === 256)
      && JSON.stringify(dxf.entityLayers) === JSON.stringify(p.levels.map((l) => "LEVEL_" + l.name.replace(/[^a-z0-9_-]/gi, "_")).sort()));
    const dxfNotice = clean(await notice.innerText());
    step("dxf-notice-names-the-losses-after-export", dxfNotice, dxfNotice === `Exported architect-design.dxf. DXF export does not carry: heights of ${p.walls.length} walls, ${p.roofs.length} roof, ${p.grids.length + 1} dashed lines, ${dims} dimensions, fill colours of ${p.walls.length + p.slabs.length} walls and slabs, 1 drawing sheet. The full list is under What each export keeps and does not carry.`);
    await notice.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "04-after-dxf-export.png", "the notice after Export DXF names each loss with its count");

    // 5. DWG: translated only by the desktop app; in the web app the button is disabled and the report says so.
    step("dwg-is-desktop-only-and-says-so", `Export DWG disabled: ${await footer.getByRole("button", { name: "Export DWG", exact: true }).isDisabled()}; scope: ${before.dwg.scope}`,
      (await footer.getByRole("button", { name: "Export DWG", exact: true }).isDisabled()) && /Not available in the web app/.test(before.dwg.scope));

    // 6. PDF: a design name the PDF font cannot fully draw, typed in the inspector, then the report on the Drawing sheets tab.
    const nameField = page.getByLabel("Design name", { exact: true });
    await nameField.scrollIntoViewIfNeeded();
    await nameField.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(NAME);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    step("the-design-name-is-saved", (await design()).name, (await design()).name === NAME);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).click();
    await page.waitForTimeout(1500);
    const pdfSummary = page.locator('details.conversion-report[data-conversion-report="pdf"] > summary');
    step("the-pdf-report-is-offered-before-export", `${await pdfSummary.count()} report control(s)`, (await pdfSummary.count()) === 1);
    await pdfSummary.scrollIntoViewIfNeeded();
    await pdfSummary.click();
    const pdfBefore = (await shown('details.conversion-report[data-conversion-report="pdf"]')).pdf;
    const characters = pdfBefore?.lost?.characters;
    step("pdf-report-lists-no-lost-character-for-a-name-the-font-draws", JSON.stringify(pdfBefore?.lost ?? {}),
      same(lostCounts(pdfBefore), { "editable-design": null }) && !characters);
    await page.locator('details.conversion-report[data-conversion-report="pdf"] section[data-format="pdf"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "05-pdf-report.png", "the PDF report before export: only the editable design is listed as lost; the design name with a macron is not");
    const pdfPath = await download(() => page.getByRole("button", { name: "Export vector PDF", exact: true }).click(), "A-101.pdf");
    const pdf = readJson("python", ["-I", join(verifyDir, "read_pdf.py"), pdfPath]);
    evidence.readers.pdf = pdf.reader;
    const text = pdf.pages.map((pg) => pg.text).join("\n");
    step("pdf-file-prints-the-name-as-typed-with-its-macron", JSON.stringify({ pages: pdf.pageCount, fonts: pdf.pages.map((pg) => pg.fonts), original: text.includes(NAME), questionMark: text.includes("K?whai") }),
      pdf.pageCount === 1 && text.includes(NAME) && !text.includes("K?whai"));
    const sheetNotice = clean(await page.locator(".arch-sheet-register > p[role=status]").innerText());
    step("pdf-notice-names-the-losses-after-export", sheetNotice, sheetNotice === "Exported A-101.pdf. PDF export does not carry: the editable X-Ray design.");
    await page.locator(".arch-sheet-register > p[role=status]").scrollIntoViewIfNeeded();
    await shot(page, vp.name, "06-after-pdf-export.png", "the notice after Export vector PDF names what it does not carry");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "I-14", red, failure, evidence });
void assert; void dirname;
