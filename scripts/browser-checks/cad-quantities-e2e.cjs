// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = SHOTS + "/cad-quantities";
fs.mkdirSync(OUT, { recursive: true });
const DXF = DEMO_DXF;
const BASE = process.argv[2] || process.env.BASE || "http://127.0.0.1:8091/";
const T = async (p) => (await p.locator("body").innerText()).replace(/\n+/g, " | ");
const log = (k, v) => console.log(k.padEnd(38), typeof v === "string" ? v : JSON.stringify(v));

(async () => {
  const browser = await chromium.launch({ headless: true });
  const p = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  const errs = [];
  p.on("console", m => m.type() === "error" && errs.push(m.text().slice(0, 160)));
  p.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
  await p.goto(BASE, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3000);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /Open drawing/ }).first().click()]);
  await fc.setFiles(DXF);
  await p.waitForTimeout(9000);

  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await p.waitForTimeout(1500);
  await p.getByRole("button", { name: "Quantities & components" }).first().click();
  await p.waitForTimeout(2500);
  let t = await T(p);
  log("summary", /\d+ \| quantities[^|]*\|[^|]*reconciled/i.exec(t)?.[0] ?? "(summary not found)");
  const rows = await p.locator(".cad-quantity-head").allInnerTexts();
  log("rows", rows.map(s => s.replace(/\s+/g, " ").trim()));
  log("checks", (await p.locator(".cad-check").allInnerTexts()).map(s => s.replace(/\s+/g, " ").slice(0, 90)));
  await p.screenshot({ path: `${OUT}/1-quantities.png` });

  // expand the door row and ring its evidence
  await p.locator(".cad-quantity-head", { hasText: "DOOR_900MM" }).click();
  await p.waitForTimeout(400);
  const show = p.getByRole("button", { name: /Show \d+ places? on the sheet/ }).first();
  log("evidence button", (await show.count()) ? await show.innerText() : "NONE");
  await p.screenshot({ path: `${OUT}/2-door-expanded.png` });
  await show.click();
  await p.waitForTimeout(2500);
  t = await T(p);
  log("notice", /Evidence for [^|]*\|[^|]*/i.exec(t)?.[0] ?? "(none)");

  const layer = async () => p.evaluate(() => {
    const svg = document.querySelector("svg.document-evidence-layer");
    if (!svg) return { rects: 0 };
    const frame = document.querySelector(".document-preview-source img.document-source-page")?.getBoundingClientRect();
    const rects = [...svg.querySelectorAll("rect")].map(r => r.getBoundingClientRect());
    const inside = frame ? rects.filter(r => r.left >= frame.left - 1 && r.right <= frame.right + 1 && r.top >= frame.top - 1 && r.bottom <= frame.bottom + 1).length : -1;
    return { rects: rects.length, insideSheet: inside, sizesPx: rects.slice(0, 2).map(r => [Math.round(r.width), Math.round(r.height)]) };
  });
  log("evidence layer on the sheet", await layer());
  await p.screenshot({ path: `${OUT}/3-evidence-on-sheet.png` });

  await p.getByRole("button", { name: "Clear", exact: true }).first().click();
  await p.waitForTimeout(1200);
  log("evidence layer after Clear", await layer());
  log("notice gone", !(await T(p)).includes("Evidence for DOOR"));

  // the fence row has no sheet evidence: it says so instead of offering a ring
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await p.getByRole("button", { name: "Quantities & components" }).first().click();
  await p.waitForTimeout(1500);
  await p.locator(".cad-quantity-head", { hasText: "fence line" }).click();
  await p.waitForTimeout(300);
  const detail = (await p.locator(".cad-quantity-detail").first().innerText()).replace(/\s+/g, " ");
  log("fence row detail", detail.slice(0, 300));

  // survives a reload (job + sheet restored, quantities re-read)
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(9000);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
  await p.getByRole("button", { name: "Quantities & components" }).first().click().catch(() => {});
  await p.waitForTimeout(3000);
  log("after reload: rows", (await p.locator(".cad-quantity-head").count()));
  log("horizontal overflow", await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1));
  log("console/page errors", errs.slice(0, 6));
  await browser.close();
})().catch(e => { console.error("FAILED:", e.message); process.exit(1); });
