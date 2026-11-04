// D-12 end to end (the chief's order of 2026-11-04), browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks, keys, typing and file downloads:
//   e2e  a second sheet S-002 is added; the drawing revision is A and the set is issued as R1 (A-101 and S-002); a line is drawn and the revision set to B; a reference Detail 1 from A-101 to S-002 PINNED to R1 and a
//        reference Detail 2 to the LIVE S-002 are made and their callouts placed on A-101's paper (Detail 1 shows the revision it is pinned to and no SUPERSEDED while R1 is current); the set is issued as R2 (a PDF is
//        exported and read back: one link annotation, over Detail 2's bubble, to the page of S-002; Detail 1 is printed SUPERSEDED and is not a link); on the paper Detail 1 is now drawn SUPERSEDED; a click on it opens the
//        issued R1 of S-002 (not the live sheet): the paper shows S-002 at Rev A, Return to live design is offered and R1's card says SUPERSEDED; a click on Detail 2 opens the live S-002
// Headless Chromium at desktop 1280x800 and tablet 834x1112. The exported PDFs are kept under runs/ for reader-links.mjs, which follows the links in pdf.js and in Chrome's own viewer.
//
//   node d12-end-to-end.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node d12-end-to-end.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { PDFArray, PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, dragPlan, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["e2e"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "e2e.red.json" : "e2e.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "ArchitectSheets.tsx", A + "SheetReferences.tsx", A + "useSheetCallouts.ts", A + "sheetReferenceRules.ts", A + "sheetCallouts.ts", A + "sheetCalloutAccess.ts", A + "sheetDetailTargets.ts", A + "issuedCallouts.ts", A + "issueHistory.ts", A + "model.ts", A + "editingFeedback.ts", "src/studio/consistency.ts"];
/** The rules each scenario proves, each broken on purpose for the red run (one break per run): the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */

