// T-05 browser journey (2026-10-30): the basis of each area is printed on screen, beside its quantity, and an item that adds plan
// areas and sloped roof surfaces is flagged. Built from proof/growth/2026-10-27-t05-area-basis-csv/browser/t05-area-basis.mjs: the
// same synthetic sheet, scale bar and three areas (a room, a roof plane with pitch evidence, a roof plane without), every corner a
// real pointer press. The figures it expects are computed here from the STORED corners by the shoelace formula and from the
// entered pitch (plan area over cosine), never read from the app's own area code.
//
//   node t05-basis-on-screen.mjs [http://127.0.0.1:8137/]               green run: every check must hold
//   node t05-basis-on-screen.mjs [http://127.0.0.1:8137/] --expect-red  against the previous view and panel: every viewport must fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { BAR_M, BAR_PT, BAR_Y, M_PER_PT, PAGE } from "../../2026-10-22-t08-area-duplicates/fixture/geometry.mjs";

const red = process.argv.includes("--expect-red");
// --audit: after the journey at desktop size, a look-only multi-view audit (Daniel's global rule, 2026-10-28): the multi-view-audit
// skill's inject.js floats the same page at phone and tablet width over the desktop page. Its captures go to runs-audit/, apart from the proof.
const audit = process.argv.includes("--audit");
const AUDIT_INJECT = "C:/Users/danie/.claude/skills/multi-view-audit/inject.js";
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8137/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "t05-basis-on-screen.red.json" : audit ? "t05-basis-on-screen.audit.json" : "t05-basis-on-screen.json");
const FIXTURE = "proof/growth/2026-10-22-t08-area-duplicates/fixture/Synthetic-T08-Room.pdf";
const pdf = readFileSync(join(repoRoot, FIXTURE)), pdfSha = sha(pdf);
const SOURCE_PATHS = ["src/studio/TakeoffItemsView.tsx", "src/studio/TakeoffItemsPanel.tsx", "src/studio/takeoffAreaBasis.ts"];
const PITCH = 22.5, AZIMUTH = 90, REFERENCE = "Roof plan note 3";
const SLOPE_FACTOR = 1 / Math.cos((PITCH * Math.PI) / 180);
const BASIS_COLUMNS = ["Area basis", "Plan (projected) area m2", "Roof pitch degrees", "Area formula"];

// Every corner is an INTEGER number of screen pixels from the image's own top-left corner. A tap within 12 px of an existing corner or edge selects that geometry
// instead of adding a corner, so the shapes are well apart. The plan's floating controls cover its lowest 55 px and its top-right corner, so everything stays
// above 245 px and left of 500.
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const AREAS = [
  { label: "Room", family: "room-area", pts: rect(10, 20, 150, 60) },
  { label: "Roof 22.5", family: "roof-plane", pitch: PITCH, azimuth: AZIMUTH, reference: REFERENCE, pts: rect(10, 135, 140, 50) },
  { label: "Roof no pitch", family: "roof-plane", pts: rect(260, 45, 200, 100) },
];

// ---- plain arithmetic on the stored corners -----------------------------------------------------------------------------------------------------------
const shoelace = (pts) => Math.abs(pts.reduce((sum, [x1, y1], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return sum + x1 * y2 - x2 * y1; }, 0)) / 2;
const planM2 = (area) => shoelace(area.points) * M_PER_PT * M_PER_PT;
const within = (actual, expected, relative) => Number.isFinite(actual) && Math.abs(actual - expected) <= relative * Math.abs(expected);
/** What a person would read in the editor: the number in "20.12 m2" (the app writes a superscript two). */
const figure = (text) => Number(String(text).replace(/[^0-9.]/g, ""));
/** The app writes a byte order mark and a few non-ASCII signs; the saved evidence copy is plain ASCII. */
const asciiOf = (text) => clean(text.split(String.fromCharCode(0xfeff)).join("").split(String.fromCharCode(0xb2)).join("^2").split(String.fromCharCode(0x2212)).join("-").split(String.fromCharCode(0xb0)).join(" deg"));

