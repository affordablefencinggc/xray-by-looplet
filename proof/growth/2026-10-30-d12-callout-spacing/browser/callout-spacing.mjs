// D-12 callout spacing, browser journey. Four scenarios, each in its own browser context from a freshly loaded demonstration design:
//   together   two callouts are placed on the same spot of the paper with real clicks: the first prints where it was placed, the second 18 mm lower (the nearest clear place), the sheet panel says so,
//              the saved design still holds both where they were clicked, the exported sheet PDF prints them apart, and in the issue-set PDF the link over each is over its own printed bubble
//   moved      a callout that is moved onto another one is the one that gives way (Detail 4 stays, Detail 3 prints beside it), and the saved list has the moved one last
//   clear      two callouts placed with room between them print exactly where they were clicked and the panel says nothing (nothing moves that does not have to)
//   paper      two callouts on A1 are brought into the frame of an A3 paper where both land on the same place; the second prints beside the first, and Undo gives the A1 paper and both places back
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events; typing is real keyboard input.
//
//   node callout-spacing.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node callout-spacing.mjs [http://127.0.0.1:8127/] --expect-red  against the previous sheetCallouts.ts, sheetCalloutPlacements.ts and SheetCalloutPlacer.tsx: together, moved and paper must each fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { PDFArray, PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["together", "moved", "clear", "paper"], RED = ["together", "moved", "paper"];
const scenarios = (red ? RED : ALL).filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "callout-spacing.red.json" : "callout-spacing.json");
const runsDir = red ? "runs-red" : "runs";
const SOURCE_PATHS = ["src/studio/architect/sheetCallouts.ts", "src/studio/architect/sheetCalloutPlacements.ts", "src/studio/architect/sheetCalloutSpacing.ts", "src/studio/architect/sheetCalloutGeometry.ts", "src/studio/architect/SheetCalloutPlacer.tsx"];
const MM = 72 / 25.4, A3 = [420, 297];
const DOT = " " + String.fromCharCode(183) + " "; // the middle dot the sheet picker puts between a sheet's number and its name (kept out of the source so the file stays ASCII)
const { pdfAllTextRuns } = await import(pathToFileURL(join(repoRoot, "src/studio/architect/pdfTestReader.ts")).href);

// ---- PDFs ------------------------------------------------------------------------------------------------------------------------------------
/** The link annotations of every page: where each box is (points from the bottom-left corner) and which page it opens. Read through pdf-lib, a different reader from the one that wrote nothing here (the app wrote it). */
async function linksPerPage(bytes) {
  const doc = await PDFDocument.load(bytes);
  const refs = doc.getPages().map((page) => page.ref.toString());
  return doc.getPages().map((page) => {
    const found = [], annots = page.node.Annots();
    if (annots) for (let i = 0; i < annots.size(); i++) {
      const a = annots.lookup(i, PDFDict);
      if (a.get(PDFName.of("Subtype"))?.toString() !== "/Link") continue;
      found.push({ rect: a.lookup(PDFName.of("Rect"), PDFArray).asArray().map((n) => Number(n.toString())), goesToPage: refs.indexOf(a.lookup(PDFName.of("Dest"), PDFArray).get(0).toString()) });
    }
    return found;
  });
}

// ---- the page --------------------------------------------------------------------------------------------------------------------------------
const clearance = (locator) => locator.evaluate((el) => {
  let top = 0, bottom = innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p === document.body || p === document.documentElement) continue;
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  }
  const r = el.getBoundingClientRect();
  const bars = [...document.querySelectorAll("body *")].filter((e) => { const p = getComputedStyle(e).position; return p === "sticky" || p === "fixed"; })
    .map((e) => e.getBoundingClientRect()).filter((x) => x.width > 100 && x.height > 8 && x.right > r.left && x.left < r.right && x.bottom > top && x.top < bottom);
  const middle = (top + bottom) / 2;
  for (const x of bars) { if ((x.top + x.bottom) / 2 < middle) top = Math.max(top, x.bottom); else bottom = Math.min(bottom, x.top); }
  return { top: r.top, bottom: r.bottom, visibleTop: top, visibleBottom: bottom };
});
async function scrollClear(page, locator, edge = "top") {
  const vp = page.viewportSize();
  for (let i = 0; i < 10; i++) {
    const c = await clearance(locator);
    const dy = edge === "top" ? c.top - (c.visibleTop + 8) : c.bottom - (c.visibleBottom - 8);
    if (Math.abs(dy) <= 6) return;
    await page.mouse.move(vp.width * 0.4, vp.height * 0.55); await page.mouse.wheel(0, dy); await page.waitForTimeout(350);
  }
}
const storedProject = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? { key: k, project: JSON.parse(localStorage.getItem(k)) } : null; });
const storedReferences = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("xray:sheet-references:v1:")); return k ? JSON.parse(localStorage.getItem(k)).references : []; });
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

