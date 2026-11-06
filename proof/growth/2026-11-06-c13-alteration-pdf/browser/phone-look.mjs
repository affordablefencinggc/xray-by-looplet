// Look-only phone check (Daniel's global rule: for any UI check also look at a phone). The multi-view-audit device frame was tried first and cannot host this app in headless Chromium: with the frame injected the app inside it
// throws "$_TSR is not defined" (TanStack bootstrap data) and never hydrates, and in a plain iframe of the same page it does not hydrate either (no error, no [data-hydration-status=ready] after 15 s). So this looks at
// the same screen in a plain headless viewport at the device sizes the skill uses: phone 390x844 and tablet 820x1180. It is NOT part of the pinned proof (the repo's evidence sizes are 1280x800 and 834x1112, in the journey).
// The design is the synthetic C-13 fixture; Design > Before / proposed preview > Formal Coordinated Issue History is opened and the issue row looked at. Nothing is pressed that writes and no download is started.
//
//   node phone-look.mjs [http://127.0.0.1:8127/]      writes runs/phone-look/*.png and phone-look.json
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, openDesignWorkspace } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const out = join(resolve(import.meta.dirname, ".."), "runs", "phone-look");
mkdirSync(out, { recursive: true });
const devices = [{ name: "phone-390x844", width: 390, height: 844 }, { name: "tablet-820x1180", width: 820, height: 1180 }];
const report = { baseUrl, startedAt: new Date().toISOString(), note: "look only; plain headless viewports at the multi-view-audit device sizes; not part of the pinned proof", looks: [] };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of devices) {
    const errors = [];
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    await openDesignWorkspace(page);
    await page.evaluate(async () => {
      const fixture = await import("/src/studio/architect/alterationSheetMarks.fixture.ts");
      const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
      const id = JSON.parse(localStorage.getItem(key)).id;
      localStorage.setItem(key, JSON.stringify(fixture.plottedAlterationProject({ jobId: id })));
    });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.locator("details.alteration-stage-preview > summary").click(); await page.waitForTimeout(800);
    const row = page.locator(".alteration-issue-row").first();
    await row.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const button = row.getByRole("button", { name: "Download Issued PDF", exact: true });
    const box = await row.boundingBox(), buttonBox = await button.boundingBox();
    const overflow = await page.evaluate(() => ({ inner: window.innerWidth, scroll: document.documentElement.scrollWidth }));
    await page.screenshot({ path: join(out, `${vp.name}-issue-history-row.png`) });
    report.looks.push({ device: vp.name, text: clean((await row.innerText()).replace(/\s+/g, " ")), buttonVisible: await button.isVisible(), buttonEnabled: await button.isEnabled(), rowBox: box, buttonBox, overflow, browserErrors: errors.map(clean) });
    await context.close();
  }
} catch (error) {
  report.failure = clean(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(import.meta.dirname, "phone-look.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ looks: report.looks.map((l) => ({ device: l.device, buttonVisible: l.buttonVisible, buttonEnabled: l.buttonEnabled, overflow: l.overflow, errors: l.browserErrors.length })), failure: report.failure }, null, 2));
}
