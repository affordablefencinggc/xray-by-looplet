// D-12 browser journey: a person places cross-sheet references on a sheet as detail callouts, sees them on the paper preview, and the exported PDFs carry them: a sheet
// PDF prints each bubble where it was placed, and an issue-set PDF links a callout to the page of the sheet it points to. Placing and clicking callouts, Undo and Redo,
// the issue checkboxes and the revision field are real pointer and keyboard events. The reference form is not: its label is set with Playwright fill() and its sheet and
// revision pickers and the active-sheet picker with selectOption(), which set the value directly (corrected 2026-10-28; the review-fix journey in
// ../../2026-10-28-d12-fixes/browser/d12-fixes.mjs types and uses arrow keys for these).
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node d12-callouts.mjs [http://127.0.0.1:8127/]               green run
//   node d12-callouts.mjs [http://127.0.0.1:8127/] --expect-red  against the previous sheets.ts (no callouts or links in any PDF): every viewport must fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { inflateSync } from "node:zlib";
import { chromium } from "playwright";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "d12-callouts.red.json" : "d12-callouts.json");
const SOURCE_PATHS = ["src/studio/architect/sheets.ts", "src/studio/architect/sheetCallouts.ts", "src/studio/architect/sheetCalloutPlacements.ts", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/SheetCalloutPlacer.tsx", "src/studio/architect/useSheetCallouts.ts", "src/studio/architect/model.ts", "src/studio/architect/editingFeedback.ts", "src/studio/architect/sheetCalloutGeometry.ts", "src/studio/architect/SheetReferences.tsx", "src/studio/architect/sheetReferenceRules.ts"];
const MM = 72 / 25.4, W = 420, H = 297; // A3 landscape, the demonstration's sheet
const DOT = ` ${String.fromCharCode(183)} `; // the middle dot the sheet picker puts between a sheet's number and its name (kept out of the source so the file stays ASCII)
const DETAIL = { label: "Detail 3", at: [100, 80] }, SECTION = { label: "Section A", at: [165, 80] };

// ---- PDFs ---------------------------------------------------------------------------------------------------------------------------------------
/** Every text run in a PDF with the text position set before it. Read through pdf-lib: scanning the bytes for stream markers cuts a stream whose last compressed byte is a carriage return. */
async function textRuns(bytes) {
  const doc = await PDFDocument.load(bytes), out = [];
  for (const page of doc.getPages()) {
    const contents = page.node.Contents();
    const parts = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
    for (const part of parts) {
      const stream = doc.context.lookup(part);
      if (!(stream instanceof PDFRawStream)) continue;
      let x = 0, y = 0;
      for (const line of inflateSync(Buffer.from(stream.contents)).toString("latin1").split(/\r?\n/)) {
        const tm = line.match(/^1 0 0 1 (-?[\d.]+) (-?[\d.]+) Tm$/);
        if (tm) { x = Number(tm[1]); y = Number(tm[2]); }
        const tj = line.match(/^<([0-9A-Fa-f]+)> Tj$/);
        if (tj) out.push({ text: (tj[1].match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join(""), x, y });
      }
    }
  }
  return out;
}async function linksPerPage(bytes) {
  const doc = await PDFDocument.load(bytes);
  const refs = doc.getPages().map((page) => page.ref.toString());
  const pages = doc.getPages().map((page) => {
    const found = [], annots = page.node.Annots();
    if (annots) for (let i = 0; i < annots.size(); i++) {
      const a = annots.lookup(i, PDFDict);
      if (a.get(PDFName.of("Subtype"))?.toString() !== "/Link") continue;
      found.push({ rect: a.lookup(PDFName.of("Rect"), PDFArray).asArray().map((n) => Number(n.toString())), goesToPage: refs.indexOf(a.lookup(PDFName.of("Dest"), PDFArray).get(0).toString()) });
    }
    return found;
  });
  return { pageCount: refs.length, pages };
}

// ---- page helpers -------------------------------------------------------------------------------------------------------------------------------
/** Where `locator` is and the part of the screen it can be seen in (scrolling ancestors and fixed or sticky bars subtracted). `seen` asks the browser what it paints. */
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
  const seen = [[r.left + r.width / 2, r.top + Math.min(r.height / 2, 40)], [r.left + 6, r.top + 6]].map(([x, y]) => { const hit = document.elementFromPoint(x, y); return Boolean(hit) && (hit === el || el.contains(hit) || hit.contains(el)); });
  return { top: r.top, bottom: r.bottom, visibleTop: top, visibleBottom: bottom, seen };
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
const stored = (page, prefix) => page.evaluate((pre) => { const k = Object.keys(localStorage).find((x) => x.startsWith(pre)); return k ? JSON.parse(localStorage.getItem(k)) : null; }, prefix);

/** Save a file a run produced (an exported PDF, a crop of one) and record it, with its size and hash, in the result. (Until 2026-10-28 these were written without being recorded.) */
function keep(vp, name, bytes, kind) {
  const relative = `${red ? "runs-red" : "runs"}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, red ? "runs-red" : "runs", vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}

async function journey(browser, vp, evidence, shot) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (name, condition, detail = "") => { checks.push({ name, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, name + (detail ? ": " + clean(detail) : "")); };
  const paper = page.locator("svg.arch-paper").first();
  const placer = page.locator('[data-testid="sheet-callouts"]');
  const callouts = () => paper.evaluate((svg) => [...svg.querySelectorAll("g[data-callout]")].map((g) => ({ id: g.getAttribute("data-callout"), state: g.getAttribute("data-callout-state"), texts: [...g.querySelectorAll("text")].map((t) => t.textContent), dashed: Boolean(g.querySelector("circle")?.getAttribute("stroke-dasharray")), cx: Number(g.querySelector("circle")?.getAttribute("cx")), cy: Number(g.querySelector("circle")?.getAttribute("cy")) })));
  /** Where each bubble really is: a click lands on a whole screen pixel, so the stored place differs from the point aimed at by up to a pixel of paper (about 0.7 mm on desktop). */
  const placedAt = async () => Object.fromEntries((await callouts()).map((c) => [c.texts[0], [c.cx, c.cy]]));
  const onPaper = ([mmX, mmY]) => page.evaluate(([x, y]) => { const svg = document.querySelector("svg.arch-paper"); const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, [mmX, mmY]);
  async function clickPaper(mm) {
    await scrollClear(page, paper, "top");
    const pt = await onPaper(mm), vpSize = page.viewportSize();
    if (pt.y > vpSize.height - 80 || pt.y < 80) { await paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); }
    const q = await onPaper(mm);
    await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(400);
  }
  async function download(button) {
    const [d] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), button.click()]);
    return readFileSync(await d.path());
  }
  async function goToSheets() {
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
  }
  const activeSheet = () => page.getByLabel("Active drawing sheet", { exact: true }).evaluate((s) => s.options[s.selectedIndex].textContent);
  try {
    // 1. Three sheets: A-101 (the demonstration's), S-002 and S-003; A-101 active.
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900);
    await page.getByLabel("Active drawing sheet", { exact: true }).selectOption({ index: 0 }); await page.waitForTimeout(900);
    ok("three sheets exist and the first is active", /A-101/.test(await activeSheet()) && (await page.getByLabel("Active drawing sheet", { exact: true }).locator("option").count()) === 3, await activeSheet());
    const numbers = await page.getByLabel("Active drawing sheet", { exact: true }).locator("option").allTextContents();
    const s2 = numbers[1].split(DOT)[0], s3 = numbers[2].split(DOT)[0];
    ok("the added sheets are numbered S-002 and S-003", s2 === "S-002" && s3 === "S-003", numbers.join(" | "));

    // 2. Two cross-sheet references from A-101, made with the existing reference form.
    for (const [label, target] of [[DETAIL.label, 1], [SECTION.label, 2]]) {
      await page.getByLabel("Reference label").fill(label);
      await page.getByLabel("Reference target sheet").selectOption({ index: target - 1 });
      await page.getByRole("button", { name: "Add reference", exact: true }).click(); await page.waitForTimeout(500);
    }
    ok("the placer lists both references as not placed, and the paper has no callout", (await placer.locator("li[data-placed=no]").count()) === 2 && (await callouts()).length === 0);
    await scrollClear(page, placer, "top");
    await shot(page, vp.name, "01-references-not-placed.png", "Callouts on this sheet: two references, neither placed, none on the paper");

    // 3. Place Detail 3 with the real pointer: arm it, click the paper.
    await placer.getByRole("button", { name: `Place ${DETAIL.label} on the sheet`, exact: true }).click(); await page.waitForTimeout(300);
    ok("arming a callout says where to click", /Click on the paper/.test(await placer.innerText()));
    ok("the paper shows the placing cursor", (await paper.getAttribute("data-placing")) !== null);
    await clickPaper(DETAIL.at);
    let drawn = await callouts();
    ok("the callout is on the paper", drawn.length === 1 && drawn[0].texts.includes(DETAIL.label) && drawn[0].texts.includes(s2), JSON.stringify(drawn));
    ok("it is trusted: not dashed, no warning", drawn[0].state === "ok" && !drawn[0].dashed);
    ok("it went where the click was, to within a screen pixel of paper", Math.abs(drawn[0].cx - DETAIL.at[0]) < 1.5 && Math.abs(drawn[0].cy - DETAIL.at[1]) < 1.5, `${drawn[0].cx}, ${drawn[0].cy}`);
    ok("the placer now says where it is", /Placed 100 mm across, 80 mm down/.test(await placer.locator(`li[data-callout-reference]`).first().innerText()), await placer.locator("li").first().innerText());

    // 4. A click on the title block is refused and nothing moves; a click in the frame places the second callout.
    await placer.getByRole("button", { name: `Place ${SECTION.label} on the sheet`, exact: true }).click(); await page.waitForTimeout(300);
    await clickPaper([120, 285]);
    ok("a click in the title block is refused with a reason", /inside the sheet's frame, above the title block/.test(await page.locator(".arch-sheet-review[role=alert], [role=alert]").allInnerTexts().then((t) => t.join(" "))), "");
    ok("the second callout was not placed by that click", (await callouts()).length === 1 && (await paper.getAttribute("data-placing")) !== null);
    await clickPaper(SECTION.at);
    drawn = await callouts();
    ok("both callouts are on the paper", drawn.length === 2 && drawn.some((c) => c.texts.includes(SECTION.label) && c.texts.includes(s3)), JSON.stringify(drawn.map((c) => c.texts)));
    // A placed callout is part of the design, so it is undone and redone with it.
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
    const undoName = await page.getByRole("button", { name: /^Undo:/ }).getAttribute("aria-label");
    ok("the Undo button is named for what it takes back", undoName === "Undo: change callouts", String(undoName));
    await page.getByRole("button", { name: /^Undo:/ }).click(); await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1000);
    ok("Undo takes the second callout off the sheet and leaves the first", (await callouts()).length === 1 && (await callouts())[0].texts[0] === DETAIL.label, JSON.stringify((await callouts()).map((c) => c.texts[0])));
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
    const redoName = await page.getByRole("button", { name: /^Redo:/ }).getAttribute("aria-label");
    ok("the Redo button is named for what it puts back", redoName === "Redo: change callouts", String(redoName));
    await page.getByRole("button", { name: /^Redo:/ }).click(); await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1000);
    ok("Redo puts it back where it was", (await callouts()).length === 2 && (await callouts()).some((c) => c.texts[0] === SECTION.label));
    await scrollClear(page, paper, "top");
    await shot(page, vp.name, "02-callouts-on-the-paper.png", "the paper preview with both callouts placed");

    // 5. They survive a reload.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    await goToSheets();
    ok("after a reload both callouts are still on the paper", (await callouts()).length === 2 && (await placer.locator("li[data-placed=yes]").count()) === 2);

    // 6. The sheet PDF prints each bubble where it was placed.
    const sheetPdf = await download(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    keep(vp, "sheet-A-101.pdf", sheetPdf, "sheet PDF with two placed callouts");
    const runs = await textRuns(sheetPdf), where = await placedAt();
    const find = (text) => runs.find((r) => r.text === text);
    for (const [c, number] of [[DETAIL, s2], [SECTION, s3]]) {
      const tag = find(c.label), num = find(number);
      ok(`the sheet PDF prints ${c.label} and ${number}`, Boolean(tag && num), JSON.stringify(runs.filter((r) => /Detail|Section|S-00/.test(r.text))));
      ok(`${c.label} is printed above the bubble's divider and ${number} below it, near where it was placed`, tag.y > num.y && Math.abs(tag.x + 14 - where[c.label][0] * MM) < 30 && Math.abs(tag.y - (H - where[c.label][1] + 1.3) * MM) < 0.6, `tag ${tag.x.toFixed(1)},${tag.y.toFixed(1)} num ${num.x.toFixed(1)},${num.y.toFixed(1)} bubble at ${where[c.label].join(",")}`);
    }
    const plain = await linksPerPage(sheetPdf);
    ok("a single-sheet PDF has no links (there is no other page to open)", plain.pageCount === 1 && plain.pages[0].length === 0);

    // 7. An issue set of A-101 and S-002 (not S-003): the callout to S-002 is a link to its page; the one to S-003 prints but goes nowhere.
    await page.locator("details.arch-issue-set > summary").click(); await page.waitForTimeout(400);
    for (const n of ["A-101", s2]) await page.getByRole("checkbox", { name: new RegExp(n) }).check();
    await page.getByRole("button", { name: "Review issue", exact: true }).click(); await page.waitForTimeout(600);
    const issuePdf = await download(page.getByRole("button", { name: "Export issue PDF", exact: true }));
    keep(vp, "issue-set-rev-A.pdf", issuePdf, "issue-set PDF, Rev A");
    const links = await linksPerPage(issuePdf);
    ok("the issue PDF has a register page and the two issued sheets", links.pageCount === 3, String(links.pageCount));
    ok("exactly one link, on the first sheet, to the second sheet's page", JSON.stringify(links.pages.map((l) => l.length)) === "[0,1,0]" && links.pages[1][0].goesToPage === 2, JSON.stringify(links.pages));
    const box = links.pages[1][0]?.rect ?? [], [dx, dy] = where[DETAIL.label];
    ok("the link covers the bubble where Detail 3 was placed (12 mm across, to a hundredth of a millimetre)", Math.abs(box[0] - (dx - 6) * MM) < 0.03 && Math.abs(box[2] - (dx + 6) * MM) < 0.03 && Math.abs(box[1] - (H - dy - 6) * MM) < 0.03 && Math.abs(box[3] - (H - dy + 6) * MM) < 0.03, JSON.stringify(box));
    ok("the callout to the sheet that is not in the issue is printed and has no link", (await textRuns(issuePdf)).some((r) => r.text === s3));
    await page.waitForTimeout(800);

    // 8. Clicking a callout on the paper opens the sheet it points to.
    await page.getByLabel("Active drawing sheet", { exact: true }).selectOption({ index: 0 }); await page.waitForTimeout(700);
    await scrollClear(page, paper, "top");
    await paper.locator(`g[data-callout]`).first().click(); await page.waitForTimeout(700);
    ok("clicking the Detail 3 bubble opened sheet S-002", new RegExp(s2).test(await activeSheet()), await activeSheet());
    await page.getByLabel("Active drawing sheet", { exact: true }).selectOption({ index: 0 }); await page.waitForTimeout(700);

    // 9. After Rev A is issued, a reference pinned to that issued revision prints with its revision; clicking it opens the issued sheet.
    await page.getByLabel("Reference label").fill("Rev ref");
    await page.getByLabel("Reference target sheet").selectOption({ label: numbers[1].split(DOT)[1] });
    await page.getByLabel("Reference target revision").selectOption({ index: 1 });
    await page.getByRole("button", { name: "Add reference", exact: true }).click(); await page.waitForTimeout(500);
    await placer.getByRole("button", { name: "Place Rev ref on the sheet", exact: true }).click(); await page.waitForTimeout(300);
    await clickPaper([230, 80]);
    const pinned = (await callouts()).find((c) => c.texts.includes("Rev ref"));
    ok("the pinned callout prints the sheet and the revision it points at", pinned && pinned.texts.includes(s2) && pinned.texts.includes("Rev A") && pinned.state === "ok", JSON.stringify(pinned));
    await scrollClear(page, paper, "top");
    await shot(page, vp.name, "03-pinned-callout-rev-a.png", "the paper preview with a callout pinned to Rev A");
    await paper.locator(`g[data-callout]`).filter({ hasText: "Rev ref" }).click(); await page.waitForTimeout(800);
    ok("clicking it opens the issued revision, with its banner", /HISTORICAL ISSUE|SUPERSEDED REVISION/.test(await page.locator(".arch-superseded-banner").innerText()), await page.locator(".arch-superseded-banner").innerText().catch(() => ""));
    await page.getByRole("button", { name: "Return to live design", exact: true }).click(); await page.waitForTimeout(700);

    // 10. Re-issue as Rev B: the PDF that supersedes Rev A already flags the callout pinned to it.
    const rev = page.getByLabel("Drawing revision", { exact: true });
    await rev.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("B"); await page.keyboard.press("Enter"); await page.waitForTimeout(800);
    await page.locator("details.arch-issue-set > summary").scrollIntoViewIfNeeded();
    if (!(await page.locator("details.arch-issue-set").evaluate((d) => d.open))) await page.locator("details.arch-issue-set > summary").click();
    await page.getByRole("button", { name: "Review issue", exact: true }).click(); await page.waitForTimeout(600);
    const issueB = await download(page.getByRole("button", { name: "Export issue PDF", exact: true }));
    keep(vp, "issue-set-rev-B.pdf", issueB, "issue-set PDF, Rev B");
    const textB = (await textRuns(issueB)).map((r) => r.text);
    ok("the Rev B issue prints the pinned callout with Rev A and SUPERSEDED", textB.includes("Rev ref") && textB.includes("Rev A") && textB.includes("SUPERSEDED"), textB.filter((t) => /Rev|SUPER/.test(t)).join(" | "));
    const linksB = await linksPerPage(issueB);
    ok("the pinned callout is not a link; the live ones still are", linksB.pages[1].length === 1 && linksB.pages[1][0].goesToPage === 2, JSON.stringify(linksB.pages.map((l) => l.length)));
    await page.waitForTimeout(800);
    const nowPinned = (await callouts()).find((c) => c.texts.includes("Rev ref"));
    ok("once Rev B is recorded the callout on the paper is superseded too", nowPinned && nowPinned.state === "superseded" && nowPinned.texts.includes("SUPERSEDED"), JSON.stringify(nowPinned));
    await scrollClear(page, paper, "top");
    await shot(page, vp.name, "04-pinned-callout-superseded.png", "after Rev B is issued the callout pinned to Rev A says SUPERSEDED");

    // 11. An independent look at the sheet PDF: the app's own drawing viewer renders it (pdf.js, not my reader) at three times the pixel density, cropped to the bubbles.
    const plotCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 3, acceptDownloads: true });
    await plotCtx.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("off", "NotSupportedError")); }; });
    const plot = await plotCtx.newPage(); plot.setDefaultTimeout(60000);
    await plot.goto(baseUrl, { waitUntil: "domcontentloaded" }); await plot.waitForSelector("[data-hydration-status=\"ready\"]", { timeout: 120000 }); await plot.waitForTimeout(2200);
    await openDrawing(plot, "sheet-A-101.pdf", "application/pdf", sheetPdf, 6000);
    const surface = plot.locator("canvas, img.document-source-page").filter({ hasNot: plot.locator("nothing") });
    let cropped = false;
    for (let i = 0; i < await surface.count() && !cropped; i++) {
      const box = await surface.nth(i).boundingBox();
      if (box && box.width > 300 && box.height > 200) {
        await surface.nth(i).evaluate((el) => el.scrollIntoView({ block: "center" })); await plot.waitForTimeout(500);
        const b = await surface.nth(i).boundingBox();
        const crop = await plot.screenshot({ clip: { x: b.x + b.width * 0.18, y: b.y + b.height * 0.2, width: b.width * 0.5, height: b.height * 0.2 } });
        keep(vp, "05-sheet-pdf-bubbles-3x.png", crop, "the sheet PDF as the app's own viewer draws it, cropped to the bubbles at 3x");
        cropped = true;
      }
    }
    await plotCtx.close();
    ok("the exported sheet PDF was opened in the app's own viewer and the bubbles cropped out", cropped);

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await shot(page, vp.name, red ? "red-state.png" : "failure.png", "the page at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) });
    if (red) { console.log(`[${vp.name}] RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

const evidence = makeEvidence({ schema: "xray.d12.callouts/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red });
const shot = (page, run, file, kind) => shotFn(page, run, file, kind);
let browser, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  const reds = [];
  for (const vp of runViewports) reds.push(await journey(browser, vp, evidence, shot));
  if (red) {
    assert.ok(reds.every(Boolean), "the red run must fail a check at every viewport; it did not at: " + runViewports.filter((_, i) => !reds[i]).map((v) => v.name).join(", "));
    evidence.redFailures = runViewports.map((v, i) => ({ viewport: v.name, failedAt: reds[i] }));
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((red ? "D-12 RED RUN " : "D-12 GREEN RUN ") + evidence.result);
}
