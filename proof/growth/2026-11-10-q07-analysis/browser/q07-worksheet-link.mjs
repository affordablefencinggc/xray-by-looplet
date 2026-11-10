// Q-07 analysis (2026-11-10): the quantity chain run -> takeoff -> priced worksheet -> exports. A priced line made from a measured run keeps its own quantity ("a snapshot") and the app says on the worksheet when the takeoff has moved.
// Questions, in the order the journey answers them:
//   W1 a line priced from "Measured wall A" (5 m) says it still matches the takeoff;
//   W2 the priced worksheet CSV exported then is listed Current in Checks > Evidence & exports (its basis is the price-book revision);
//   W3 after the run is shortened (the store action the canvas drag calls; NOT a pointer drag) the takeoff reads 4 m and the worksheet line says "The takeoff now says ... this line is priced at ..." with Update / Keep buttons (the app marks it stale ON THE WORKSHEET);
//   W4 what the export list says now about the worksheet CSV exported before the edit (Current or Out of date) and whether a second export of the worksheet has different bytes (the line still holds 5 m, so the same bytes are expected until the person updates it);
//   W5 after "Update to 4 m" the earlier CSV is listed Out of date (the price-book revision moved) and a new export has different bytes;
//   W6 the "Draft quote" section on the same screen: does it say anything about the takeoff having moved?
// Project: the SC-10 seeded walls, price-book part cut out (see the CORRECTION comment in q07-edit-matrix.mjs: the cut was made on a mistaken belief that the shared seed was stale; the results were measured with it). Look only otherwise: nothing is sent; downloads stay in memory.
// Usage: node q07-worksheet-link.mjs <baseUrl> --tag=<name> [--vp=desktop|tablet]     writes q07-worksheet-link-<tag>.json (ASCII) and captures under q07-worksheet-link-<tag>/
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";
// The shared SC-10 seed is used UNMODIFIED, with the supplier id the e08/e09 harness passes (a UUID). An earlier version of this script cut the seed's price-book and QS-draft part out because my first run threw a ZodError (Invalid UUID at books[0].id): I had passed a non-UUID supplier id, the seed is not stale (probe/seed-zod-error.mjs). The final runs use the full seed.
const SUPPLIER_ID = "10000000-0000-4000-8000-000000000010";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const vpOnly = argv.find((a) => a.startsWith("--vp="))?.slice(5) ?? "";
const capDir = join(here, `q07-worksheet-link-${tag}`); mkdirSync(capDir, { recursive: true });
const NL = String.fromCharCode(10);
const sha = (b) => createHash("sha256").update(b).digest("hex");
// phone-390x844 is a plain viewport (mouse clicks, no touch emulation): a LOOK, as the multi-view-audit rule asks, not a touch proof. The default run (no --vp) is desktop and tablet only.
const ALL_VIEWPORTS = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }, { name: "phone-390x844", width: 390, height: 844 }];
const VIEWPORTS = vpOnly ? ALL_VIEWPORTS.filter((v) => v.name.startsWith(vpOnly)) : ALL_VIEWPORTS.slice(0, 2);
const out = { schema: "xray.q07.worksheet-link/v1", tag, baseUrl, startedAt: new Date().toISOString(), runs: [], browserErrors: [] };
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
  const projectId = "q07-worksheet-" + Date.now();
  await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(SUPPLIER_ID) + ",\"q07-worksheet\")");
  await page.waitForTimeout(800);
  const run = { viewport: vp.name, projectId, steps: {} }; out.runs.push(run);
  const goto = async (name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1000); };
  const store = (fn) => page.evaluate(async (src) => { const { useStudio } = await import("/src/studio/store.ts"); return (new Function("useStudio", "return (" + src + ")(useStudio)"))(useStudio); }, fn.toString());
  const exportsPanel = () => page.locator('section[aria-label="Exports from this project"]');
  const checksRows = async () => { await goto("Checks"); await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await page.waitForTimeout(900); return exportsPanel().locator("li").evaluateAll((els) => els.map((e) => ({ state: e.getAttribute("data-export-state"), text: e.innerText.replace(/\s+/g, " ").slice(0, 240) }))); };
  const worksheetRow = (rows) => { const hits = rows.filter((r) => /Priced worksheet \(CSV\)/.test(r.text)); return hits.map((r) => r.state); };   // newest first
  const toWorksheet = async () => { await goto("Estimate"); await page.getByRole("button", { name: /^Priced worksheet/ }).first().click(); await page.waitForTimeout(800); };
  const exportWorksheet = async () => { const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: "Export priced worksheet CSV" }).first().click()]); const bytes = readFileSync(await dl.path()); await page.waitForTimeout(800); return { file: dl.suggestedFilename(), bytes: bytes.length, sha: sha(bytes), text: bytes.toString("utf8").replace(/\r/g, "").split(NL).slice(0, 4).join(" | ").slice(0, 260) }; };
  const takeoffQuantity = () => store((u) => { const r = u.getState().job.runs[0]; return { label: r.label, lengthM: r.lengthM, revision: u.getState().job.revision }; });
  const quoteText = async () => { const d = page.locator('details[aria-label="Draft quote"]').first(); if (!(await d.count())) return { found: false }; await d.evaluate((e) => { e.open = true; }); await page.waitForTimeout(500); const t = (await d.innerText()).replace(/\s+/g, " "); return { found: true, mentionsTakeoff: /takeoff/i.test(t), mentionsStale: /out of date|stale|has changed|now says|behind/i.test(t), length: t.length, sample: t.slice(0, 420) }; };
  await toWorksheet();
  // W1 price a line from the takeoff
  const from = page.getByLabel("Start from the takeoff");
  const opts = await from.locator("option").allInnerTexts();
  run.steps.offers = opts;
  const wanted = opts.find((o) => /Measured wall A/.test(o));
  if (!wanted) throw Error("no takeoff offer for Measured wall A: " + JSON.stringify(opts));
  await from.selectOption({ label: wanted });
  await page.getByLabel(/Your rate for one unit/).fill("20");
  await page.getByRole("button", { name: "Add priced line" }).click(); await page.waitForTimeout(1500);
  run.steps.w1 = { takeoffLinkText: (await page.locator("[data-takeoff-link]").first().innerText().catch(() => "")).replace(/\s+/g, " "), takeoffNow: await takeoffQuantity() };
  console.log(`[${vp.name}] W1 line priced from the takeoff: "${run.steps.w1.takeoffLinkText}" (run ${run.steps.w1.takeoffNow.lengthM} m, job revision ${run.steps.w1.takeoffNow.revision})`);
  // W2 export it and read the list
  const csv1 = await exportWorksheet();
  let rows = await checksRows();
  run.steps.w2 = { csv: csv1, listStates: worksheetRow(rows) };
  console.log(`[${vp.name}] W2 exported ${csv1.file}; list: ${run.steps.w2.listStates.join(", ")}; csv head: ${csv1.text}`);
  await page.screenshot({ path: join(capDir, `${vp.name}-w2-list-after-export.png`) });
  // W3 shorten the run
  await store((u) => { const s = u.getState(); const r = s.job.runs[0]; s.moveRunVertex(r.id, 1, { x: r.points[1].x - 80, y: r.points[1].y }); });
  await page.waitForTimeout(900);
  const after = await takeoffQuantity();
  await toWorksheet();
  const stale = (await page.locator("[data-takeoff-stale]").first().innerText().catch(() => "")).replace(/\s+/g, " ");
  const summary = (await page.locator('[data-testid="price-lines-summary"]').first().innerText().catch(() => "")).replace(/\s+/g, " ");
  run.steps.w3 = { takeoffNow: after, staleNote: stale, summary, updateButton: await page.getByRole("button", { name: /^Update to/ }).count(), keepButton: await page.getByRole("button", { name: "Keep my quantity" }).count() };
  console.log(`[${vp.name}] W3 run now ${after.lengthM} m (job revision ${after.revision}); worksheet says: "${stale}"; summary: "${summary.slice(0, 160)}"`);
  await page.screenshot({ path: join(capDir, `${vp.name}-w3-worksheet-stale-note.png`) });
  // W4 the export list now, a second export, the quote
  rows = await checksRows();
  // the panel on the same screen that is titled "Drawing, model and quantity check": what does it say while the worksheet line is out of date with the takeoff?
  const consistency = await page.evaluate(() => { const h = [...document.querySelectorAll("h2,h3")].find((x) => /Drawing, model and quantity check/.test(x.textContent || "")); const box = h?.closest("section,div"); return box ? (box.innerText || "").replace(/\s+/g, " ").slice(0, 520) : null; });
  run.steps.w4list = { listStates: worksheetRow(rows), consistencyPanel: consistency };
  console.log(`[${vp.name}] W4 consistency panel while the line is out of date with the takeoff: "${(consistency || "not found").slice(0, 230)}"`);
  await page.screenshot({ path: join(capDir, `${vp.name}-w4-list-after-edit.png`) });
  await toWorksheet();
  const csv2 = await exportWorksheet();
  run.steps.w4 = { listStatesBeforeSecondExport: run.steps.w4list.listStates, secondExport: csv2, sameBytesAsFirst: csv2.sha === csv1.sha };
  console.log(`[${vp.name}] W4 first export is listed: ${run.steps.w4list.listStates.join(", ")}; second export has ${csv2.sha === csv1.sha ? "the SAME" : "DIFFERENT"} bytes as the first`);
  run.steps.w6 = await quoteText();
  // W6b what the quote does while a line is stale: fill the two details the form needs, press Review quote for issue, then Download draft quote PDF, and read what the page says (a refusal sentence, or a file)
  {
    const d = page.locator('details[aria-label="Draft quote"]').first();
    await d.locator('input[aria-label="Quote from"]').fill("Q07 analysis test business");
    await d.locator('input[aria-label="Quote customer"]').fill("Q07 analysis test customer");
    const before = await page.evaluate(() => [...document.querySelectorAll('[role="alert"],[role="status"],.price-warning')].map((e) => (e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean));
    await d.getByRole("button", { name: "Review quote for issue" }).click(); await page.waitForTimeout(1200);
    const afterReview = await page.evaluate(() => [...document.querySelectorAll('[role="alert"],[role="status"],.price-warning')].map((e) => (e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean));
    let downloaded = null;
    const dlPromise = page.waitForEvent("download", { timeout: 4000 }).then((x) => x.suggestedFilename()).catch(() => null);
    await d.getByRole("button", { name: "Download draft quote PDF" }).click(); await page.waitForTimeout(1500);
    downloaded = await dlPromise;
    const afterPdf = await page.evaluate(() => [...document.querySelectorAll('[role="alert"],[role="status"],.price-warning')].map((e) => (e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean));
    run.steps.w6b = { noticesBefore: before.slice(0, 4), afterReview: afterReview.filter((t) => !before.includes(t)).slice(0, 4), afterPdfButton: afterPdf.filter((t) => !afterReview.includes(t)).slice(0, 4), pdfDownloaded: downloaded, refusedByStaleLine: [...afterReview, ...afterPdf].some((t) => /takeoff|out of date|priced at/i.test(t) && !/^The takeoff now says/.test(t)) };
    console.log(`[${vp.name}] W6b quote while the line is stale: review notices ${JSON.stringify(run.steps.w6b.afterReview).slice(0, 260)}; PDF button: file ${downloaded ?? "none"}, notices ${JSON.stringify(run.steps.w6b.afterPdfButton).slice(0, 260)}`);
    await page.screenshot({ path: join(capDir, `${vp.name}-w6b-quote-while-stale.png`) });
  }
  console.log(`[${vp.name}] W6 draft quote section: mentions takeoff ${run.steps.w6.mentionsTakeoff}, mentions stale/changed ${run.steps.w6.mentionsStale}`);
  // W5 update the line
  await page.getByRole("button", { name: /^Update to/ }).first().click(); await page.waitForTimeout(1500);
  const csv3 = await exportWorksheet();
  rows = await checksRows();
  run.steps.w5 = { linkTextAfterUpdate: await (async () => { await toWorksheet(); return (await page.locator("[data-takeoff-link]").first().innerText().catch(() => "")).replace(/\s+/g, " "); })(), listStates: worksheetRow(rows), thirdExport: csv3, differsFromFirst: csv3.sha !== csv1.sha };
  console.log(`[${vp.name}] W5 after Update: "${run.steps.w5.linkTextAfterUpdate}"; list (newest first): ${run.steps.w5.listStates.join(", ")}; third export ${run.steps.w5.differsFromFirst ? "differs from" : "equals"} the first`);
  await checksRows(); await page.screenshot({ path: join(capDir, `${vp.name}-w5-list-after-update.png`) });
  run.browserErrors = errors; out.browserErrors.push(...errors.map((x) => vp.name + ": " + x));
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `q07-worksheet-link-${tag}.json`), JSON.stringify(out, null, 2) + NL, "ascii");
console.log("browser errors: " + out.browserErrors.length);
