// B-08 phone and small-tablet LOOK (wk-b12, 2026-11-07): look-only, not acceptance evidence. The repository gates browser evidence on desktop 1280x800 and tablet 834x1112; the global
// multi-view rule also asks for a phone look. The multi-view device frame cannot host this app headless (blank framed page and a bootstrap error, see the Z-01 package), so these are plain
// headless viewports at 390x844 and 820x1180. A second project is created, the first is moved to the bin (the same one-metadata-write the journey measures) and the library is read in its
// Active and Recycle bin views.   node phone-look.mjs <base url>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8128/";
const packageDir = join(import.meta.dirname, "..");
const VIEWS = [{ name: "phone-390x844", width: 390, height: 844 }, { name: "small-tablet-820x1180", width: 820, height: 1180 }];
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const result = { schema: "xray.b08.phone-look/v1", baseUrl, startedAt: new Date().toISOString(), note: "look-only: not gated, not acceptance evidence", views: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWS) {
    const errors = [];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    page.setDefaultTimeout(30000);
    const view = { name: vp.name, viewport: { width: vp.width, height: vp.height }, screens: {} };
    const shoot = async (file) => { const dir = join(packageDir, "runs-look", vp.name); mkdirSync(dir, { recursive: true }); await page.screenshot({ path: join(dir, file), fullPage: false }); return "runs-look/" + vp.name + "/" + file; };
    const overflow = () => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, dialogScrollWidth: document.querySelector("dialog[open]")?.scrollWidth ?? null, dialogClientWidth: document.querySelector("dialog[open]")?.clientWidth ?? null }));
    const job1 = await page.evaluate(() => JSON.parse(localStorage.getItem("xray:fencing-job:v2")).id);
    await page.locator(".project-name").click();
    await page.getByLabel("Project name", { exact: true }).fill("Kept project");
    await page.getByRole("button", { name: "Save project name" }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name === "Kept project");
    await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(400);
    await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(600);
    await page.getByRole("dialog").getByRole("button", { name: /^New/ }).first().click(); await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Save and start new project/ }).first().click(); await page.waitForTimeout(2500);
    await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(600);
    await page.getByRole("dialog").getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForSelector(".project-library"); await page.waitForTimeout(900);
    const entry = page.locator("li, article, div").filter({ hasText: job1 }).filter({ has: page.getByRole("button", { name: /^(Open|Restore|Move to bin)/ }) }).last();
    await entry.scrollIntoViewIfNeeded();
    view.screens.active = { file: await shoot("01-library-two-projects.png"), ...(await overflow()) };
    await entry.getByRole("button", { name: "Move to bin" }).click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Recycle bin", exact: true }).last().click(); await page.waitForTimeout(900);
    const binEntry = page.locator("li, article, div").filter({ hasText: job1 }).filter({ has: page.getByRole("button", { name: /^(Restore|Delete permanently)/ }) }).last();
    await binEntry.scrollIntoViewIfNeeded();
    view.screens.bin = { file: await shoot("02-recycle-bin.png"), ...(await overflow()), retention: (squash(await page.locator(".project-library").innerText()).match(/Kept until[^.]*\./) ?? [null])[0] };
    view.browserErrors = errors.map(clean);
    result.views.push(view);
    console.log(vp.name, JSON.stringify({ retention: view.screens.bin.retention, overflow: [view.screens.active.scrollWidth > view.screens.active.innerWidth, view.screens.bin.scrollWidth > view.screens.bin.innerWidth], errors: errors.length }));
    await context.close();
  }
  result.finishedAt = new Date().toISOString();
  writeFileSync(join(import.meta.dirname, "phone-look.json"), JSON.stringify(result, null, 2) + "\n");
} finally { await browser.close(); }
