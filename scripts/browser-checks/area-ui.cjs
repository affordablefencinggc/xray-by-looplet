// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const OUT = SHOTS + "/area-ui";
require("fs").mkdirSync(OUT, { recursive: true });
const FILE = path.resolve(__dirname, "../../engine/fixtures/shed-manners-aline.pdf");
const BASE = process.argv[2] || process.env.BASE || "http://127.0.0.1:8091/";
const T = async (p) => (await p.locator("body").innerText()).replace(/\n+/g, " | ");
const grab = (s, re, n = 200) => { const m = re.exec(s); return m ? s.slice(m.index, m.index + n) : "(not found)"; };
const log = (k, v) => console.log(k.padEnd(40), typeof v === "string" ? v : JSON.stringify(v));

(async () => {
  const b = await chromium.launch({ headless: true });
  const p = await (await b.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  const errs = [];
  p.on("console", m => m.type() === "error" && errs.push(m.text().slice(0, 150)));
  p.on("pageerror", e => errs.push(String(e.message).slice(0, 150)));
  await p.goto(BASE, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3000);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /Open drawing/ }).first().click()]);
  await fc.setFiles(FILE);
  await p.waitForTimeout(10000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await p.waitForTimeout(2500);
  await p.getByLabel("Printed scale denominator").fill("100");
  await p.getByRole("button", { name: "Apply printed scale" }).click();
  await p.waitForTimeout(1500);

  const c = await p.evaluate(() => { const e = document.querySelector("canvas"); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const at = (fx, fy) => [c.x + c.w * fx, c.y + c.h * fy];
  const click = async (fx, fy) => { const [x, y] = at(fx, fy); await p.mouse.click(x, y); await p.waitForTimeout(250); };
  const finish = p.getByRole("button", { name: /Finish trace/ }).first();
  const measurements = async () => /Measurements \| (\d+)/.exec(await T(p))?.[1];

  await p.getByRole("button", { name: /^Area/ }).first().click();
  await click(0.30, 0.30);
  await click(0.55, 0.30);
  log("Finish trace enabled with 2 area points", await finish.isEnabled());
  await click(0.55, 0.55);
  log("Finish trace enabled with 3 area points", await finish.isEnabled());
  await p.getByRole("button", { name: "Cancel", exact: true }).first().click();
  await p.waitForTimeout(300);

  // bow-tie: corners visited in crossing order
  await p.getByRole("button", { name: /^Area/ }).first().click();
  await click(0.30, 0.30); await click(0.55, 0.55); await click(0.55, 0.30); await click(0.30, 0.55);
  await finish.click();
  await p.waitForTimeout(800);
  let t = await T(p);
  log("bow-tie: notice", grab(t, /Trace needs attention[^|]*\|[^|]*/i, 220));
  log("bow-tie: measurements recorded", await measurements());
  await p.screenshot({ path: `${OUT}/1-bowtie-refused.png` });
  await p.getByRole("button", { name: "Cancel", exact: true }).first().click();
  await p.waitForTimeout(300);

  // a proper rectangle is still measured
  await p.getByRole("button", { name: /^Area/ }).first().click();
  await click(0.30, 0.30); await click(0.55, 0.30); await click(0.55, 0.55); await click(0.30, 0.55);
  await finish.click();
  await p.waitForTimeout(1500);
  t = await T(p);
  log("rectangle: measurements recorded", await measurements());
  log("rectangle: area text", grab(t, /\d+(\.\d+)?\s*m²/, 40));
  await p.screenshot({ path: `${OUT}/2-rectangle-measured.png` });
  log("console/page errors", errs.slice(0, 5));
  await b.close();
})().catch(e => { console.error("FAILED:", e.message); process.exit(1); });
