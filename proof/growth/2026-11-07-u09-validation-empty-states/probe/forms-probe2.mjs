// Exploration probe 4 (wk-b12, 2026-11-07): what the calibration box, the takeoff item form and the typed-rate form do with bad values. Reads and types only; nothing is saved.
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const browser = await chromium.launch({ headless: true });
const { page } = await bootPage(browser, { name: "desktop", width: 1280, height: 800 }, process.argv[2] ?? "http://127.0.0.1:8128/", []);
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const notes = () => page.evaluate(() => [...document.querySelectorAll('[role="alert"],[role="status"],[aria-invalid="true"],.field-error,.error,[data-error]')].map((e) => (e.tagName + (e.getAttribute("aria-invalid") ? "[invalid]" : "") + ":" + (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 150))));
await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(800);
await openSyntheticDrawing(page, "u09-probe.svg", SVG); await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1500);
// F1 calibration known distance
const known = page.getByLabel("Known distance", { exact: true });
for (const v of ["abc", "-5", "0", "5,4", "5.4"]) {
  await known.fill(v); await page.waitForTimeout(300);
  const pick = page.getByRole("button", { name: "Pick two points" });
  console.log("F1 known=" + JSON.stringify(v), "| pick disabled:", await pick.isDisabled(), "| notes:", JSON.stringify(await notes()), "| invalid attr:", await known.getAttribute("aria-invalid"), "| near text:", squash(await known.evaluate((e) => (e.closest("section,div.calibration,form")?.innerText ?? "").slice(0, 400))).slice(0, 260));
}
// F2 takeoff items form
const name = page.getByPlaceholder("e.g. Boundary fence"), pack = page.getByPlaceholder("e.g. 6 m length, 10 m2 pack");
await name.fill(""); await pack.fill("6");
const add = page.getByRole("button", { name: "Add item" });
console.log("F2 empty name, pack 6 | add disabled:", await add.isDisabled());
await add.click({ timeout: 3000 }).catch((e) => console.log("  add click:", squash(String(e.message)).slice(0, 80))); await page.waitForTimeout(400);
console.log("  notes:", JSON.stringify(await notes()), "| pack kept:", await pack.inputValue());
await name.fill("Probe fence"); await pack.fill("-1"); await add.click().catch(() => {}); await page.waitForTimeout(400);
console.log("F2 name, pack -1 | notes:", JSON.stringify(await notes()), "| name:", await name.inputValue(), "| pack:", await pack.inputValue(), "| pack validity:", await pack.evaluate((e) => e.validationMessage));
await pack.fill("1e999"); await add.click().catch(() => {}); await page.waitForTimeout(400);
console.log("F2 pack 1e999 | notes:", JSON.stringify(await notes()), "| name:", await name.inputValue(), "| pack:", JSON.stringify(await pack.inputValue()));
await browser.close();
