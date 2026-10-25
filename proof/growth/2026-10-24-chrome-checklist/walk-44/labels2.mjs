// Walk 44: the walk-38 label check re-run on the N-01 label fit round 2 (integration 42509239), extended. Two data sets per size:
//   "walk38": exactly the walk-38 data (boards MB-1, SB-2, DB-9, WWWWWWWWWW; listed KIT-1, LGT-2 on two ways, PMP-3, SPR-4, the capital-heavy and wide ids),
//             so the line count and overruns compare with walk 38 and with Codex's copy of the harness;
//   "pair":   the same plus MMMMMMMM-2 on board WWWWWWWWWW (way 2, 0.7 kW, description of 28 Ms ending in 2), to check two ids that differ only at the end.
// For every text line in every node: the drawn box (getBBox) against the node rect (overrun past its right edge, my walk-38 measure) and against the
// text area Codex uses (node width minus 20 px), the natural width without textLength (by measuring a clone), the squeeze ratio where textLength is set,
// whether the full text is in the title, and the specific strings. Headless Chromium, desktop 1280x800 and tablet 834x1112.
// Usage: node labels2.mjs <baseUrl> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [baseUrl = "http://127.0.0.1:8121/", outDir = "."] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const BOARDS = "board,total ways\nMB-1,8\nSB-2,6\nDB-9,4\nWWWWWWWWWW,4\n";
const LOADS38 = "circuit,board,way,load kw,circuit phase,way phase\nKIT-1,MB-1,1,6,L1,L1\nLGT-2,MB-1,2,1.5,L2,L2\nPMP-3,SB-2,1,3.2,L3,L3\nX-9,SB-2,5,0.8,L1,L1\n"
  + "KITCHEN-RANGE-OVEN-MAIN,MB-1,4,7.5,L3,L3\nWWWWWWWW-MMMM,SB-2,3,2,L2,L2\n0000000000,SB-2,4,1,L1,L1\nMMMMMMMM-1,WWWWWWWWWW,1,0.6,L2,L2\n";
const LISTED38 = [["KIT-1", "MB-1", "Kitchen power"], ["LGT-2", "MB-1", "Lighting"], ["PMP-3", "SB-2", "Pump"], ["SPR-4", "SB-2", "Spare"],
  ["KITCHEN-RANGE-OVEN-MAIN", "MB-1", "MAIN KITCHEN RANGE AND WALL OVEN SUPPLY"], ["WWWWWWWW-MMMM", "SB-2", "WWWWWWWWWWWW MMMMMMMMMMMM WWWWWW"],
  ["0000000000", "SB-2", "00000000000000000000000000"], ["MMMMMMMM-1", "WWWWWWWWWW", "MMMMMMMMMMMMMMMMMMMMMMMMMMMM"]];