const evidence = makeEvidence({ schema: "xray.d12-end-to-end.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
/** The right-hand inspector of the drawing studio (the sheets tab has an inspector of its own, with another kicker). */
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const editors = (page) => page.getByTestId("drafting-inspector");
const headingOf = async (page) => flat(await inspector(page).locator("header h2").innerText());
const smallOf = async (page) => { const s = inspector(page).locator("header small"); return (await s.count()) ? flat(await s.innerText()) : ""; };
const inspectorAlerts = async (page) => flat((await inspector(page).locator("[role=alert]").allInnerTexts()).join(" | "));
/** Is the element on the screen, and not clipped by a scroller or covered, at a point of it? (The point under it is the element or a part of it.) */
const shown = (locator) => locator.evaluate((el) => {
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const x = r.x + Math.min(r.width / 2, 40), y = r.y + Math.min(r.height / 2, 10);
  if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
  const at = document.elementFromPoint(x, y);
  return Boolean(at && (at === el || el.contains(at)));
});
const sheetPanel = (page) => page.locator("fieldset.arch-sheet-layout");
const tab = async (page, name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1200); };
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sameXY = (a, b) => a[0] === b[0] && a[1] === b[1];
const POLY = [[500.5, -1100.25], [3500, -1100.25], [3500, -400.5], [500.5, -400.5]];
const CLICKED = [[500, -700], [1500, -1300], [2800, -300], [4200, -1250], [5600, -350], [7000, -1100]];
const CPS = [[12000, 2500], [13000, 1700], [14300, 2900], [15700, 1800], [17100, 2800], [18500, 2000]];
const WALL_2 = [9060, 4500];
const FD1 = [[500, -1300], [3500, -1300]], FD3 = [[5000, -1300], [7000, -1300]], FD2 = [[7600, -1300], [8800, -1300]];

/** Everything a scenario needs from the plan, the editor, the issue set and the delta panel. */
function tools(page) {
  const t = {
    async start() { await openDesignWorkspace(page); },
    editor: () => editors(page),
    /** Type exact numbers into one point of the editor: the point is taken when the field is left. */
    async setPoint(label, x, y) {
      for (const [axis, value] of [["X", x], ["Y", y]]) { const f = t.editor().getByLabel(`${label} ${axis} mm`, { exact: true }); await typeInto(page, f, String(value)); await page.keyboard.press("Tab"); await page.waitForTimeout(450); }
    },
    async draw(tool, points, finishWith) {
      await chooseTool(page, tool);
      for (const pt of points) await clickPlan(page, pt);
      if (finishWith === "Enter") { await page.keyboard.press("Enter"); await page.waitForTimeout(600); } else if (finishWith) await press(page, page.getByRole("button", { name: finishWith }));
      else await page.waitForTimeout(400);
    },
    async undo() { const b = page.getByRole("button", { name: /^Undo:/ }); const label = flat(await b.innerText()); await press(page, b); return label; },
    only: async () => { const p = await storedProject(page); return { poly: (p.polylines ?? [])[0], spline: (p.splines ?? [])[0], p }; },
    text: async () => flat(await t.editor().innerText()),
    /** The inspector scrolls inside itself and the workspace scrolls under the sticky bars: bring the inspector's heading to the top of both, so a capture shows the heading, the first rows of the editor and the plan beside them. */
    async scrollToEditor() { await inspector(page).locator("header").evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); },
    async scrollToPlan() { await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    /** The drawing set issued from the Drawing sheets tab: review, confirm, a real download, then the page says it is issued. */
    async issue(purpose) {
      const panel = sheetPanel(page), details = panel.locator("details.arch-issue-set");
      if (!(await details.evaluate((d) => d.open))) await details.locator("summary").click();
      const box = details.locator("ol.arch-issue-list li input[type=checkbox]").first();
      if (!(await box.isChecked())) await box.check();
      await details.getByLabel("Issue purpose", { exact: true }).fill(purpose);
      await details.getByRole("button", { name: "Review issue", exact: true }).click();
      const review = details.locator("[aria-label='Review drawing issue']"); await review.waitFor();
      await Promise.all([page.waitForEvent("download"), review.getByRole("button", { name: /^Confirm|^Issue|Export/ }).first().click()]);
      await panel.locator("[role=status]", { hasText: /Issued \d+ sheets? with an issue register\./ }).waitFor();
      await page.waitForTimeout(500);
    },
    async setRevision(label) { const f = page.getByLabel("Drawing revision", { exact: true }); await typeInto(page, f, label); await page.keyboard.press("Tab"); await page.waitForTimeout(600); },
    /** The Revision Delta panel, opened: the drafting annotations section as text and the lines under its heading. */
    async delta() {
      const panel = page.locator("details.arch-revision-delta-details");
      await panel.scrollIntoViewIfNeeded();
      if (!(await panel.evaluate((el) => el.open))) { await panel.locator("summary").first().click(); await page.waitForTimeout(500); }
      const section = panel.locator(".arch-delta-annotations");
      await section.waitFor(); await page.waitForTimeout(500);
      const lines = await section.evaluate((el) => [...el.children].map((c) => ({ tag: c.tagName, role: c.getAttribute("role"), text: c.innerText.replace(/\s+/g, " ").trim() })));
      return { panel, section, text: flat(await section.innerText()), lines, heading: lines[0]?.text ?? "", unavailable: lines.filter((l) => l.role === "status").map((l) => l.text) };
    },
    /** Choose the baseline or the target revision of the delta by the revision label, or the target "active" (the current design). The panel remembers its choice over a reload, so each scenario says what it compares. */
    async pick(which, label) {
      await t.delta(); // opens the panel
      const sel = page.locator(`select.arch-delta-${which}-select`);
      const value = label === "active" ? "active" : await sel.locator("option", { hasText: new RegExp(`^Rev ${label} `) }).first().getAttribute("value");
      await sel.selectOption(value); await page.waitForTimeout(900);
    },
    /** Scroll the panel so the revision selectors are at the top of the view and the drafting annotations below them, as far as the screen allows. */
    async showDelta() { await page.locator(".arch-delta-selectors").evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); },
    /** Take the free-dimension list out of the named issues' snapshots in the saved design, as an issue made before the rule has it, and load the page again from what is saved. */
    async forget(revisions) {
      const removed = await page.evaluate((revs) => {
        const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)), project = JSON.parse(localStorage.getItem(key));
        let n = 0;
        for (const issue of project.issues) if (revs.includes(issue.designRevision) && issue.snapshot && "freeDimensions" in issue.snapshot) { delete issue.snapshot.freeDimensions; n++; }
        localStorage.setItem(key, JSON.stringify(project));
        return n;
      }, revisions);
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
      return removed;
    },
  };
  return t;
}

