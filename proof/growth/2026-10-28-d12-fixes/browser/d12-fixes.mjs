// D-12 review fixes, browser journey. Eight scenarios, each in its own browser context from a freshly loaded demonstration:
//   armed       a callout armed on one sheet is cleared by changing sheet and cannot land on another; a click for a reference that has been removed is refused
//   paper       a smaller paper brings the sheet's callouts inside its frame (and says so), the PDF prints them on the page, Undo and Redo name and take back the whole step
//   archived    a callout whose target is archived is dashed and, clicked, says why it cannot be opened instead of reporting success
//   missing     the same for a target that is not there at all: a reference pinned to an issue that Undo has taken out of the design's history
//   limit       the lowest place for a callout keeps the caption lines it may print above the title block
//   superseded  a callout pinned to a revision that has been superseded is dashed and red, on the paper and in the PDF; every bubble is filled with the paper colour in the PDF
//   winansi     a label with a character the PDF font cannot draw prints as a question mark and does not stop the sheet or issue-set PDF
//   legacy      a design saved with a callout beyond its paper still prints that callout on the page
//   unreadable  the fail-safe path that existed without any run: with the saved references unreadable the placer says so, no callout is drawn, and a sheet PDF and an issue-set PDF are
//               made without callouts and say so (no code change; it has no red variant)
//   sentence    the References panel no longer says the references are not links in the PDF
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Typing, key presses and clicks are real keyboard and pointer events; the one thing set another way is
// the saved design in the legacy scenario, which is written before the page loads because no screen can produce an out-of-frame place any more, and the saved references in the
// unreadable scenario, which are overwritten with text that is not JSON because no screen can produce that either.
//
//   node d12-fixes.mjs [http://127.0.0.1:8127/]                       green run: every check of every scenario must hold
//   node d12-fixes.mjs [http://127.0.0.1:8127/] --expect-red=app      against the previous ArchitectSheets.tsx and editingFeedback.ts: armed, paper, archived and missing must each fail a check
//   node d12-fixes.mjs [http://127.0.0.1:8127/] --expect-red=callouts against the previous sheetCallouts.ts, sheetCalloutPlacements.ts, useSheetCallouts.ts and ArchitectSheets.tsx: limit, superseded, winansi and legacy must each fail
//   node d12-fixes.mjs [http://127.0.0.1:8127/] --expect-red=pdf      against the previous sheets.ts only: superseded must fail at the paper-colour fill
//   node d12-fixes.mjs [http://127.0.0.1:8127/] --expect-red=refs     against the previous SheetReferences.tsx: sentence must fail
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const redArg = process.argv.find((a) => a.startsWith("--expect-red"));
const red = Boolean(redArg), variant = redArg?.split("=")[1] ?? "";
const GROUPS = { app: ["armed", "paper", "archived", "missing"], callouts: ["limit", "superseded", "winansi", "legacy"], pdf: ["superseded"], refs: ["sentence"] };
if (red) assert.ok(variant in GROUPS, "--expect-red needs =app, =callouts, =pdf or =refs");
const ALL = ["armed", "paper", "archived", "missing", "limit", "superseded", "winansi", "legacy", "unreadable", "sentence"];
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid; the committed evidence is always a full run
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid, as above
const scenarios = (red ? GROUPS[variant] : ALL).filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? `d12-fixes.red-${variant}.json` : "d12-fixes.json");
const runsDir = red ? `runs-red-${variant}` : "runs";
const SOURCE_PATHS = ["src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/editingFeedback.ts", "src/studio/architect/sheetCallouts.ts", "src/studio/architect/sheetCalloutPlacements.ts", "src/studio/architect/sheetCalloutGeometry.ts", "src/studio/architect/useSheetCallouts.ts", "src/studio/architect/sheets.ts", "src/studio/architect/SheetReferences.tsx"];
const MM = 72 / 25.4, A3 = [420, 297];
const DOT = " " + String.fromCharCode(183) + " "; // the middle dot the sheet picker puts between a sheet's number and its name (kept out of the source so the file stays ASCII)
const TICK = String.fromCharCode(0x2713), SENTENCE = "Place a reference on the sheet (Callouts on this sheet) to print it as a callout. In an issued PDF set, a callout to another sheet of that issue is a link.";
const LIMIT_Y_A3 = 297 - 42 - (6 + 2.6 + 2.4 + 1); // 243: the lowest place the rules accept on A3

