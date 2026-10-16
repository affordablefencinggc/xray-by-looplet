// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = SHOTS + "/shapes"; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ headless: true });
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  const errs = []; p.on("pageerror", e => errs.push(String(e.message).slice(0, 120)));
  await p.goto(process.env.BASE || "http://127.0.0.1:8091/", { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3000);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /Open drawing/ }).first().click()]);
  await fc.setFiles(DEMO_DXF); await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {}); await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /Use drawing scale 1:/ }).first().click().catch(() => {}); await p.waitForTimeout(1500);
  const bar = p.locator("fieldset.measure-tools");
  await bar.scrollIntoViewIfNeeded();
  const box = await bar.boundingBox();
  const overflowX = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  const tooWide = await bar.evaluate(el => [...el.querySelectorAll("button")].filter(b => b.getBoundingClientRect().right > window.innerWidth + 1).length);
  const small = await bar.evaluate(el => [...el.querySelectorAll("button")].filter(b => b.getBoundingClientRect().height < 30).length);
  console.log(JSON.stringify({ toolbarBox: box, pageOverflowX: overflowX, buttonsPastRightEdge: tooWide, buttonsUnder30pxHigh: small, errors: errs }));
  await p.screenshot({ path: `${OUT}/mobile-toolbar.png` });
  await browser.close();
})();
