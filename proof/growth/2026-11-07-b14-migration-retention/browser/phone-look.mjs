// B-14 phone and small-tablet LOOK (wk-b12, 2026-11-07): look-only, not acceptance evidence. The repository gates browser evidence on desktop 1280x800 and tablet 834x1112; the global
// multi-view rule also asks for a phone look. The multi-view device frame cannot host this app headless (blank framed page and a bootstrap error, see the Z-01 package), so these are
// plain headless viewports at 390x844 and 820x1180. Nothing is restored: a v3 package made from a backup the app wrote is imported and REVIEWED, then the import is cancelled; the
// Project library is opened to read the upgrade-history line.   node phone-look.mjs <base url>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8128/";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const work = join(repoRoot, "node_modules", ".cache", "w-tmp", "b14-phone-look");
mkdirSync(work, { recursive: true });
const VIEWS = [{ name: "phone-390x844", width: 390, height: 844 }, { name: "small-tablet-820x1180", width: 820, height: 1180 }];
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const result = { schema: "xray.b14.phone-look/v1", baseUrl, startedAt: new Date().toISOString(), note: "look-only: not gated, not acceptance evidence", views: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWS) {
    const errors = [];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    page.setDefaultTimeout(30000);
    const view = { name: vp.name, viewport: { width: vp.width, height: vp.height }, screens: {} };
    const shoot = async (file) => { const path = join(packageDir, "runs-look", vp.name, file); mkdirSync(join(packageDir, "runs-look", vp.name), { recursive: true }); await page.screenshot({ path, fullPage: false }); return "runs-look/" + vp.name + "/" + file; };
    const overflow = () => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, dialogScrollWidth: document.querySelector("dialog[open]")?.scrollWidth ?? null, dialogClientWidth: document.querySelector("dialog[open]")?.clientWidth ?? null }));
    // a backup the app writes, made older (v3), imported and reviewed
    await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(500);
    await page.locator("button.backup-trigger").first().click();
    await page.getByText("Keep a named copy of this project").waitFor();
    await page.getByLabel("Backup name", { exact: true }).fill("Package P1");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("dialog[open]").getByRole("button", { name: "Download", exact: true }).first().click()]);
    const v4Path = join(work, vp.name + "-v4.json"); await download.saveAs(v4Path);
    const pkg = JSON.parse(readFileSync(v4Path, "utf8")); pkg.format = "xray.workspace-backup/v3"; delete pkg.records.modelIssues; delete pkg.records.modelFederation;
    const v3Path = join(work, vp.name + "-v3.json"); writeFileSync(v3Path, JSON.stringify(pkg));
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(v3Path);
    await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: "Review restore impact" }).click();
    await page.getByText(/Integrity review complete|Conflicts need attention/).waitFor({ timeout: 60000 });
    const restore = page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.scrollIntoViewIfNeeded();
    view.screens.v3Review = { file: await shoot("01-v3-reviewed.png"), restoreEnabled: await restore.isEnabled(), ...(await overflow()), text: squash(await page.locator(".backup-restore-review").innerText()).slice(0, 160) };
    await page.getByRole("button", { name: "Cancel import" }).click(); await page.waitForTimeout(500);
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Project library", exact: true }).click(); await page.waitForSelector(".project-library");
    await page.locator("[data-conditional-hint='upgrades']").first().scrollIntoViewIfNeeded().catch(() => {});
    view.screens.library = { file: await shoot("02-library-upgrade-line.png"), ...(await overflow()), upgradeLine: (squash(await page.locator(".project-library").innerText()).match(/Project record upgrades: none yet\.[^.]*\./) ?? [null])[0] };
    view.browserErrors = errors.map(clean);
    result.views.push(view);
    console.log(vp.name, JSON.stringify({ restoreEnabled: view.screens.v3Review.restoreEnabled, overflow: [view.screens.v3Review.scrollWidth > view.screens.v3Review.innerWidth, view.screens.library.scrollWidth > view.screens.library.innerWidth], errors: errors.length }));
    await context.close();
  }
  result.finishedAt = new Date().toISOString();
  writeFileSync(join(import.meta.dirname, "phone-look.json"), JSON.stringify(result, null, 2) + "\n");
} finally { await browser.close(); }