// ---- PDFs --------------------------------------------------------------------------------------------------------------------------------------
async function pageContents(bytes, pageIndex) {
  const doc = await PDFDocument.load(bytes), contents = doc.getPage(pageIndex).node.Contents();
  const parts = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  const lines = [];
  for (const part of parts) {
    const stream = doc.context.lookup(part);
    if (stream instanceof PDFRawStream) lines.push(...inflateSync(Buffer.from(stream.contents)).toString("latin1").split(/\r?\n/).map((l) => l.trim()));
  }
  return lines;
}
/** Every text run on a page with the text position set before it (points from the bottom-left corner). Read through pdf-lib: scanning the bytes for stream markers cuts a stream whose last compressed byte is a carriage return. */
async function textRuns(bytes, pageIndex = 0) {
  const out = [];
  let x = 0, y = 0;
  for (const line of await pageContents(bytes, pageIndex)) {
    const tm = line.match(/^1 0 0 1 (-?[\d.]+) (-?[\d.]+) Tm$/);
    if (tm) { x = Number(tm[1]); y = Number(tm[2]); }
    const tj = line.match(/^<([0-9A-Fa-f]+)> Tj$/);
    if (tj) out.push({ text: (tj[1].match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join(""), x, y });
  }
  return out;
}
async function pageCount(bytes) { return (await PDFDocument.load(bytes)).getPageCount(); }
/**
 * How many shapes are filled with the paper colour (#fffefa) and stroked in one operation. pdf-lib writes a circle as
 *   q  <fill> rg  <stroke> RG  <width> w  <dash> d  q  <path>  Q  B  Q
 * so for each B or b the fill colour is the last one set at the same nesting depth since the enclosing q.
 */
function paperFilledBubbles(lines) {
  let count = 0;
  lines.forEach((line, i) => {
    if (line !== "B" && line !== "b") return;
    for (let j = i - 1, depth = 0; j >= 0; j--) {
      const l = lines[j];
      if (l === "Q") depth++;
      else if (l === "q") { if (depth === 0) break; depth--; }
      else if (depth === 0) {
        const m = l.match(/^(\S+) (\S+) (\S+) rg$/);
        if (!m) continue;
        const [r, g, b] = m.slice(1).map(Number);
        if (Math.abs(r - 1) < 0.003 && Math.abs(g - 254 / 255) < 0.003 && Math.abs(b - 250 / 255) < 0.003) count++;
        break;
      }
    }
  });
  return count;
}

// ---- the page -------------------------------------------------------------------------------------------------------------------------------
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

/** Everything one scenario needs from the page. */
function tools(page, errors) {
  const paper = page.locator("svg.arch-paper").first(), placer = page.locator('[data-testid="sheet-callouts"]');
  const activeSelect = page.getByLabel("Active drawing sheet", { exact: true }), paperSelect = page.getByLabel("Paper size", { exact: true });
  const t = {
    paper, placer, activeSelect, paperSelect,
    callouts: () => paper.evaluate((svg) => [...svg.querySelectorAll("g[data-callout]")].map((g) => {
      const circle = g.querySelector("circle"), box = g.getBBox();
      return { id: g.getAttribute("data-callout"), state: g.getAttribute("data-callout-state"), texts: [...g.querySelectorAll("text")].map((x) => x.textContent), dashed: Boolean(circle?.getAttribute("stroke-dasharray")), stroke: circle?.getAttribute("stroke"), fill: circle?.getAttribute("fill"), cx: Number(circle?.getAttribute("cx")), cy: Number(circle?.getAttribute("cy")), box: { x: box.x, y: box.y, w: box.width, h: box.height } };
    })),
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
    /** Click into a box, replace what is there with real key presses. */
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
    activeSheet: () => activeSelect.evaluate((s) => s.options[s.selectedIndex].textContent),
    async goToSheets() {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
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
    /** A reference from the active sheet, made with the reference form. */
    /** The name of the sheet with this printed number: the active-sheet picker lists "number, middle dot, name" and the reference form's target picker lists the name. */
    async sheetName(number) {
      const row = (await activeSelect.locator("option").allTextContents()).find((o) => o.startsWith(number + " "));
      assert.ok(row, "no sheet " + number);
      return row.split(DOT)[1];
    },
    async addReference(label, { target = null, revision = null } = {}) {
      await t.typeInto(page.getByLabel("Reference label"), label);
      if (target) await t.choose(page.getByLabel("Reference target sheet"), await t.sheetName(target));
      if (revision) await t.choose(page.getByLabel("Reference target revision"), revision);
      await page.getByRole("button", { name: "Add reference", exact: true }).click(); await page.waitForTimeout(800);
    },
    async arm(label) {
      await scrollClear(page, placer, "top");
      await placer.getByRole("button", { name: new RegExp(`^(Place|Move) ${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( on the sheet)?$`) }).click(); await page.waitForTimeout(300);
    },
    async place(label, mm) { await t.arm(label); await t.clickPaper(mm); },
    /** The PDF the button downloads, or null if none arrives within `ms` (an export that fails raises an error in the app instead). */
    async tryDownload(button, ms = 25000) {
      const waiting = page.waitForEvent("download", { timeout: ms }).catch(() => null);
      await button.click();
      const d = await waiting;
      return d ? readFileSync(await d.path()) : null;
    },
    /** Review and export an issue of the named sheets (the checkboxes) as the current drawing revision; returns the PDF or null. */
    async issue(numbers, ms = 40000) {
      const details = page.locator("details.arch-issue-set");
      await details.locator("summary").scrollIntoViewIfNeeded();
      if (!(await details.evaluate((d) => d.open))) await details.locator("summary").click();
      await page.waitForTimeout(400);
      for (const n of numbers) { const box = page.getByRole("checkbox", { name: new RegExp(n) }); if (!(await box.isChecked())) await box.check(); }
      await page.getByRole("button", { name: "Review issue", exact: true }).click(); await page.waitForTimeout(600);
      return t.tryDownload(page.getByRole("button", { name: "Export issue PDF", exact: true }), ms);
    },
    async setRevision(text) {
      const rev = page.getByLabel("Drawing revision", { exact: true });
      await rev.scrollIntoViewIfNeeded(); await rev.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(text); await page.keyboard.press("Enter"); await page.waitForTimeout(800);
    },
    async studio(action) {
      await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
      const name = await page.getByRole("button", { name: new RegExp(`^${action}:`) }).getAttribute("aria-label");
      await page.getByRole("button", { name: new RegExp(`^${action}:`) }).click(); await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1200);
      return name;
    },
    errors,
  };
  return t;
}

const evidence = makeEvidence({ schema: "xray.d12.fixes/v1", baseUrl, mode: red ? `expect-red-${variant}` : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);
/** Keep a file a scenario produced (an exported PDF, a crop of one) and record it, with its hash, in the result. */
function keep(vp, name, bytes, kind) {
  const relative = `${runsDir}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, runsDir, vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}

// ---- the scenarios ---------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async armed({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference("Detail 3", { target: "S-002" });
    await t.arm("Detail 3");
    ok("armed: the paper shows the placing cursor and the placer says where to click", (await t.paper.getAttribute("data-placing")) !== null && /Click on the paper/.test(await t.placer.innerText()));
    await t.choose(t.activeSelect, /S-002/);
    ok("the change of sheet cleared the armed callout: no placing cursor and no 'Click on the paper' line", (await t.paper.getAttribute("data-placing")) === null && !/Click on the paper/.test(await page.locator("body").innerText()), String(await t.paper.getAttribute("data-placing")));
    await t.clickPaper([100, 80]);
    ok("a click on S-002's paper placed nothing there and did not say a callout was placed", (await t.callouts()).length === 0 && !/Callout placed/.test(await t.statuses()), await t.statuses());
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "01a-s002-click-placed-nothing.png", "S-002's paper after a click that came while Detail 3 had been armed on A-101: no bubble on it");
    await t.choose(t.activeSelect, /^A-101/);
    ok("back on A-101 Detail 3 is still not placed, and nothing is drawn", (await t.placer.locator("li[data-placed=no]").count()) === 1 && (await t.callouts()).length === 0);
    ok("the saved design holds no placement", ((await storedProject(page)).project.calloutPlacements ?? []).length === 0);
    await scrollClear(page, t.placer, "top");
    await shot(page, vp.name, "01b-a101-detail-3-not-placed.png", "back on A-101 the placer lists Detail 3 as not placed, and the sheet reports no placement");
    // The reference is removed while its callout is armed: the click is refused with a reason and nothing is saved.
    await t.arm("Detail 3");
    await page.getByRole("button", { name: "Remove Detail 3", exact: true }).click(); await page.waitForTimeout(800);
    await t.clickPaper([100, 80]);
    ok("a click for a reference that was removed in the meantime is refused, saying it no longer exists", /no longer exists/.test(await t.alerts()), await t.alerts());
    await scrollClear(page, page.locator("[role=alert]").first(), "top");
    await shot(page, vp.name, "01c-removed-reference-refused.png", "the reason shown when the click comes for a reference that was removed while its callout was armed");
    ok("and nothing was saved for it, and no success was reported", ((await storedProject(page)).project.calloutPlacements ?? []).length === 0 && !/Callout placed/.test(await t.statuses()));
  },

  async paper({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference("Detail 3", { target: "S-002" });
    await t.addReference("Section A", { target: "S-002" });
    await t.choose(t.paperSelect, "A1");
    ok("the paper is A1 (841 x 594)", (await t.paper.getAttribute("viewBox")) === "0 0 841 594", String(await t.paper.getAttribute("viewBox")));
    await t.place("Detail 3", [600, 400]);
    await t.place("Section A", [300, 530]);
    const onA1 = await t.callouts();
    const at = (list, label) => list.find((c) => c.texts[0] === label);
    ok("both callouts were placed where they were clicked on A1, far beyond an A3 sheet", onA1.length === 2 && Math.abs(at(onA1, "Detail 3").cx - 600) < 2 && Math.abs(at(onA1, "Detail 3").cy - 400) < 2 && Math.abs(at(onA1, "Section A").cy - 530) < 2, JSON.stringify(onA1.map((c) => [c.texts[0], c.cx, c.cy])));
    await t.choose(t.paperSelect, "A3");
    ok("the paper is A3 (420 x 297)", (await t.paper.getAttribute("viewBox")) === "0 0 420 297");
    ok("the sheet says how many callouts were moved inside the frame of the new paper", /2 callouts were moved inside the frame of the new paper size\./.test(await t.statuses()), await t.statuses());
    await scrollClear(page, page.locator("[role=status]").filter({ hasText: "were moved" }).first(), "top");
    await shot(page, vp.name, "02a-paper-shrunk-notice.png", "the notice the sheet gives when the paper is made smaller: how many callouts were moved inside the new frame");
    const onA3 = await t.callouts();
    ok("both bubbles, with their text, lie inside the A3 frame and above the title block rule", onA3.length === 2 && onA3.every((c) => c.box.x >= 8 && c.box.x + c.box.w <= 412 && c.box.y >= 8 && c.box.y + c.box.h <= 255), JSON.stringify(onA3.map((c) => [c.texts[0], c.box])));
    const lists = await t.placer.locator("li").allInnerTexts();
    // Detail 3 was far to the right and low: both of its coordinates were brought in. Section A was low only: its across stays where the click put it (to within a screen pixel of paper).
    const placeOf = (label) => { const m = (lists.find((x) => x.includes(label)) ?? "").match(/Placed (\d+) mm across, (\d+) mm down/); return m ? [Number(m[1]), Number(m[2])] : null; };
    ok("the placer reads the places they now have", JSON.stringify(placeOf("Detail 3")) === "[406,243]" && placeOf("Section A") && Math.abs(placeOf("Section A")[0] - 300) <= 2 && placeOf("Section A")[1] === 243, lists.join(" || "));
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "02-paper-shrunk-callouts-kept.png", "after the paper is changed from A1 to A3 both callouts are inside the A3 frame, above the title block, and the sheet says two were moved");
    const pdf = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the sheet PDF was exported", Boolean(pdf));
    keep(vp, "sheet-A3-after-shrink.pdf", pdf, "sheet PDF after the paper change");
    const runs = await textRuns(pdf);
    const pageW = A3[0] * MM, pageH = A3[1] * MM;
    const printed = ["Detail 3", "Section A"].map((l) => runs.find((r) => r.text === l));
    ok("the PDF prints both bubbles on the page, not beyond its edge", printed.every((r) => r && r.x > 0 && r.x < pageW && r.y > 0 && r.y < pageH), JSON.stringify(printed));
    const undoName = await t.studio("Undo");
    ok("the Undo button names the whole step: the paper and the callouts", undoName === "Undo: change sheet layout and callouts", String(undoName));
    ok("Undo gives back the A1 paper", (await t.paper.getAttribute("viewBox")) === "0 0 841 594");
    const back = await t.callouts();
    ok("and the callouts at the places they had on it", back.length === 2 && Math.abs(at(back, "Detail 3").cx - 600) < 2 && Math.abs(at(back, "Detail 3").cy - 400) < 2, JSON.stringify(back.map((c) => [c.texts[0], c.cx, c.cy])));
    const redoName = await t.studio("Redo");
    ok("the Redo button names it too", redoName === "Redo: change sheet layout and callouts", String(redoName));
    const again = await t.callouts();
    ok("Redo puts the A3 paper and the moved callouts back", (await t.paper.getAttribute("viewBox")) === "0 0 420 297" && again.length === 2 && again.every((c) => c.box.y + c.box.h <= 255));
  },

  async archived({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference("Detail 3", { target: "S-002" });
    await t.place("Detail 3", [100, 80]);
    ok("Detail 3 is on the paper and trusted", (await t.callouts()).length === 1 && (await t.callouts())[0].state === "ok");
    await t.choose(t.activeSelect, /S-002/);
    await page.getByRole("button", { name: "Archive sheet", exact: true }).click(); await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Confirm sheet archive", exact: true }).click(); await page.waitForTimeout(1000);
    if (!/^A-101/.test(await t.activeSheet())) await t.choose(t.activeSelect, /^A-101/);
    ok("S-002 is archived and A-101 is the active sheet", /Archived drawing sheets \(1\)/.test(await page.locator("details.arch-sheet-archive > summary").first().innerText()) && /^A-101/.test(await t.activeSheet()), await t.activeSheet());
    const c = (await t.callouts())[0];
    ok("the callout now reads TARGET ARCHIVED and is dashed in the warning colour", c.state === "unavailable" && c.dashed && c.texts.includes("TARGET ARCHIVED") && c.stroke === "#a61f1f", JSON.stringify(c));
    await scrollClear(page, t.paper, "top");
    await t.paper.locator("g[data-callout]").first().click(); await page.waitForTimeout(800);
    ok("clicking it says the callout cannot be opened and why", /Detail 3 cannot be opened\./.test(await t.alerts()) && /archived/.test(await t.alerts()), await t.alerts());
    ok("nothing was opened: A-101 is still the active sheet and no 'Opened' report appears", /^A-101/.test(await t.activeSheet()) && !/Opened the referenced/.test(await t.statuses()), await t.statuses());
    await scrollClear(page, page.locator("[role=alert]").first(), "top");
    await shot(page, vp.name, "03a-archived-target-reason.png", "what the click on the callout to an archived sheet says: it cannot be opened, and why");
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "03-archived-target-bubble.png", "the callout to an archived sheet on the paper: dashed and red, reading TARGET ARCHIVED");
  },

  async missing({ page, t, ok, vp }) {
    await t.start(1);
    ok("Rev A was issued", Boolean(await t.issue(["A-101", "S-002"])));
    await t.addReference("Gone ref", { target: "S-002", revision: /^Rev A/ });
    await t.place("Gone ref", [100, 80]);
    ok("while Rev A is in the history the callout is trusted: solid, no warning", (await t.callouts()).length === 1 && (await t.callouts())[0].state === "ok" && !(await t.callouts())[0].dashed);
    // Undo the placing, then the issue itself: the reference (which lives apart from the design) now points at an issue the history does not have.
    const first = await t.studio("Undo"), second = await t.studio("Undo");
    ok("two Undo steps took back the placing and then the issue", /callouts/.test(String(first)) && (await t.callouts()).length === 0 && (await page.locator(".arch-sheet-references li[data-reference-state=missing]").count()) === 1, `${first} | ${second}`);
    ok("the references list says it cannot be opened, and why", /no longer in the project's issue history/.test(await page.locator(".arch-sheet-references li[data-reference-state=missing]").innerText()), await page.locator(".arch-sheet-references").innerText());
    await t.place("Gone ref", [100, 80]);
    const c = (await t.callouts())[0];
    ok("placed again, the callout reads TARGET MISSING and is dashed in the warning colour", c && c.state === "unavailable" && c.dashed && c.texts.includes("TARGET MISSING") && c.stroke === "#a61f1f", JSON.stringify(c));
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "03b-missing-target-bubble.png", "the callout to an issue that is not in the history: dashed and red, reading TARGET MISSING");
    await t.paper.locator("g[data-callout]").first().click(); await page.waitForTimeout(800);
    ok("clicking it says the callout cannot be opened and why", /Gone ref cannot be opened\./.test(await t.alerts()) && /no longer in the project's issue history/.test(await t.alerts()), await t.alerts());
    ok("nothing was opened: no issued-sheet banner, no way back to the live design, and no 'Opened' report", (await page.locator(".arch-superseded-banner").count()) === 0 && (await page.getByRole("button", { name: "Return to live design", exact: true }).count()) === 0 && !/Opened the referenced/.test(await t.statuses()), await t.statuses());
    await scrollClear(page, page.locator("[role=alert]").first(), "top");
    await shot(page, vp.name, "03c-missing-target-reason.png", "what the click on the callout to a missing issue says: it cannot be opened, and why");
  },

  async limit({ page, t, ok, vp }) {
    await t.start(1);
    const rev = await t.issue(["A-101", "S-002"]);
    ok("Rev A was issued", Boolean(rev) && (await pageCount(rev)) === 3);
    await t.addReference("Rev ref", { target: "S-002", revision: /^Rev A/ });
    await t.place("Rev ref", [200, LIMIT_Y_A3 - 2]);
    const placed = (await t.callouts())[0];
    ok("the pinned callout was placed near the lowest place the rules allow on A3", placed && Math.abs(placed.cy - (LIMIT_Y_A3 - 2)) < 1.5 && placed.texts.includes("Rev A"), JSON.stringify(placed));
    await t.arm("Rev ref");
    await t.clickPaper([200, 246]);
    ok("a place lower than that, where its captions would cross the title block, is refused with the frame message", /inside the sheet's frame, above the title block/.test(await t.alerts()), await t.alerts());
    ok("and the callout stayed where it was", Math.abs((await t.callouts())[0].cy - placed.cy) < 0.2);
    await t.setRevision("B");
    const revB = await t.issue(["A-101", "S-002"]);
    ok("Rev B was issued", Boolean(revB));
    const now = (await t.callouts())[0];
    ok("the callout pinned to Rev A is superseded: its captions are two lines, Rev A and SUPERSEDED", now.state === "superseded" && now.texts.includes("Rev A") && now.texts.includes("SUPERSEDED"), JSON.stringify(now));
    ok("on the paper both caption lines sit above the title block rule at 255 mm", now.box.y + now.box.h <= 255.01, JSON.stringify(now.box));
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "04-lowest-callout-captions-above-title-block.png", "a superseded callout at the lowest place the rules allow: both caption lines end above the title block rule");
    const pdf = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the sheet PDF was exported", Boolean(pdf));
    keep(vp, "sheet-A-101-lowest-callout.pdf", pdf, "sheet PDF with the lowest allowed callout");
    const runs = await textRuns(pdf), caption = runs.find((r) => r.text === "SUPERSEDED");
    ok("in the PDF the last caption line is printed above the title block rule (42 mm from the bottom edge)", caption && caption.y > 42 * MM + 1, JSON.stringify(caption));
  },

  async superseded({ page, t, ok, vp, plotBrowser }) {
    await t.start(1);
    const baseline = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the bare sheet was exported, to count what the callouts add", Boolean(baseline));
    keep(vp, "sheet-A-101-bare.pdf", baseline, "sheet PDF before any callout is placed");
    await t.addReference("Detail 3", { target: "S-002" });
    await t.place("Detail 3", [100, 80]);
    ok("Rev A was issued", Boolean(await t.issue(["A-101", "S-002"])));
    await t.addReference("Rev ref", { target: "S-002", revision: /^Rev A/ });
    await t.place("Rev ref", [230, 80]);
    const before = (await t.callouts()).find((c) => c.texts[0] === "Rev ref");
    ok("while Rev A is the current issue the pinned callout is trusted: solid, no warning", before.state === "ok" && !before.dashed && !before.texts.includes("SUPERSEDED"), JSON.stringify(before));
    await t.setRevision("B");
    const revB = await t.issue(["A-101", "S-002"]);
    ok("Rev B was issued", Boolean(revB));
    keep(vp, "issue-set-rev-B.pdf", revB, "issue-set PDF, Rev B");
    await page.waitForTimeout(800);
    const callouts = await t.callouts(), pinned = callouts.find((c) => c.texts[0] === "Rev ref"), live = callouts.find((c) => c.texts[0] === "Detail 3");
    ok("the callout pinned to Rev A is superseded: dashed, in the warning colour, with the red SUPERSEDED line", pinned.state === "superseded" && pinned.dashed && pinned.stroke === "#a61f1f" && pinned.texts.includes("SUPERSEDED"), JSON.stringify(pinned));
    ok("the callout to the live sheet beside it is still solid", live.state === "ok" && !live.dashed && live.stroke === "#26343d", JSON.stringify(live));
    ok("on the paper both bubbles are filled with the paper colour", pinned.fill === "#fffefa" && live.fill === "#fffefa");
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "05-superseded-callout-dashed.png", "after Rev B the callout pinned to Rev A is dashed and red beside the solid callout to the live sheet");
    const lines = await pageContents(revB, 1);
    const dashes = lines.filter((l) => /^\[\s*2 2\s*\] 0 d$/.test(l)).length;
    ok("the issue-set PDF strokes exactly one bubble with a dash pattern: the superseded one", dashes === 1, String(dashes));
    const sheetPdf = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the sheet PDF was exported", Boolean(sheetPdf));
    keep(vp, "sheet-A-101-rev-B.pdf", sheetPdf, "sheet PDF, Rev B recorded");
    const sheetLines = await pageContents(sheetPdf, 0);
    const baselineLines = await pageContents(baseline, 0);
    ok("the sheet PDF fills both bubbles with the paper colour and strokes them in the same operation (the bare sheet had none)", paperFilledBubbles(sheetLines) - paperFilledBubbles(baselineLines) === 2, `${paperFilledBubbles(sheetLines)} against ${paperFilledBubbles(baselineLines)} on the bare sheet`);
    // An independent look: the app's own drawing viewer (pdf.js) renders the sheet PDF, cropped to the bubbles at three times the pixel density.
    const plotCtx = await plotBrowser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 3, acceptDownloads: true });
    await plotCtx.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("off", "NotSupportedError")); }; });
    const plot = await plotCtx.newPage(); plot.setDefaultTimeout(60000);
    await plot.goto(baseUrl, { waitUntil: "domcontentloaded" }); await plot.waitForSelector("[data-hydration-status=\"ready\"]", { timeout: 120000 }); await plot.waitForTimeout(2200);
    await openDrawing(plot, "sheet-A-101-rev-B.pdf", "application/pdf", sheetPdf, 6000);
    const surface = plot.locator("canvas, img.document-source-page");
    let cropped = false;
    for (let i = 0; i < await surface.count() && !cropped; i++) {
      const box = await surface.nth(i).boundingBox();
      if (box && box.width > 300 && box.height > 200) {
        await surface.nth(i).evaluate((el) => el.scrollIntoView({ block: "center" })); await plot.waitForTimeout(500);
        const b = await surface.nth(i).boundingBox();
        const png = await plot.screenshot({ clip: { x: b.x + b.width * 0.18, y: b.y + b.height * 0.2, width: b.width * 0.5, height: b.height * 0.2 } });
        keep(vp, "06-sheet-pdf-bubbles-3x.png", png, "the sheet PDF as the app's own viewer draws it, cropped to the bubbles at 3x");
        cropped = true;
      }
    }
    await plotCtx.close();
    ok("the sheet PDF was opened in the app's own viewer and the bubbles cropped out", cropped);
  },

  async winansi({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference(`Det ${TICK} 3`, { target: "S-002" });
    await t.place(`Det ${TICK} 3`, [100, 80]);
    const sheetPdf = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the sheet PDF is exported although the label holds a character its font cannot draw", Boolean(sheetPdf), await t.alerts());
    keep(vp, "sheet-A-101-label.pdf", sheetPdf, "sheet PDF with a label holding a check mark");
    ok("it prints the label with a question mark in its place", (await textRuns(sheetPdf)).some((r) => r.text === "Det ? 3"), JSON.stringify((await textRuns(sheetPdf)).map((r) => r.text).filter((x) => /Det/.test(x))));
    ok("the paper preview shows the same text the PDF prints", (await t.callouts())[0].texts.includes("Det ? 3"), JSON.stringify((await t.callouts())[0]?.texts));
    const issue = await t.issue(["A-101", "S-002"]);
    ok("the issue-set PDF is exported and the issue recorded", Boolean(issue) && (await pageCount(issue)) === 3, await t.alerts());
    keep(vp, "issue-set-label.pdf", issue, "issue-set PDF with a label holding a check mark");
    ok("the issue-set PDF prints the label as well", (await textRuns(issue, 1)).some((r) => r.text === "Det ? 3"));
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "07-label-with-a-check-mark.png", "the paper preview of a callout whose label held a check mark: it reads Det ? 3, as the PDF prints it");
  },

  async legacy({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference("Detail 3", { target: "S-002" });
    await t.place("Detail 3", [100, 80]);
    const { key, project } = await storedProject(page);
    ok("Detail 3 is placed at 100, 80", project.calloutPlacements.length === 1 && Math.abs(project.calloutPlacements[0].x - 100) < 2);
    // A design saved by an earlier version, or edited outside the app, can hold a place beyond its paper. It is written before the page loads.
    const moved = structuredClone(project); moved.calloutPlacements[0].x = 600; moved.calloutPlacements[0].y = 400;
    await page.context().addInitScript(([k, value]) => { if (!sessionStorage.getItem("legacy-written")) { localStorage.setItem(k, JSON.stringify(value)); sessionStorage.setItem("legacy-written", "1"); } }, [key, moved]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    await t.goToSheets();
    ok("the saved place is 600, 400 on a 420 x 297 sheet", (await storedProject(page)).project.calloutPlacements[0].x === 600);
    const c = (await t.callouts())[0];
    ok("the callout is drawn inside the frame, at the nearest place the paper accepts", c && Math.abs(c.cx - 406) < 0.01 && Math.abs(c.cy - LIMIT_Y_A3) < 0.01 && c.box.x + c.box.w <= 412, JSON.stringify(c));
    ok("the placer reads where the callout is drawn, not the saved place that is beyond the paper", /Placed 406 mm across, 243 mm down/.test(await t.placer.locator("li").first().innerText()), await t.placer.locator("li").first().innerText());
    await scrollClear(page, t.paper, "top");
    await shot(page, vp.name, "08-callout-beyond-the-paper.png", "a design saved with a callout at 600, 400 mm on an A3 sheet: the preview draws it at the nearest place inside the frame");
    const pdf = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the sheet PDF was exported", Boolean(pdf));
    keep(vp, "sheet-A-101-beyond-paper.pdf", pdf, "sheet PDF of a design with a place beyond its paper");
    const tag = (await textRuns(pdf)).find((r) => r.text === "Detail 3");
    ok("the PDF prints it on the page, where the preview draws it", tag && tag.x > 0 && tag.x < A3[0] * MM && tag.y > 0 && Math.abs(tag.y - (A3[1] - LIMIT_Y_A3 + 1.3) * MM) < 0.6, JSON.stringify(tag));
  },

  async unreadable({ page, t, ok, vp }) {
    await t.start(1);
    await t.addReference("Detail 3", { target: "S-002" });
    await t.place("Detail 3", [100, 80]);
    ok("Detail 3 is on the paper", (await t.callouts()).length === 1);
    const { key, raw } = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("xray:sheet-references:v1:")); return { key: k, raw: localStorage.getItem(k) }; });
    ok("the references are saved in this browser under one key", Boolean(key) && /Detail 3/.test(raw ?? ""), String(key));
    await page.evaluate((k) => localStorage.setItem(k, "{this is not json"), key);
    await page.waitForTimeout(1500); // the sheets panel looks at the saved record every 400 ms
    ok("the placer says the saved references cannot be read", /Saved sheet references could not be read/.test(await t.placer.innerText()), await t.placer.innerText());
    ok("no callout is drawn and nothing can be placed", (await t.callouts()).length === 0 && (await t.placer.getByRole("button", { name: /^Place / }).count()) === 0);
    await scrollClear(page, t.placer, "top");
    await shot(page, vp.name, "10-references-unreadable.png", "Callouts on this sheet with the saved references unreadable: the problem is said, there is nothing to place");
    const sheetPdf = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the sheet PDF is still made", Boolean(sheetPdf));
    keep(vp, "sheet-A-101-unreadable.pdf", sheetPdf, "sheet PDF exported while the saved references could not be read");
    ok("it holds no callout text, and the person is told it was made without callouts", !(await textRuns(sheetPdf)).some((r) => r.text === "Detail 3") && /The sheet was exported without callouts\./.test(await t.statuses()), await t.statuses());
    const issue = await t.issue(["A-101", "S-002"]);
    ok("the issue-set PDF is still made and the issue recorded", Boolean(issue) && (await pageCount(issue)) === 3);
    keep(vp, "issue-set-unreadable.pdf", issue, "issue-set PDF made while the saved references could not be read");
    ok("it holds no callout text either, and says the issue was made without callouts", !(await textRuns(issue, 1)).some((r) => r.text === "Detail 3") && /The issue was made without callouts\./.test(await t.statuses()), await t.statuses());
    await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, raw]);
    await page.waitForTimeout(1500);
    ok("with the saved references put back the callout is on the paper again", (await t.callouts()).length === 1 && !/could not be read/.test(await t.placer.innerText()));
  },

  async sentence({ page, t, ok, vp }) {
    await t.start(0);
    const panel = page.locator(".arch-sheet-references");
    await panel.waitFor();
    const text = await panel.locator("> p").first().innerText();
    ok("the References panel tells how to print a reference and that a callout in an issued set is a link", text.includes(SENTENCE), text);
    ok("and no longer says they are not links inside the PDF", !/not links inside the exported PDF/.test(text));
    await scrollClear(page, panel, "top");
    await shot(page, vp.name, "09-references-panel-sentence.png", "the Cross-sheet references panel with the new sentence");
  },
};

// ---- running ----------------------------------------------------------------------------------------------------------------------------------
async function runScenario(browser, vp, name) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (what, condition, detail = "") => { checks.push({ name: what, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, what + (detail ? ": " + clean(detail) : "")); };
  const t = tools(page, errors);
  try {
    await SCENARIOS[name]({ page, t, ok, vp, plotBrowser: browser });
    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${name}: ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await shot(page, vp.name, red ? `red-state-${name}.png` : `failure-${name}.png`, "the page at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) });
    if (red) { console.log(`[${vp.name}] ${name}: RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

let browser, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  const reds = [];
  for (const vp of runViewports) for (const name of scenarios) reds.push({ vp: vp.name, name, failedAt: await runScenario(browser, vp, name) });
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
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((red ? `D-12 FIXES RED RUN (${variant}) ` : "D-12 FIXES GREEN RUN ") + evidence.result);
}
