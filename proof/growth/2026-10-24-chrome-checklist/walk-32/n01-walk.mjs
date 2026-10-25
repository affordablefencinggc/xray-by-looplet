// Re-walk 32: independent, evidence-only check of the N-01 diagram and rename fixes (merged b6aeb821), with the re-walk 27 data typed and imported
// by hand: boards MB-1 (8 ways) and SB-2 (6 ways) plus a board DB-9 (4 ways) with no listed circuit; listed circuits KIT-1, LGT-2, PMP-3, SPR-4;
// loads and ways by CSV (KIT-1 6 kW, LGT-2 1.5 kW, PMP-3 3.2 kW, load-only X-9 0.8 kW); a typed second way for LGT-2; drawing DWG-1 with a typed
// mention of KIT-1; dwg-mentions.csv uploaded. Headless Chromium only, desktop 1280x800 and tablet 834x1112, real clicks, typing, uploads and reloads.
// Scenarios: S1 renames and the diagram; S2 a rename that touches every linked record, and a 3-phase circuit; S3 duplicate and case-variant ids,
// including a worksheet saved with two rows of the same id (made by editing the saved JSON, as an older build could leave it); S4 a rename onto an id
// that exists only in the schedules (X-9).
// Usage: node n01-walk.mjs <baseUrl> <outDir> [scenarios, e.g. 1234]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [baseUrl = "http://127.0.0.1:8121/", outDir = ".", only = "1234"] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const VIEWPORTS = [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }].filter((v) => !process.env.ONLY_VP || v.name === process.env.ONLY_VP);
const LONG_ID = "KITCHEN-RANGE-OVEN-CIRCUIT-LONG-ID-01";
const BOARDS_CSV = "board,total ways\nMB-1,8\nSB-2,6\nDB-9,4\n";
const LOADS_CSV = "circuit,board,way,load kw,circuit phase,way phase\nKIT-1,MB-1,1,6,L1,L1\nLGT-2,MB-1,2,1.5,L2,L2\nPMP-3,SB-2,1,3.2,L3,L3\nX-9,SB-2,5,0.8,L1,L1\n";
const MTR_CSV = "circuit,board,way,load kw,circuit phase,way phase\nMTR-5,SB-2,2,9,3-phase,not stated\n";
const MENTIONS_CSV = "document,circuit,board\nDWG-1,KIT-1,MB-1\n";
const report = { baseUrl, startedAt: new Date().toISOString(), longId: LONG_ID, longIdLength: LONG_ID.length, runs: [] };

