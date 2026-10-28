// P-06: a quoted-only price is its own state. Headless Chromium, real clicks and keys, both sizes, fresh profile. A synthetic material register is
// committed in the page from the public BOM contract fixture (engine/fixtures/bom-contract, as the E-05 proof does; the register only exists in
// memory). Estimate > Price from material register: CB-SHEET is saved as "Price only on a supplier quote" and CB-POST-END as "No price", each with a
// reason typed. The summary counts them apart and the stored no-rate records say which is which.
//   node p06-quoted-only.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `p06-red${tag ? "-" + tag : ""}.json` : "p06.json");
const fixtures = { bomRequest: "engine/fixtures/bom-contract/colorbond.request.json", bomResponse: "engine/fixtures/bom-contract/colorbond.response.json" };
const evidence = makeEvidence({ schema: "xray.p06.quoted-only/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures,
  sourcePaths: ["src/studio/pricing/bomPricing.ts", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/quoteRecord.ts", "src/studio/pricing/quotePdf.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const request = JSON.parse(readFileSync(join(repoRoot, fixtures.bomRequest), "utf8")), response = JSON.parse(readFileSync(join(repoRoot, fixtures.bomResponse), "utf8"));

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      const seeded = await page.evaluate(async ({ request, response }) => {
        const { useStudio } = await import("/src/studio/store.ts"); const { createBomState } = await import("/src/studio/bomState.ts"); const { createDefaultJob } = await import("/src/studio/domain.ts");
        const t0 = "2026-10-22T00:00:00.000Z";
        const job = { ...createDefaultJob(t0), id: request.job.id, revision: request.job.revision, activeDocumentId: request.document.id,
          documents: [{ id: request.document.id, name: request.document.name, kind: request.document.kind, importedAt: t0, pageCount: 1, sha256: request.document.sha256, source: "web" }] };
        useStudio.setState({ job, bomState: createBomState(job.id) });
        useStudio.getState().beginBomGeneration(request, t0);
        return { ok: useStudio.getState().completeBomGeneration(response, "2026-10-22T00:00:01.000Z").ok, jobId: job.id };
      }, { request, response });
      note("the-synthetic-material-register-is-committed", JSON.stringify(seeded), seeded.ok === true);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      const bom = page.locator('[aria-label="Price from material register"]'); await bom.waitFor({ timeout: 60000 }); await bom.scrollIntoViewIfNeeded();
      for (const [key, kind, reason] of [["CB-SHEET", "quoted-only", "Supplier prices sheets only on a written quote"], ["CB-POST-END", "no-rate", "Client supplying end posts"]]) {
        const row = bom.locator(`tr[data-bom-key="${key}"]`);
        await chooseByKeyboard(row.getByLabel(`Why ${key} is not priced`), kind);
        await typeText(row.getByLabel(`No-rate reason for ${key}`), reason);
        await row.getByRole("button", { name: "Save" }).click();
        await page.waitForTimeout(900);
      }
      const summary = clean(await bom.locator("p").first().innerText());
      note("the-summary-counts-quoted-only-apart-from-no-price", summary, /1 with a no-rate reason \| 1 priced only on a supplier quote \|/.test(summary.replace(/\?/g, "|")) || /1 with a no-rate reason . 1 priced only on a supplier quote ./.test(summary));
      const stored = await page.evaluate(async (id) => { const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts"); return (readBrowserPriceBooks(id).value.bomNoRates ?? []).map((n) => [n.key, n.kind ?? null, n.reason]); }, seeded.jobId);
      note("the-stored-records-say-which-is-which", JSON.stringify(stored), JSON.stringify(stored.sort()) === JSON.stringify([["CB-POST-END", null, "Client supplying end posts"], ["CB-SHEET", "quoted-only", "Supplier prices sheets only on a written quote"]]));
      const sheetKind = await bom.locator('tr[data-bom-key="CB-SHEET"]').getByLabel("Why CB-SHEET is not priced").inputValue();
      note("the-row-shows-its-choice-after-saving", sheetKind, sheetKind === "quoted-only");
      await bom.locator('tr[data-bom-key="CB-SHEET"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await shot(page, vp.name, "01-quoted-only-row.png", "Price from material register: CB-SHEET saved as Price only on a supplier quote with its reason");
      await bom.locator("p").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await shot(page, vp.name, "02-summary-counts.png", "the summary counts 1 with a no-rate reason and 1 priced only on a supplier quote");
      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 600)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `P-06 red run failed as expected: ${evidence.failure}` : "P-06 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`P-06 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
