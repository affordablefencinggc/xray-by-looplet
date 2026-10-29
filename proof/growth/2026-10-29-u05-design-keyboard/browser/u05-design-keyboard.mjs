// U-05 on the Design plan: keyboard point placement and keyboard picking, with the C-07 window and crossing selection still working.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile, an empty design.
// Under test, with real key presses (controls are focused by script, then driven only by keys):
//   choose the Wall tool with Enter; on the focused plan, arrows move a cross-hair, Enter places the start point, Shift+arrows aim (five presses, 200 px),
//   Enter places the end: a wall as long as the cross-hair moved; the exact-length box then gives a 2500 mm wall in the aimed direction;
//   Escape removes the cross-hair and returns to Select; in Select, Enter at the cross-hair picks a wall and Shift+Enter adds the other.
// Then, with a real mouse: a left-to-right window takes only the wall wholly inside it, and a right-to-left crossing takes both walls
// it touches (C-07 unchanged). A reload keeps both walls.
//   node u05-design-keyboard.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `u05-design-red${tag ? "-" + tag : ""}.json` : "u05-design.json");
const evidence = makeEvidence({ schema: "xray.u05.design-keyboard/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/architect/ArchitectWorkspace.tsx", "src/studio/canvasKeyboard.ts", "src/studio/canvasKeyboard.css"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const PLAN = 'svg[aria-label="Editable architectural plan"]';
const announcement = (page) => page.locator("[data-keyboard-announcement]").innerText().then(clean);
/** The plan's screen transform and box, and the cross-hair's screen position, read from the page. */
const geometry = (page) => page.locator(PLAN).evaluate((el) => {
  const m = el.getScreenCTM(), r = el.getBoundingClientRect(), at = el.getAttribute("data-keyboard-cursor");
  const p = at ? at.split(",").map(Number) : null;
  return { a: m.a, d: m.d, e: m.e, f: m.f, box: { left: r.left, top: r.top, width: r.width, height: r.height }, cursor: p, screen: p ? { x: m.a * p[0] + m.e, y: m.d * p[1] + m.f } : null };
});
const design = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts"); const { loadArchitect } = await import("/src/studio/architect/persistence.ts");
  const v = loadArchitect(useStudio.getState().job.id, window.localStorage).value;
  return { revision: v.revision, walls: v.walls.map((w) => ({ id: w.id, a: w.a, b: w.b, length: Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) * 10) / 10 })) };
});
const press = async (page, key, times = 1) => { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(25); } await page.waitForTimeout(150); };
/** Move the cross-hair onto a screen point with real arrow keys: Shift steps of 40 px, then steps of 4 px. */
async function moveTo(page, target) {
  for (let guard = 0; guard < 400; guard++) {
    const g = await geometry(page), at = g.screen ?? { x: g.box.left + g.box.width / 2, y: g.box.top + g.box.height / 2 };
    const dx = target.x - at.x, dy = target.y - at.y;
    if (Math.abs(dx) < 3 && Math.abs(dy) < 3 && g.screen) return g;
    const horizontal = Math.abs(dx) >= Math.abs(dy) ? dx : 0, vertical = horizontal ? 0 : dy, d = horizontal || vertical;
    const key = horizontal ? (d > 0 ? "ArrowRight" : "ArrowLeft") : (d > 0 ? "ArrowDown" : "ArrowUp");
    await page.keyboard.press(Math.abs(d) >= 40 ? `Shift+${key}` : key); await page.waitForTimeout(20);
  }
  throw Error("the cross-hair did not reach its target");
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
      const plan = page.locator(PLAN); await plan.waitFor({ timeout: 60000 });
      note("setup-empty-design", JSON.stringify(await design(page)), (await design(page)).walls.length === 0);

      // 1. The Wall tool by keyboard, then the focused plan.
      const wallTool = page.locator('[aria-label="Architectural drawing tools"]').getByRole("button", { name: "Wall", exact: true });
      await wallTool.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(300);
      note("wall-tool-chosen-with-enter", await page.locator(".arch-active-tool").innerText(), /Active tool: Wall/.test(await page.locator(".arch-active-tool").innerText()));
      await plan.scrollIntoViewIfNeeded(); await plan.focus();
      const described = await plan.evaluate((el) => ({ focused: document.activeElement === el, help: document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent ?? "" }));
      note("plan-focused-and-described", JSON.stringify(described), described.focused && /arrow keys move a cross-hair/.test(described.help) && /Shift\+Enter adds it/.test(described.help));

      // 2. A cross-hair, the start point, the aim, the end point.
      await press(page, "ArrowRight");
      const g0 = await geometry(page);
      const centre = { x: g0.box.left + Math.round(g0.box.width / 2) + 4, y: g0.box.top + Math.round(g0.box.height / 2) };
      const crossBox = await page.locator(".arch-keyboard-crosshair").boundingBox();
      const crossCentre = crossBox ? { x: crossBox.x + crossBox.width / 2, y: crossBox.y + crossBox.height / 2 } : null;
      note("one-arrow-shows-a-cross-hair-in-the-middle", `${JSON.stringify(g0.screen)} expected ${JSON.stringify(centre)}; mark ${JSON.stringify(crossCentre)}; "${await announcement(page)}"`,
        g0.screen && Math.abs(g0.screen.x - centre.x) <= 1.5 && Math.abs(g0.screen.y - centre.y) <= 1.5 && crossCentre && Math.abs(crossCentre.x - g0.screen.x) <= 2 && Math.abs(crossCentre.y - g0.screen.y) <= 2
        && /^Cross-hair at X -?\d/.test(await announcement(page)));
      await shot(page, vp.name, "01-cross-hair.png", "Wall tool, plan focused, one ArrowRight: the red cross-hair in the middle of the plan and the announcement above the status bar");
      await press(page, "Enter");
      note("enter-places-the-start-point", await announcement(page), (await announcement(page)).startsWith("Start point placed."));
      await press(page, "Shift+ArrowRight", 5);
      const aim = await geometry(page), expected = 200 / aim.a;
      const aimText = await announcement(page), said = Number((aimText.match(/([\d.]+) mm from the last point/) ?? [])[1]);
      note("shift-arrows-aim-200-px", `${aimText} | expected ${expected.toFixed(1)} mm (200 px at ${aim.a.toFixed(4)} px per mm)`, Math.abs(said - expected) <= 1);
      await shot(page, vp.name, "02-aimed.png", "five Shift+ArrowRight presses: the dashed line from the start point and its length in millimetres");
      await press(page, "Enter");
      const one = await design(page);
      note("enter-places-the-end-a-wall-as-long-as-the-cross-hair-moved", `${JSON.stringify(one.walls)} | "${await announcement(page)}"`,
        one.walls.length === 1 && Math.abs(one.walls[0].length - expected) <= 1 && (await announcement(page)).startsWith("Wall added, "));
      await shot(page, vp.name, "03-wall-placed.png", "Enter: the wall is drawn and the announcement says Wall added with its length");

      // 3. The exact-length box in the aimed direction: aim down, type 2500, Enter.
      await press(page, "ArrowDown", 5);
      const exact = page.getByLabel("Exact drawing length mm", { exact: true });
      await exact.focus(); await exact.pressSequentially("2500", { delay: 10 }); await exact.press("Enter"); await page.waitForTimeout(500);
      const two = await design(page);
      note("typed-2500-follows-the-keyboard-aim", JSON.stringify(two.walls), two.walls.length === 2 && two.walls[1].length === 2500
        && Math.abs(two.walls[1].a[0] - two.walls[1].b[0]) < 0.01 && two.walls[1].b[1] > two.walls[1].a[1]);
      await shot(page, vp.name, "04-typed-length.png", "aimed down with ArrowDown, 2500 typed in the exact-length box: a second wall of 2500 mm downwards");

      // 4. Escape removes the cross-hair and returns to Select.
      await plan.focus(); await press(page, "Escape");
      const afterEsc = { cursor: await plan.getAttribute("data-keyboard-cursor"), tool: await page.locator(".arch-active-tool").innerText(), said: await announcement(page) };
      note("escape-removes-the-cross-hair-and-returns-to-select", JSON.stringify(afterEsc), afterEsc.cursor === null && /Active tool: Select/.test(afterEsc.tool) && afterEsc.said.startsWith("Cross-hair removed."));

      // 5. Select by keyboard: Enter on the first wall, Shift+Enter on the second.
      await plan.focus();
      const mid = (w, g) => ({ x: g.a * (w.a[0] + w.b[0]) / 2 + g.e, y: g.d * (w.a[1] + w.b[1]) / 2 + g.f });
      await press(page, "ArrowRight"); let g = await geometry(page);
      await moveTo(page, mid(two.walls[0], g)); await press(page, "Enter");
      const firstPick = { said: await announcement(page), status: clean(await page.getByTestId("selection-status").innerText().catch(() => "")) };
      note("enter-selects-the-wall-under-the-cross-hair", JSON.stringify(firstPick), firstPick.said.startsWith("Selected: 1 wall.") && firstPick.status === "Selected: 1 wall");
      g = await geometry(page); await moveTo(page, mid(two.walls[1], g)); await page.keyboard.press("Shift+Enter"); await page.waitForTimeout(300);
      const hitAt = await page.locator(PLAN).evaluate((el) => { const m = el.getScreenCTM(), p = (el.getAttribute("data-keyboard-cursor") ?? "0,0").split(",").map(Number);
        const x = m.a * p[0] + m.e, y = m.d * p[1] + m.f;
        return `${x.toFixed(1)},${y.toFixed(1)} ` + document.elementsFromPoint(x, y).slice(0, 4).map((h) => { const b = h.getBoundingClientRect();
          return `${h.tagName}.${h.getAttribute("class") ?? ""}[${h.getAttribute("data-entity-id") ?? "-"}] fill=${h.getAttribute("fill") ?? getComputedStyle(h).fill} box=${b.left.toFixed(1)},${b.top.toFixed(1)},${b.width.toFixed(1)}x${b.height.toFixed(1)}`; }).join(" | "); });
      const both = { said: await announcement(page), status: clean(await page.getByTestId("selection-status").innerText().catch(() => "")), hit: hitAt };
      note("shift-enter-adds-the-second-wall", JSON.stringify(both), both.said.startsWith("Selected: 2 walls.") && both.status === "Selected: 2 walls");
      await shot(page, vp.name, "05-selected-by-keyboard.png", "Enter on the first wall and Shift+Enter on the second: both walls selected, Selected: 2 walls");

      // 6. C-07 with a real mouse: a window takes only the wall wholly inside; a crossing takes both walls it touches.
      await page.keyboard.press("Escape"); await page.waitForTimeout(200);
      g = await geometry(page);
      const s = (pt) => ({ x: g.a * pt[0] + g.e, y: g.d * pt[1] + g.f });
      const w1a = s(two.walls[0].a), w1b = s(two.walls[0].b), w2b = s(two.walls[1].b);
      const left = Math.min(w1a.x, w1b.x) - 30, right = Math.max(w1a.x, w1b.x) + 30, top = Math.min(w1a.y, w1b.y) - 30, bottom = Math.max(w1a.y, w1b.y) + 30;
      await page.mouse.move(left, top); await page.mouse.down(); await page.mouse.move((left + right) / 2, (top + bottom) / 2, { steps: 5 }); await page.mouse.move(right, bottom, { steps: 5 });
      const windowMode = await page.locator(".arch-marquee").getAttribute("data-mode").catch(() => null);
      await page.mouse.up(); await page.waitForTimeout(300);
      const windowed = { mode: windowMode, status: clean(await page.getByTestId("selection-status").innerText().catch(() => "")), cursor: await plan.getAttribute("data-keyboard-cursor") };
      note("a-mouse-window-takes-only-the-wall-wholly-inside", JSON.stringify(windowed), windowed.mode === "window" && windowed.status === "Selected: 1 wall" && windowed.cursor === null);
      await shot(page, vp.name, "06-window-selection.png", "a left-to-right mouse window around the first wall: only that wall is selected (the second is not wholly inside)");
      // The window selection fills the inspector, which can move the plan: read its place again before the second drag.
      g = await geometry(page);
      // A drag must not leave text selected: a selection there turned the next drag into the browser's drag-and-drop.
      const selectedText = await page.evaluate(() => String(window.getSelection() ?? ""));
      note("the-window-drag-selects-no-text", JSON.stringify(selectedText), selectedText === "");
      await page.evaluate(() => { window.__pe = []; for (const t of ["pointercancel", "dragstart"]) document.addEventListener(t, (e) => { window.__pe.push(`${t} on ${e.target?.tagName}`); }, true); });
      const c1b = s(two.walls[0].b), c2b = s(two.walls[1].b), cx = (c1b.x + c2b.x) / 2;
      await page.mouse.move(cx + 40, c1b.y + 60); await page.mouse.down(); await page.mouse.move(cx - 20, c1b.y + 10, { steps: 5 }); await page.mouse.move(cx - 60, c1b.y - 20, { steps: 5 });
      const crossingMode = await page.locator(".arch-marquee").getAttribute("data-mode").catch(() => null);
      await page.mouse.up(); await page.waitForTimeout(300);
      const crossed = { mode: crossingMode, status: clean(await page.getByTestId("selection-status").innerText().catch(() => "")), cancelled: await page.evaluate(() => window.__pe.join(" ; ")) };
      note("a-mouse-crossing-takes-both-walls-it-touches", JSON.stringify(crossed), crossed.mode === "crossing" && crossed.status === "Selected: 2 walls" && crossed.cancelled === "");
      await shot(page, vp.name, "07-crossing-selection.png", "a right-to-left mouse crossing over the corner: both walls it touches are selected");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      const kept = await design(page);
      note("after-a-reload-both-walls-are-kept", JSON.stringify(kept.walls.map((w) => w.length)), kept.walls.length === 2 && kept.walls[1].length === 2500);
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 600)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `U-05 Design red run failed as expected: ${evidence.failure}` : "U-05 Design red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`U-05 Design PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