const SETS = {
  walk38: { loads: LOADS38, listed: LISTED38 },
  pair: { loads: LOADS38 + "MMMMMMMM-2,WWWWWWWWWW,2,0.7,L1,L1\n", listed: [...LISTED38, ["MMMMMMMM-2", "WWWWWWWWWW", "MMMMMMMMMMMMMMMMMMMMMMMMMMM2"]] },
};
const FOUR = ["Way 1 on SB-2 - PMP-3", "Way not assigned - SPR-4", "Way 5 on SB-2 - X-9", "Ways MB-1 2, MB-1 3 - LGT-2"];
const fs = (n) => `fieldset:has(> legend:text-is("${n}"))`;
const report = { baseUrl, startedAt: new Date().toISOString(), runs: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const vp of [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }]) for (const [setName, set] of Object.entries(SETS)) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 }); const page = await context.newPage(); page.setDefaultTimeout(30000);
    const out = { viewport: vp.name, set: setName, errors: [], httpErrors: [] }; report.runs.push(out);
    page.on("pageerror", (e) => out.errors.push(e.message.slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") out.errors.push("console: " + m.text().slice(0, 200)); }); page.on("response", (r) => { if (r.status() >= 400) out.httpErrors.push(r.status() + " " + r.url().slice(0, 120)); });
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
      await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
      const wb = page.locator(".industry-workbench"); await wb.waitFor(); if (!(await wb.evaluate((el) => el.hasAttribute("open")))) await wb.locator("> summary").click();
      await wb.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical"); const form = page.locator("form[data-electrical-worksheet]"); await form.waitFor();
      const paste = async (label, button, text) => { const t = form.getByLabel(label, { exact: true }); await t.scrollIntoViewIfNeeded(); await t.fill(text); await form.getByRole("button", { name: button, exact: true }).click(); await page.waitForTimeout(400); };
      const type = async (loc, text) => { await loc.scrollIntoViewIfNeeded(); await loc.click(); await loc.press("Control+A"); await loc.press("Delete"); await loc.pressSequentially(text, { delay: 2 }); };
      await paste("Boards CSV (paste)", "Import boards", BOARDS);
      for (const [i, [id, board, desc]] of set.listed.entries()) {
        const p = form.locator(fs("Circuit identity")).first(); await p.getByRole("button", { name: "Add listed circuit", exact: true }).click();
        const row = p.locator(fs(`Listed circuit ${i + 1}`)); await row.waitFor();
        await type(row.getByLabel("Listed circuit", { exact: true }), id); await type(row.getByLabel("Listed circuit board", { exact: true }), board);
        await type(row.getByLabel("Listed circuit description", { exact: true }), desc); await type(row.getByLabel("Listed circuit source reference", { exact: true }), `my register line ${i + 1}`);
      }
      await paste("Circuit loads CSV (paste)", "Import circuit loads", set.loads);
      const ways = form.locator(fs("Board ways and spares")).first(); await ways.getByRole("button", { name: "Add circuit way", exact: true }).click();
      const way = ways.locator('fieldset:has(> legend:text-matches("^Circuit way \\\\d+$"))').last(); await way.waitFor();
      await type(way.getByLabel("Board", { exact: true }), "MB-1"); await type(way.getByLabel("Circuit", { exact: true }), "LGT-2"); await type(way.getByLabel("Way number", { exact: true }), "3"); await way.locator("select").first().selectOption("L2");
      await page.keyboard.press("Tab");
      const calc = form.getByRole("button", { name: "Calculate electrical draft", exact: true }); await calc.scrollIntoViewIfNeeded(); await calc.click();
      await form.locator('[data-electrical-result="true"]').waitFor({ timeout: 15000 }); await page.waitForTimeout(800);
      out.texts = await form.evaluate((f) => {
        const svg = f.querySelector("[data-electrical-single-line] svg"); const ns = "http://www.w3.org/2000/svg";
        return [...svg.querySelectorAll("g[data-node-kind]")].flatMap((g) => {
          const rect = g.querySelector("rect.node-shape") ?? g.querySelector("rect"); const rb = rect.getBBox(); const title = g.querySelector("title")?.textContent ?? "";
          return [...g.querySelectorAll("text")].map((t) => {
            const b = t.getBBox(); const tl = t.getAttribute("textLength");
            const clone = t.cloneNode(true); clone.removeAttribute("textLength"); clone.removeAttribute("lengthAdjust"); clone.removeAttribute("clip-path"); clone.setAttribute("visibility", "hidden"); t.parentNode.appendChild(clone); const natural = clone.getBBox().width; clone.remove();
            const textArea = rb.width - 20; const right = b.x + b.width;
            return { kind: g.getAttribute("data-node-kind"), id: g.getAttribute("data-circuit-id") || g.getAttribute("data-board-id") || "", line: t.classList.contains("node-detail") ? "detail" : "label", text: t.textContent,
              drawnWidth: Math.round(b.width * 10) / 10, naturalWidth: Math.round(natural * 10) / 10, nodeWidth: Math.round(rb.width * 10) / 10,
              overrunPastRectPx: Math.round((right - (rb.x + rb.width)) * 10) / 10, overrunTextAreaPx: Math.round(Math.max(b.width - textArea, rb.x - b.x, right - (rb.x + rb.width), 0) * 10) / 10,
              textLength: tl, squeeze: tl ? Math.round((b.width / natural) * 1000) / 1000 : null, fontSizePx: parseFloat(getComputedStyle(t).fontSize), clipped: !!(t.getAttribute("clip-path") ?? t.parentElement?.getAttribute("clip-path")), title };
          });
        });
      });
      const T = out.texts;
      const lab = (kind, id) => T.filter((t) => t.kind === kind && t.id === id && t.line === "label").map((t) => t.text);
      out.summary = {
        textLines: T.length,
        overrunPastRect: T.filter((t) => t.overrunPastRectPx > 0.1).map((t) => `${t.kind}/${t.line} "${t.text}" +${t.overrunPastRectPx}`),
        overrunTextArea: T.filter((t) => t.overrunTextAreaPx > 0.1).map((t) => `${t.kind}/${t.line} "${t.text}" +${t.overrunTextAreaPx}`),
        squeezed: T.filter((t) => t.squeeze !== null).map((t) => `${t.kind}/${t.line} "${t.text}" squeeze ${t.squeeze}`).sort(),
        squeezeMin: Math.min(...T.filter((t) => t.squeeze !== null).map((t) => t.squeeze), 1),
        fourStrings: FOUR.map((s) => ({ s, whole: T.some((t) => t.text === s) })),
        kitchenLoad: lab("load", "KITCHEN-RANGE-OVEN-MAIN"), wideWay: lab("way", "WWWWWWWW-MMMM"),
        kitchenLoadKeepsNumber: lab("load", "KITCHEN-RANGE-OVEN-MAIN").some((s) => s.startsWith("7.5 kW")), wideWayKeepsNumber: lab("way", "WWWWWWWW-MMMM").some((s) => /^Way 3\b/.test(s)),
        noCutNumber: !T.some((t) => /^(7\.\.\.|Way no\.\.\.|\d+\.\.\.)/.test(t.text)),
        mPair: ["circuit", "load", "way", "source"].map((k) => ({ kind: k, m1: T.filter((t) => t.kind === k && t.id === "MMMMMMMM-1").map((t) => t.text), m2: T.filter((t) => t.kind === k && t.id === "MMMMMMMM-2").map((t) => t.text) })).map((x) => ({ ...x, distinct: x.m2.length === 0 ? null : JSON.stringify(x.m1) !== JSON.stringify(x.m2) })),
        wideIds: T.filter((t) => /KITCHEN-RANGE|WWWW|MMMM|0000000000/.test(t.id)).map((t) => `${t.kind}/${t.line}: "${t.text}"${t.squeeze !== null ? " squeeze " + t.squeeze : ""}`),
        titleHasFullId: T.filter((t) => t.id).every((t) => t.title.includes(t.id)),
        titleHoldsText: T.filter((t) => t.line === "label").every((t) => { const core = t.text.replace(/\.\.\./g, "\u0000").split("\u0000").filter(Boolean); return core.every((part) => t.title.includes(part.trim())); }),
      };
      const host = form.locator("[data-electrical-single-line]").first(); await host.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await page.screenshot({ path: join(outDir, `w44-${setName}-left-${vp.name}.png`) });
      await host.evaluate((h) => { let s = h.querySelector("svg").parentElement; while (s && s.scrollWidth <= s.clientWidth) s = s.parentElement; if (s) s.scrollLeft = s.scrollWidth; }); await page.waitForTimeout(300);
      await page.screenshot({ path: join(outDir, `w44-${setName}-right-${vp.name}.png`) });
    } catch (e) { out.error = e.message.slice(0, 300); }
    console.log(vp.name, setName, out.error ? "ERROR " + out.error : `ok ${out.summary.textLines} lines, past-rect ${out.summary.overrunPastRect.length}, text-area ${out.summary.overrunTextArea.length}, squeezed ${out.summary.squeezed.length} (min ${out.summary.squeezeMin})`);
    await context.close();
  }
} finally { report.finishedAt = new Date().toISOString(); writeFileSync(join(outDir, "labels2.json"), JSON.stringify(report, null, 2) + "\n"); await browser.close(); }