/** Everything one scenario needs from the page. */
function tools(page) {
  const paper = page.locator("svg.arch-paper").first(), placer = page.locator('[data-testid="sheet-callouts"]');
  const activeSelect = page.getByLabel("Active drawing sheet", { exact: true }), paperSelect = page.getByLabel("Paper size", { exact: true });
  const t = {
    paper, placer, activeSelect, paperSelect,
    callouts: () => paper.evaluate((svg) => [...svg.querySelectorAll("g[data-callout]")].map((g) => {
      const circle = g.querySelector("circle"), box = g.getBBox();
      return { id: g.getAttribute("data-callout"), texts: [...g.querySelectorAll("text")].map((x) => x.textContent), cx: Number(circle?.getAttribute("cx")), cy: Number(circle?.getAttribute("cy")), box: { x: box.x, y: box.y, w: box.width, h: box.height } };
    })),
    /** The bubbles by their tag. */
    async bubbles() { return Object.fromEntries((await t.callouts()).map((c) => [c.texts[0], c])); },
    /** The row of the sheet panel for one reference: what it says about where the callout is and, when it moved, how far. */
    row: (label) => placer.locator("li[data-callout-reference]").filter({ has: page.locator("strong", { hasText: new RegExp(`^${label}$`) }) }),
    rowText: async (label) => (await t.row(label).innerText()).replace(/\s+/g, " ").trim(),
    alerts: async () => (await page.locator("[role=alert]").allInnerTexts()).join(" | "),
    statuses: async () => (await page.locator("[role=status]").allInnerTexts()).join(" | "),
    onPaper: ([mmX, mmY]) => page.evaluate(([x, y]) => { const svg = document.querySelector("svg.arch-paper"); const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, [mmX, mmY]),
    async clickPaper(mm) {
      await scrollClear(page, paper, "top");
      const pt = await t.onPaper(mm), size = page.viewportSize();
      if (pt.y > size.height - 80 || pt.y < 80) { await paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); }
      const q = await t.onPaper(mm);
      await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500);
    },
    async typeInto(locator, text) {
      await locator.scrollIntoViewIfNeeded(); await locator.click();
      await page.keyboard.press("Control+A"); await page.keyboard.press("Delete");
      if (text) await page.keyboard.type(text, { delay: 15 });
    },
    /** Pick an option of a select with the arrow keys, the way a keyboard user does. */
    async choose(select, wanted) {
      await select.scrollIntoViewIfNeeded(); await select.focus();
      const labels = await select.evaluate((s) => [...s.options].map((o) => o.textContent));
      const matches = (l) => (wanted instanceof RegExp ? wanted.test(l) : l === wanted);
      const target = labels.findIndex(matches);
      assert.ok(target >= 0, `no option ${wanted} in ${labels.join(" | ")}`);
      let at = await select.evaluate((s) => s.selectedIndex);
      while (at !== target) { await page.keyboard.press(at < target ? "ArrowDown" : "ArrowUp"); at += at < target ? 1 : -1; await page.waitForTimeout(250); }
      await page.waitForTimeout(700);
    },
    /** Load the demonstration, open Drawing sheets, add `extraSheets` sheets and leave the first (A-101) active. */
    async start(extraSheets) {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
      await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
      for (let i = 0; i < extraSheets; i++) { await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900); }
      if (extraSheets) await t.choose(activeSelect, /^A-101/);
    },
    async sheetName(number) {
      const row = (await activeSelect.locator("option").allTextContents()).find((o) => o.startsWith(number + " "));
      assert.ok(row, "no sheet " + number);
      return row.split(DOT)[1];
    },
    async addReference(label, target) {
      await t.typeInto(page.getByLabel("Reference label"), label);
      await t.choose(page.getByLabel("Reference target sheet"), await t.sheetName(target));
      await page.getByRole("button", { name: "Add reference", exact: true }).click(); await page.waitForTimeout(800);
    },
    async arm(label) {
      await scrollClear(page, placer, "top");
      await placer.getByRole("button", { name: new RegExp(`^(Place|Move) ${label}( on the sheet)?$`) }).click(); await page.waitForTimeout(300);
    },
    async place(label, mm) { await t.arm(label); await t.clickPaper(mm); },
    async download(button, ms = 40000) {
      const [d] = await Promise.all([page.waitForEvent("download", { timeout: ms }), button.click()]);
      return readFileSync(await d.path());
    },
    /** Review and export an issue of the named sheets (the checkboxes) as the current drawing revision. */
    async issue(numbers) {
      const details = page.locator("details.arch-issue-set");
      await details.locator("summary").scrollIntoViewIfNeeded();
      if (!(await details.evaluate((d) => d.open))) await details.locator("summary").click();
      await page.waitForTimeout(400);
      for (const n of numbers) { const box = page.getByRole("checkbox", { name: new RegExp(n) }); if (!(await box.isChecked())) await box.check(); }
      await page.getByRole("button", { name: "Review issue", exact: true }).click(); await page.waitForTimeout(600);
      return t.download(page.getByRole("button", { name: "Export issue PDF", exact: true }));
    },
    async studio(action) {
      await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
      await page.getByRole("button", { name: new RegExp(`^${action}:`) }).click(); await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1200);
    },
  };
  return t;
}

