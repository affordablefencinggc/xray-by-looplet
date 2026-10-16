// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = SHOTS + "/cad-view";
fs.mkdirSync(OUT, { recursive: true });
const DXF = DEMO_DXF;
const MAP = JSON.parse(fs.readFileSync(process.argv[2] || (FIXTURES + "/dh/demo-house.view.json"), "utf8"));
const BASE = process.argv[3] || process.env.BASE || "http://127.0.0.1:8091/";
const T = async (p) => (await p.locator("body").innerText()).replace(/\n+/g, " | ");
const grab = (s, re, n = 220) => { const m = re.exec(s); return m ? s.slice(m.index, m.index + n) : "(not found)"; };
const log = (k, v) => console.log(k.padEnd(34), typeof v === "string" ? v : JSON.stringify(v));

async function canvasInfo(p) {
  return p.evaluate(() => {
    const c = document.querySelector('canvas[aria-label="Plan drawing canvas"]') || document.querySelector("canvas");
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: c.clientWidth, h: c.clientHeight };
  });
}

(async () => {
  const page0 = MAP.pages[0];
  const boxes = Object.values(MAP.handles).sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
  const wall = boxes[1];                       // [0] is the 20 x 16 m site fence, [1] the 14 x 9 m outer wall
  log("outer wall box pt", wall.map(n => Math.round(n)));
  log("expected 14 m in pt", Math.round(14000 / page0.mmPerPt));

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on("console", m => m.type() === "error" && errs.push(m.text().slice(0, 160)));
  p.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
  await p.goto(BASE, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3500);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /Open drawing/ }).first().click()]);
  await fc.setFiles(DXF);
  await p.waitForTimeout(9000);
  let t = await T(p);
  log("import note", grab(t, /Drawn as a CAD sheet[^|]*|CAD sheet view unavailable[^|]*/i, 160));
  await p.screenshot({ path: `${OUT}/1-drawings.png` });

  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${OUT}/2-takeoff-before-scale.png` });
  t = await T(p);
  log("scale offer", grab(t, /Drawing scale found[^|]*\|[^|]*/i, 240));
  const useBtn = p.getByRole("button", { name: /Use drawing scale 1:/ }).first();
  log("use-scale button", (await useBtn.count()) ? await useBtn.innerText() : "NOT FOUND");
  await useBtn.click();
  await p.waitForTimeout(1500);
  t = await T(p);
  log("after apply", grab(t, /LOCKED|UNCALIBRATED|CALIBRATED/i, 220));
  log("evidence", grab(t, /CAD sheet units[^|]*\|[^|]*|CAD drawing drawn at[^|]*/i, 300));
  log("locked scale", grab(t, /1 unit = [0-9.]+ m/i, 40));

  // click the two top corners of the 14 m outer wall
  const c = await canvasInfo(p);
  const inset = Math.min(16, c.w / 8, c.h / 8);
  const fit = Math.min((c.w - 2 * inset) / page0.widthPt, (c.h - 2 * inset) / page0.heightPt);
  const ox = c.w / 2 - (page0.widthPt / 2) * fit, oy = c.h / 2 - (page0.heightPt / 2) * fit;
  const px = (xpt, ypt) => [c.x + xpt * fit + ox, c.y + ypt * fit + oy];
  await p.getByRole("button", { name: /^Run/ }).first().click();
  const [ax, ay] = px(wall[0], wall[1]);
  const [bx, by] = px(wall[2], wall[1]);
  await p.mouse.click(ax, ay); await p.waitForTimeout(300);
  await p.mouse.click(bx, by); await p.waitForTimeout(300);
  await p.getByRole("button", { name: /Finish trace/ }).first().click();
  await p.waitForTimeout(1500);
  t = await T(p);
  log("measured run", grab(t, /Run 01[^|]*\|[^|]*/i, 120));
  log("measurements counter", grab(t, /Measurements \| \d+/i, 40));
  await p.screenshot({ path: `${OUT}/3-measured.png` });

  // survive a reload: same renderer, same measurement
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(3000);
  t = await T(p);
  log("after reload: measurements", grab(t, /Measurements \| \d+/i, 40));
  log("after reload: scale", grab(t, /LOCKED|UNCALIBRATED|CALIBRATED/i, 80));
  await p.screenshot({ path: `${OUT}/4-after-reload.png` });
  log("console/page errors", errs.slice(0, 6));
  await browser.close();
})().catch(e => { console.error("FAILED:", e.message); process.exit(1); });
