// Probe (not evidence): does Design > Load demonstration ask before replacing a design that holds only a slab, a room tag and a grid (no wall, no line)?
import { chromium } from "playwright";
import { bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
const browser = await chromium.launch({ headless: true });
const errors = [];
const { context, page } = await bootPage(browser, { name: "desktop-1280x800", width: 1280, height: 800 }, "http://127.0.0.1:8128/", errors);
const id = await page.evaluate(() => JSON.parse(localStorage.getItem("xray:fencing-job:v2")).id);
const seeded = await page.evaluate(async (jobId) => {
  const m = await import("/src/studio/architect/model.ts"), { architectKey } = await import("/src/studio/architect/persistence.ts");
  const p = m.emptyProject(jobId), l = p.levels[0].id;
  p.name = "My own slab design";
  p.slabs.push({ id: crypto.randomUUID(), revision: 1, levelId: l, name: "Garage slab", points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]], thickness: 150, offset: 0, material: "Concrete" });
  p.roomTags.push({ id: crypto.randomUUID(), revision: 1, levelId: l, point: [3000, 2000], name: "GARAGE" });
  const v = m.validateProject(p);
  localStorage.setItem(architectKey(jobId), JSON.stringify(v));
  return { key: architectKey(jobId), slabs: v.slabs.length, roomTags: v.roomTags.length, walls: v.walls.length, lines: v.lines.length };
}, id);
console.log("seeded", JSON.stringify(seeded));
await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2000);
await page.getByLabel("Main workflow").getByRole("button", { name: "Design", exact: true }).click(); await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1000);
const header = async () => (await page.locator('[data-testid="design-name"]').innerText().catch(() => "?")) + " | " + (await page.locator(".arch-design-name + p").innerText().catch(() => "?")).replace(/\s+/g, " ");
console.log("before:", await header());
await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(1500);
const dialogs = await page.locator('dialog[open], [role="dialog"], [role="alertdialog"]').count();
console.log("dialogs open after click:", dialogs, "| text:", (await page.locator('dialog[open], [role="dialog"], [role="alertdialog"]').allInnerTexts()).join(" // ").replace(/\s+/g, " ").slice(0, 200));
console.log("after:", await header());
console.log("stored design name:", await page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)).name; } catch { return null; } }, seeded.key));
await context.close(); await browser.close();
