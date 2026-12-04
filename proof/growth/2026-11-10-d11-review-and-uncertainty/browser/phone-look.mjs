// A LOOK, not evidence (global multi-view rule): the same screen as the D-11 journey at the multi-view-audit skill's phone 390x844 and tablet 820x1180 sizes,
// as plain headless viewports (the shared device frame cannot host this app headless). Opens the synthetic PDF in a fresh browser profile, presses
// Suggest names from page text (it renames nothing), scrolls the register to the suggestion lines and takes one capture per size. No Accept, Edit first,
// Ignore, save or download is pressed. It also notes whether the page scrolls sideways (document scrollWidth vs innerWidth).
//   node phone-look.mjs [<base url>] [--out <dir>]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { clean, repoRootOf, sha } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const argv = process.argv.slice(2), i = argv.indexOf("--out");
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8133/";
const outDir = resolve(i >= 0 ? argv[i + 1] : packageDir);
const pdf = "proof/growth/2026-11-10-d11-review-and-uncertainty/fixtures/synthetic-review-5-page.pdf";
const sizes = [{ name: "phone-390x844", width: 390, height: 844, isMobile: true, hasTouch: true }, { name: "tablet-820x1180", width: 820, height: 1180, isMobile: true, hasTouch: true }];
const result = { note: "look only, not part of the pinned proof", baseUrl, startedAt: new Date().toISOString(), looks: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const s of sizes) {
    const context = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: 1, isMobile: s.isMobile, hasTouch: s.hasTouch });
    const page = await context.newPage(), errors = []; page.setDefaultTimeout(60000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles(join(repoRoot, pdf));
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const st = useStudio.getState(); return st.activePlanBinary !== null && st.lastSavedJobRevision === st.job.revision; }, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    const register = page.locator('section[aria-label="Manage source sheets"]'); await register.waitFor({ timeout: 20000 });
    await register.getByRole("button", { name: "Suggest names from page text" }).click();
    await register.locator('[role="status"]', { hasText: "Nothing was renamed." }).waitFor({ timeout: 240000 });
    await register.locator('li[data-original-page="2"] .sheet-suggestion').evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(400);
    const widths = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth }));
    const lines = (await register.locator(".sheet-suggestion").allInnerTexts()).map((t) => clean(t).replace(/\s+/g, " "));
    const file = `runs-look/${s.name}/look-suggestions.png`, path = join(outDir, file); mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path });
    result.looks.push({ size: s.name, file, sha256: sha(bytes), widths, lines, errors: errors.map(clean) });
    console.log(`${s.name}: ${file}; scrollWidth ${widths.scrollWidth} vs innerWidth ${widths.innerWidth}; ${lines.length} suggestion lines; ${errors.length} page errors`);
    await context.close();
  }
} finally { await browser.close(); }
mkdirSync(join(outDir, "runs-look"), { recursive: true });
writeFileSync(join(outDir, "runs-look", "phone-look.json"), JSON.stringify(result, null, 2) + "\n");
