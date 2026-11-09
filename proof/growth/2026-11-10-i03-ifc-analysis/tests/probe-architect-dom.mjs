import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage(); page.setDefaultTimeout(30000);
await page.goto("http://127.0.0.1:8121/", { waitUntil: "domcontentloaded" });
await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
await page.getByRole("button", { name: "Design", exact: true }).first().click();
await page.getByRole("button", { name: "Architectural workspace" }).click();
await page.locator("svg.architect-plan").waitFor();
await page.getByRole("button", { name: "Load demonstration", exact: true }).click();
const confirm = page.getByRole("button", { name: "Confirm design change", exact: true });
if (await confirm.count()) await confirm.click();
await page.waitForTimeout(1500);
const info = await page.evaluate(() => {
  const svg = document.querySelector("svg.architect-plan");
  const out = [`viewBox=${svg.getAttribute("viewBox")} size=${svg.getBoundingClientRect().width}x${svg.getBoundingClientRect().height}`];
  const counts = {}; svg.querySelectorAll("*").forEach((e) => { const k = e.tagName + "." + (e.getAttribute("class") || ""); counts[k] = (counts[k] || 0) + 1; });
  out.push(JSON.stringify(counts));
  const key = Object.keys(localStorage).find((k) => /^xray:architect:v1:[^:]+$/.test(k)); const p = JSON.parse(localStorage.getItem(key));
  const w = p.walls[0]; const ctm = svg.getScreenCTM(); const pt = svg.createSVGPoint(); pt.x = (w.a[0] + w.b[0]) / 2; pt.y = (w.a[1] + w.b[1]) / 2; const s = pt.matrixTransform(ctm);
  const el = document.elementFromPoint(s.x, s.y);
  out.push(`wall0 ${w.name} mid -> screen ${Math.round(s.x)},${Math.round(s.y)} element ${el?.tagName}.${el?.getAttribute?.("class")} ${el?.outerHTML?.slice(0, 200)}`);
  const ids = document.querySelectorAll(`[data-entity-id="${w.id}"]`); out.push(`elements with the wall id: ${[...ids].map((e) => e.tagName + "." + (e.getAttribute("class") || "")).join(", ")}`);
  for (const dy of [-70, -40, 0, 40, 70]) { const q = svg.createSVGPoint(); q.x = 4500; q.y = dy; const t = q.matrixTransform(ctm); const e2 = document.elementFromPoint(t.x, t.y); out.push(`  point (4500,${dy}) -> ${Math.round(t.x)},${Math.round(t.y)} ${e2?.tagName} entity=${e2?.getAttribute?.("data-entity-id")?.slice(0, 8)} isWall=${e2?.getAttribute?.("data-entity-id") === w.id}`); }
  out.push("walls " + p.walls.map((x) => `${x.name} ${x.a}->${x.b} h${x.height}`).join("; "));
  return out;
});
console.log(info.join(String.fromCharCode(10)));
await browser.close();
