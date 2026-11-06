// B-14: a look-only phone view (390x844) of the screens the older-backups journey measures at desktop and tablet. Its own headless context; nothing is restored,
// added or written beyond importing a package into the review (then Cancel import). The multi-view device frame does not boot X-Ray (see the Z-01 package), so phone width is
// looked at this way. Not a harness check: it records what the page says and where the buttons are.
//
//   node b14-phone-look.mjs <base url> <v1 package file> <v3 package file>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { clean, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const [baseUrl, v1Path, v3Path] = [process.argv[2] ?? "http://127.0.0.1:8123/", process.argv[3], process.argv[4]];
const packageDir = join(import.meta.dirname, ".."), out = join(packageDir, "runs", "phone-390x844");
mkdirSync(out, { recursive: true });
const vp = { name: "phone-390x844", width: 390, height: 844 };
const errors = [], found = {};
const browser = await chromium.launch({ headless: true });
const { context, page } = await bootPage(browser, vp, baseUrl, errors);
const openBackups = async () => {
  if (await page.locator("dialog[open]").count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
};
for (const [label, path] of [["v1", v1Path], ["v3", v3Path]]) {
  await openBackups();
  await page.locator('input[aria-label="Import project backup file"]').setInputFiles(path);
  await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Review restore impact" }).click();
  await page.getByText(/Integrity review complete|Conflicts need attention/).waitFor({ timeout: 60000 });
  const button = page.getByRole("button", { name: "Restore this snapshot and reload" });
  await button.scrollIntoViewIfNeeded();
  found[label] = { restoreDisabled: await button.isDisabled(), sideways: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), dialogWidth: await page.locator("dialog[open]").last().evaluate((el) => Math.round(el.getBoundingClientRect().width)) };
  await page.screenshot({ path: join(out, `01-${label}-reviewed-phone.png`) });
  await page.getByRole("button", { name: "Cancel import" }).click();
}
if (await page.locator("dialog[open]").count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
await page.getByRole("button", { name: "Project", exact: true }).first().click();
await page.getByRole("button", { name: "Project library", exact: true }).click();
await page.waitForSelector(".project-library");
await page.evaluate(() => document.querySelector("[data-conditional-hint='upgrades']")?.scrollIntoView({ block: "center" }));
await page.waitForTimeout(300);
found.upgradeHint = clean(await page.locator("[data-conditional-hint='upgrades']").innerText());
found.library = { sideways: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth) };
await page.screenshot({ path: join(out, "02-library-upgrades-line-phone.png") });
found.browserErrors = errors.map(clean);
writeFileSync(join(import.meta.dirname, "b14-phone-look.json"), JSON.stringify({ viewport: vp, found }, null, 2) + "\n");
console.log(JSON.stringify(found));
await context.close(); await browser.close();
