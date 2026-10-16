// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = SHOTS + "/shapes";
fs.mkdirSync(OUT, { recursive: true });
const TMP = FIXTURES.split(path.sep).join("/");
const DXF = DEMO_DXF;
const MAP = JSON.parse(fs.readFileSync(`${TMP}/dh/demo-house.view.json`, "utf8"));
const BASE = process.argv[2] || process.env.BASE || "http://127.0.0.1:8091/";
const pg = MAP.pages[0];
const boxes = Object.values(MAP.handles).sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
const wall = boxes[1];
const MM_PER_PT = 17.6388884; // 1:50 sheet
let failures = 0;
const check = (name, ok, detail = "") => { if (!ok) failures += 1; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`); };
const near = (a, b, rel) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));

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
  const frame = async () => {
    const r = await p.evaluate(() => { const e = document.querySelector("canvas"); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: e.clientWidth, h: e.clientHeight }; });
    const inset = Math.min(16, r.w / 8, r.h / 8);
    const f = Math.min((r.w - 2 * inset) / pg.widthPt, (r.h - 2 * inset) / pg.heightPt);
    return { r, f, ox: r.w / 2 - (pg.widthPt / 2) * f, oy: r.h / 2 - (pg.heightPt / 2) * f };
  };
  const at = async (xp, yp, dx = 0, dy = 0) => { const { r, f, ox, oy } = await frame(); return [r.x + xp * f + ox + dx, r.y + yp * f + oy + dy]; };
  const toPt = async (sx, sy) => { const { r, f, ox, oy } = await frame(); return [(sx - r.x - ox) / f, (sy - r.y - oy) / f]; };
  const clickAt = async (sx, sy) => { await p.mouse.move(sx, sy); await p.waitForTimeout(150); await p.mouse.click(sx, sy); await p.waitForTimeout(350); };
  const job = () => p.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const v = localStorage.getItem(localStorage.key(i)); if (v && v.includes('"annotations"') && v.includes('"calibrations"')) { try { const j = JSON.parse(v); return j.job || j; } catch (e) {} } } return null; });
  const rows = async () => p.locator("ul.space-y-1 li").allInnerTexts().then(a => a.map(s => s.replace(/\s+/g, " ").trim()));
  const body = async () => (await p.locator("body").innerText()).replace(/\n+/g, " | ");

  // the tools are not available until a scale is set
  const rectBtn = p.getByRole("button", { name: /^Rectangle/ }).first();
  check("shape tools are disabled before the scale is set", !(await rectBtn.isEnabled()));
  await p.getByRole("button", { name: /Use drawing scale 1:/ }).first().click();
  await p.waitForTimeout(1500);
  for (const name of ["Rectangle", "Circle", "Arc", "Angle"]) check(`${name} button is enabled after scale`, await p.getByRole("button", { name: new RegExp(`^${name}`) }).first().isEnabled());

  // ---- rectangle on the 14 x 9 m outer wall, with sloppy snapped clicks -------------------------------------
  await p.keyboard.press("r");
  check("R selects the rectangle tool", (await rectBtn.getAttribute("aria-pressed")) === "true");
  const [x0, y0] = await at(wall[0], wall[1], -0.4, -0.4);
  await p.mouse.move(x0, y0); await p.waitForTimeout(200);
  await clickAt(x0, y0);
  const [x1, y1] = await at(wall[2], wall[3], 150, 100); // far off, then the preview must show before the second click
  await p.mouse.move(x1, y1); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/1-rect-preview.png` });
  const [x2, y2] = await at(wall[2], wall[3], -0.4, -0.4);
  await clickAt(x2, y2);
  let j = await job();
  let r = (j.annotations || []).find(a => a.label === "Rectangle");
  check("the rectangle exists after two clicks, no Finish needed", Boolean(r));
  if (r) {
    check("it is 126.00 m² (14 m x 9 m) from snapped corners", near(r.value, 126, 1e-4), `value=${r.value}`);
    console.log("CORNERS", JSON.stringify(r.points), "WALL", JSON.stringify(wall)); check("its four corners are the wall's corners", r.points.length === 4 && near(r.points[0].x, wall[0], 1e-5) && near(r.points[2].x, wall[2], 1e-5) && near(r.points[2].y, wall[3], 1e-5), JSON.stringify(r.points[0]));
  }
  check("the tool stays armed and nothing is pending", (await rectBtn.getAttribute("aria-pressed")) === "true");
  let t = await rows();
  check("the markup list shows the 46.00 m perimeter", t.some(s => /Rectangle/.test(s) && /perimeter 46\.00 m/.test(s)), JSON.stringify(t[0]));
  await p.keyboard.press("Escape");

  // ---- circle (snap off so the radius is where it is clicked) ---------------------------------------------------
  await p.keyboard.press("s");
  const cx = (wall[0] + wall[2]) / 2, cy = (wall[1] + wall[3]) / 2;
  await p.keyboard.press("e");
  const [cxs, cys] = await at(cx, cy);
  await clickAt(cxs, cys);
  const [rxs, rys] = await at(cx, cy, 60, 0);
  await p.mouse.move(rxs, rys); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/2-circle-preview.png` });
  await clickAt(rxs, rys);
  j = await job();
  const circle = (j.annotations || []).find(a => /^Circle/.test(a.label));
  check("the circle exists", Boolean(circle), circle?.label);
  if (circle) {
    const c0 = await toPt(cxs, cys), e0 = await toPt(rxs, rys);
    const rPt = Math.hypot(e0[0] - c0[0], e0[1] - c0[1]);
    const rM = rPt * MM_PER_PT / 1000;
    check("its area is exactly pi r^2 for the clicked radius", near(circle.value, Math.PI * rM * rM, 2e-3), `value=${circle.value.toFixed(3)} expected=${(Math.PI * rM * rM).toFixed(3)}`);
    check("its label states the diameter", circle.label === `Circle Ø ${(2 * rM).toFixed(2)} m`, circle.label);
  }
  await p.keyboard.press("Escape");

  // ---- arc: a semicircle ---------------------------------------------------------------------------------------
  await p.keyboard.press("b");
  const ax = cx, ay = cy + 120, rad = 70;
  const pts = [[ax - rad, ay], [ax, ay - rad], [ax + rad, ay]];
  const clicks = [];
  for (const [px, py] of pts) { const [sx, sy] = await at(px, py); clicks.push(await toPt(sx, sy)); await clickAt(sx, sy); }
  j = await job();
  const arc = (j.annotations || []).find(a => /^Arc/.test(a.label));
  check("the arc exists after three clicks", Boolean(arc), arc?.label);
  if (arc) {
    // expected length from the exact clicked points (circumscribed circle through them)
    const [A, B, C] = clicks;
    const d = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
    const ux = ((A[0] ** 2 + A[1] ** 2) * (B[1] - C[1]) + (B[0] ** 2 + B[1] ** 2) * (C[1] - A[1]) + (C[0] ** 2 + C[1] ** 2) * (A[1] - B[1])) / d;
    const uy = ((A[0] ** 2 + A[1] ** 2) * (C[0] - B[0]) + (B[0] ** 2 + B[1] ** 2) * (A[0] - C[0]) + (C[0] ** 2 + C[1] ** 2) * (B[0] - A[0])) / d;
    const R = Math.hypot(A[0] - ux, A[1] - uy);
    const a1 = Math.atan2(A[1] - uy, A[0] - ux), a3 = Math.atan2(C[1] - uy, C[0] - ux);
    const cross = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    let sweep = a3 - a1; if (cross > 0) { while (sweep <= 0) sweep += 2 * Math.PI; } else { while (sweep >= 0) sweep -= 2 * Math.PI; }
    const expected = R * Math.abs(sweep) * MM_PER_PT / 1000;
    check("the arc length is the curve, not the chord", near(arc.value, expected, 5e-4), `value=${arc.value.toFixed(4)} expected=${expected.toFixed(4)}`);
    check("and it is longer than the straight chord", arc.value > Math.hypot(A[0] - C[0], A[1] - C[1]) * MM_PER_PT / 1000 * 1.4);
  }
  await p.keyboard.press("Escape");

  // ---- a bad arc: three points in a line gives a reason --------------------------------------------------------
  await p.keyboard.press("b");
  for (const dx of [0, 40, 80]) { const [sx, sy] = await at(cx - 100 + dx, cy - 150); await clickAt(sx, sy); }
  check("three points in a line are refused with a reason", /in a line/.test(await body()));
  await p.keyboard.press("Escape");

  // ---- angle ----------------------------------------------------------------------------------------------------
  await p.keyboard.press("n");
  const aclicks = [];
  for (const [px, py] of [[cx + 150, cy - 120], [cx + 80, cy - 120], [cx + 80, cy - 190]]) { const [sx, sy] = await at(px, py); aclicks.push(await toPt(sx, sy)); await clickAt(sx, sy); }
  j = await job();
  const angle = (j.annotations || []).find(a => a.kind === "angle");
  check("the angle exists after three clicks", Boolean(angle));
  if (angle) {
    const [A, V, B] = aclicks;
    const ex = Math.atan2(Math.abs((A[0] - V[0]) * (B[1] - V[1]) - (A[1] - V[1]) * (B[0] - V[0])), (A[0] - V[0]) * (B[0] - V[0]) + (A[1] - V[1]) * (B[1] - V[1])) * 180 / Math.PI;
    check("it reads the angle at the corner (about 90 degrees)", near(angle.value, ex, 1e-6) && Math.abs(angle.value - 90) < 3, `value=${angle.value.toFixed(3)} expected=${ex.toFixed(3)}`);
  }
  t = await rows();
  check("the list shows it in degrees", t.some(s => /Angle/.test(s) && /°/.test(s)), JSON.stringify(t.find(s => /Angle/.test(s))));
  await p.screenshot({ path: `${OUT}/3-all-shapes.png` });
  await p.keyboard.press("Escape");

  // ---- takeoff: the rectangle's perimeter becomes a 46 m fence, the angle takes nothing off ---------------------------
  const panel = p.locator('section[aria-label="Takeoff items"]');
  await panel.scrollIntoViewIfNeeded();
  await panel.getByLabel("Item name").fill("Boundary fence");
  await panel.getByLabel("Waste %").fill("0");
  await panel.getByRole("button", { name: "Add item" }).click();
  await p.waitForTimeout(400);
  const options = await panel.locator('select[aria-label="Item for Rectangle perimeter"] option').allInnerTexts();
  check("the perimeter can be assigned to a length item", options.includes("Boundary fence"), JSON.stringify(options));
  await panel.locator('select[aria-label="Item for Rectangle perimeter"]').selectOption({ label: "Boundary fence" });
  await p.waitForTimeout(400);
  const table = (await panel.locator("table.takeoff-items-table").first().innerText()).replace(/\s+/g, " ");
  check("the fence total is 46.00 m", /46\.00 m/.test(table) || /46 m/.test(table), table.slice(0, 160));
  check("an angle is not offered as a quantity", (await panel.locator('select[aria-label^="Item for Angle"]').count()) === 0);
  check("the area line itself waits for classification", (await panel.locator('select[aria-label="Item for Rectangle"]').count()) === 1);

  // ---- undo walks the shapes back -------------------------------------------------------------------------------
  await p.mouse.move(40, 40);
  const count = async () => Number(/Measurements \| (\d+)/.exec(await body())?.[1]);
  const before = await count();
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  check("Ctrl+Z removes the angle", (await count()) === before - 1, `${before} -> ${await count()}`);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  check("and the circle, arc and rectangle in order", (await count()) === 0, `now ${await count()}`);
  check("the perimeter line goes with the rectangle", (await panel.locator('select[aria-label="Item for Rectangle perimeter"]').count()) === 0);
  await p.keyboard.press("Control+y"); await p.waitForTimeout(400);
  const back = await rows();
  check("redo brings the rectangle back with its perimeter", back.some(s => /Rectangle/.test(s) && /perimeter 46\.00 m/.test(s)));
  const fenceAgain = (await panel.locator("table.takeoff-items-table").first().innerText()).replace(/\s+/g, " ");
  check("and its fence assignment (46.00 m) is still there after undo and redo", /46(\.00)? m/.test(fenceAgain), fenceAgain.slice(0, 120));

  // ---- persistence + hygiene ---------------------------------------------------------------------------------------
  await p.waitForTimeout(1500);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(2500);
  const after = await rows();
  check("the rectangle survives a reload", after.some(s => /Rectangle/.test(s) && /perimeter 46\.00 m/.test(s)), JSON.stringify(after));
  check("no horizontal overflow", !(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)));
  check("no console/page errors", errs.length === 0, JSON.stringify(errs.slice(0, 3)));
  await browser.close();
  console.log(failures ? `\n${failures} CHECK(S) FAILED` : "\nALL CHECKS PASSED");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("SCRIPT ERROR:", e.message.split("\n")[0]); process.exit(2); });
