// Walk 38: check the N-01 single-line diagram labels with the 819f7955 regression fixture.
// My own data: the re-walk 27/32 set (boards MB-1, SB-2, DB-9; listed KIT-1, LGT-2 on two ways, PMP-3, SPR-4; schedule-only X-9) plus capital-heavy and
// wide ids and descriptions: KITCHEN-RANGE-OVEN-MAIN, WWWWWWWW-MMMM, 0000000000, MMMMMMMM-1 on a board named WWWWWWWWWW, descriptions in capitals.
// For every text line in every node: the drawn text's getBBox against the node rect (overrun in px past the rect's right edge, unclipped), whether a clip
// path is applied, whether a shortened label ends in "...", whether the id after the last " - " is kept whole, and whether the full text is in the title.
// Headless Chromium only, desktop 1280x800 and tablet 834x1112. Usage: node labels.mjs <baseUrl> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const expectRed = args.includes("--expect-red");
const [baseUrl = "http://127.0.0.1:8121/", outDir = "."] = args.filter(arg => arg !== "--expect-red");
mkdirSync(outDir, { recursive: true });
const BOARDS = "board,total ways\nMB-1,8\nSB-2,6\nDB-9,4\nWWWWWWWWWW,4\n";
const LOADS = "circuit,board,way,load kw,circuit phase,way phase\nKIT-1,MB-1,1,6,L1,L1\nLGT-2,MB-1,2,1.5,L2,L2\nPMP-3,SB-2,1,3.2,L3,L3\nX-9,SB-2,5,0.8,L1,L1\n"
  + "KITCHEN-RANGE-OVEN-MAIN,MB-1,4,7.5,L3,L3\nWWWWWWWW-MMMM,SB-2,3,2,L2,L2\n0000000000,SB-2,4,1,L1,L1\nMMMMMMMM-1,WWWWWWWWWW,1,0.6,L2,L2\n";
const LISTED = [["KIT-1", "MB-1", "Kitchen power"], ["LGT-2", "MB-1", "Lighting"], ["PMP-3", "SB-2", "Pump"], ["SPR-4", "SB-2", "Spare"],
  ["KITCHEN-RANGE-OVEN-MAIN", "MB-1", "MAIN KITCHEN RANGE AND WALL OVEN SUPPLY"], ["WWWWWWWW-MMMM", "SB-2", "WWWWWWWWWWWW MMMMMMMMMMMM WWWWWW"],
  ["0000000000", "SB-2", "00000000000000000000000000"], ["MMMMMMMM-1", "WWWWWWWWWW", "MMMMMMMMMMMMMMMMMMMMMMMMMMMM"]];
