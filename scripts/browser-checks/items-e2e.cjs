// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = SHOTS + "/takeoff-items";
fs.mkdirSync(OUT, { recursive: true });
const DXF = DEMO_DXF;
const MAP = JSON.parse(fs.readFileSync(process.argv[2] || (FIXTURES + "/dh/demo-house.view.json"), "utf8"));
const BASE = process.argv[3] || process.env.BASE || "http://127.0.0.1:8091/";
const log = (k, v) => console.log(k.padEnd(40), typeof v === "string" ? v : JSON.stringify(v));

(async () => {
  const pg = MAP.pages[0];
  const boxes = Object.values(MAP.handles).sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
  const wall = boxes[1];                              // 14 x 9 m outer wall
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on("console", m => m.type() === "error" && errs.push(m.text().slice(0, 160)));
  p.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
  await p.goto(BASE, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3000);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /Open drawing/ }).first().click()]);
  await fc.setFiles(DXF);
  await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /Use drawing scale 1:/ }).first().click();
  await p.waitForTimeout(1500);

  // two runs: the 14 m top wall and the 9 m left wall
  const c = await p.evaluate(() => { const e = document.querySelector("canvas"); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: e.clientWidth, h: e.clientHeight }; });
  const inset = Math.min(16, c.w / 8, c.h / 8);
  const fit = Math.min((c.w - 2 * inset) / pg.widthPt, (c.h - 2 * inset) / pg.heightPt);
  const ox = c.w / 2 - (pg.widthPt / 2) * fit, oy = c.h / 2 - (pg.heightPt / 2) * fit;
  const px = (xp, yp) => [c.x + xp * fit + ox, c.y + yp * fit + oy];
  const draw = async (ax, ay, bx, by) => {
    await p.getByRole("button", { name: /^Run/ }).first().click();
    const [x1, y1] = px(ax, ay), [x2, y2] = px(bx, by);
    await p.mouse.click(x1, y1); await p.waitForTimeout(250);
    await p.mouse.click(x2, y2); await p.waitForTimeout(250);
    await p.getByRole("button", { name: /Finish trace/ }).first().click();
    await p.waitForTimeout(900);
  };
  await draw(wall[0] + 0.5, wall[1] + 0.5, wall[2] - 0.5, wall[1] + 0.5);
  await draw(wall[0] + 0.5, wall[1] + 0.5, wall[0] + 0.5, wall[3] - 0.5);

  const panel = p.locator('section[aria-label="Takeoff items"]');
  await panel.scrollIntoViewIfNeeded();
  log("panel present", await panel.count());
  log("measurements listed", (await panel.locator('select[aria-label^="Item for"]').count()));

  // add an item
  await panel.getByLabel("Item name").fill("Site boundary");
  await panel.getByLabel("Waste %").fill("10");
  await panel.getByRole("button", { name: "Add item" }).click();
  await p.waitForTimeout(500);
  // a duplicate (different case) is refused, with the reason
  await panel.getByLabel("Item name").fill("site BOUNDARY");
  await panel.getByRole("button", { name: "Add item" }).click();
  await p.waitForTimeout(400);
  log("duplicate refused", (await panel.locator('[role="alert"]').innerText().catch(() => "(no alert)")).replace(/\s+/g, " "));
  await panel.getByRole("button", { name: "Dismiss" }).click();

  // an area item must not be offered for a length
  await panel.getByLabel("Item name").fill("Slab");
  await panel.getByLabel("Measures").selectOption("area");
  await panel.getByRole("button", { name: "Add item" }).click();
  await p.waitForTimeout(400);
  const options = await panel.locator('select[aria-label="Item for Run 01"] option').allInnerTexts();
  log("options offered for a run", options);

  // assign both runs
  for (const label of ["Run 01", "Run 02"]) {
    await panel.locator(`select[aria-label="Item for ${label}"]`).selectOption({ label: "Site boundary" });
    await p.waitForTimeout(300);
  }
  const totalsText = async () => (await panel.locator("table.takeoff-items-table").first().innerText()).replace(/\s+/g, " ");
  const t1 = await totalsText();
  log("totals after assigning", t1.slice(0, 260));
  await p.screenshot({ path: `${OUT}/1-totals.png` });

  // waste to 0
  const waste = panel.locator('input[type="number"]').filter({ hasNot: p.locator("nothing") }).nth(1);
  const wasteField = panel.locator('label.takeoff-waste input').first();
  await wasteField.fill("0");
  await wasteField.blur();
  await p.waitForTimeout(500);
  log("totals with 0% waste", (await totalsText()).slice(0, 220));

  // rename in place
  const nameField = panel.locator("input.takeoff-item-name").first();
  await nameField.fill("Perimeter fence");
  await nameField.blur();
  await p.waitForTimeout(500);
  log("renamed", await panel.locator("input.takeoff-item-name").first().inputValue());

  // CSV
  const [download] = await Promise.all([p.waitForEvent("download"), panel.getByRole("button", { name: "Download CSV" }).click()]);
  const csv = fs.readFileSync(await download.path(), "utf8").replace("\uFEFF", "");
  log("csv file name", download.suggestedFilename());
  log("csv", csv.trim().split("\r\n"));

  // survives reload
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(2500);
  const panel2 = p.locator('section[aria-label="Takeoff items"]');
  await panel2.scrollIntoViewIfNeeded();
  log("after reload: item names", await panel2.locator("input.takeoff-item-name").evaluateAll(els => els.map(e => e.value)));
  log("after reload: Run 01 assigned to", await panel2.locator('select[aria-label="Item for Run 01"]').evaluate(el => el.options[el.selectedIndex].text));
  await p.screenshot({ path: `${OUT}/2-after-reload.png` });

  // remove the item: its runs become unassigned
  await panel2.getByRole("button", { name: "Remove Perimeter fence" }).click();
  await p.waitForTimeout(500);
  log("after remove: Run 01 assigned to", await panel2.locator('select[aria-label="Item for Run 01"]').evaluate(el => el.options[el.selectedIndex].text));
  log("horizontal overflow", await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1));
  log("console/page errors", errs.slice(0, 6));
  await browser.close();
})().catch(e => { console.error("FAILED:", e.message.split("\n")[0]); process.exit(1); });
