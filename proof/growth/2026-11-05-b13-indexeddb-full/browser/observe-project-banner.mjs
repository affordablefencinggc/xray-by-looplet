// Observation only (not part of the green or red evidence): what the project-record save banner says when localStorage is full.
// The earlier B-13 harness asserts the plain sentence for this banner but never reads it for raw exception text; this reads the whole banner, the header and the stored bytes.
//   node observe-project-banner.mjs <base url>
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { RAW, clean, fillLocal, freeLocal, newContext, openDrawing, openPage, squash, viewports } from "./lib.mjs";

const browserDir = dirname(fileURLToPath(import.meta.url)), packageDir = dirname(browserDir), repoRoot = join(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8126/";
const sha = (s) => createHash("sha256").update(s).digest("hex");
const git = (a) => { try { return execFileSync("git", a, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const out = { schema: "xray.b13.observe-project-banner/v1", baseUrl, startedAt: new Date().toISOString(), commit: git(["rev-parse", "HEAD"]), runs: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const ctx = await newContext(browser, vp, {});
  const page = await openPage(ctx, baseUrl, { name: "banner" });
  await openDrawing(page, `b13-banner-${vp.width}.svg`);
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1500);
  const jobBefore = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));
  const fill = await fillLocal(page);
  await page.getByPlaceholder("e.g. Boundary fence").fill("Item typed while storage is full");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByText("Project changes are not confirmed saved").first().waitFor({ timeout: 15000 });
  const banner = squash((await page.locator("[role=alert], [role=status]").allInnerTexts()).join(" | "));
  const header = squash(await page.locator(".project-identity small").innerText());
  const jobDuring = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));
  await page.getByText("Project changes are not confirmed saved").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const rel = `runs-observe/${vp.name}/project-banner-raw-detail.png`; mkdirSync(join(packageDir, dirname(rel)), { recursive: true });
  await page.screenshot({ path: join(packageDir, rel) });
  await freeLocal(page);
  out.runs.push({ viewport: vp.name, localStorageFull: !fill.anySlackLeft, header, banner, rawPatternInBanner: RAW.test(banner), storageKeyInBanner: /xray[.:]/.test(banner), storedProjectRecordUnchanged: jobBefore === jobDuring, storedProjectRecordSha256: sha(jobBefore ?? ""), capture: rel });
  console.log(`[${vp.name}] header "${header}" | banner: ${banner.slice(0, 500)} | raw pattern: ${RAW.test(banner)}`);
  await ctx.context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(browserDir, "observe-project-banner.json"), clean(JSON.stringify(out, null, 2)) + String.fromCharCode(10));