const FOUR = ["Way 1 on SB-2 - PMP-3", "Way not assigned - SPR-4", "Way 5 on SB-2 - X-9", "Ways MB-1 2, MB-1 3 - LGT-2"];
const fs = (n) => `fieldset:has(> legend:text-is("${n}"))`;
const report = { baseUrl, startedAt: new Date().toISOString(), runs: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const vp of [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 }); const page = await context.newPage(); page.setDefaultTimeout(30000);
    const out = { viewport: vp.name, errors: [], httpErrors: [] }; report.runs.push(out);
    page.on("pageerror", (e) => out.errors.push(e.message.slice(0, 200)));
    page.on("console", (m) => { if (m.type() === "error") out.errors.push("console: " + m.text().slice(0, 200)); });
    page.on("response", (response) => { if (response.status() >= 400) out.httpErrors.push(`${response.status()} ${response.url()}`); });
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
      await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
      const wb = page.locator(".industry-workbench"); await wb.waitFor(); if (!(await wb.evaluate((el) => el.hasAttribute("open")))) await wb.locator("> summary").click();
      await wb.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical"); const form = page.locator("form[data-electrical-worksheet]"); await form.waitFor();
      const paste = async (label, button, text) => { const t = form.getByLabel(label, { exact: true }); await t.scrollIntoViewIfNeeded(); await t.fill(text); await form.getByRole("button", { name: button, exact: true }).click(); await page.waitForTimeout(400); };
      const type = async (loc, text) => { await loc.scrollIntoViewIfNeeded(); await loc.click(); await loc.press("Control+A"); await loc.press("Delete"); await loc.pressSequentially(text, { delay: 2 }); };
      await paste("Boards CSV (paste)", "Import boards", BOARDS);
      for (const [i, [id, board, desc]] of LISTED.entries()) {
        const p = form.locator(fs("Circuit identity")).first(); await p.getByRole("button", { name: "Add listed circuit", exact: true }).click();
        const row = p.locator(fs(`Listed circuit ${i + 1}`)); await row.waitFor();
        await type(row.getByLabel("Listed circuit", { exact: true }), id); await type(row.getByLabel("Listed circuit board", { exact: true }), board);
        await type(row.getByLabel("Listed circuit description", { exact: true }), desc); await type(row.getByLabel("Listed circuit source reference", { exact: true }), `my register line ${i + 1}`);
      }
      await paste("Circuit loads CSV (paste)", "Import circuit loads", LOADS);
      const ways = form.locator(fs("Board ways and spares")).first(); await ways.getByRole("button", { name: "Add circuit way", exact: true }).click();
      const way = ways.locator('fieldset:has(> legend:text-matches("^Circuit way \\\\d+$"))').last(); await way.waitFor();
      await type(way.getByLabel("Board", { exact: true }), "MB-1"); await type(way.getByLabel("Circuit", { exact: true }), "LGT-2"); await type(way.getByLabel("Way number", { exact: true }), "3"); await way.locator("select").first().selectOption("L2");
      await page.keyboard.press("Tab");
      const calc = form.getByRole("button", { name: "Calculate electrical draft", exact: true }); await calc.scrollIntoViewIfNeeded(); await calc.click();
      await form.locator('[data-electrical-result="true"]').waitFor({ timeout: 15000 }); await page.waitForTimeout(800);
      out.texts = await form.evaluate((f) => {
        const svg = f.querySelector("[data-electrical-single-line] svg");
        return [...svg.querySelectorAll("g[data-node-kind]")].flatMap((g) => {
          const rect = g.querySelector("rect.node-shape"), rb = rect.getBBox(), title = g.querySelector("title")?.textContent ?? "";
          return [...g.querySelectorAll("text")].map((t) => { const b = t.getBBox(); const cp = t.getAttribute("clip-path") ?? t.parentElement?.getAttribute("clip-path");
            const nodeTextWidth = rb.width - 20;
            const right = b.x + b.width;
            const areaOverrun = Math.max(b.width - nodeTextWidth, rb.x - b.x, right - (rb.x + rb.width), 0);
            return { kind: g.getAttribute("data-node-kind"), id: g.getAttribute("data-circuit-id") || g.getAttribute("data-board-id") || "", line: t.classList.contains("node-detail") ? "detail" : "label", text: t.textContent,
              measuredWidthPx: Math.round(b.width * 10) / 10, leftInsetPx: Math.round((b.x - rb.x) * 10) / 10,
              nodeTextWidthPx: Math.round(nodeTextWidth * 10) / 10,
              rightGapPx: Math.round((rb.x + rb.width - right) * 10) / 10, overrunPx: Math.round(areaOverrun * 10) / 10,
              fitsNodeTextWidth: areaOverrun <= 0.1, clipped: !!cp,
              textLength: t.getAttribute("textLength"), title }; });
        });
      });
      // Check every actual browser glyph box against the text area inside its node at both target viewport sizes.
      out.summary = {
        textLines: out.texts.length,
        overrunning: out.texts.filter((t) => !t.fitsNodeTextWidth).map((t) => `${t.kind}/${t.line} "${t.text}" +${t.overrunPx} px${t.clipped ? " (clipped)" : ""}`),
        tightestGapPx: Math.min(...out.texts.map((t) => t.rightGapPx)),
        fourStrings: FOUR.map((s) => ({ s, whole: out.texts.some((t) => t.text === s) })),
        shortenedWithoutEllipsis: out.texts.filter((t) => t.line === "label" && !t.title.includes(t.text) && !/\.\.\./.test(t.text)).map((t) => t.text),
        idSuffixKept: out.texts.filter((t) => t.line === "label" && / - /.test(t.text) && t.id && t.kind !== "board").map((t) => ({ text: t.text, id: t.id, idWhole: t.text.endsWith(" - " + t.id) })),
        titleHasFullId: out.texts.filter((t) => t.id).every((t) => t.title.includes(t.id)),
        kitchenLoadQuantitySurvives: out.texts.some((t) => t.kind === "load" && t.id === "KITCHEN-RANGE-OVEN-MAIN" && t.line === "label" && t.text.startsWith("7.5 kW")),
        wideWayNumberSurvives: out.texts.some((t) => t.kind === "way" && t.id === "WWWWWWWW-MMMM" && t.line === "label" && t.text.startsWith("Way 3")),
        noLoneQuantityOrWayPrefix: !out.texts.some((t) => /^(?:7\.\.\.|Way no\.\.\.)/i.test(t.text)),
        textLengthAdjustments: out.texts.filter((t) => t.textLength !== null).map((t) => ({ kind: t.kind, id: t.id, line: t.line, textLength: t.textLength })),
        wideNodes: out.texts.filter((t) => /KITCHEN-RANGE|WWWW|MMMM|0000000000/.test(t.id)).map((t) => `${t.kind}/${t.line}: "${t.text}" gap ${t.rightGapPx} px`),
      };
      const host = form.locator("[data-electrical-single-line]").first(); await host.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await page.screenshot({ path: join(outDir, `w38-labels-left-${vp.name}.png`) });
      await host.evaluate((h) => { let s = h.querySelector("svg").parentElement; while (s && s.scrollWidth <= s.clientWidth) s = s.parentElement; if (s) s.scrollLeft = s.scrollWidth; }); await page.waitForTimeout(300);
      await page.screenshot({ path: join(outDir, `w38-labels-right-${vp.name}.png`) });
    } catch (e) { out.error = e.message.slice(0, 300); }
    console.log(vp.name, out.error ? "ERROR " + out.error : "ok");
    await context.close();
  }
} finally { report.finishedAt = new Date().toISOString(); writeFileSync(join(outDir, "labels.json"), JSON.stringify(report, null, 2) + "\n"); await browser.close(); }

const allTexts = report.runs.flatMap(run => run.texts ?? []);
const overrunCount = allTexts.filter(text => !text.fitsNodeTextWidth).length;
const hasBrowserErrors = report.runs.some(run => run.error || run.errors.length > 0 || run.httpErrors.length > 0);
const requiredChecksPassed = report.runs.every(run => run.summary?.textLines === 82
  && run.summary.kitchenLoadQuantitySurvives
  && run.summary.wideWayNumberSurvives
  && run.summary.noLoneQuantityOrWayPrefix
  && run.summary.titleHasFullId
  && run.summary.fourStrings.every(entry => entry.whole));
report.verdict = expectRed
  ? overrunCount > 0 && !hasBrowserErrors ? "expected-red" : "expected-red-missing"
  : overrunCount === 0 && !hasBrowserErrors && requiredChecksPassed ? "green" : "failed";
writeFileSync(join(outDir, "labels.json"), JSON.stringify(report, null, 2) + "\n");
console.log(`Walk 38 ${report.verdict}: ${allTexts.length} lines, ${overrunCount} text-area overruns, browser errors ${hasBrowserErrors ? "present" : "none"}`);
if (report.verdict !== (expectRed ? "expected-red" : "green")) process.exitCode = 1;
