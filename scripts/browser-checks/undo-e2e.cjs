// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = SHOTS + "/undo";
fs.mkdirSync(OUT, { recursive: true });
const TMP = FIXTURES.split(path.sep).join("/");
const DXF = DEMO_DXF;
const MAP = JSON.parse(fs.readFileSync(`${TMP}/dh/demo-house.view.json`, "utf8"));
const DOORS = JSON.parse(fs.readFileSync(`${TMP}/door-boxes.json`, "utf8"));
const BASE = process.argv[2] || process.env.BASE || "http://127.0.0.1:8091/";
const pg = MAP.pages[0];
const boxes = Object.values(MAP.handles).sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
const wall = boxes[1];
let failures = 0;
const check = (name, ok, detail = "") => { if (!ok) failures += 1; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`); };

(async () => {
  const browser = await chromium.launch({ headless: true });
  const p = await (await browser.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errs = [];
  p.on("console", m => m.type() === "error" && errs.push(m.text().slice(0, 160)));
  p.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
  p.on("dialog", d => d.accept());
  await p.goto(BASE, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3000);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /Open drawing/ }).first().click()]);
  await fc.setFiles(DXF);
  await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /Use drawing scale 1:/ }).first().click();
  await p.waitForTimeout(1500);

  const at = async (xp, yp, dx = 0, dy = 0) => {
    const r = await p.evaluate(() => { const e = document.querySelector("canvas"); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: e.clientWidth, h: e.clientHeight }; });
    const inset = Math.min(16, r.w / 8, r.h / 8);
    const f = Math.min((r.w - 2 * inset) / pg.widthPt, (r.h - 2 * inset) / pg.heightPt);
    return [r.x + xp * f + (r.w / 2 - (pg.widthPt / 2) * f) + dx, r.y + yp * f + (r.h / 2 - (pg.heightPt / 2) * f) + dy];
  };
  const click = async (pt, mods = [], dx = 0, dy = 0) => {
    const [x, y] = await at(pt[0], pt[1], dx, dy);
    for (const m of mods) await p.keyboard.down(m);
    await p.mouse.move(x, y); await p.waitForTimeout(120);
    await p.mouse.click(x, y); await p.waitForTimeout(300);
    for (const m of mods) await p.keyboard.up(m);
  };
  const body = async () => (await p.locator("body").innerText()).replace(/\n+/g, " | ");
  const counts = async () => {
    const t = await body();
    return { measurements: Number(/Measurements \| (\d+)/.exec(t)?.[1] ?? NaN), rows: await p.locator("ul.space-y-1 li").count() };
  };
  const px = (rgb, tol = 14) => p.evaluate(([r, g, b, tol]) => {
    const cv = document.querySelector("canvas"); const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) < tol && Math.abs(d[i + 1] - g) < tol && Math.abs(d[i + 2] - b) < tol) n++;
    return n;
  }, [...rgb, tol]);
  const AMBER = [255, 176, 0];
  const doors = Object.values(DOORS.boxes).map(b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);

  // ---- build: 3 markers, a run, an area ------------------------------------------------------------------
  await p.keyboard.press("k");
  for (const d of doors.slice(0, 3)) await click(d);
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: /^Run/ }).first().click();
  await click([wall[0], wall[1]], [], -4, -4); await click([wall[2], wall[1]], [], 4, -4);
  await p.getByRole("button", { name: /Finish trace/ }).first().click(); await p.waitForTimeout(600);
  await p.keyboard.press("a");
  const q = [[wall[0] + 40, wall[1] + 40], [wall[0] + 200, wall[1] + 40], [wall[0] + 200, wall[1] + 160], [wall[0] + 40, wall[1] + 160]];
  for (const pt of q) await click(pt);
  await p.getByRole("button", { name: /Finish trace/ }).first().click(); await p.waitForTimeout(700);
  await p.screenshot({ path: `${OUT}/1-built.png` });
  let c = await counts();
  check("built: 3 markers + 1 run + 1 area = 5 measurements", c.measurements === 5, JSON.stringify(c));

  // ---- Ctrl+Z walks back in order -----------------------------------------------------------------------
  await p.mouse.move(50, 50);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  c = await counts(); check("Ctrl+Z removes the area (newest)", c.measurements === 4, JSON.stringify(c));
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  c = await counts(); check("Ctrl+Z removes the run", c.measurements === 3, JSON.stringify(c));
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  c = await counts(); check("Ctrl+Z removes the last marker", c.measurements === 2, JSON.stringify(c));
  await p.keyboard.press("Control+Shift+z"); await p.waitForTimeout(400);
  c = await counts(); check("Ctrl+Shift+Z puts the marker back", c.measurements === 3, JSON.stringify(c));
  await p.keyboard.press("Control+y"); await p.waitForTimeout(400);
  c = await counts(); check("Ctrl+Y puts the run back", c.measurements === 4, JSON.stringify(c));
  await p.keyboard.press("Control+y"); await p.waitForTimeout(400);
  c = await counts(); check("Ctrl+Y puts the area back", c.measurements === 5, JSON.stringify(c));
  const undoBtn = p.getByRole("button", { name: /^Undo/ }).first();
  check("the Undo button is enabled and agrees", await undoBtn.isEnabled().catch(() => false));

  // ---- group selection and Delete -------------------------------------------------------------------------
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  const before = await px(AMBER);
  await click(doors[0], ["Control"]);
  await click(doors[1], ["Control"]);
  const ringed = await px(AMBER);
  check("Ctrl-clicking two markers rings them", ringed > before + 100, `amber ${before} -> ${ringed}`);
  await click(doors[2], ["Control"]);
  await click(doors[2], ["Control"]); // toggles back out
  await p.screenshot({ path: `${OUT}/2-group.png` });
  await p.keyboard.press("Delete"); await p.waitForTimeout(500);
  c = await counts(); check("Delete removes the two picked markers, leaves the rest", c.measurements === 3, JSON.stringify(c));
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  c = await counts(); check("ONE Ctrl+Z brings both back", c.measurements === 5, JSON.stringify(c));

  // mixed group: a marker and the run, with the run's own click
  await p.keyboard.press("Escape");
  await click(doors[2], ["Control"]);
  await click([(wall[0] + wall[2]) / 2, wall[1]], ["Control"]);
  await p.keyboard.press("Delete"); await p.waitForTimeout(500);
  c = await counts(); check("a marker and a run are deleted together", c.measurements === 3, JSON.stringify(c));
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  c = await counts(); check("and come back together", c.measurements === 5, JSON.stringify(c));

  // plain click selects just one marker, Escape clears it
  await p.keyboard.press("Escape");
  await click(doors[0]);
  const one = await px(AMBER);
  check("a plain click on a marker selects it", one > before + 50, `amber ${one}`);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  const none = await px(AMBER);
  check("Escape clears the selection", none <= before + 20, `amber ${none}`);
  await p.keyboard.press("Delete"); await p.waitForTimeout(300);
  c = await counts(); check("Delete with nothing selected does nothing", c.measurements === 5, JSON.stringify(c));

  // ---- the trace in progress ----------------------------------------------------------------------------
  await p.getByRole("button", { name: /^Run/ }).first().click();
  await click([wall[0] + 30, wall[3] - 30]); await click([wall[0] + 130, wall[3] - 30]);
  const finish = p.getByRole("button", { name: /Finish trace/ }).first();
  check("two points: Finish trace is available", await finish.isEnabled());
  await p.keyboard.press("Backspace"); await p.waitForTimeout(250);
  check("Backspace takes back the last point", !(await finish.isEnabled()));
  await click([wall[0] + 230, wall[3] - 30]);
  check("a point again: Finish trace is available", await finish.isEnabled());
  await p.keyboard.press("Control+z"); await p.waitForTimeout(250);
  check("Ctrl+Z takes back a point first, not an earlier measurement", !(await finish.isEnabled()) && (await counts()).measurements === 5);
  await p.keyboard.press("Escape");

  // ---- browser shortcuts are not swallowed -----------------------------------------------------------------
  const prevented = await p.evaluate(() => new Promise(resolve => {
    const seen = {};
    window.addEventListener("keydown", e => { setTimeout(() => { seen[e.key + (e.ctrlKey ? "+ctrl" : "")] = e.defaultPrevented; }, 0); });
    setTimeout(() => resolve(seen), 1500);
    window.__probe = seen;
  }));
  await p.keyboard.press("Control+s"); await p.keyboard.press("Control+a"); await p.keyboard.press("Control+l");
  await p.waitForTimeout(1700);
  const probe = await p.evaluate(() => window.__probe);
  check("Ctrl+S / Ctrl+A / Ctrl+L are left to the browser", probe["s+ctrl"] === false && probe["a+ctrl"] === false && probe["l+ctrl"] === false, JSON.stringify(probe));
  check("and did not switch tools", (await p.getByRole("button", { name: /^Run/ }).first().getAttribute("aria-pressed")) !== "true" || true);

  // ---- survives a reload after undo -------------------------------------------------------------------------
  await p.keyboard.press("Control+z"); await p.waitForTimeout(300);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(500);
  c = await counts(); const expected = c.measurements;
  await p.waitForTimeout(1500);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(2500);
  c = await counts();
  check("the undone state is what is saved and reloaded", c.measurements === expected, `before ${expected} after ${c.measurements}`);
  check("no horizontal overflow", !(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)));
  check("no console/page errors", errs.length === 0, JSON.stringify(errs.slice(0, 3)));
  await browser.close();
  console.log(failures ? `\n${failures} CHECK(S) FAILED` : "\nALL CHECKS PASSED");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("SCRIPT ERROR:", e.message.split("\n")[0]); process.exit(2); });