const DOT = " " + String.fromCharCode(183) + " "; // the middle dot the sheet picker puts between a sheet's number and its name (kept out of the source so the file stays ASCII)
const { pdfAllTextRuns } = await import(pathToFileURL(join(repoRoot, "src/studio/architect/pdfTestReader.ts")).href);
const runsDir = red ? "runs-red" : "runs";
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
/** Everything one scenario needs from the page. */
function sheetTools(page) {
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
      await t.typeInto(page.getByLabel("Reference label", { exact: true }), label);
      await t.choose(page.getByLabel("Reference target sheet", { exact: true }), await t.sheetName(target));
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

function keep(vp, name, bytes, kind) {
  const relative = `${runsDir}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, runsDir, vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}
// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------
const storedDesign = async (page) => (await storedProject(page));
const legacyKeys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:sheet-references:v1:")));
const activeSheetText = async (t) => flat(await t.activeSelect.evaluate((s) => s.options[s.selectedIndex].textContent));
/** Tab from the sheet picker until the focus is on a callout of the paper (or give up). Returns the Tab presses it took, or -1. */
async function tabToCallout(page, t) {
  await t.activeSelect.focus();
  for (let i = 1; i <= 160; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => Boolean(document.activeElement?.matches?.("g[data-callout]")))) return i;
  }
  return -1;
}
const focusedCallout = (page) => page.evaluate(() => {
  const g = document.activeElement;
  if (!g?.matches?.("g[data-callout]")) return null;
  const c = g.querySelector("circle");
  return { role: g.getAttribute("role"), label: g.getAttribute("aria-label"), tab: g.getAttribute("tabindex"), stroke: getComputedStyle(c).stroke, strokeWidth: getComputedStyle(c).strokeWidth, text: [...g.querySelectorAll("text")].map((x) => x.textContent) };
});
const openIssueCard = async (page, rev) => {
  const card = page.locator("fieldset.arch-sheet-layout section.arch-issue-history-control .arch-issue-history-card").filter({ has: page.locator("strong", { hasText: new RegExp("^Rev " + rev + " ") }) });
  await card.getByRole("button", { name: "Inspect layout", exact: true }).click(); await page.waitForTimeout(900);
};

const BREAKS = {
  e2e: [
    { file: A + "ArchitectSheets.tsx", from: "setInspectingIssueId(toIssueId); setHistoricalSheetId(toSheetId); setNotice(`Opened the referenced issued revision.${outlined}`);", to: "setInspectingIssueId(null); setHistoricalSheetId(null); change({ type: \"select\", sheetId: toSheetId }, `Opened the referenced sheet.${outlined}`);", what: "a callout pinned to an issued revision opens the live sheet" },
    { file: A + "sheetCallouts.ts", from: 'if (superseded) caption.push("SUPERSEDED");', to: "", what: "a callout to a superseded revision is not drawn SUPERSEDED" },
    { file: A + "sheets.ts", from: "[(callout.x - CALLOUT_RADIUS_MM) * mm, (paperHeight - callout.y - CALLOUT_RADIUS_MM) * mm, (callout.x + CALLOUT_RADIUS_MM) * mm, (paperHeight - callout.y + CALLOUT_RADIUS_MM) * mm]", to: "[(callout.x - CALLOUT_RADIUS_MM + 40) * mm, (paperHeight - callout.y - CALLOUT_RADIUS_MM) * mm, (callout.x + CALLOUT_RADIUS_MM + 40) * mm, (paperHeight - callout.y + CALLOUT_RADIUS_MM) * mm]", what: "a link rectangle is 40 mm to the right of its bubble" },
    { file: A + "sheets.ts", from: "[(callout.x - CALLOUT_RADIUS_MM) * mm, (paperHeight - callout.y - CALLOUT_RADIUS_MM) * mm, (callout.x + CALLOUT_RADIUS_MM) * mm, (paperHeight - callout.y + CALLOUT_RADIUS_MM) * mm]", to: "[(callout.x - CALLOUT_RADIUS_MM) * mm, (paperHeight - callout.y - CALLOUT_RADIUS_MM + 40) * mm, (callout.x + CALLOUT_RADIUS_MM) * mm, (paperHeight - callout.y + CALLOUT_RADIUS_MM + 40) * mm]", what: "a link rectangle is 40 mm above its bubble" },
  ],
};

const MM = 72 / 25.4;
/** The link annotations of every page of a PDF: the box of each and the index of the page it goes to. */
async function linksPerPage(bytes) {
  const doc = await PDFDocument.load(bytes), refs = doc.getPages().map((page) => page.ref.toString());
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

const SCENARIOS = {
  async e2e({ page, vp, check, t }) {
    await t.start(1);
    const stored = () => storedProject(page);
    const revisionBox = page.getByLabel("Drawing revision", { exact: true });
    const setRevision = async (label) => { await t.typeInto(revisionBox, label); await page.keyboard.press("Tab"); await page.waitForTimeout(600); };
    const issueBoth = async () => {
      const details = page.locator("details.arch-issue-set");
      await details.locator("summary").scrollIntoViewIfNeeded();
      if (!(await details.evaluate((d) => d.open))) await details.locator("summary").click();
      await page.waitForTimeout(400);
      for (const n of ["A-101", "S-002"]) { const box = page.getByRole("checkbox", { name: new RegExp(n) }); if (!(await box.isChecked())) await box.check(); }
      await page.getByRole("button", { name: "Review issue", exact: true }).click(); await page.waitForTimeout(600);
      const bytes = await t.download(page.getByRole("button", { name: "Export issue PDF", exact: true }));
      await page.waitForTimeout(1200);
      return bytes;
    };
    const card = (rev) => page.locator("fieldset.arch-sheet-layout section.arch-issue-history-control .arch-issue-history-card").filter({ has: page.locator("strong", { hasText: new RegExp("^Rev " + rev + " ") }) });
    const bubble = (label) => page.locator("g[data-callout]").filter({ has: page.locator("text", { hasText: new RegExp("^" + label + "$") }) }).first();
    const bubbleInfo = (label) => bubble(label).evaluate((g) => ({ state: g.getAttribute("data-callout-state"), texts: [...g.querySelectorAll("text")].map((x) => x.textContent), label: g.getAttribute("aria-label"), cx: Number(g.querySelector("circle")?.getAttribute("cx")), cy: Number(g.querySelector("circle")?.getAttribute("cy")) }));
    const clickBubble = async (label) => {
      const info = await bubbleInfo(label);
      await t.paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
      const at = await t.onPaper([info.cx, info.cy]);
      await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(900);
    };
    const sheetText = async () => flat(await t.activeSelect.evaluate((s) => s.options[s.selectedIndex].textContent));
    // Package copy: the listed capture is a viewport screenshot (shot() with no locator, so it is checked to be a PNG of the viewport's size). The paper (or, for the opened issued revision, the Return to live design button just above it) is scrolled to the top of the clear view first.
    // The element crop of the paper is kept as an extra file under runs/<viewport>/crops/ and is NOT listed in evidence.screenshots.
    const capture = async (file, kind, anchor = t.paper) => {
      await t.paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
      mkdirSync(join(packageDir, runsDir, vp.name, "crops"), { recursive: true });
      await t.paper.screenshot({ path: join(packageDir, runsDir, vp.name, "crops", file) });
      await scrollClear(page, anchor, "top"); await page.waitForTimeout(300);
      await shot(page, vp.name, file, kind);
    };

    // 1. R1.
    await setRevision("A");
    await issueBoth();
    let design = await stored();
    const r1 = design.issues?.[0];
    check("R1 is issued: one issue, drawing revision A, both sheets", design.issues?.length === 1 && r1.designRevision === "A" && r1.sheets.length === 2, { issues: design.issues?.length, rev: r1?.designRevision, sheets: r1?.sheets.map((s) => s.number) });

    // 2. The design changes: a line is drawn in the drawing studio, and the revision is B.
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
    const linesBefore = (await stored()).lines.length;
    await chooseTool(page, "Line"); await clickPlan(page, [1200, -1500]); await clickPlan(page, [3600, -1500]); await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
    await setRevision("B");
    design = await stored();
    check("the design moved on after R1: a line was drawn and the drawing revision is B", design.lines.length === linesBefore + 1 && design.designRevision === "B" && design.issues.length === 1, { lines: design.lines.length, linesBefore, rev: design.designRevision });

    // 3. The references: Detail 1 pinned to R1 of S-002, Detail 2 to the live S-002.
    const revisionSelect = page.getByLabel("Reference target revision", { exact: true });
    await t.typeInto(page.getByLabel("Reference label", { exact: true }), "Detail 1");
    await t.choose(page.getByLabel("Reference target sheet", { exact: true }), await t.sheetName("S-002"));
    const options = await revisionSelect.evaluate((s) => [...s.options].map((o) => o.textContent));
    await t.choose(revisionSelect, /^Rev A/);
    await page.getByRole("button", { name: "Add reference", exact: true }).click(); await page.waitForTimeout(800);
    // The form keeps the revision it was last given, so the live sheet is chosen again for Detail 2.
    await t.typeInto(page.getByLabel("Reference label", { exact: true }), "Detail 2");
    await t.choose(revisionSelect, "Live sheet");
    await page.getByRole("button", { name: "Add reference", exact: true }).click(); await page.waitForTimeout(800);
    design = await stored();
    const s002 = design.sheetSet.sheets.find((s) => s.layout.number === "S-002").id;
    const d1 = design.sheetReferences?.find((r) => r.label === "Detail 1"), d2 = design.sheetReferences?.find((r) => r.label === "Detail 2");
    check("the form offers R1 to pin to (a Live sheet option and Rev A), and Detail 1 is saved pinned to R1's S-002 while Detail 2 is saved to the live sheet", options[0] === "Live sheet" && options.some((o) => /^Rev A/.test(o)) && d1?.toIssueId === r1.id && d1.toSheetId === s002 && d2?.toIssueId === null && d2.toSheetId === s002, { options, d1, d2 });

    // 4. Their callouts on A-101's paper, before R2 is issued.
    await t.place("Detail 1", [100, 80]);
    await t.place("Detail 2", [100, 130]);
    let b1 = await bubbleInfo("Detail 1"), b2 = await bubbleInfo("Detail 2");
    check("Detail 1's callout names the revision it is pinned to and is not SUPERSEDED while R1 is the current issue; Detail 2's is a plain callout to the live sheet", b1.state === "ok" && b1.texts.some((x) => /Rev A/.test(x)) && !b1.texts.includes("SUPERSEDED") && b2.state === "ok" && !b2.texts.some((x) => /Rev /.test(x)), { b1, b2 });
    await capture("01-callouts-before-r2.png", "A-101's paper with the two callouts before R2 is issued: Detail 1 pinned to Rev A (not SUPERSEDED), Detail 2 to the live S-002");

    // 5. R2, and its PDF.
    const pdf = await issueBoth();
    keep(vp, "issue-set-R2.pdf", pdf, "the issue-set PDF exported when R2 was issued");
    design = await stored();
    const r2 = design.issues?.[1];
    check("R2 is issued: two issues, drawing revision B, R1's sheets are superseded by R2", design.issues?.length === 2 && r2.designRevision === "B" && design.issues[0].sheets.every((s) => s.status === "superseded" && s.supersededByIssueId === r2.id), { statuses: design.issues?.[0].sheets.map((s) => s.status) });
    const links = await linksPerPage(pdf), pageSizes = (await PDFDocument.load(pdf)).getPages().map((p) => p.getSize());
    check("the issue-set PDF has a register page and the two sheets, and one link annotation in all: on A-101's page, to the page of S-002", links.length === 3 && links[0].length === 0 && links[1].length === 1 && links[2].length === 0 && links[1][0].goesToPage === 2, links.map((l) => l.map((x) => x.goesToPage)));
    const place2 = design.calloutPlacements.find((c) => c.referenceId === d2.id), box = links[1][0]?.rect ?? [0, 0, 0, 0], pts = pageSizes[1];
    const expected = [place2.x * MM, (297 - place2.y) * MM];
    check("the link's box is centred on Detail 2's bubble (from the saved place, to 0.5 pt) and is the bubble's 12 mm square", Math.abs((box[0] + box[2]) / 2 - expected[0]) < 0.5 && Math.abs((box[1] + box[3]) / 2 - expected[1]) < 0.5 && Math.abs((box[2] - box[0]) - 12 * MM) < 0.5 && Math.abs((box[3] - box[1]) - 12 * MM) < 0.5 && Math.abs(pts.height - 297 * MM) < 0.5, { box, expected, pts });
    const runs = (await pdfAllTextRuns(pdf)).filter((r) => r.page === 1).map((r) => r.text);
    check("Detail 1 is printed on A-101's page SUPERSEDED (it is pinned to the revision R2 supersedes) and is not a link; Detail 2 is printed with its target S-002", runs.includes("Detail 1") && runs.includes("SUPERSEDED") && runs.includes("Detail 2") && runs.filter((x) => x === "S-002").length >= 2, runs.filter((x) => /Detail|SUPERSEDED|S-002/.test(x)));

    // 6. The paper after R2.
    b1 = await bubbleInfo("Detail 1"); b2 = await bubbleInfo("Detail 2");
    check("on the paper Detail 1 is now drawn SUPERSEDED (R1 has been superseded) and Detail 2 is not", b1.state === "superseded" && b1.texts.includes("SUPERSEDED") && b2.state === "ok" && !b2.texts.includes("SUPERSEDED"), { b1, b2 });
    check("the issue history says R1 is SUPERSEDED and R2 is CURRENT", /SUPERSEDED/.test(flat(await card("A").innerText())) && /CURRENT/.test(flat(await card("B").innerText())), { a: flat(await card("A").innerText()).slice(0, 80), b: flat(await card("B").innerText()).slice(0, 80) });
    await capture("02-callouts-after-r2.png", "A-101's paper after R2 is issued: Detail 1 is drawn dashed and says SUPERSEDED, Detail 2 is a plain callout");

    // 7. A click on Detail 1 opens R1 of S-002, not the live sheet.
    check("before the click the paper shows the live design: Return to live design is not offered and the active sheet is A-101", (await page.getByRole("button", { name: "Return to live design", exact: true }).count()) === 0 && (await sheetText()).startsWith("A-101"), await sheetText());
    await clickBubble("Detail 1");
    const historical = page.getByLabel("Historical sheet", { exact: true });
    const shownSheet = flat(await historical.evaluate((s) => s.options[s.selectedIndex].textContent).catch(() => ""));
    const paperText = flat(await t.paper.evaluate((svg) => svg.textContent ?? ""));
    check("a click on Detail 1 opens R1 of S-002, not the live sheet: Return to live design is offered, the historical sheet is S-002, the title block reads S-002 / REV A, and the panel says an issued revision was opened", (await page.getByRole("button", { name: "Return to live design", exact: true }).count()) === 1 && /^S-002/.test(shownSheet) && /S-002 \/ REV A/.test(paperText) && /Opened the referenced issued revision\./.test(await t.statuses()), { shownSheet, title: paperText.match(/S-002 \/ REV [A-Z]/)?.[0], statuses: await t.statuses() });
    check("R1's card says SUPERSEDED while it is the revision being shown", /SUPERSEDED/.test(flat(await card("A").innerText())), flat(await card("A").innerText()).slice(0, 100));
    await capture("03-r1-opened-by-click.png", "after the click on Detail 1: R1 of S-002 is on the paper (S-002 / REV A) with Return to live design offered, not the live sheet", page.getByRole("button", { name: "Return to live design", exact: true }).first());

    // 8. A click on Detail 2 (to the live sheet) opens the live S-002.
    await page.getByRole("button", { name: "Return to live design", exact: true }).first().click(); await page.waitForTimeout(900);
    check("Return to live design shows the live sheet again: A-101, no issued revision on the paper", (await page.getByRole("button", { name: "Return to live design", exact: true }).count()) === 0 && (await sheetText()).startsWith("A-101"), await sheetText());
    await clickBubble("Detail 2");
    check("a click on Detail 2 opens the live S-002: it is the active sheet, no issued revision is shown, and the panel says the referenced sheet was opened", (await sheetText()).startsWith("S-002") && (await page.getByRole("button", { name: "Return to live design", exact: true }).count()) === 0 && /Opened the referenced sheet\./.test(await t.statuses()), { sheet: await sheetText(), statuses: await t.statuses() });
  },
};


// ---- the run -----------------------------------------------------------------------------------------------------------------------------------
/** The refusal's line in the editor and the end of its section: the break that puts the refusal under the list takes the line from the top and puts it at the end (two places, so an edit and not one text). */
const MESSAGE_LINE = "      {message && message.revision === project.revision && <p role=\"alert\" className=\"arch-drafting-message\">{message.text}</p>}\n", SECTION_END = "    </section>\n  );\n}";
function messageAfterTheList(text) {
  if (text.split(MESSAGE_LINE).length !== 2 || text.split(SECTION_END).length !== 2) throw new Error("the message line and the end of the section must each match exactly once");
  return text.replace(MESSAGE_LINE, "").replace(SECTION_END, MESSAGE_LINE + SECTION_END);
}
async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  let broken;
  if (b.edit) { broken = b.edit(text); if (broken === text) throw new Error(`${b.what}: the edit changed nothing`); }
  else {
    const count = text.split(b.from).length - 1;
    if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
    broken = text.replace(b.from, () => b.to);
  }
  try {
    writeFileSync(file, broken);
    await new Promise((r) => setTimeout(r, 2500)); // the dev server reloads the module
    return await body();
  } finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}

/** Page text and details go into the evidence as ASCII. */
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));

const cases = scenarios.flatMap((name) => (red ? BREAKS[name].map((b) => ({ name, b })) : [{ name, b: null }]));
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { name, b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/${name}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: name, ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try {
          await SCENARIOS[name]({ page, vp, check, t: sheetTools(page) });
        } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack);
          check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + JSON.stringify(f.detail).slice(0, 400) : ""}`);
        await context.close();
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ name, b }) => evidence.checks.some((c) => c.run.includes(`/${name} (${b.what})`) && !c.ok))) throw new Error("a break was not caught by its scenario"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
