// Re-walk 35: the re-walk 33 harness re-run against Codex t2's fix tip cb3171a0 (feature/electrical-n01-register-edges), with added measures for the fix:
// blank-row adoption (X-9, MEN-8, KIT-10; PMP-3 still refused) and what follows it, the "Not calculated" status near the button, the previous-result notice,
// and the visible label text after shortening. Otherwise as re-walk 33:
// Re-walk 33: independent, evidence-only check of Codex t2 N-01 round 3 (register edges), code at 53f10c61 served from my own clone.
// Headless Chromium only, desktop 1280x800 and tablet 834x1112, real clicks, typing, pastes, an upload and reloads. My own synthetic data (as re-walks
// 27 and 32): boards MB-1, SB-2, DB-9; listed KIT-1, LGT-2, PMP-3, SPR-4; loads and ways by CSV incl. the schedule-only X-9; a typed second way for LGT-2;
// DWG-1 with a typed mention of KIT-1 and a typed mention of MEN-8 (an id that is only in that mention); dwg-mentions.csv with KIT-1 and IMP-9 (only there);
// containment route R-01 "KIT-1, KIT-10" (KIT-10 only there).
// R1 renames onto every kind of existing id; R2 Calculate with a refused rename pending; R3 long ids and descriptions in the SVG; R4 the voltage-drop
// run number; R5 the known dead end: a new blank row cannot take the schedule-only X-9.
// Usage: node n01-round3.mjs <baseUrl> <outDir> [scenarios, e.g. 12345]   (ONLY_VP=desktop|tablet to run one size)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [baseUrl = "http://127.0.0.1:8121/", outDir = ".", only = "12345"] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const VIEWPORTS = [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }].filter((v) => !process.env.ONLY_VP || v.name === process.env.ONLY_VP);
const LONG_ID = "KITCHEN-RANGE-OVEN-CIRCUIT-LONG-ID-01";
const LONG_DESC = "Kitchen power for range, oven, dishwasher and island bench outlets on the north wall";
const BOARDS_CSV = "board,total ways\nMB-1,8\nSB-2,6\nDB-9,4\n";
const LOADS_CSV = "circuit,board,way,load kw,circuit phase,way phase\nKIT-1,MB-1,1,6,L1,L1\nLGT-2,MB-1,2,1.5,L2,L2\nPMP-3,SB-2,1,3.2,L3,L3\nX-9,SB-2,5,0.8,L1,L1\n";
const MENTIONS_CSV = "document,circuit,board\nDWG-1,KIT-1,MB-1\nDWG-1,IMP-9,SB-2\n";
const report = { baseUrl, codeUnderTest: "53f10c61 (feature/electrical-n01-register-edges, xray-engine-codex-t2)", startedAt: new Date().toISOString(), runs: [] };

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
async function addRow(form, parent, button, child) {
  const prefix = child.replace(/ \d+$/, "");
  const p = form.locator(fs(parent)).first(); const b = p.getByRole("button", { name: button, exact: true }); await b.scrollIntoViewIfNeeded(); await b.click();
  const row = p.locator(`fieldset:has(> legend:text-matches("^${prefix} \\\\d+$"))`).last(); await row.waitFor(); return row;
}
async function pasteImport(form, pasteLabel, button, text) {
  const ta = form.getByLabel(pasteLabel, { exact: true }); await ta.scrollIntoViewIfNeeded(); await ta.fill(text);
  await form.getByRole("button", { name: button, exact: true }).click(); await form.page().waitForTimeout(400);
}
async function listCircuit(form, index, id, board, desc, ref = `my register line ${index}`) {
  const row = await addRow(form, "Circuit identity", "Add listed circuit", `Listed circuit ${index}`);
  await typeInto(row.getByLabel("Listed circuit", { exact: true }), id);
  await typeInto(row.getByLabel("Listed circuit board", { exact: true }), board);
  await typeInto(row.getByLabel("Listed circuit description", { exact: true }), desc);
  await typeInto(row.getByLabel("Listed circuit source reference", { exact: true }), ref);
}
async function mention(form, index, circuit, board, source) {
  const men = await addRow(form, "Circuit identity", "Add mention", `Mention ${index}`);
  await typeInto(men.getByLabel("Mention document", { exact: true }), "DWG-1"); await typeInto(men.getByLabel("Mention circuit", { exact: true }), circuit);
  await typeInto(men.getByLabel("Mention board", { exact: true }), board); await typeInto(men.getByLabel("Mention source reference", { exact: true }), source);
}
async function seed(page, form, { kitDesc = "Kitchen power" } = {}) {
  await pasteImport(form, "Boards CSV (paste)", "Import boards", BOARDS_CSV);
  await listCircuit(form, 1, "KIT-1", "MB-1", kitDesc);
  await listCircuit(form, 2, "LGT-2", "MB-1", "Lighting");
  await listCircuit(form, 3, "PMP-3", "SB-2", "Pump");
  await listCircuit(form, 4, "SPR-4", "SB-2", "Spare");
  await pasteImport(form, "Circuit loads CSV (paste)", "Import circuit loads", LOADS_CSV);
  const way = await addRow(form, "Board ways and spares", "Add circuit way", "Circuit way 1");
  await typeInto(way.getByLabel("Board", { exact: true }), "MB-1"); await typeInto(way.getByLabel("Circuit", { exact: true }), "LGT-2"); await typeInto(way.getByLabel("Way number", { exact: true }), "3");
  await way.locator("select").first().selectOption("L2");
  const doc = await addRow(form, "Circuit identity", "Add drawing or schedule", "Drawing or schedule 1");
  await typeInto(doc.getByLabel("Document", { exact: true }), "DWG-1"); await typeInto(doc.getByLabel("Document revision", { exact: true }), "A");
  await mention(form, 1, "KIT-1", "MB-1", "my markup on DWG-1");
  await mention(form, 2, "MEN-8", "SB-2", "my markup on DWG-1, second note");
  await form.getByLabel("Or upload a mentions CSV file", { exact: true }).setInputFiles({ name: "dwg-mentions.csv", mimeType: "text/csv", buffer: Buffer.from(MENTIONS_CSV) });
  await page.waitForTimeout(500); await form.getByRole("button", { name: "Import mentions", exact: true }).click(); await page.waitForTimeout(500);
  const ro = await addRow(form, "Containment routes", "Add route", "Route 1"); await typeInto(ro.getByLabel("Route", { exact: true }), "R-01"); await typeInto(ro.getByLabel("Route circuits", { exact: true }), "KIT-1, KIT-10");
  const sg = await addRow(form, "Containment routes", "Add segment", "Segment 1"); await typeInto(sg.getByLabel("Segment", { exact: true }), "S-1"); await typeInto(sg.getByLabel("Segment route", { exact: true }), "R-01");
  await typeInto(sg.getByLabel("Segment length (m)", { exact: true }), "12"); await typeInto(sg.getByLabel("Segment length (m) source reference", { exact: true }), "my route sketch");
  await page.keyboard.press("Tab"); await page.waitForTimeout(300);
}
async function calculate(page, form) {
  const b = form.getByRole("button", { name: "Calculate electrical draft", exact: true }); await b.scrollIntoViewIfNeeded(); await b.click();
  await form.locator('[data-electrical-result="true"]').waitFor({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500);
}
const ids = (form) => form.evaluate((f) => {
  const byLegend = (parent, childPrefix, label) => { const p = [...f.querySelectorAll("fieldset")].find((x) => x.querySelector(":scope > legend")?.textContent === parent); if (!p) return [];
    return [...p.querySelectorAll("fieldset")].filter((x) => x.querySelector(":scope > legend")?.textContent.startsWith(childPrefix)).map((x) => { const l = [...x.querySelectorAll("label")].find((y) => y.firstChild?.textContent === label); return l?.querySelector("input,select,textarea")?.value ?? null; }); };
  return { registry: byLegend("Circuit identity", "Listed circuit", "Listed circuit"), loads: byLegend("Load schedule", "Circuit load", "Circuit"), ways: byLegend("Board ways and spares", "Circuit way", "Circuit"),
    mentions: byLegend("Circuit identity", "Mention", "Mention circuit"), routes: byLegend("Containment routes", "Route", "Route circuits") };
});
const diagram = (form) => form.evaluate((f) => {
  const result = f.querySelector('[data-electrical-result="true"]'); if (!result) return { result: false };
  const svg = result.querySelector("[data-electrical-single-line] svg"); if (!svg) return { result: true, svg: false };
  const nodes = [...svg.querySelectorAll("g[data-node-kind]")].map((g) => {
    const rect = g.querySelector("rect.node-shape") ?? g.querySelector(":scope > rect"), rb = rect.getBBox();
    const texts = [...g.querySelectorAll("text")].map((t) => { const b = t.getBBox(), cp = t.getAttribute("clip-path") ?? t.parentElement?.getAttribute("clip-path");
      const clipId = cp ? cp.replace(/^url\(#|\)$/g, "") : null; const clipRect = clipId ? svg.querySelector(`[id="${clipId}"] rect`)?.getBBox() : null;
      return { text: t.textContent, unclippedOverrun: Math.round(b.x + b.width - (rb.x + rb.width)), clipped: !!clipRect, clipInsideNode: clipRect ? clipRect.x >= rb.x && clipRect.x + clipRect.width <= rb.x + rb.width && clipRect.y >= rb.y && clipRect.y + clipRect.height <= rb.y + rb.height : null }; });
    return { kind: g.getAttribute("data-node-kind"), id: g.getAttribute("data-circuit-id") || g.getAttribute("data-board-id") || "", title: g.querySelector("title")?.textContent ?? "", texts }; });
  return { result: true, svg: true, nodes, summaries: [...svg.querySelectorAll(".diagram-summary")].map((t) => t.querySelector("title")?.textContent ?? t.textContent), pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
const kwSum = (d) => (d.nodes ?? []).filter((n) => n.kind === "load").reduce((a, n) => { const m = /^([\d.]+) kW/.exec(n.texts[0]?.text ?? ""); return a + (m ? +m[1] : 0); }, 0);
/** Where the refusal is, relative to the field, and whether a person can see both without scrolling. */
const visibility = async (page, form, input) => form.evaluate((f, el) => {
  const m = f.querySelector("[data-circuit-rename-error]"); const seen = (e) => { if (!e) return null; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) return false; const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
  const fr = el.getBoundingClientRect(), mr = m?.getBoundingClientRect();
  return { message: m?.textContent ?? null, role: m?.getAttribute("role") ?? null, messageSeen: seen(m), fieldSeen: seen(el), gapBelowFieldPx: mr ? Math.round(mr.top - fr.bottom) : null, ariaInvalid: el.getAttribute("aria-invalid"), describedBy: !!el.getAttribute("aria-describedby") };
}, await input.elementHandle());
async function rename(page, form, index, text, { commit = "Tab" } = {}) {
  const input = form.locator(fs("Circuit identity")).locator(fs(`Listed circuit ${index}`)).getByLabel("Listed circuit", { exact: true });
  await input.scrollIntoViewIfNeeded(); await input.click(); await input.press("Control+A"); await input.press("Delete");
  for (const ch of text) await page.keyboard.type(ch);
  await page.keyboard.press(commit); await page.waitForTimeout(500);
  return { typed: text, commit, valueAfter: await input.inputValue(), ...(await visibility(page, form, input)), after: await ids(form) };
}
/** Focus the field and leave it again without typing: clears a shown refusal so Calculate can run. */
async function clearRefusal(form, index) { const input = form.locator(fs("Circuit identity")).locator(fs(`Listed circuit ${index}`)).getByLabel("Listed circuit", { exact: true }); await input.click(); await input.press("Tab"); }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** A "Not calculated" status near the Calculate button: its text, whether it is seen, and its distance from the button. */
const notCalculated = async (form, calc) => form.evaluate((f, b) => {
  const el = [...f.querySelectorAll("[role=status],[role=alert],p,span,div")].filter((e) => /^Not calculated/i.test(e.textContent.trim()) && e.children.length < 4).pop();
  if (!el) return null; const r = el.getBoundingClientRect(), br = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + Math.min(20, r.width / 2), r.top + r.height / 2);
  return { text: el.textContent.replace(/\s+/g, " ").trim().slice(0, 300), role: el.getAttribute("role"), seen: !!t && (t === el || el.contains(t)), gapFromButtonPx: Math.round(Math.min(Math.abs(r.top - br.bottom), Math.abs(br.top - r.bottom))), focused: document.activeElement === el || el.contains(document.activeElement) };
}, await calc.elementHandle());
const shot = (page, vp, name) => page.screenshot({ path: join(outDir, `r3-${name}-${vp.name}.png`) });

const SCENARIOS = {
  async 1(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page); await seed(page, form);
    const base = await ids(form); out.base = base;
    await calculate(page, form); const d0 = await diagram(form); out.baseDiagram = { kwSum: kwSum(d0), summaries: d0.summaries, alerts: await form.locator("[role=alert]").allInnerTexts() };
    out.renames = {};
    for (const [name, text] of [["listed PMP-3", "PMP-3"], ["schedule-only X-9", "X-9"], ["schedule-only other case x-9", "x-9"], ["listed other case pmp-3", "pmp-3"], ["typed mention only MEN-8", "MEN-8"], ["containment only KIT-10", "KIT-10"], ["imported mention only IMP-9", "IMP-9"], ["empty", ""], ["spaces", "   "]]) {
      const r = await rename(page, form, 2, text);
      out.renames[name] = { ...r, after: undefined, recordsUnchanged: same(r.after, base) || null, registryAfter: r.after.registry.join(","), loadsAfter: r.after.loads.join(","), waysAfter: r.after.ways.join(",") };
      if (name === "schedule-only X-9") await shot(page, vp, "R1-refusal-beside-field");
      if (r.valueAfter !== "LGT-2" && r.valueAfter !== "") { out.renames[name].renameBack = await rename(page, form, 2, "LGT-2").then((b) => ({ valueAfter: b.valueAfter, message: b.message, registryAfter: b.after.registry.join(",") })); }
      // Retype the old id after a refusal: it must just work.
      const retype = await rename(page, form, 2, "LGT-2");
      out.renames[name].retypeOld = { valueAfter: retype.valueAfter, message: retype.message, recordsUnchanged: same(retype.after, base) };
    }
    out.ownCaseChange = await rename(page, form, 2, "lgt-2").then((r) => ({ valueAfter: r.valueAfter, message: r.message, registryAfter: r.after.registry.join(","), loadsAfter: r.after.loads.join(",") }));
    await calculate(page, form); const d1 = await diagram(form); out.afterAllDiagram = { kwSum: kwSum(d1), summaries: d1.summaries, sameSummaries: same(d1.summaries, d0.summaries) };
    await context.close();
  },
  async 2(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page); await seed(page, form);
    const input = form.locator(fs("Circuit identity")).locator(fs("Listed circuit 2")).getByLabel("Listed circuit", { exact: true });
    // Type a duplicate, then click Calculate straight away (the click leaves the field first).
    await input.scrollIntoViewIfNeeded(); await input.click(); await input.press("Control+A"); await input.pressSequentially("PMP-3", { delay: 5 });
    const calc = form.getByRole("button", { name: "Calculate electrical draft", exact: true }); await calc.scrollIntoViewIfNeeded();
    const y0 = await page.evaluate(() => scrollY); await calc.click(); await page.waitForTimeout(800);
    out.clickCalculateWithDuplicateTyped = { ...(await visibility(page, form, input)), valueAfter: await input.inputValue(), result: await form.locator('[data-electrical-result="true"]').count(), pageScrolledBy: (await page.evaluate(() => scrollY)) - y0, registry: (await ids(form)).registry.join(",") };
    await shot(page, vp, "R2-calculate-with-refusal");
    await calc.scrollIntoViewIfNeeded(); await calc.click(); await page.waitForTimeout(800);
    const v2 = await visibility(page, form, input);
    out.secondCalculateClick = { result: await form.locator('[data-electrical-result="true"]').count(), message: v2.message, messageSeen: v2.messageSeen, fieldSeen: v2.fieldSeen, calculateButtonSeen: await calc.evaluate((b) => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === b || b.contains(t)); }),
      notCalculated: await notCalculated(form, calc) };
    await shot(page, vp, "R2-second-calculate-click");
    await clearRefusal(form, 2); await calculate(page, form);
    out.afterClearingRefusal = { result: await form.locator('[data-electrical-result="true"]').count(), summaries: (await diagram(form)).summaries?.slice(0, 1) };
    // Enter while the duplicate is typed (the form is submitted with the rename pending).
    await input.scrollIntoViewIfNeeded(); await input.click(); await input.press("Control+A"); await input.pressSequentially("PMP-3", { delay: 5 }); await input.press("Enter"); await page.waitForTimeout(800);
    out.enterWithDuplicateTyped = { ...(await visibility(page, form, input)), valueAfter: await input.inputValue(), result: await form.locator('[data-electrical-result="true"]').count(), registry: (await ids(form)).registry.join(","),
      previousResultNotice: await form.evaluate((f) => [...f.querySelectorAll("[role=status],[role=alert],p,div")].map((e) => e.textContent.replace(/\s+/g, " ").trim()).filter((t) => t.length < 300 && /previous|earlier|still shown|last calculation|not recalculated|result below/i.test(t)).slice(0, 3)) };
    await shot(page, vp, "R2-enter-with-previous-result");
    await context.close();
  },
  async 3(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page); await seed(page, form, { kitDesc: LONG_DESC });
    await listCircuit(form, 5, "SUB-MAIN-FEED-TO-WORKSHOP-OUTBUILDING-07", "SB-2", "Submain feeder to the detached workshop outbuilding at the rear boundary", "my register line 5, long source reference text for the feeder record");
    out.longRename = await rename(page, form, 1, LONG_ID).then((r) => ({ valueAfter: r.valueAfter, message: r.message }));
    await calculate(page, form); const d = await diagram(form);
    const all = (d.nodes ?? []).flatMap((n) => n.texts.map((t) => ({ kind: n.kind, id: n.id, ...t })));
    out.texts = all.length; out.unclipped = all.filter((t) => !t.clipped).map((t) => t.kind + ":" + t.text);
    out.clipOutsideNode = all.filter((t) => t.clipped && !t.clipInsideNode).map((t) => t.kind + ":" + t.text);
    out.wouldOverrunWithoutClip = all.filter((t) => t.unclippedOverrun > 0).map((t) => `${t.kind}:${t.unclippedOverrun}px:${t.text}`);
    out.longTitles = (d.nodes ?? []).filter((n) => /KITCHEN|SUB-MAIN/.test(n.id)).map((n) => n.kind + ": " + n.title.slice(0, 160));
    out.visibleLabels = (d.nodes ?? []).filter((n) => /KITCHEN|SUB-MAIN|LGT-2/.test(n.id)).map((n) => `${n.kind}: ${n.texts[0]?.text} | ${n.texts[1]?.text ?? ""}`);
    out.pageOverflowX = d.pageOverflowX;
    const host = form.locator("[data-electrical-single-line]").first(); await host.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await shot(page, vp, "R3-long-labels-left");
    await host.evaluate((h) => { let s = h.querySelector("svg").parentElement; while (s && s.scrollWidth <= s.clientWidth) s = s.parentElement; if (s) s.scrollLeft = s.scrollWidth; }); await page.waitForTimeout(300); await shot(page, vp, "R3-long-labels-right");
    await context.close();
  },
  async 4(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page); await seed(page, form);
    const runs = form.locator(fs("Voltage drop")).first();
    out.runLegendsBefore = await runs.locator('fieldset > legend').allInnerTexts();
    const run2 = await addRow(form, "Voltage drop", "Add voltage drop run", "Run 2"); await typeInto(run2.getByLabel("Circuit", { exact: true }), "KIT-1");
    out.runLegends = await runs.locator('fieldset > legend').allInnerTexts();
    await calculate(page, form);
    out.errorsShown = (await form.locator("[role=alert]").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").slice(0, 300));
    await shot(page, vp, "R4-run-2-error");
    await context.close();
  },
  // R6: a worksheet saved with two rows whose ids differ only in case (PMP-3 and pmp-3), made by editing the saved JSON as an older build could leave it.
  async 6(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    let form = await openWorksheet(page); await seed(page, form); await page.waitForTimeout(1500);
    out.storageEdit = await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) { const raw = localStorage.getItem(k); if (!raw || !raw.includes('"identityCircuits"')) continue;
        const lib = JSON.parse(raw); const draft = lib.drafts?.electrical; if (!draft) continue; const rows = draft.form.identityCircuits;
        rows[1].circuitId = "pmp-3"; localStorage.setItem(k, JSON.stringify(lib)); return rows.map((r) => r.circuitId); }
      return null; });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
    form = await openWorksheet(page);
    out.loaded = (await ids(form)).registry;
    await calculate(page, form); out.alertsOnCalculate = await form.locator("[role=alert]").allInnerTexts();
    out.renameRow2 = await rename(page, form, 2, "LGT-2").then((r) => ({ valueAfter: r.valueAfter, message: r.message, messageSeen: r.messageSeen, gap: r.gapBelowFieldPx, registry: r.after.registry.join(",") }));
    await shot(page, vp, "R6-saved-case-duplicate-refused");
    out.renameRow3 = await rename(page, form, 3, "PMP-9").then((r) => ({ valueAfter: r.valueAfter, message: r.message, messageSeen: r.messageSeen, gap: r.gapBelowFieldPx, registry: r.after.registry.join(",") }));
    await context.close();
  },
  async 5(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const form = await openWorksheet(page); await seed(page, form);
    await calculate(page, form); out.notice = ((await diagram(form)).summaries ?? []).find((s) => /not in the circuit list/.test(s)) ?? null;
    const row = await addRow(form, "Circuit identity", "Add listed circuit", "Listed circuit 5");
    const before = await ids(form);
    out.adoptX9 = await rename(page, form, 5, "X-9").then((r) => ({ valueAfter: r.valueAfter, message: r.message, messageSeen: r.messageSeen, fieldSeen: r.fieldSeen, registryAfter: r.after.registry.join(","), loadsUnchanged: same(r.after.loads, before.loads), waysUnchanged: same(r.after.ways, before.ways) }));
    await shot(page, vp, "R5-new-row-adopts-X-9");
    // The adopted circuit, then: is it still called unlisted, and does a later rename carry its schedule records with it?
    const row5 = form.locator(fs("Circuit identity")).locator(fs("Listed circuit 5"));
    await typeInto(row5.getByLabel("Listed circuit board", { exact: true }), "SB-2"); await typeInto(row5.getByLabel("Listed circuit description", { exact: true }), "Garden lights");
    await typeInto(row5.getByLabel("Listed circuit source reference", { exact: true }), "my register line 5"); await page.keyboard.press("Tab");
    await calculate(page, form); const d1 = await diagram(form);
    out.afterAdoption = { result: d1.result, summaries: d1.summaries, x9Nodes: (d1.nodes ?? []).filter((n) => n.id === "X-9").map((n) => n.kind + ": " + n.texts.map((t) => t.text).join(" | ")),
      alerts: (await form.locator("[role=alert],[role=status]").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").slice(0, 200)).filter(Boolean).slice(0, 6) };
    await shot(page, vp, "R5-after-adoption-calculate");
    out.renameAdopted = await rename(page, form, 5, "GDN-9").then((r) => ({ valueAfter: r.valueAfter, message: r.message, loads: r.after.loads.join(","), ways: r.after.ways.join(",") }));
    // Other blank-row adoptions: an id only in a typed mention, only in a containment route; and a listed id, which must still be refused.
    for (const [i, id] of [[6, "MEN-8"], [7, "KIT-10"], [8, "PMP-3"]]) {
      await addRow(form, "Circuit identity", "Add listed circuit", `Listed circuit ${i}`);
      out["adopt " + id] = await rename(page, form, i, id).then((r) => ({ valueAfter: r.valueAfter, message: r.message, registryAfter: r.after.registry.join(",") }));
    }
    await context.close();
  },
};

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWPORTS) for (const id of only.split("")) {
    const out = { viewport: vp.name, scenario: "R" + id }; report.runs.push(out);
    try { await SCENARIOS[id](browser, vp, out); } catch (e) { out.error = e.message.slice(0, 500); }
    console.log(vp.name, "R" + id, out.error ? "ERROR " + out.error.slice(0, 200) : "ok");
    writeFileSync(join(outDir, "n01-round3.json"), JSON.stringify(report, null, 2) + "\n");
  }
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "n01-round3.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