// ---- page helpers -------------------------------------------------------------------------------------------------------------------------------
const IMG = '.measure-document-preview[data-source-ready="true"] img.document-source-page';
/** Where `locator` is and the part of the screen it can be seen in: narrowed by every scrolling ancestor and by every sticky or fixed bar over its columns. */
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
  return { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height, visibleTop: top, visibleBottom: bottom };
});
const scrollerScript = (el, dy) => {
  let s = el.parentElement;
  while (s && !(s.scrollHeight > s.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
  (s ?? document.scrollingElement).scrollBy(0, dy);
};
const csvOf = (text) => {
  const table = []; let cells = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { cells.push(cell); cell = ""; }
    else if (ch === "\n") { cells.push(cell.replace(/\r$/, "")); table.push(cells); cells = []; cell = ""; }
    else cell += ch;
  }
  const head = table[0];
  return { head, rows: table.slice(1).filter((r) => r.length === head.length).map((r) => Object.fromEntries(r.map((c, k) => [head[k], c]))), ragged: table.slice(1).filter((r) => r.length !== head.length).length };
};

async function journey(browser, vp, evidence, shot) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (name, condition, detail = "") => { checks.push({ name, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, name + (detail ? ": " + clean(detail) : "")); };
  const img = page.locator(IMG);
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
  /** Scroll the plan to the middle of the visible area. */
  const centerPlan = async () => { await img.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" })); await page.waitForTimeout(350); };
  /** Scroll so image rows y0..y1 (pixels from its top) are inside the visible area. */
  async function showBand(y0, y1) {
    for (let i = 0; i < 6; i++) {
      const c = await clearance(img), lo = c.visibleTop + 10, hi = c.visibleBottom - 10;
      const dy = c.top + y0 < lo ? c.top + y0 - lo : c.top + y1 > hi ? c.top + y1 - hi : 0;
      if (Math.abs(dy) < 1) return;
      await img.evaluate(scrollerScript, dy); await page.waitForTimeout(250);
    }
  }
  /** True when the browser would deliver a click at (x, y) to the plan's own canvas, and not to a toolbar, the zoom bar or anything else laid over it. */
  const onPlan = (x, y) => img.evaluate((el, [px, py]) => { const hit = document.elementFromPoint(px, py); const viewport = el.closest(".document-preview-viewport"); return Boolean(hit && viewport && viewport.contains(hit) && hit.tagName === "CANVAS"); }, [x, y]);
  /** A real mouse press and release at an integer number of pixels from the image's current top-left corner. */
  async function tap(offX, offY) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const c = await clearance(img), x = c.left + offX, y = c.top + offY;
      if (await onPlan(x, y)) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); return; }
      if (attempt % 2 === 0) await centerPlan(); else await showBand(offY - 25, offY + 25);
    }
    throw new Error(`the point ${offX},${offY} pixels into the plan is covered by something that is not the plan`);
  }
  const tapPage = async ([x, y]) => { const c = await clearance(img); await tap((x / PAGE.w) * c.width, (y / PAGE.h) * c.height); };
  /** Scroll `locator` fully into view, not under a sticky bar: three points down its left side (its top, middle and bottom) must be what the browser hits there. */
  async function showClear(locator) {
    for (const block of ["center", "start", "end"]) {
      await locator.evaluate((el, b) => el.scrollIntoView({ block: b }), block); await page.waitForTimeout(300);
      const clear = await locator.evaluate((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight) return false;
        const x = r.left + Math.min(150, r.width / 2);
        return [[r.left + 8, r.top + 8], [x, r.top + r.height / 2], [r.left + 8, r.bottom - 8]]
          .every(([px, py]) => { const hit = document.elementFromPoint(px, py); return hit && el.contains(hit); });
      });
      if (clear) return;
    }
    throw new Error("the element is covered or cut off at every scroll position");
  }
  const stored = () => page.evaluate(async () => {
    const s = (await import("/src/studio/store.ts")).useStudio.getState();
    return (s.job.annotations ?? []).filter((a) => a.kind === "area").map((a) => ({
      id: a.id, label: a.label, family: a.measurement?.entityType ?? null, points: a.points.map((p) => [p.x, p.y]),
      slope: a.measurement?.roofSlope ? { pitch: a.measurement.roofSlope.pitchDegrees, azimuth: a.measurement.roofSlope.azimuthDegrees, reference: a.measurement.roofSlope.source.reference } : null,
    }));
  });
  const resultList = page.locator('dl[data-testid="source-area-result"]');
  /** What the area editor shows for the area that is open: the labelled figures, the quantity attribute and the status line under them. */
  const readout = () => resultList.evaluate((dl) => ({
    rows: Object.fromEntries([...dl.querySelectorAll(":scope > div")].map((d) => [d.querySelector("dt").textContent.trim(), d.querySelector("dd").textContent.trim()])),
    measured: dl.getAttribute("data-measured-quantity"), family: dl.getAttribute("data-family"), status: dl.nextElementSibling ? dl.nextElementSibling.textContent.trim() : "",
  }));
  async function download(buttonName, file) {
    const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: buttonName, exact: true }).click()]);
    const path = join(packageDir, red ? "runs-red" : "runs", vp.name, file);
    mkdirSync(dirname(path), { recursive: true });
    await saved.saveAs(path);
    const ascii = asciiOf(readFileSync(path, "utf8"));
    writeFileSync(path, ascii);
    return csvOf(ascii);
  }
  const openAreaEditor = async (index) => { await page.getByLabel("Source area", { exact: true }).selectOption({ index: index + 1 }); await page.waitForTimeout(400); };

  const measurementRow = (label) => page.locator("table.takeoff-measurements-table tbody tr").filter({ has: page.locator(`select[aria-label="Item for ${label}"]`) });
  const itemRow = (name) => page.locator("table.takeoff-items-table:not(.takeoff-measurements-table) tbody tr").filter({ has: page.locator(`button[aria-label="Remove ${name}"]`) });
  const basisUnder = (label) => measurementRow(label).locator("td.takeoff-number [data-area-basis]").evaluateAll((list) => list.map((n) => ({ basis: n.getAttribute("data-area-basis"), text: n.textContent.trim(), warning: n.classList.contains("takeoff-warning") })));
  const quantityText = (label) => measurementRow(label).locator("td.takeoff-number").evaluate((td) => td.textContent.trim());
  const itemBasis = (name) => itemRow(name).locator("[data-item-area-basis]").evaluateAll((list) => list.map((n) => ({ basis: n.getAttribute("data-item-area-basis"), text: n.textContent.trim(), warning: n.classList.contains("takeoff-warning") })));
  async function assign(label, itemName) {
    const select = page.locator(`select[aria-label="Item for ${label}"]`);
    const value = await select.locator("option").evaluateAll((list, name) => list.find((o) => o.textContent === name)?.value ?? null, itemName);
    await select.scrollIntoViewIfNeeded(); await select.click(); await select.selectOption(value); await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  }
  const two = (n) => n.toFixed(2);
  /** Scroll `locator` to the middle of the screen and check the browser hits it at its own centre (nothing laid over it). */
  async function showCell(locator) {
    await locator.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" })); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
    const hit = await locator.evaluate((el) => { const r = el.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return Boolean(h && el.contains(h)); });
    if (!hit) throw new Error("the cell is covered at the middle of the screen");
  }

  try {
    // 1. Open the synthetic sheet, take a scale from its bar, add two area items.
    await page.goto(baseUrl); await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Synthetic-T08-Room.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForFunction(async (expected) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await img.waitFor();
    await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
    await page.getByRole("button", { name: "Pick two points", exact: true }).click();
    await centerPlan(); await tapPage([100, BAR_Y]); await tapPage([100 + BAR_PT, BAR_Y]);
    await page.getByRole("button", { name: "Lock scale", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
    for (const name of ["Floors", "Roofing"]) {
      await page.getByPlaceholder("e.g. Boundary fence").fill(name);
      await page.locator('select:has(option[value="area"])').first().selectOption("area");
      await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
    }
    const snap = page.getByRole("button", { name: /^Snap ON/ });
    if (await snap.count()) await snap.first().click();

    // 2. Draw the three areas with the real pointer and give each its basis in the area editor. Only the first roof plane is given pitch evidence.
    for (const [index, area] of AREAS.entries()) {
      await page.getByRole("button", { name: /^Area/ }).first().click();
      await centerPlan();
      for (const [x, y] of area.pts) await tap(x, y);
      const pendingCorners = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().pending.length);
      ok(`${area.label}: the four corner taps were taken as corners`, pendingCorners === 4, String(pendingCorners));
      await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(500);
      await openAreaEditor(index);
      await page.getByLabel("Area name", { exact: true }).fill(area.label);
      await page.getByLabel("Measurement family").selectOption(area.family);
      if (area.pitch !== undefined) {
        await page.getByLabel("Roof pitch degrees").fill(String(area.pitch));
        await page.getByLabel("Roof rise direction degrees").fill(String(area.azimuth));
        await page.getByLabel("Roof slope source reference").fill(area.reference);
        await page.getByRole("checkbox", { name: /I checked the pitch and rise direction/ }).check();
      }
      await page.getByRole("button", { name: "Apply area basis", exact: true }).click(); await page.waitForTimeout(600);
    }
    const areas = await stored();
    const by = Object.fromEntries(areas.map((a) => [a.label, a]));
    ok("three areas are stored: a room area and two roof planes, one with pitch evidence", areas.length === 3 && by["Room"]?.family === "room-area" && by["Roof 22.5"]?.slope?.pitch === PITCH && by["Roof no pitch"]?.family === "roof-plane" && by["Roof no pitch"].slope === null, JSON.stringify(areas.map((a) => [a.label, a.family, a.slope])));
    // The expected figures, from the stored corners only: the room's plan area, and the roof's plan area over the cosine of its pitch.
    const roomM2 = planM2(by["Room"]), roofM2 = planM2(by["Roof 22.5"]) * SLOPE_FACTOR;
    evidence.stored = evidence.stored ?? {}; evidence.stored[vp.name] = { roomPlanM2: roomM2, roofSlopedM2: roofM2, slopeFactor: SLOPE_FACTOR, areas: areas.map((a) => ({ label: a.label, family: a.family, points: a.points, slope: a.slope })) };

    // 3. Room to Floors, both roof planes to Roofing, each with the real select.
    await assign("Room", "Floors"); await assign("Roof 22.5", "Roofing"); await assign("Roof no pitch", "Roofing");

    // 4. The measurement list prints each area's basis under its quantity.
    const room = await basisUnder("Room"), roof = await basisUnder("Roof 22.5"), bare = await basisUnder("Roof no pitch");
    ok("the room's row says plan area under its quantity, which is its plan area", JSON.stringify(room) === JSON.stringify([{ basis: "plan", text: "Plan area", warning: false }]) && (await quantityText("Room")).startsWith(`${two(roomM2)} m`), JSON.stringify(room) + " " + await quantityText("Room"));
    ok("the pitched roof's row says sloped roof surface at its pitch, under its sloped quantity", JSON.stringify(roof) === JSON.stringify([{ basis: "sloped-surface", text: `Sloped roof surface at ${PITCH}° pitch`, warning: false }]) && (await quantityText("Roof 22.5")).startsWith(`${two(roofM2)} m`), JSON.stringify(roof) + " " + await quantityText("Roof 22.5"));
    const fits = await measurementRow("Roof 22.5").locator("td.takeoff-number [data-area-basis]").evaluate((el) => { const cell = el.closest("td").getBoundingClientRect(), r = el.getBoundingClientRect(); return { inside: r.left >= cell.left - 0.5 && r.right <= cell.right + 0.5, scroll: el.scrollWidth <= el.clientWidth + 1 }; });
    ok("the basis line wraps inside its quantity cell: nothing of it runs under the item column", fits.inside && fits.scroll, JSON.stringify(fits));
    const warnColour = await measurementRow("Roof no pitch").locator("td.takeoff-number [data-area-basis]").evaluate((el) => getComputedStyle(el).color);
    const dangerColour = await page.evaluate(() => { const probe = document.createElement("span"); probe.style.color = "var(--color-danger)"; document.body.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; });
    ok("a basis that is not established is shown in the warning colour", warnColour === dangerColour, warnColour + " vs " + dangerColour);
    ok("the roof without a pitch is not counted, and says its surface is not established and its plan area is not the quantity", JSON.stringify(bare) === JSON.stringify([{ basis: "not-established", text: "Roof surface not established: the plan area is not the quantity", warning: true }]) && (await quantityText("Roof no pitch")).startsWith("not counted"), JSON.stringify(bare));
    // The measurement table scrolls sideways inside its own region; bring its first columns back, then the quantity cells into view.
    await page.locator("table.takeoff-measurements-table").evaluate((table) => { table.closest(".takeoff-measurements-table-scroll").scrollLeft = 0; });
    await showCell(measurementRow("Roof 22.5").locator("td.takeoff-number"));
    // Keep the measurement names in the picture: the quantity column is within the first 520 px of the table.
    await page.locator("table.takeoff-measurements-table").evaluate((table) => { table.closest(".takeoff-measurements-table-scroll").scrollLeft = 0; }); await page.waitForTimeout(200);
    await shot(page, vp.name, "01-measurement-list-basis.png", "the measurement list: each area's basis printed under its quantity");

    // 5. The item rows say what their counted areas rest on.
    const floors = await itemBasis("Floors"), roofing = await itemBasis("Roofing");
    ok("Floors counts a plan area and says so", JSON.stringify(floors) === JSON.stringify([{ basis: "plan", text: "Basis: plan area", warning: false }]), JSON.stringify(floors));
    ok("Roofing counts a sloped roof surface and says so; the roof without a pitch stays uncounted", JSON.stringify(roofing) === JSON.stringify([{ basis: "sloped-surface", text: "Basis: sloped roof surface", warning: false }]) && /1 not counted yet/.test(await itemRow("Roofing").textContent()), JSON.stringify(roofing));
    await showCell(itemRow("Floors").locator("[data-item-area-basis]"));
    await shot(page, vp.name, "02-item-rows-basis.png", "the item rows: Floors on plan area, Roofing on sloped roof surface");

    // 6. The room moved to Roofing: the item now adds a plan area and a sloped roof surface, and is flagged with both figures.
    await assign("Room", "Roofing");
    const mixedText = `Adds 1 plan area (${two(roomM2)} m²) and 1 sloped roof surface (${two(roofM2)} m²). A plan area and a sloped roof surface are different measures: check that this item should add them.`;
    const mixed = await itemBasis("Roofing");
    ok("Roofing, now adding the room's plan area and the roof's sloped surface, is flagged with both figures from the stored corners", JSON.stringify(mixed) === JSON.stringify([{ basis: "mixed", text: mixedText, warning: true }]), JSON.stringify(mixed));
    ok("Floors, left with no counted area, states no basis", (await itemBasis("Floors")).length === 0 && /Nothing counted yet/.test(await itemRow("Floors").textContent()), "");
    await showCell(itemRow("Roofing").locator("[data-item-area-basis]"));
    await shot(page, vp.name, "03-mixed-item-flagged.png", "the Roofing row flagged: it adds a plan area and a sloped roof surface");

    // 7. A reload keeps it: recomputed from the saved drawing and assignments.
    await page.reload(); await settle();
    await page.waitForFunction(async (expected) => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 30000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await img.waitFor();
    await itemRow("Roofing").locator("[data-item-area-basis]").waitFor({ timeout: 20000 });
    ok("after a reload the flag and the basis lines are the same", JSON.stringify(await itemBasis("Roofing")) === JSON.stringify(mixed) && JSON.stringify(await basisUnder("Roof 22.5")) === JSON.stringify(roof) && JSON.stringify(await basisUnder("Room")) === JSON.stringify(room), "");
    await showCell(itemRow("Roofing").locator("[data-item-area-basis]"));
    await shot(page, vp.name, "04-after-reload.png", "after a reload: the Roofing row is still flagged");

    if (audit && vp.width === 1280) {
      // Look-only. 1. The skill's frame over the desktop page. 2. Because the app holds one window per project (a Web Lock), the frame
      // can only show the lock screen; its "Take Over Session" writes, so it is not pressed. 3. The desktop page leaves (the lock goes
      // with it) and the same project is opened at phone and tablet width in pages of the same browser profile; the only input there
      // is opening the Takeoff screen and scrolling.
      const auditShot = async (target, file, label) => { const path = join(packageDir, "runs-audit", file); mkdirSync(dirname(path), { recursive: true }); const bytes = await target.screenshot({ path }); evidence.screenshots.push({ kind: "multi-view audit (look-only): " + label, file: "runs-audit/" + file, viewport: target.viewportSize(), bytes: bytes.length, sha256: sha(bytes) }); };
      evidence.audit = { injected: await page.evaluate(readFileSync(AUDIT_INJECT, "utf8")) };
      const device = page.frameLocator('iframe[title="Multi-view audit device frame"]');
      await device.getByText("Project is currently open in another window").waitFor({ timeout: 30000 }).catch(() => {});
      evidence.audit.frame = clean(await device.locator("body").innerText().catch(() => "")).slice(0, 300);
      await auditShot(page, "00-frame-shows-the-one-window-lock.png", "the device frame over the desktop page: the app allows one window per project, so the frame shows its read-only lock screen");
      await page.evaluate(() => window.__mva.close());
      await page.goto("about:blank");
      for (const [deviceName, size] of [["phone", { width: 390, height: 844 }], ["tablet", { width: 820, height: 1180 }]]) {
        const view = await context.newPage();
        await view.setViewportSize(size);
        await view.goto(baseUrl);
        await view.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
        await view.getByRole("button", { name: "Takeoff", exact: true }).first().click();
        const flag = view.locator("[data-item-area-basis]").first();
        await flag.waitFor({ timeout: 30000 });
        await flag.evaluate((el) => el.scrollIntoView({ block: "center" })); await view.waitForTimeout(600);
        const item = await flag.evaluate((el) => { const r = el.getBoundingClientRect(); return { text: el.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), viewport: innerWidth, pageOverflow: document.scrollingElement.scrollWidth > innerWidth + 1 }; });
        await auditShot(view, `${deviceName}-item-row.png`, `${deviceName} ${size.width}x${size.height}: the Roofing row and its flag`);
        const sloped = view.locator('[data-area-basis="sloped-surface"]').first();
        await sloped.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" })); await view.waitForTimeout(600);
        const basis = await sloped.evaluate((el) => { const cell = el.closest("td").getBoundingClientRect(), r = el.getBoundingClientRect(); return { text: el.textContent.trim(), insideCell: r.left >= cell.left - 0.5 && r.right <= cell.right + 0.5 }; });
        await auditShot(view, `${deviceName}-measurement-list.png`, `${deviceName} ${size.width}x${size.height}: the measurement list with each area's basis`);
        evidence.audit[deviceName] = { size, item, basis };
        await view.close();
      }
      console.log("[audit] " + JSON.stringify(evidence.audit));
    }

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await shot(page, vp.name, red ? "red-state.png" : "failure.png", "the page at the check that failed").catch(() => {});
    const record = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) };
    evidence.runs.push(record);
    if (red) { console.log(`[${vp.name}] RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

const evidence = makeEvidence({ schema: "xray.t05.basis-on-screen/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures: { sheet: FIXTURE } });
const shotFn = shotWriter({ packageDir, evidence, red: red || audit, redDir: audit ? "runs-audit/journey" : "runs-red" });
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
  console.log((red ? "T-05 RED RUN " : "T-05 GREEN RUN ") + evidence.result);
}
