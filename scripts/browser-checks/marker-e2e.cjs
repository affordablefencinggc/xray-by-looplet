// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = SHOTS + "/markers";
fs.mkdirSync(OUT, { recursive: true });
const DXF = DEMO_DXF;
const MAP = JSON.parse(fs.readFileSync(process.argv[2] || (FIXTURES + "/dh/demo-house.view.json"), "utf8"));
const DOORS = JSON.parse(fs.readFileSync(process.argv[3] || (FIXTURES + "/door-boxes.json"), "utf8"));
const BASE = process.argv[4] || process.env.BASE || "http://127.0.0.1:8091/";
const T = async (p) => (await p.locator("body").innerText()).replace(/\n+/g, " | ");
const log = (k, v) => console.log(k.padEnd(40), typeof v === "string" ? v : JSON.stringify(v));

(async () => {
  const pg = MAP.pages[0];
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
  const marker = p.getByRole("button", { name: /^Marker/ }).first();
  log("Marker enabled before scale", await marker.isEnabled());
  await p.getByRole("button", { name: /Use drawing scale 1:/ }).first().click();
  await p.waitForTimeout(1500);
  log("Marker enabled after scale", await marker.isEnabled());

  const c = await p.evaluate(() => { const e = document.querySelector("canvas"); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: e.clientWidth, h: e.clientHeight }; });
  const inset = Math.min(16, c.w / 8, c.h / 8);
  const fit = Math.min((c.w - 2 * inset) / pg.widthPt, (c.h - 2 * inset) / pg.heightPt);
  const ox = c.w / 2 - (pg.widthPt / 2) * fit, oy = c.h / 2 - (pg.heightPt / 2) * fit;
  const at = async (xp, yp) => {
    const r = await p.evaluate(() => { const e = document.querySelector("canvas"); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: e.clientWidth, h: e.clientHeight }; });
    const inset2 = Math.min(16, r.w / 8, r.h / 8);
    const f = Math.min((r.w - 2 * inset2) / pg.widthPt, (r.h - 2 * inset2) / pg.heightPt);
    return [r.x + xp * f + (r.w / 2 - (pg.widthPt / 2) * f), r.y + yp * f + (r.h / 2 - (pg.heightPt / 2) * f)];
  };
  const stored = () => p.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const v = localStorage.getItem(localStorage.key(i)); if (v && v.includes('"marker"')) { try { const j = JSON.parse(v); const job = j.job || j; return (job.annotations || []).filter(a => a.kind === "marker").map(a => [a.label, a.points[0].x, a.points[0].y]); } catch (e) {} } } return null; });
  const greenDots = () => p.evaluate(() => {
    const cv = document.querySelector("canvas"); const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 20) < 14 && Math.abs(d[i + 1] - 117) < 14 && Math.abs(d[i + 2] - 98) < 14) n++;
    return n;
  });

  await p.keyboard.press("k");
  await p.waitForTimeout(300);
  log("K selects the Marker tool", await marker.getAttribute("aria-pressed"));
  const centres = Object.values(DOORS.boxes).map(b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
  await p.waitForTimeout(1500);
  for (const [xp, yp] of centres) { const [x, y] = await at(xp, yp); await p.mouse.click(x, y); await p.waitForTimeout(500); }
  const got = await stored();
  if (got) { const worst = got.map((m, i) => Math.hypot(m[1] - centres[i][0], m[2] - centres[i][1])); log("marker vs door centre, worst error (pt)", Math.max(...worst).toFixed(2)); log("door half-width for comparison (pt)", ((Object.values(DOORS.boxes)[0][2] - Object.values(DOORS.boxes)[0][0]) / 2).toFixed(2)); } else log("stored markers", "not found in localStorage");
  let t = await T(p);
  log("measurements counter", /Measurements \| (\d+)/.exec(t)?.[1]);
  log("marker rows", await p.locator("ul.space-y-1 li").allInnerTexts().then(a => a.map(s => s.replace(/\s+/g, " ").trim())));
  log("green marker pixels on the sheet", await greenDots());
  await p.screenshot({ path: `${OUT}/1-five-markers.png` });

  // double click on the last spot: refused, not counted twice
  const [lx, ly] = await at(...centres[centres.length - 1]);
  const before = await p.evaluate(() => { const e = document.querySelector("canvas"); const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.height)]; });
  await p.mouse.click(lx, ly); await p.waitForTimeout(40);
  const mid = await p.evaluate(() => { const e = document.querySelector("canvas"); const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.height)]; });
  log("canvas rect x,y,h before / after first click", [before, mid]);
  await p.mouse.click(lx, ly);
  const g2 = await stored();
  log("marker 5 vs marker 6", g2 && [g2[4], g2[5]]);
  await p.waitForTimeout(500);
  t = await T(p);
  log("after double click: measurements", /Measurements \| (\d+)/.exec(t)?.[1]);
  log("after double click: notice", /Trace needs attention \| [^|]*/.exec(t)?.[0] ?? "(none)");

  // a count item: five markers -> 5 doors
  const panel = p.locator('section[aria-label="Takeoff items"]');
  await panel.scrollIntoViewIfNeeded();
  await panel.getByLabel("Item name").fill("Doors");
  await panel.getByLabel("Measures").selectOption("count");
  await panel.getByLabel("Waste %").fill("0");
  await panel.getByRole("button", { name: "Add item" }).click();
  await p.waitForTimeout(400);
  for (let n = 1; n <= 5; n++) {
    await panel.locator(`select[aria-label="Item for Mark 0${n}"]`).selectOption({ label: "Doors" });
    await p.waitForTimeout(200);
  }
  const table = (await panel.locator("table.takeoff-items-table").first().innerText()).replace(/\s+/g, " ");
  log("Doors total", table.slice(0, 200));
  log("engine's own door count", DOORS.qty);

  // persists
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(2500);
  log("after reload: green marker pixels", await greenDots());
  const panel2 = p.locator('section[aria-label="Takeoff items"]');
  await panel2.scrollIntoViewIfNeeded();
  log("after reload: Mark 03 item", await panel2.locator('select[aria-label="Item for Mark 03"]').evaluate(el => el.options[el.selectedIndex].text));

  // remove one with its x button
  await p.getByRole("button", { name: "Remove Mark 05" }).click();
  await p.waitForTimeout(600);
  log("after removing Mark 05: Doors", (await panel2.locator("table.takeoff-items-table").first().innerText()).replace(/\s+/g, " ").slice(0, 120));
  log("horizontal overflow", await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1));
  log("console/page errors", errs.slice(0, 6));
  await browser.close();
})().catch(e => { console.error("FAILED:", e.message.split("\n")[0]); process.exit(1); });