const fs = (name) => `fieldset:has(> legend:text-is("${name}"))`;
async function boot(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message.slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  page.on("dialog", (d) => { errors.push("dialog: " + d.message().slice(0, 100)); d.dismiss().catch(() => {}); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
  return { context, page, errors };
}
async function openWorksheet(page) {
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const wb = page.locator(".industry-workbench"); await wb.waitFor();
  if (!(await wb.evaluate((el) => el.hasAttribute("open")))) { await wb.locator("> summary").scrollIntoViewIfNeeded(); await wb.locator("> summary").click(); }
  await wb.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator("form[data-electrical-worksheet]"); await form.waitFor(); return form;
}
const typeInto = async (loc, text) => { await loc.scrollIntoViewIfNeeded(); await loc.click(); await loc.press("Control+A"); await loc.press("Delete"); if (text) await loc.pressSequentially(text, { delay: 5 }); };
/** Click the add button of a section and return the last row whose legend is "<child prefix> <number>". */
async function addRow(form, parent, button, child) {
  const prefix = child.replace(/ \d+$/, "");
  const p = form.locator(fs(parent)).first(); const b = p.getByRole("button", { name: button, exact: true }); await b.scrollIntoViewIfNeeded(); await b.click();
  const row = p.locator(`fieldset:has(> legend:text-matches("^${prefix} \\\\d+$"))`).last(); await row.waitFor(); return row;
}
async function pasteImport(form, pasteLabel, button, text) {
  const ta = form.getByLabel(pasteLabel, { exact: true }); await ta.scrollIntoViewIfNeeded(); await ta.fill(text);
  await form.getByRole("button", { name: button, exact: true }).click(); await form.page().waitForTimeout(400);
}
async function listCircuit(form, index, id, board, desc) {
  const row = await addRow(form, "Circuit identity", "Add listed circuit", `Listed circuit ${index}`);
  await typeInto(row.getByLabel("Listed circuit", { exact: true }), id);
  await typeInto(row.getByLabel("Listed circuit board", { exact: true }), board);
  await typeInto(row.getByLabel("Listed circuit description", { exact: true }), desc);
  await typeInto(row.getByLabel("Listed circuit source reference", { exact: true }), `my register line ${index}`);
}
async function seed(page, form, { extraLoadsCsv = null } = {}) {
  await pasteImport(form, "Boards CSV (paste)", "Import boards", BOARDS_CSV);
  await listCircuit(form, 1, "KIT-1", "MB-1", "Kitchen power");
  await listCircuit(form, 2, "LGT-2", "MB-1", "Lighting");
  await listCircuit(form, 3, "PMP-3", "SB-2", "Pump");
  await listCircuit(form, 4, "SPR-4", "SB-2", "Spare");
  await pasteImport(form, "Circuit loads CSV (paste)", "Import circuit loads", LOADS_CSV);
  if (extraLoadsCsv) await pasteImport(form, "Circuit loads CSV (paste)", "Import circuit loads", extraLoadsCsv);
  const way = await addRow(form, "Board ways and spares", "Add circuit way", "Circuit way 1");
  await typeInto(way.getByLabel("Board", { exact: true }), "MB-1"); await typeInto(way.getByLabel("Circuit", { exact: true }), "LGT-2"); await typeInto(way.getByLabel("Way number", { exact: true }), "3");
  await way.locator("select").first().selectOption("L2");
  const doc = await addRow(form, "Circuit identity", "Add drawing or schedule", "Drawing or schedule 1");
  await typeInto(doc.getByLabel("Document", { exact: true }), "DWG-1"); await typeInto(doc.getByLabel("Document revision", { exact: true }), "A");
  const men = await addRow(form, "Circuit identity", "Add mention", "Mention 1");
  await typeInto(men.getByLabel("Mention document", { exact: true }), "DWG-1"); await typeInto(men.getByLabel("Mention circuit", { exact: true }), "KIT-1");
  await typeInto(men.getByLabel("Mention board", { exact: true }), "MB-1"); await typeInto(men.getByLabel("Mention source reference", { exact: true }), "my markup on DWG-1");
  await form.getByLabel("Or upload a mentions CSV file", { exact: true }).setInputFiles({ name: "dwg-mentions.csv", mimeType: "text/csv", buffer: Buffer.from(MENTIONS_CSV) });
  await page.waitForTimeout(500); await form.getByRole("button", { name: "Import mentions", exact: true }).click(); await page.waitForTimeout(500);
  return { boards: await statusText(form, "board-import"), loads: (await form.locator("[data-load-import-status]").allInnerTexts()).join(" | "), mentions: await statusText(form, "mention-import") };
}
const statusText = (form, marker) => form.locator(`[data-${marker}-status]`).first().innerText().catch(() => null);
async function calculate(page, form) {
  const b = form.getByRole("button", { name: "Calculate electrical draft", exact: true }); await b.scrollIntoViewIfNeeded(); await b.click();
  await form.locator('[data-electrical-result="true"]').waitFor({ timeout: 15000 }).catch(() => {}); await page.waitForTimeout(500);
}
/** Ids as they stand in the registry and in each linked list. */
const ids = (form) => form.evaluate((f) => {
  const byLegend = (parent, childPrefix, label) => { const p = [...f.querySelectorAll("fieldset")].find((x) => x.querySelector(":scope > legend")?.textContent === parent); if (!p) return [];
    return [...p.querySelectorAll("fieldset")].filter((x) => x.querySelector(":scope > legend")?.textContent.startsWith(childPrefix)).map((x) => { const l = [...x.querySelectorAll("label")].find((y) => y.firstChild?.textContent === label); return l?.querySelector("input,select,textarea")?.value ?? null; }); };
  return { registry: byLegend("Circuit identity", "Listed circuit", "Listed circuit"), loads: byLegend("Load schedule", "Circuit load", "Circuit"), loadKw: byLegend("Load schedule", "Circuit load", "Connected load (kW)"),
    ways: byLegend("Board ways and spares", "Circuit way", "Circuit"), mentions: byLegend("Circuit identity", "Mention", "Mention circuit"), mentionSources: byLegend("Circuit identity", "Mention", "Mention source reference"),
    protected: byLegend("Protection", "Protected circuit", "Circuit"), devices: byLegend("Protection", "Device", "Protects circuit"), earthed: byLegend("Earthing and bonding", "Earthed circuit", "Circuit"),
    tests: byLegend("Test records and handover", "Required test", "Circuit"), results: byLegend("Test records and handover", "Test result", "Result circuit"), runs: byLegend("Voltage drop", "Run", "Circuit"),
    routes: byLegend("Containment routes", "Route", "Route circuits") };
});
/** Diagram facts read from the SVG and the result text. */
const diagram = (page, form) => form.evaluate((f) => {
  const result = f.querySelector('[data-electrical-result="true"]'); if (!result) return { result: false };
  const host = result.querySelector("[data-electrical-single-line]"), svg = host?.querySelector("svg");
  if (!svg) return { result: true, svg: false, resultText: result.innerText.replace(/\s+/g, " ").slice(0, 600) };
  const nodes = [...svg.querySelectorAll("g[data-node-kind]")].map((g) => { const rect = g.querySelector("rect"), label = g.querySelector(".node-label") ?? g.querySelector("text");
    let lw = null, overrun = null; try { const lb = label.getBBox(), rb = rect.getBBox(); lw = Math.round(lb.width); overrun = Math.round((lb.x + lb.width) - (rb.x + rb.width)); } catch {} return { overrun, kind: g.getAttribute("data-node-kind"), id: g.getAttribute("data-circuit-id") || g.getAttribute("data-board-id") || "", label: label?.textContent ?? "", title: g.querySelector("title")?.textContent ?? "", rectW: rect ? +rect.getAttribute("width") : null, labelW: lw }; });
  const summaries = [...svg.querySelectorAll(".diagram-summary")].map((t) => t.querySelector("title")?.textContent ?? t.textContent);
  const scroller = svg.closest("[tabindex], .industry-diagram, div") ?? host; const scrollNote = result.querySelector("[data-electrical-diagram-scroll-note]");
  const r = scrollNote?.getBoundingClientRect();
  return { result: true, svg: true, width: +svg.getAttribute("width"), height: +svg.getAttribute("height"), nodes, summaries,
    scroll: { clientW: scroller.clientWidth, scrollW: scroller.scrollWidth }, scrollNote: scrollNote ? { text: scrollNote.textContent, shown: !!(r && r.width && r.height) } : null,
    pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    identityText: [...result.querySelectorAll("li, p")].map((e) => e.textContent.replace(/\s+/g, " ").trim()).filter((t) => /mention|not in the circuit list|listed more than once|more than once|unlisted|no listed circuit/i.test(t)).slice(0, 20) };
});
const kwSum = (d) => (d.nodes ?? []).filter((n) => n.kind === "load").reduce((a, n) => { const m = /^([\d.]+) kW/.exec(n.label); return a + (m ? +m[1] : 0); }, 0);
/** Rename the listed circuit in row index (1-based) by real typing; commit with Tab (leave the box) or Enter. Returns what the page shows. */
async function rename(page, form, index, text, { commit = "Tab", watch = false } = {}) {
  const row = form.locator(fs("Circuit identity")).locator(fs(`Listed circuit ${index}`));
  const input = row.getByLabel("Listed circuit", { exact: true });
  await input.scrollIntoViewIfNeeded(); await input.click(); await input.press("Control+A"); await input.press("Delete");
  const during = [];
  for (const ch of text) { await page.keyboard.type(ch); if (watch) { const s = await ids(form); during.push({ typed: await input.inputValue(), loads: s.loads.join(","), ways: s.ways.join(","), registry: s.registry.join(",") }); } }
  await page.keyboard.press(commit); await page.waitForTimeout(400);
  const msg = form.locator("[data-circuit-rename-error]");
  const message = (await msg.count()) ? await msg.first().innerText() : null;
  const msgBox = (await msg.count()) ? await msg.first().boundingBox() : null;
  const vh = page.viewportSize().height;
  // Is the message actually seen: the element at its centre is the message itself (not a sticky bar over it, not off the window).
  const messageSeen = (await msg.count()) ? await msg.first().evaluate((m) => { const r = m.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (y < 0 || y > innerHeight) return false; const top = document.elementFromPoint(x, y); return !!top && (top === m || m.contains(top)); }) : null;
  return { typed: text, commit, valueAfter: await input.inputValue().catch(() => null), message, messageSeen, messageOnScreen: msgBox ? msgBox.y >= 0 && msgBox.y + msgBox.height <= vh : null,
    messageDistanceAboveField: msgBox ? Math.round(((await input.boundingBox())?.y ?? 0) - msgBox.y) : null, during: watch ? during : undefined, after: await ids(form) };
}
const shot = (page, vp, name) => page.screenshot({ path: join(outDir, `n01-${name}-${vp.name}.png`) });
async function diagramShot(page, form, vp, name) { const host = form.locator("[data-electrical-single-line]").first(); if (await host.count()) { await host.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); } await shot(page, vp, name); }

const SCENARIOS = {
  async 1(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page);
    out.imports = await seed(page, form);
    out.start = await ids(form);
    await calculate(page, form); out.diagram = await diagram(page, form); out.diagramKwSum = kwSum(out.diagram);
    await diagramShot(page, form, vp, "S1-diagram");
    out.renameToExisting = await rename(page, form, 2, "PMP-3"); await shot(page, vp, "S1-rename-to-existing");
    await calculate(page, form); out.afterRefusedRename = { summaries: (await diagram(page, form)).summaries };
    out.renameToEmpty = await rename(page, form, 2, "");
    out.renameToSpaces = await rename(page, form, 2, "   ");
    out.renameToExistingEnter = await rename(page, form, 2, "PMP-3", { commit: "Enter" });
    out.typedThroughExisting = await rename(page, form, 2, "KIT-10", { watch: true });
    out.renameBack = await rename(page, form, 2, "LGT-2");
    out.typedTowardExisting = await rename(page, form, 2, "PMP-", { watch: true });
    out.renameBack2 = await rename(page, form, 2, "LGT-2");
    out.longRename = await rename(page, form, 1, LONG_ID);
    await calculate(page, form); out.longDiagram = await diagram(page, form);
    await diagramShot(page, form, vp, "S1-long-id-diagram");
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
    const form2 = await openWorksheet(page); out.afterReload = await ids(form2); await calculate(page, form2); out.afterReloadDiagram = { summaries: (await diagram(page, form2)).summaries, nodes: (await diagram(page, form2)).nodes?.length };
    await context.close();
  },
  async 2(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page);
    out.imports = await seed(page, form, { extraLoadsCsv: MTR_CSV });
    await listCircuit(form, 5, "MTR-5", "SB-2", "Three-phase motor");
    const pc = await addRow(form, "Protection", "Add protected circuit", "Protected circuit 1"); await typeInto(pc.getByLabel("Circuit", { exact: true }), "KIT-1");
    const dv = await addRow(form, "Protection", "Add device", "Device 1"); await typeInto(dv.getByLabel("Device", { exact: true }), "CB-K1"); await typeInto(dv.getByLabel("Protects circuit", { exact: true }), "KIT-1");
    const ec = await addRow(form, "Earthing and bonding", "Add earthed circuit", "Earthed circuit 1"); await typeInto(ec.getByLabel("Circuit", { exact: true }), "KIT-1");
    const rt = await addRow(form, "Test records and handover", "Add required test", "Required test 1"); await typeInto(rt.getByLabel("Circuit", { exact: true }), "KIT-1"); await typeInto(rt.getByLabel("Test", { exact: true }), "Continuity"); await typeInto(rt.getByLabel("Unit", { exact: true }), "ohm");
    const rs = await addRow(form, "Test records and handover", "Add test result", "Test result 1"); await typeInto(rs.getByLabel("Result", { exact: true }), "T-K1"); await typeInto(rs.getByLabel("Result circuit", { exact: true }), "KIT-1"); await typeInto(rs.getByLabel("Result test", { exact: true }), "Continuity"); await typeInto(rs.getByLabel("Measured value", { exact: true }), "0.3"); await typeInto(rs.getByLabel("Measured unit", { exact: true }), "ohm");
    const vd = await addRow(form, "Voltage drop", "Add voltage drop run", "Run 1"); await typeInto(vd.getByLabel("Circuit", { exact: true }), "KIT-1");
    const ro = await addRow(form, "Containment routes", "Add route", "Route 1"); await typeInto(ro.getByLabel("Route", { exact: true }), "R-01"); await typeInto(ro.getByLabel("Route circuits", { exact: true }), "KIT-1, PMP-3, KIT-10");
    out.before = await ids(form);
    out.rename = await rename(page, form, 1, "OVEN-7");
    await calculate(page, form); out.diagram = await diagram(page, form);
    out.calculateMessages = (await form.locator("[role=alert], [data-electrical-errors], .industry-errors").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").slice(0, 400));
    await context.close();
  },
  // S5: a 3-phase circuit drawn, on the clean re-walk 27 data plus MTR-5 (9 kW, 3-phase, SB-2 way 2, way phase not stated).
  async 5(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page);
    await seed(page, form, { extraLoadsCsv: MTR_CSV });
    await listCircuit(form, 5, "MTR-5", "SB-2", "Three-phase motor");
    await calculate(page, form); const d = await diagram(page, form);
    out.summaries = d.summaries; out.kwSum = kwSum(d);
    out.threePhaseNodes = (d.nodes ?? []).filter((n) => n.id === "MTR-5").map((n) => ({ kind: n.kind, label: n.label, title: n.title.slice(0, 220) }));
    const host = form.locator("[data-electrical-single-line]").first();
    if (await host.count()) { await host.evaluate((h) => { const s = h.querySelector("svg"); const g = [...s.querySelectorAll("g[data-node-kind]")].find((x) => x.getAttribute("data-circuit-id") === "MTR-5"); g?.scrollIntoView({ block: "center", inline: "center" }); }); await page.waitForTimeout(300); }
    await shot(page, vp, "S5-three-phase");
    // Both text lines of every load node, then the diagram scrolled sideways to its load column.
    out.loadLines = await host.evaluate((h) => {
      const svg = h.querySelector("svg"); let sc = svg.parentElement; while (sc && sc.scrollWidth <= sc.clientWidth) sc = sc.parentElement;
      if (sc) sc.scrollLeft = sc.scrollWidth;
      return [...svg.querySelectorAll('g[data-node-kind="load"]')].map((g) => ({ id: g.getAttribute("data-circuit-id"), label: g.querySelector(".node-label")?.textContent, detail: g.querySelector(".node-detail")?.textContent }));
    });
    await host.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    await shot(page, vp, "S5-three-phase-load-column");
    await context.close();
  },
  async 3(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    let form = await openWorksheet(page);
    await seed(page, form);
    const row5 = await addRow(form, "Circuit identity", "Add listed circuit", "Listed circuit 5");
    out.newRowWithExistingId = await rename(page, form, 5, "KIT-1");
    out.caseVariant = await rename(page, form, 2, "pmp-3");
    await calculate(page, form); const d = await diagram(page, form); out.caseVariantDiagram = { summaries: d.summaries, identity: d.identityText, nodes: (d.nodes ?? []).filter((n) => /pmp-3|PMP-3/i.test(n.id)).map((n) => n.kind + ":" + n.id) };
    out.renameBackFromCase = await rename(page, form, 2, "LGT-2");
    await page.getByRole("button", { name: "Remove listed circuit 5", exact: true }).click().catch(() => {});
    await page.waitForTimeout(1500);
    // A worksheet saved with two rows of the same id: edit the saved JSON (rows 2 and 3 both PMP-3), reload, and try to rename one of them.
    out.storageEdit = await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) { const raw = localStorage.getItem(k); if (!raw || !raw.includes('"identityCircuits"')) continue;
        const lib = JSON.parse(raw); const draft = lib.drafts?.electrical; if (!draft) continue; const rows = draft.form.identityCircuits; const before = rows.map((r) => r.circuitId);
        rows[1].circuitId = "PMP-3"; localStorage.setItem(k, JSON.stringify(lib)); return { key: "industry drafts", before, after: rows.map((r) => r.circuitId) }; }
      return null; });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
    form = await openWorksheet(page);
    out.loadedDuplicate = await ids(form);
    await calculate(page, form); const dd = await diagram(page, form); out.duplicateDiagram = { summaries: dd.summaries, identity: dd.identityText, kwSum: kwSum(dd) };
    out.renameDuplicateRow2 = await rename(page, form, 2, "LGT-2"); await shot(page, vp, "S3-ambiguous-rename");
    out.renameDuplicateRow3 = await rename(page, form, 3, "PMP-9");
    await context.close();
  },
  async 4(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page);
    await seed(page, form);
    await calculate(page, form); const d0 = await diagram(page, form); out.before = { summaries: d0.summaries, kwSum: kwSum(d0) };
    out.renameOntoScheduleOnly = await rename(page, form, 2, "X-9");
    await calculate(page, form); const d1 = await diagram(page, form);
    out.after = { summaries: d1.summaries, kwSum: kwSum(d1), identity: d1.identityText, loadNodes: (d1.nodes ?? []).filter((n) => n.kind === "load").map((n) => n.label) };
    await diagramShot(page, form, vp, "S4-renamed-onto-X-9");
    out.renameBack = await rename(page, form, 2, "LGT-2");
    await calculate(page, form); const d2 = await diagram(page, form);
    out.afterRenameBack = { summaries: d2.summaries, kwSum: kwSum(d2), loadNodes: (d2.nodes ?? []).filter((n) => n.kind === "load").map((n) => n.label) };
    await context.close();
  },
};

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWPORTS) for (const id of only.split("")) {
    const out = { viewport: vp.name, scenario: "S" + id }; report.runs.push(out);
    try { await SCENARIOS[id](browser, vp, out); } catch (e) { out.error = e.message.slice(0, 500); }
    console.log(vp.name, "S" + id, out.error ? "ERROR " + out.error.slice(0, 200) : "ok");
    writeFileSync(join(outDir, "n01-walk.json"), JSON.stringify(report, null, 2) + "\n");
  }
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "n01-walk.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
