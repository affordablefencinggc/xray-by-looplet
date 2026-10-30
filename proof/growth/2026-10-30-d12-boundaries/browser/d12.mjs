// D-12 remaining boundaries (the chief's order of 2026-10-30), browser journey. Six scenarios, each in its own browser context from the loaded demonstration design, real clicks, keys and typing:
//   keyboard   a callout on the paper preview is reached with Tab, has a spoken name and a focus ring, and Enter or Space opens its target (another key does not)
//   inDesign   a reference made in the form is part of the saved design (nothing is written to the browser-only record), survives a reload, and Undo names and takes back the step
//   moveIn     a reference saved in the browser before the move is copied into the design when the sheets are opened, the old record is left as it was, and the design stands on its own after it is deleted
//   issued     an issue freezes its references and callout places; after the design drops the reference, the re-created earlier issue shows its callout on the paper and prints it in its PDF
//   detail     a reference points at a detail (a viewport) of the target sheet: the form offers it, opening outlines it on the paper, and when the detail is removed the callout is unavailable
//   headline   Checks > Evidence and exports says what was measured when the issue did not record its free-dimension list
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node d12.mjs [http://127.0.0.1:8127/]               green run
//   node d12.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against each of its deliberate breaks (restored afterwards): each must fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, dragPlan, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["keyboard", "inDesign", "moveIn", "issued", "detail", "headline"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "d12.red.json" : "d12.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "ArchitectSheets.tsx", A + "SheetReferences.tsx", A + "useSheetCallouts.ts", A + "sheetReferenceRules.ts", A + "sheetCallouts.ts", A + "sheetCalloutAccess.ts", A + "sheetDetailTargets.ts", A + "issuedCallouts.ts", A + "issueHistory.ts", A + "model.ts", A + "editingFeedback.ts", "src/studio/consistency.ts"];
/** The rules each scenario proves, each broken on purpose for the red run (one break per run): the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  keyboard: [
    { file: A + "ArchitectSheets.tsx", from: "                  if (!activatesCallout(e.key)) return;\n", to: "", what: "any key opens a callout" },
    { file: A + "sheetCalloutAccess.ts", from: 'key === "Enter" || key === " "', to: 'key === "Enter"', what: "Space does not open a callout" },
    { file: A + "sheetCallouts.css", from: "  stroke: #1f5fbf;\n", to: "  stroke: #26343d;\n", what: "the focus ring is not drawn" },
  ],
  inDesign: [
    { file: A + "useSheetCallouts.ts", from: "references: project.sheetReferences ?? [],", to: "references: [],", what: "the callouts do not read the design's references" },
    { file: A + "editingFeedback.ts", from: 'return "change cross-sheet references";', to: 'return "change design settings";', what: "Undo does not name a change of references" },
  ],
  moveIn: [
    { file: A + "sheetReferenceRules.ts", from: "if (project.sheetReferences !== undefined || !storage) return { project, moved: 0, problem: null };", to: "return { project, moved: 0, problem: null };", what: "older references are not moved into the design" },
    { file: A + "ArchitectSheets.tsx", from: "    if (disabled || p.sheetReferences !== undefined || movedFor.current.has(p.id)) return;", to: "    return;", what: "the sheets panel does not look for older references" },
  ],
  issued: [
    { file: A + "issueHistory.ts", from: "    ...(project.sheetReferences?.length ? { sheetReferences: structuredClone(project.sheetReferences) } : {}),\n", to: "", what: "the issue does not freeze the references" },
    { file: A + "ArchitectSheets.tsx", from: "inspectingSheet ? issuedCallouts(inspectingIssue!, inspectingSheet.sheetId, p) : activeSheetCallouts(p, calloutData)", to: "inspectingSheet ? [] : activeSheetCallouts(p, calloutData)", what: "an earlier issue shows no callouts on the paper" },
    { file: A + "ArchitectSheets.tsx", from: ", { callouts: issuedCallouts(issueSnapshot, sheetId, projectSnapshot) })", to: ")", what: "the re-created sheet's PDF prints no callouts" },
  ],
  detail: [
    { file: A + "SheetReferences.tsx", from: "toViewportId: details.some(d => d.id === detail) ? detail : null", to: "toViewportId: null", what: "the form does not keep the chosen detail" },
    { file: A + "ArchitectSheets.tsx", from: "{outlinedViewport === v.id && <rect", to: "{false && <rect", what: "the detail is not outlined on the paper" },
    { file: A + "sheetReferenceRules.ts", from: '  if (detail === "gone") return DETAIL_GONE;\n  return { state: "ok"', to: '  return { state: "ok"', what: "a detail that is gone is still trusted" },
  ],
  headline: [
    { file: "src/studio/consistency.ts", from: 'unmeasured ? "The latest issued drawing set matches the model for what could be measured; free dimensions were not recorded." : "The latest issued drawing set still shows the model."', to: '"The latest issued drawing set still shows the model."', what: "the headline says the sheets still show the model" },
  ],
};

const evidence = makeEvidence({ schema: "xray.d12-boundaries.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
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

const SCENARIOS = {
  async keyboard({ page, vp, check, t }) {
    await t.start(1);
    await t.addReference("Detail 3", "S-002");
    await t.place("Detail 3", [100, 80]);
    check("a callout is placed on A-101 for a reference to S-002", (await t.callouts()).length === 1 && (await activeSheetText(t)).startsWith("A-101"), await activeSheetText(t));
    const presses = await tabToCallout(page, t);
    check("Tab reaches the callout from the sheet picker", presses > 0, presses);
    const focused = await focusedCallout(page);
    check("it is a link with a spoken name that says what it opens", focused?.role === "link" && focused.tab === "0" && /^Detail 3: opens S-002$/.test(focused.label ?? ""), focused);
    check("a keyboard focus ring is drawn on its circle (blue, thicker than the 0.35 mm outline)", focused?.stroke === "rgb(31, 95, 191)" && parseFloat(focused.strokeWidth) > 0.5, focused);
    await t.paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "01-callout-focused.png", "the callout on the paper preview with the keyboard focus ring, reached with Tab");
    await page.keyboard.press("a"); await page.waitForTimeout(400);
    check("another key opens nothing: A-101 is still the sheet on the paper", (await activeSheetText(t)).startsWith("A-101"), await activeSheetText(t));
    await page.keyboard.press("Enter"); await page.waitForTimeout(900);
    check("Enter opens its target: S-002 is the sheet on the paper, and the panel says so", (await activeSheetText(t)).startsWith("S-002") && /Opened the referenced sheet\./.test(await t.statuses()), { sheet: await activeSheetText(t), status: await t.statuses() });
    await t.choose(t.activeSelect, /^A-101/);
    check("back on A-101 the callout is there again", (await t.callouts()).length === 1, await activeSheetText(t));
    await tabToCallout(page, t);
    await page.keyboard.press(" "); await page.waitForTimeout(900);
    check("Space opens it too", (await activeSheetText(t)).startsWith("S-002"), await activeSheetText(t));
  },

  async inDesign({ page, vp, check, t }) {
    await t.start(1);
    check("before any reference the design has none and nothing is kept in the browser's own record", (await storedDesign(page)).sheetReferences === undefined && (await legacyKeys(page)).length === 0);
    await t.addReference("Detail 3", "S-002");
    let design = await storedDesign(page);
    check("a reference made in the form is part of the saved design", design.sheetReferences?.length === 1 && design.sheetReferences[0].label === "Detail 3", design.sheetReferences);
    check("and nothing was written to the browser-only record", (await legacyKeys(page)).length === 0, await legacyKeys(page));
    await t.place("Detail 3", [100, 80]);
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
    check("after a reload the callout is still on the paper, taken from the design", (await t.callouts()).length === 1);
    await t.paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-callout-from-design.png", "the callout on the paper after a reload: its reference is part of the design, nothing is read from the browser's own record");
    // Undo names the change and takes the reference back.
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
    const undoButtons = await page.getByRole("button", { name: /^Undo:/ }).allInnerTexts();
    check("Undo names the last step", /^Undo: change callouts/.test(flat(undoButtons[0] ?? "")), undoButtons);
    await page.getByRole("button", { name: /^Undo:/ }).click(); await page.waitForTimeout(900);
    const secondUndo = flat(await page.getByRole("button", { name: /^Undo:/ }).first().innerText());
    check("and the step before it is the reference itself", /^Undo: change cross-sheet references/.test(secondUndo), secondUndo);
    await page.getByRole("button", { name: /^Undo:/ }).click(); await page.waitForTimeout(900);
    design = await storedDesign(page);
    check("Undo takes the reference out of the design; Redo brings it back", (design.sheetReferences ?? []).length === 0);
    await page.getByRole("button", { name: /^Redo:/ }).click(); await page.waitForTimeout(900);
    check("Redo puts it back", ((await storedDesign(page)).sheetReferences ?? []).length === 1);
  },

  async moveIn({ page, vp, check, t }) {
    await t.start(1);
    const design = await storedDesign(page);
    const [first, second] = design.sheetSet.sheets;
    const record = JSON.stringify({ projectId: design.id, references: [{ id: "legacy-1", label: "Old detail", fromSheetId: first.id, toSheetId: second.id, toIssueId: null, createdAt: "2026-10-01T00:00:00.000Z" }] });
    await page.evaluate(([key, bytes]) => localStorage.setItem(key, bytes), [`xray:sheet-references:v1:${encodeURIComponent(design.id)}`, record]);
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1800);
    const moved = await storedDesign(page);
    check("a reference saved in the browser before the move is copied into the design when the sheets are opened", moved.sheetReferences?.length === 1 && moved.sheetReferences[0].id === "legacy-1", moved.sheetReferences);
    check("the panel says it was moved", /1 cross-sheet reference that was saved in this browser was moved into the design\./.test(flat(await page.locator("section.arch-sheet-references").innerText())), flat(await page.locator("section.arch-sheet-references").innerText()).slice(0, 300));
    check("the reference is listed on its sheet", (await page.locator("section.arch-sheet-references li").count()) === 1);
    check("the old record is left exactly as it was", (await page.evaluate((key) => localStorage.getItem(key), `xray:sheet-references:v1:${encodeURIComponent(design.id)}`)) === record);
    await page.locator("section.arch-sheet-references").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "03-references-moved-in.png", "the Cross-sheet references section after the browser-only reference was moved into the design, with the notice");
    // The design now stands on its own: with the old record gone the reference is still there after a reload.
    await page.evaluate((key) => localStorage.removeItem(key), `xray:sheet-references:v1:${encodeURIComponent(design.id)}`);
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
    check("with the old record deleted the design still holds the reference", ((await storedDesign(page)).sheetReferences ?? []).length === 1);
  },

  async issued({ page, vp, check, t }) {
    await t.start(1);
    await t.addReference("Detail 3", "S-002");
    await t.place("Detail 3", [100, 80]);
    const pdf = await t.issue(["A-101"]);
    await page.waitForTimeout(1500);
    const design = await storedDesign(page);
    const issue = design.issues?.at(-1);
    check("the issue froze the reference and where its callout is placed", issue?.snapshot?.sheetReferences?.length === 1 && issue.snapshot.calloutPlacements?.length === 1, { refs: issue?.snapshot?.sheetReferences?.length, places: issue?.snapshot?.calloutPlacements?.length });
    // The design moves on: the reference is removed.
    await page.getByRole("button", { name: "Remove Detail 3", exact: true }).click(); await page.waitForTimeout(900);
    check("the live design has no reference and no callout any more", ((await storedDesign(page)).sheetReferences ?? []).length === 0 && (await t.callouts()).length === 0);
    const frozen = (await storedDesign(page)).issues.at(-1).snapshot;
    check("the issue still holds what it froze", frozen.sheetReferences.length === 1 && frozen.calloutPlacements.length === 1);
    await openIssueCard(page, "A");
    check("the earlier issue opened from the history shows its callout on the paper", (await t.callouts()).length === 1 && (await t.callouts())[0].texts[0] === "Detail 3", await t.callouts());
    await t.paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "04-issued-sheet-callout.png", "the earlier issue re-created on the paper: its callout is there although the live design has removed the reference");
    const exported = await t.download(page.getByRole("button", { name: "Export issued PDF", exact: true }));
    keep(vp, "reissued-A-101.pdf", exported, "the re-created earlier issue's sheet PDF");
    const runs = (await pdfAllTextRuns(exported)).map((r) => r.text);
    check("the re-created sheet's PDF prints the callout: its label and the number of the sheet it points to", runs.some((x) => x.startsWith("Detail 3")) && runs.includes("S-002"), runs.filter((x) => /Detail|A-10/.test(x)));
    await page.locator('g[data-callout]').first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(900);
    check("opened by keyboard from the earlier issue, its callout opens the sheet it pointed at", (await activeSheetText(t)).startsWith("S-002") || (await page.locator("body").innerText()).includes("Opened the referenced sheet"), await activeSheetText(t));
  },

  async detail({ page, vp, check, t }) {
    await t.start(1);
    const detailSelect = page.getByLabel("Reference target detail", { exact: true });
    await t.typeInto(page.getByLabel("Reference label"), "Detail 3");
    await t.choose(page.getByLabel("Reference target sheet"), await t.sheetName("S-002"));
    const options = await detailSelect.evaluate((s) => [...s.options].map((o) => o.textContent));
    check("the form offers the whole sheet and the target's detail, named as the paper names it", options.length === 2 && options[0] === "Whole sheet" && /^PLAN \/ Ground \/ 1:\d+$/.test(options[1]), options);
    await t.choose(detailSelect, options[1]);
    await page.getByRole("button", { name: "Add reference", exact: true }).click(); await page.waitForTimeout(800);
    const design = await storedDesign(page);
    const viewportId = design.sheetSet.sheets[1].layout.viewports[0].id;
    check("the reference names the detail", design.sheetReferences[0].toViewportId === viewportId, design.sheetReferences[0]);
    check("the list says which detail it points at", flat(await page.locator("section.arch-sheet-references li").first().innerText()).includes(options[1]), flat(await page.locator("section.arch-sheet-references li").first().innerText()));
    await t.place("Detail 3", [100, 80]);
    const aria = await page.locator("g[data-callout]").first().getAttribute("aria-label");
    check("the callout's spoken name carries the detail", aria === `Detail 3: opens S-002, ${options[1]}`, aria);
    await page.getByRole("button", { name: "Open Detail 3", exact: true }).click(); await page.waitForTimeout(1000);
    check("opening it shows S-002 and outlines the detail on the paper", (await activeSheetText(t)).startsWith("S-002") && (await page.locator("[data-reference-target]").count()) === 1 && (await page.locator(`[data-reference-target="${viewportId}"]`).count()) === 1, { sheet: await activeSheetText(t), outlines: await page.locator("[data-reference-target]").count() });
    check("and the panel says which detail is outlined", new RegExp(`The detail ${options[1].replace(/[/]/g, "\\/")} is outlined\\.`).test(await t.statuses()), await t.statuses());
    await t.paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "05-detail-outlined.png", "the target sheet opened from the reference: the detail it points at is outlined on the paper");
    await t.choose(t.activeSelect, /^A-101/);
    check("the outline belongs to the sheet it points at: on A-101 there is none", (await page.locator("[data-reference-target]").count()) === 0);
    // The detail is taken off its sheet.
    await t.choose(t.activeSelect, /^S-002/);
    const frame = page.locator(`g[data-viewport="${viewportId}"] rect`).first();
    await frame.scrollIntoViewIfNeeded();
    const box = await frame.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Remove viewport", exact: true }).click(); await page.waitForTimeout(900);
    await t.choose(t.activeSelect, /^A-101/);
    const row = flat(await page.locator("section.arch-sheet-references li").first().innerText());
    check("when the detail is gone the reference says it cannot be opened and why", /Cannot open: The detail this points to is no longer on that sheet\./.test(row), row);
    const bubble = await page.locator("g[data-callout]").first().evaluate((g) => ({ state: g.getAttribute("data-callout-state"), texts: [...g.querySelectorAll("text")].map((x) => x.textContent), label: g.getAttribute("aria-label") }));
    check("and its callout is drawn as unavailable: TARGET MISSING, and spoken as cannot be opened", bubble.state === "unavailable" && bubble.texts.includes("TARGET MISSING") && /cannot be opened \(target missing\)/.test(bubble.label), bubble);
    await t.paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "06-detail-gone.png", "the callout after its detail was removed from the target sheet: dashed, TARGET MISSING");
  },

  async headline({ page, vp, check }) {
    const t2 = tools(page);
    await t2.start();
    await tab(page, "Drawing sheets");
    await t2.issue("For tender");
    await t2.setRevision("B");
    const removed = await t2.forget(["A"]);
    check("set up: Rev A has no free-dimension list in the saved design and the page was loaded again", removed === 1 && !("freeDimensions" in (await storedProject(page)).issues[0].snapshot), removed);
    await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
    await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click();
    const panel = page.locator('section[aria-label="Drawing, model and quantity check"]');
    await panel.locator("[data-consistency-headline]").waitFor({ timeout: 20000 }); await page.waitForTimeout(800);
    const section = flat(await panel.locator('[data-consistency-section="drawings"]').innerText());
    check("the drawings section says what was measured, not that the sheets still show the model", section.includes("matches the model for what could be measured; free dimensions were not recorded.") && !/still shows? the model/.test(section), section.slice(0, 400));
    await panel.locator('[data-consistency-section="drawings"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "07-headline.png", "Checks, Evidence and exports, drawings section: the headline says it matches the model for what could be measured and that free dimensions were not recorded");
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