const evidence = makeEvidence({ schema: "xray.d12.callout-spacing/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);
/** Keep a file a scenario produced (an exported PDF) and record it, with its hash, in the result. */
function keep(vp, name, bytes, kind) {
  const relative = `${runsDir}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, runsDir, vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}
const boxesApart = (a, b) => a.box.y + a.box.h <= b.box.y + 0.01 || b.box.y + b.box.h <= a.box.y + 0.01 || a.box.x + a.box.w <= b.box.x + 0.01 || b.box.x + b.box.w <= a.box.x + 0.01;
const PRINTED_LOWER = /Printed 18 mm lower than where it was placed, to keep clear of another callout\./;

// ---- the scenarios ---------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async together({ page, t, ok, vp }) {
    await t.start(2);
    await t.addReference("Detail 3", "S-002");
    await t.addReference("Detail 4", "S-002");
    await t.addReference("Section A", "S-003");
    await t.place("Detail 3", [100, 80]);
    const first = (await t.bubbles())["Detail 3"];
    ok("Detail 3 was placed with a click and is on the paper where it was clicked", first && near(first.cx, 100, 1.5) && near(first.cy, 80, 1.5), JSON.stringify(first));
    await t.place("Detail 4", [100, 80]);
    const stored = (await storedProject(page)).project.calloutPlacements ?? [];
    ok("the second click was at the same screen point, so the saved design holds two places that are exactly the same", stored.length === 2 && stored[0].x === stored[1].x && stored[0].y === stored[1].y, JSON.stringify(stored));
    const [x0, y0] = [stored[0].x, stored[0].y];
    const together = await t.bubbles(), d3 = together["Detail 3"], d4 = together["Detail 4"];
    ok("two bubbles are on the paper", Boolean(d3 && d4), JSON.stringify(Object.keys(together)));
    ok("Detail 3 prints where it was placed", d3.cx === x0 && d3.cy === y0, `${d3.cx}, ${d3.cy} for ${x0}, ${y0}`);
    ok("Detail 4 prints straight below it, 18 mm lower, the nearest place its footprint is clear", d4.cx === x0 && near(d4.cy, y0 + 18, 0.001), `${d4.cx}, ${d4.cy}`);
    ok("the two bubbles, with their text, do not overlap on the paper", boxesApart(d3, d4), JSON.stringify([d3.box, d4.box]));
    const rowOne = await t.rowText("Detail 3"), rowTwo = await t.rowText("Detail 4");
    ok("the sheet panel says where each was placed", rowOne.includes(`Placed ${Math.round(x0)} mm across, ${Math.round(y0)} mm down`) && rowTwo.includes(`Placed ${Math.round(x0)} mm across, ${Math.round(y0)} mm down`), `${rowOne} || ${rowTwo}`);
    ok("and says Detail 4 prints 18 mm lower than where it was placed, to keep clear of another callout; Detail 3 has no such line", PRINTED_LOWER.test(rowTwo) && !/Printed/.test(rowOne), `${rowOne} || ${rowTwo}`);
    await scrollClear(page, t.row("Detail 3"), "top");
    await shot(page, vp.name, "01-panel-says-it-moved.png", "the Callouts on this sheet panel: Detail 3 and Detail 4 both placed at the same place (Placed 100 mm across, 80 mm down); under Detail 4 only, the line 'Printed 18 mm lower than where it was placed, to keep clear of another callout.'");
    await t.place("Section A", [60, 130]);
    ok("a third callout placed in the clear margin at the left of the plan prints where it was clicked", near((await t.bubbles())["Section A"].cx, 60, 1.5) && !/Printed/.test(await t.rowText("Section A")), await t.rowText("Section A"));
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "02-paper-two-apart.png", "the paper preview: Detail 3 and Detail 4 one above the other with their sheet numbers (S-002), and Section A (S-003) in the margin to the left of the plan, lower down");

    // The sheet PDF prints them apart.
    const sheet = await t.download(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    keep(vp, "sheet-A-101.pdf", sheet, "sheet PDF with two callouts placed together");
    const runs = await pdfAllTextRuns(sheet), tag = (text) => runs.find((r) => r.text === text);
    ok("the sheet PDF prints Detail 3 where it was placed (its tag 1.3 mm above the bubble's centre)", tag("Detail 3") && near(tag("Detail 3").y, (A3[1] - y0 + 1.3) * MM, 0.1), JSON.stringify(tag("Detail 3")));
    ok("and Detail 4 18 mm below it, in the same column", tag("Detail 4") && near(tag("Detail 3").y - tag("Detail 4").y, 18 * MM, 0.1) && near(tag("Detail 3").x, tag("Detail 4").x, 0.1), JSON.stringify([tag("Detail 3"), tag("Detail 4")]));

    // The issue-set PDF: A-101 and S-002 (not S-003). Each link is over its own printed bubble.
    const issue = await t.issue(["A-101", "S-002"]);
    keep(vp, "issue-set-spacing.pdf", issue, "issue-set PDF with two callouts placed together and a third to a sheet that is not in the issue");
    const pages = await linksPerPage(issue);
    ok("the issue PDF has a register page and the two issued sheets", pages.length === 3, String(pages.length));
    const onA = pages[1];
    ok("A-101's page has two links, both to S-002's page (the callout to S-003, which is not in the issue, has none)", onA.length === 2 && onA.every((l) => l.goesToPage === 2) && pages[0].length === 0 && pages[2].length === 0, JSON.stringify(pages));
    const centre = (r) => [(r[0] + r[2]) / 2 / MM, A3[1] - (r[1] + r[3]) / 2 / MM], sizeOf = (r) => [(r[2] - r[0]) / MM, (r[3] - r[1]) / MM];
    const [upper, lower] = [...onA].sort((a, b) => b.rect[1] - a.rect[1]);
    ok("the upper link is over the bubble where Detail 3 was placed, 12 mm across", near(centre(upper.rect)[0], x0, 0.05) && near(centre(upper.rect)[1], y0, 0.05) && near(sizeOf(upper.rect)[0], 12, 0.05), JSON.stringify([centre(upper.rect), sizeOf(upper.rect)]));
    ok("the lower link is over the bubble where Detail 4 is printed, 18 mm lower", near(centre(lower.rect)[0], x0, 0.05) && near(centre(lower.rect)[1], y0 + 18, 0.05) && near(sizeOf(lower.rect)[1], 12, 0.05), JSON.stringify([centre(lower.rect), sizeOf(lower.rect)]));
    ok("the two link boxes do not overlap", upper.rect[1] >= lower.rect[3] - 0.01, JSON.stringify([upper.rect, lower.rect]));
    const issueRuns = await pdfAllTextRuns(issue);
    ok("the callout to S-003 is printed in the issue PDF although it is not a link", issueRuns.some((r) => r.text === "Section A") && issueRuns.some((r) => r.text === "S-003"));

    // The places are what was clicked: a reload prints the same, and the record still holds both places unchanged.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
    const after = await t.bubbles(), kept = (await storedProject(page)).project.calloutPlacements ?? [];
    ok("after a reload the second bubble prints 18 mm lower again, and the saved places of the two are still the two clicks, unchanged", after["Detail 4"] && near(after["Detail 4"].cy - after["Detail 3"].cy, 18, 0.001) && kept.length === 3 && kept.slice(0, 2).every((p) => p.x === x0 && p.y === y0), JSON.stringify([after["Detail 3"]?.cy, after["Detail 4"]?.cy, kept]));
  },

  async moved({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference("Detail 3", "S-002");
    await t.addReference("Detail 4", "S-002");
    await t.place("Detail 3", [100, 80]);
    await t.place("Detail 4", [160, 80]);
    const before = await t.bubbles();
    ok("placed 60 mm apart, both print where they were clicked and the panel says nothing about moving", near(before["Detail 3"].cx, 100, 1.5) && near(before["Detail 4"].cx, 160, 1.5) && near(before["Detail 3"].cy, before["Detail 4"].cy, 0.001) && !/Printed/.test(await t.placer.innerText()), JSON.stringify([before["Detail 3"].cx, before["Detail 4"].cx]));
    const fourPlace = [before["Detail 4"].cx, before["Detail 4"].cy];
    await t.place("Detail 3", [160, 80]);
    const after = await t.bubbles();
    ok("Detail 3 was moved onto Detail 4's place: Detail 4, which was there first, prints where it was", after["Detail 4"].cx === fourPlace[0] && after["Detail 4"].cy === fourPlace[1], JSON.stringify(after["Detail 4"]));
    ok("and Detail 3, the one just placed, prints straight below it, 18 mm lower", after["Detail 3"].cx === fourPlace[0] && near(after["Detail 3"].cy, fourPlace[1] + 18, 0.001), JSON.stringify(after["Detail 3"]));
    ok("the panel says so on Detail 3's row and not on Detail 4's", PRINTED_LOWER.test(await t.rowText("Detail 3")) && !/Printed/.test(await t.rowText("Detail 4")), `${await t.rowText("Detail 3")} || ${await t.rowText("Detail 4")}`);
    const refs = await storedReferences(page), idOf = (label) => refs.find((r) => r.label === label).id;
    const list = (await storedProject(page)).project.calloutPlacements;
    ok("the saved list has the callout that was moved last", list.length === 2 && list[0].referenceId === idOf("Detail 4") && list[1].referenceId === idOf("Detail 3") && list[0].x === list[1].x && list[0].y === list[1].y, JSON.stringify(list));
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "03-moved-one-gives-way.png", "the paper after Detail 3 was moved onto Detail 4: Detail 4 where it was, Detail 3 directly below it");
    await scrollClear(page, t.row("Detail 3"), "top");
    await shot(page, vp.name, "04-panel-detail-3-moved.png", "the panel: Detail 3's row carries 'Printed 18 mm lower than where it was placed', Detail 4's row does not");
  },

  async clear({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference("Detail 3", "S-002");
    await t.addReference("Detail 4", "S-002");
    await t.place("Detail 3", [100, 80]);
    await t.place("Detail 4", [130, 80]);
    const stored = (await storedProject(page)).project.calloutPlacements, drawn = await t.bubbles();
    ok("two callouts 30 mm apart print exactly where they were placed", drawn["Detail 3"].cx === stored[0].x && drawn["Detail 3"].cy === stored[0].y && drawn["Detail 4"].cx === stored[1].x && drawn["Detail 4"].cy === stored[1].y, JSON.stringify([drawn["Detail 3"], drawn["Detail 4"], stored]));
    ok("the panel has no 'Printed ... than where it was placed' line and no warning", !/Printed/.test(await t.placer.innerText()) && (await t.placer.locator("[data-callout-spacing]").count()) === 0 && !/no clear place/.test(await t.placer.innerText()));
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "05-clear-nothing-moves.png", "two callouts with room between them, both where they were clicked, and the panel without any line about moving");
  },

  async paper({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference("Detail 3", "S-002");
    await t.addReference("Section A", "S-002");
    await t.choose(t.paperSelect, "A1");
    ok("the paper is A1 (841 x 594)", (await t.paper.getAttribute("viewBox")) === "0 0 841 594", String(await t.paper.getAttribute("viewBox")));
    await t.place("Detail 3", [600, 400]);
    await t.place("Section A", [650, 450]);
    const onA1 = await t.bubbles();
    ok("on A1 the two callouts are 50 mm apart across and print where they were clicked", near(onA1["Detail 3"].cx, 600, 2) && near(onA1["Section A"].cx, 650, 2) && !/Printed/.test(await t.placer.innerText()), JSON.stringify([onA1["Detail 3"].cx, onA1["Section A"].cx]));
    const placedOnA1 = (await storedProject(page)).project.calloutPlacements;
    await t.choose(t.paperSelect, "A3");
    ok("the paper is A3 (420 x 297) and the sheet says both callouts were moved inside the new frame", (await t.paper.getAttribute("viewBox")) === "0 0 420 297" && /2 callouts were moved inside the frame of the new paper size\./.test(await t.statuses()), await t.statuses());
    const onA3 = await t.bubbles();
    ok("both landed on the corner of the frame; Detail 3, placed first, prints on it", onA3["Detail 3"].cx === 406 && onA3["Detail 3"].cy === 243, JSON.stringify(onA3["Detail 3"]));
    ok("Section A prints beside it instead of on top: 18 mm higher, the nearest clear place", onA3["Section A"].cx === 406 && onA3["Section A"].cy === 225 && boxesApart(onA3["Detail 3"], onA3["Section A"]), JSON.stringify(onA3["Section A"]));
    const rowText = await t.rowText("Section A");
    ok("the panel gives Section A's place as the corner of the frame and says it prints 18 mm higher than that", /Placed 406 mm across, 243 mm down/.test(rowText) && /Printed 18 mm higher than where it was placed, to keep clear of another callout\./.test(rowText), rowText);
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "06-a3-two-callouts-kept-apart.png", "after the paper is made smaller (A1 to A3) both callouts are in the corner of the frame: Detail 3 on it and Section A 18 mm above it");
    await t.studio("Undo");
    ok("Undo gives the A1 paper back", (await t.paper.getAttribute("viewBox")) === "0 0 841 594");
    const back = await t.bubbles(), restored = (await storedProject(page)).project.calloutPlacements;
    ok("and both callouts where they were clicked, with the places in the design as they were", near(back["Detail 3"].cx, 600, 2) && near(back["Section A"].cx, 650, 2) && JSON.stringify(restored) === JSON.stringify(placedOnA1) && !/Printed/.test(await t.placer.innerText()), JSON.stringify(restored));
  },
};

// ---- running ----------------------------------------------------------------------------------------------------------------------------------
async function runScenario(vp, name) {
  const errors = [], checks = [];
  // A browser of its own for each scenario: the design view draws a live 3D model, and one browser that has run several of them can lose a tab.
  const browser = await chromium.launch({ headless: true });
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (what, condition, detail = "") => { checks.push({ name: what, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, what + (detail ? ": " + clean(detail) : "")); };
  const t = tools(page);
  try {
    await SCENARIOS[name]({ page, t, ok, vp });
    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${name}: ${checks.length} checks passed`);
    return null;
  } catch (error) {
    if (/Target crashed/.test(String(error?.message ?? error))) throw error; // the machine, not a check: the caller starts the scenario again
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await scrollClear(page, t.paper, "top").catch(() => {});
    await shot(page, vp.name, red ? `red-state-${name}.png` : `failure-${name}.png`, "the page at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) });
    if (red) { console.log(`[${vp.name}] ${name}: RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

let failure = null;
try {
  const reds = [];
  for (const vp of runViewports) for (const name of scenarios) {
    let failedAt;
    for (let attempt = 1; ; attempt++) {
      try { failedAt = await runScenario(vp, name); break; }
      catch (error) {
        // The one thing a rerun is allowed for is the browser losing its tab (Playwright says Target crashed): that is the machine, not the app, and the scenario starts again from a fresh design in a fresh browser.
        if (attempt === 1 && /Target crashed/.test(String(error?.message ?? error))) { evidence.tabCrashes = [...(evidence.tabCrashes ?? []), { viewport: vp.name, scenario: name }]; console.log(`[${vp.name}] ${name}: the browser lost its tab, starting the scenario again`); continue; }
        throw error;
      }
    }
    reds.push({ vp: vp.name, name, failedAt });
  }
  if (red) {
    const green = reds.filter((r) => !r.failedAt);
    assert.ok(!green.length, "the red run must fail a check in every scenario at every viewport; it did not in: " + green.map((r) => `${r.vp} ${r.name}`).join(", "));
    evidence.redFailures = reds;
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  finish(evidence, resultPath, failure);
  console.log((red ? "CALLOUT SPACING RED RUN " : "CALLOUT SPACING GREEN RUN ") + evidence.result);
}
