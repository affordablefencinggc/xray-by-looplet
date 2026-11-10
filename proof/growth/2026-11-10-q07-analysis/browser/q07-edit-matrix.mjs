// Q-07 analysis (2026-11-10): for each kind of edit, what does a logged export say about itself afterwards, and is it telling the truth?
// Ground truth is the bytes: the export log judges an export Current or Out of date by the revision of its source; this journey re-exports after every edit and compares the new bytes with the first export.
//   changed bytes + Out of date   = marked (right)
//   changed bytes + Current       = FALSE-CURRENT: the file in the person's hand is stale and the list says it is current (the dangerous case)
//   same bytes   + Out of date    = false-stale (noise, harmless but it asks for a re-export that changes nothing)
//   same bytes   + Current        = right
// Project: the SC-10 seeded 5 m + 4 m measured walls (proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs, byte-identical, run in the page), one takeoff item added through the UI so the summary CSV is enabled.
// Exports are made by the real buttons (Download summary CSV, Download evidence CSV, Export current manifest); the three byte streams are compared after removing the manifest's exportedAt line (the only time stamp).
// Edits: ADD ITEM (UI, real clicks), MOVE A RUN VERTEX (the store action the canvas drag calls: useStudio.getState().moveRunVertex; NOT a pointer drag), APPROVE A RUN and RENAME THE PROJECT (store actions the screens call), SWITCH UNITS (UI radio in Settings),
// NO EDIT (a control: switching screens and re-exporting). Look only otherwise: nothing is deleted, nothing is sent; downloads stay in memory.
// Usage: node q07-edit-matrix.mjs <baseUrl> --tag=<name> [--vp=desktop|tablet]     writes q07-edit-matrix-<tag>.json (ASCII) and captures under q07-edit-matrix-<tag>/
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { SEED as SEED_FULL } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";
// CORRECTION (said in the README): my first run of the shared seed threw a ZodError at appendPriceBookRevision (Invalid UUID at books[0].id) because I passed it a supplier id that is not a UUID; the e08/e09 harness passes a UUID and the seed is NOT stale (probe/seed-zod-error.mjs). This analysis needs only the two measured walls, so the seed is used with its price-book and QS-draft part cut out, from the "Exact CSV bytes" comment up to the "source binary" comment (both markers asserted). That cut was made on the wrong belief that the seed was stale; it is kept because the results were measured with it.
const CUT_FROM = "  // Exact CSV bytes are parsed through the existing supplier import boundary.", CUT_TO = "  // The source binary is genuinely durable";
if (!SEED_FULL.includes(CUT_FROM) || !SEED_FULL.includes(CUT_TO)) throw Error("seed markers missing: the shared seed changed");
const SEED = SEED_FULL.slice(0, SEED_FULL.indexOf(CUT_FROM)) + "  const supplierHashes = [];" + String.fromCharCode(10) + SEED_FULL.slice(SEED_FULL.indexOf(CUT_TO));

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const vpOnly = argv.find((a) => a.startsWith("--vp="))?.slice(5) ?? "";
const capDir = join(here, `q07-edit-matrix-${tag}`); mkdirSync(capDir, { recursive: true });
const NL = String.fromCharCode(10);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const VIEWPORTS = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }].filter((v) => !vpOnly || v.name.startsWith(vpOnly));
const normalise = (name, buf) => name === "manifest" ? Buffer.from(buf.toString("utf8").split(NL).filter((l) => !/"exportedAt"/.test(l)).join(NL)) : buf;
const out = { schema: "xray.q07.edit-matrix/v2", tag, baseUrl, startedAt: new Date().toISOString(), runs: [], browserErrors: [] };
// the second phase reads PDFs by their text (a PDF has time stamps and font streams that differ between two exports of one design)
const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
const pdfText = async (buf) => { const doc = await getDocument({ data: new Uint8Array(buf), useSystemFonts: true, isEvalSupported: false }).promise; const pages = []; for (let i = 1; i <= doc.numPages; i++) { const c = await (await doc.getPage(i)).getTextContent(); pages.push(c.items.map((x) => x.str).join(" ")); } return pages.join(" || "); };
const ifcStable = (t) => t.split(NL).filter((l) => !/^FILE_NAME\(/.test(l) && !/^\/\*/.test(l)).join(NL);
const dxfStable = (t) => t.split(NL).filter((l) => !/^\s*\d{4}[-/]\d{2}[-/]\d{2}/.test(l)).join(NL);
const normaliser = { summary: async (b) => b.toString("utf8"), evidenceCsv: async (b) => b.toString("utf8"), manifest: async (b) => b.toString("utf8").split(NL).filter((l) => !/"exportedAt"/.test(l)).join(NL),
  dxf: async (b) => dxfStable(b.toString("utf8")), ifc: async (b) => ifcStable(b.toString("utf8")), pdf: async (b) => pdfText(b) };
const KIND_ROW = { summary: /Takeoff summary \(CSV\)/, evidenceCsv: /Takeoff evidence \(CSV\)/, manifest: /Evidence manifest \(JSON\)/, dxf: /Architectural design \(DXF\)/, ifc: /Architectural design \(IFC\)/, pdf: /Drawing sheet \(PDF\)/ };

const browser = await chromium.launch({ headless: true });
for (const vp of VIEWPORTS) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage(); page.setDefaultTimeout(30_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  const projectId = "q07-matrix-" + Date.now();
  await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + ",\"supplier-q07\",\"q07-matrix\")");
  await page.waitForTimeout(800);
  const run = { viewport: vp.name, projectId, phases: [] };
  out.runs.push(run);
  const goto = async (name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(900); };
  const store = (fn, ...args) => page.evaluate(async ([src, a]) => { const { useStudio } = await import("/src/studio/store.ts"); return (new Function("useStudio", "args", "return (" + src + ")(useStudio, args)"))(useStudio, a); }, [fn.toString(), args]);
  const revision = () => store((u) => u.getState().job.revision);
  const exportsPanel = () => page.locator('section[aria-label="Exports from this project"]');
  const checks = async () => { await goto("Checks"); await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await page.waitForTimeout(900); };
  const rows = async () => { await checks(); return exportsPanel().locator("li").evaluateAll((els) => els.map((e) => ({ state: e.getAttribute("data-export-state"), text: e.innerText.replace(/\s+/g, " ").slice(0, 230) }))); };
  const download = async (button, key) => { const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByRole("button", { name: button, exact: true }).first().click()]); const bytes = readFileSync(await dl.path()); await page.waitForTimeout(800); return { key, file: dl.suggestedFilename(), bytes: bytes.length, norm: sha(await normaliser[key](bytes)) }; };
  const openArchitect = async (load) => { await goto("Design"); await page.waitForTimeout(400); await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1000); if (load) { await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2000); } };
  const projectExports = async () => { await goto("Takeoff"); const summary = await download("Download summary CSV", "summary"); const evidenceCsv = await download("Download evidence CSV", "evidenceCsv"); await checks(); const manifest = await download("Export current manifest", "manifest"); return { summary, evidenceCsv, manifest }; };
  const designExports = async () => { await openArchitect(false); const dxf = await download("Export DXF", "dxf"); const ifc = await download("Export IFC", "ifc"); await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1200); const pdf = await download("Export sheet as PDF", "pdf"); return { dxf, ifc, pdf }; };
  const unitsTo = (value) => async () => { await goto("Settings"); await page.getByRole("button", { name: "Measurement", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(500); await page.locator('input[name="unit-system"][value="' + value + '"]').check(); await page.waitForTimeout(500); await page.getByRole("button", { name: "Close settings" }).first().click().catch(() => {}); await page.waitForTimeout(500); };
  const phases = [
    { name: "project exports", exporter: projectExports, kinds: ["summary", "evidenceCsv", "manifest"], edits: [
      { id: "no-edit", label: "No edit: switch screens and export again (control)", apply: async () => { await goto("Drawings"); await goto("Takeoff"); } },
      { id: "units-imperial", label: "Switch display units to imperial in Settings (UI)", apply: unitsTo("imperial") },
      { id: "units-metric", label: "Switch display units back to metric (UI)", apply: unitsTo("metric") },
      { id: "rename-project", label: "Rename the project (store action the rename screen calls)", apply: async () => { await store((u) => u.getState().updateJobName("SC10 renamed for Q-07")); await page.waitForTimeout(800); } },
      { id: "approve-run", label: "Approve a measured run (a review decision; store action the review buttons call)", apply: async () => { await store((u) => { const s = u.getState(); const r = s.job.runs[0]; s.approveRun(r.id, r.revision, "QA estimator", "q07 matrix"); }); await page.waitForTimeout(800); } },
      { id: "move-vertex", label: "Move a run end point so it measures a different length (the store action the canvas drag calls)", apply: async () => { await store((u) => { const s = u.getState(); const r = s.job.runs[0]; s.moveRunVertex(r.id, 1, { x: r.points[1].x - 80, y: r.points[1].y }); }); await page.waitForTimeout(900); } },
      { id: "add-item", label: "Add a second takeoff item (UI)", apply: async () => { await goto("Takeoff"); await page.getByPlaceholder("e.g. Boundary fence").fill("Matrix item B"); await page.getByRole("button", { name: "Add item" }).click(); await page.waitForTimeout(1500); } },
    ] },
    { name: "design exports", prepare: async () => { await openArchitect(true); }, exporter: designExports, kinds: ["dxf", "ifc", "pdf"], edits: [
      { id: "no-edit", label: "No edit: switch screens and export again (control)", apply: async () => { await goto("Takeoff"); await openArchitect(false); } },
      { id: "rename-project", label: "Rename the PROJECT (not the design) again (store action)", apply: async () => { await store((u) => u.getState().updateJobName("SC10 renamed twice for Q-07")); await page.waitForTimeout(800); } },
      { id: "move-vertex", label: "Move a measured run end point again (takeoff edit)", apply: async () => { await store((u) => { const s = u.getState(); const r = s.job.runs[0]; s.moveRunVertex(r.id, 1, { x: r.points[1].x - 40, y: r.points[1].y }); }); await page.waitForTimeout(900); } },
      { id: "rename-design", label: "Rename the DESIGN (UI: Drawing studio > Design name)", apply: async () => { await openArchitect(false); await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800); await page.getByLabel("Design name", { exact: true }).first().fill("Design renamed for Q-07 matrix"); await page.keyboard.press("Tab"); await page.waitForTimeout(1500); } },
    ] },
  ];
  for (const ph of phases) {
    const P = { phase: ph.name, baseline: null, edits: [] }; run.phases.push(P);
    if (ph.prepare) await ph.prepare();
    P.baseline = await ph.exporter();
    const first = await rows();
    P.baselineListStates = first.map((r) => r.state);
    console.log(`[${vp.name}] ${ph.name}: baseline made; list now ${first.length} entries (${[...new Set(first.map((r) => r.state))].join(", ")})`);
    await page.screenshot({ path: join(capDir, `${vp.name}-${ph.name.replace(/ /g, "-")}-baseline-list.png`) });
    for (const e of ph.edits) {
      const before = await revision();
      let applied = true, failure = null;
      try { await e.apply(); } catch (err) { applied = false; failure = String(err.message || err).slice(0, 160); }
      const after = await revision();
      const listBefore = await rows();
      // the oldest row of that kind is the baseline export (the list is newest first)
      const baselineState = (key) => { const hits = listBefore.filter((r) => KIND_ROW[key].test(r.text)); return hits.length ? hits[hits.length - 1].state : "not listed"; };
      const now = await ph.exporter();
      const rec = { id: e.id, label: e.label, applied, failure, revisionBefore: before, revisionAfter: after, perFile: {} };
      for (const k of ph.kinds) {
        const changed = now[k].norm !== P.baseline[k].norm, state = baselineState(k);
        rec.perFile[k] = { bytesChanged: changed, listedState: state, verdict: changed ? (state === "out-of-date" ? "marked (right)" : "FALSE-CURRENT") : (state === "out-of-date" ? "false-stale (same bytes)" : "right (unchanged, current)") };
      }
      P.edits.push(rec);
      await page.screenshot({ path: join(capDir, `${vp.name}-${ph.name.replace(/ /g, "-")}-after-${e.id}.png`) });
      console.log(`[${vp.name}] ${ph.name.padEnd(16)} ${e.id.padEnd(15)} applied ${applied}${failure ? " (" + failure + ")" : ""}; job revision ${before} -> ${after}; ` + ph.kinds.map((k) => `${k}: ${rec.perFile[k].verdict}`).join("; "));
    }
  }
  run.browserErrors = errors; out.browserErrors.push(...errors.map((x) => vp.name + ": " + x));
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `q07-edit-matrix-${tag}.json`), JSON.stringify(out, null, 2) + NL, "ascii");
console.log("browser errors: " + out.browserErrors.length);
