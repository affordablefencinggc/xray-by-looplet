// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const TMP = FIXTURES.split(path.sep).join("/");
const fs = require("fs");
const MAP = JSON.parse(fs.readFileSync(`${TMP}/dh/demo-house.view.json`, "utf8"));
const pg = MAP.pages[0];
let failures = 0;
const check = (n, ok, d = "") => { if (!ok) failures++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  " + d : ""}`); };
(async () => {
  const b = await chromium.launch({ headless: true });
  const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errs = []; p.on("pageerror", e => errs.push(String(e.message).slice(0, 120)));
  await p.goto(process.env.BASE || "http://127.0.0.1:8091/", { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3000);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /Open drawing/ }).first().click()]);
  await fc.setFiles(DEMO_DXF); await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /Use drawing scale 1:/ }).first().click(); await p.waitForTimeout(1500);
  await p.keyboard.press("s"); // snap off: exact pixels
  const at = async (xp, yp) => {
    const r = await p.evaluate(() => { const e = document.querySelector("canvas"); const x = e.getBoundingClientRect(); return { x: x.x, y: x.y, w: e.clientWidth, h: e.clientHeight }; });
    const inset = Math.min(16, r.w / 8, r.h / 8); const f = Math.min((r.w - 2 * inset) / pg.widthPt, (r.h - 2 * inset) / pg.heightPt);
    return [r.x + xp * f + (r.w / 2 - (pg.widthPt / 2) * f), r.y + yp * f + (r.h / 2 - (pg.heightPt / 2) * f)];
  };
  const labels = async () => (await p.locator('ul.space-y-1 li').allInnerTexts()).map(s => s.replace(/\s+/g,' ').slice(0,40));
  const count = async () => p.locator("ul.space-y-1 li").count();
  const finish = p.getByRole("button", { name: /Finish trace/ }).first();
  const cx = 840, cy = 600;

  // rectangle: click, then DOUBLE click the opposite corner
  await p.keyboard.press("r");
  let [x, y] = await at(cx - 120, cy - 80); await p.mouse.click(x, y); await p.waitForTimeout(300);
  [x, y] = await at(cx + 120, cy + 80); await p.mouse.dblclick(x, y); await p.waitForTimeout(500);
  check("rectangle: a double click on the last corner makes exactly one rectangle", (await count()) === 1, `count=${await count()}`);
  // the next single click must only START a shape
  [x, y] = await at(cx + 200, cy + 150); await p.mouse.click(x, y); await p.waitForTimeout(400);
  console.log("LABELS after next click", JSON.stringify(await labels()));
  check("and the next single click only starts a new one", (await count()) === 1);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);

  // circle: double click on the edge point
  await p.keyboard.press("e");
  [x, y] = await at(cx, cy); await p.mouse.click(x, y); await p.waitForTimeout(300);
  [x, y] = await at(cx + 70, cy); await p.mouse.dblclick(x, y); await p.waitForTimeout(500);
  console.log("LABELS after circle dbl", JSON.stringify(await labels()));
  check("circle: a double click on the edge point makes exactly one circle", (await count()) === 2, `count=${await count()}`);
  [x, y] = await at(cx - 200, cy + 150); await p.mouse.click(x, y); await p.waitForTimeout(300);
  check("and the next click only starts a new one", (await count()) === 2);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);

  // arc: double click on the end
  await p.keyboard.press("b");
  for (const [dx, dy, dbl] of [[-60, 0, false], [0, -60, false], [60, 0, true]]) {
    [x, y] = await at(cx + dx, cy + 220 + dy);
    if (dbl) await p.mouse.dblclick(x, y); else await p.mouse.click(x, y);
    await p.waitForTimeout(350);
  }
  console.log("ARC LABELS", JSON.stringify(await labels()), (await p.locator(".integrity-notice").allInnerTexts()).join(" // ").slice(0, 300));
  check("arc: a double click on the end point makes exactly one arc, no error", (await count()) === 3 && !/Trace needs attention/.test(await p.locator("body").innerText()), `count=${await count()}`);
  await p.keyboard.press("Escape");

  // a deliberate quick second shape starting somewhere else still works
  await p.keyboard.press("r");
  [x, y] = await at(cx - 300, cy - 200); await p.mouse.click(x, y); await p.waitForTimeout(150);
  [x, y] = await at(cx - 220, cy - 150); await p.mouse.click(x, y); await p.waitForTimeout(400);
  check("an ordinary quick pair of clicks elsewhere still draws a shape", (await count()) === 4, `count=${await count()}`);
  check("no page errors", errs.length === 0, JSON.stringify(errs));
  await b.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL CHECKS PASSED"); process.exit(failures ? 1 : 0);
})().catch(e => { console.error("SCRIPT ERROR:", e.message.split("\n")[0]); process.exit(2); });
