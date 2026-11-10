// Q-07, second slice: Checks > Evidence & exports now compares the design, its material register lines, the latest issued drawing set and issued quotes in numbers.
// Headless Chromium, real clicks, fresh profile per size (desktop 1280x800 and tablet 834x1112). One journey:
//   1. Design > Architectural workspace > Load demonstration: nothing synced, nothing issued, nothing quoted -> every part says "nothing to compare" in words.
//   2. Design > Materials & cost > Sync to project material register (a real confirmation click): the register agrees with the design to the cent.
//   3. Takeoff > Quantities & components > Project material takeoff: a design line's quantity is typed over by hand and saved (real edit form). The design's own sync button then says
//      "Material register already matches this design revision." while the check names the line with both numbers (the sync tests only the revision text).
//   4. Design > Drawing sheets > Issue a drawing set (Export issue PDF records the issue): the issued drawings agree with the model.
//   5. A wall is made taller (Design > Materials & cost > a Brickwork row > Wall height mm): the register lines are behind with numbers, and the issued drawings no longer match the model (elements changed, quantity lines then and now).
//   6. Sync again and issue again: the register agrees and the issued drawings agree.
//   7. An issued quote exists (made with the app's own price-book and quote functions in the page, NOT through the quote form) and a newer revision of its price book is added: the quote is named.
//   node consistency.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `consistency-red${tag ? "-" + tag : ""}.json` : "consistency.json");
const evidence = makeEvidence({ schema: "xray.q07.consistency/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/consistency.ts", "src/studio/ConsistencyPanel.tsx", "src/studio/ExportLogPanel.tsx", "src/studio/exportLog.css"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const m2 = (v) => Number(v).toFixed(2);

const panel = (page) => page.locator('section[aria-label="Drawing, model and quantity check"]');
const sec = (page, id) => panel(page).locator(`[data-consistency-section="${id}"]`);
const secText = async (page, id) => clean(await sec(page, id).innerText()).replace(/\s+/g, " ");
const openEvidence = async (page) => {
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click();
  await panel(page).locator("[data-consistency-headline]").waitFor({ timeout: 20000 }); await page.waitForTimeout(600);
};
const showPanel = async (page) => { await panel(page).evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); };
const openDesign = async (page) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1200);
};
const openMaterials = async (page) => { await page.getByRole("button", { name: "Materials & cost" }).click(); await page.locator("section.arch-assembly").waitFor(); await page.waitForTimeout(500); };
const syncRegister = async (page) => {
  await openDesign(page); await openMaterials(page);
  await page.getByRole("button", { name: "Sync to project material register" }).click();
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await page.getByText(/added, .* updated, .* retired/).first().waitFor({ timeout: 60000 });
  return clean(await page.getByText(/added, .* updated, .* retired/).first().innerText());
};
const issueDrawingSet = async (page, purpose) => {
  await openDesign(page);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByText(/^Issue a drawing set/).first().click(); await page.waitForTimeout(600);
  const issue = page.locator("details", { hasText: "Issue purpose" }).last();
  await issue.locator('input[type="checkbox"]').first().check();
  const box = issue.locator(".arch-issue-purpose-input"); await box.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(purpose);
  await page.getByRole("button", { name: "Review issue" }).click();
  const review = page.locator('[aria-label="Review drawing issue"]'); await review.waitFor();
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 90000 }), review.getByRole("button", { name: "Export issue PDF" }).click()]);
  await download.path(); await page.waitForTimeout(1500);
};

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await openDesign(page);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);

      // 1. Nothing synced, issued or quoted.
      await openEvidence(page);
      let reg = await secText(page, "register"), drw = await secText(page, "drawings"), quo = await secText(page, "quotes");
      note("nothing-is-synced-and-it-says-so", reg, /None of the design's 9 quantity lines \(\d+\.\d\d m2\) is in the material register yet\. Nothing is out of step; sync from Design/.test(reg));
      note("nothing-is-issued-and-nothing-is-quoted", drw + " || " + quo, /No drawing set has been issued from the saved design yet/.test(drw) && /No quote has been issued from this project's price books yet/.test(quo));
      await showPanel(page);
      await shot(page, vp.name, "01-nothing-to-compare.png", "demonstration design, nothing synced, issued or quoted: each part says there is nothing to compare", panel(page));

      // 2. Sync: the register agrees to the cent.
      const synced = await syncRegister(page);
      note("the-sync-adds-nine-lines", synced, /^9 added, 0 updated, 0 retired\./.test(synced));
      await openEvidence(page);
      reg = await secText(page, "register");
      const agree = /Design revision (\d+) and the material register agree: 9 lines, (\d+\.\d\d) m2 in the design and (\d+\.\d\d) m2 in the register\./.exec(reg);
      note("after-the-sync-design-and-register-agree", reg, !!agree && agree[2] === agree[3] && (await sec(page, "register").getAttribute("data-consistency-status")) === "agree");
      await showPanel(page);
      await shot(page, vp.name, "02-register-agrees.png", "after the sync the nine register lines agree with the design to the cent", panel(page));

      // 3. A design line's quantity is typed over by hand (real edit form).
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Quantities & components", exact: true }).click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Project material takeoff", exact: true }).click(); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: /^Edit DES-/ }).first().click(); await page.waitForTimeout(800);
      const quantity = page.getByLabel("Quantity", { exact: true });
      const before = Number(await quantity.inputValue()), typed = Math.round(before) + 2;
      await quantity.fill(String(typed));
      await page.getByRole("button", { name: "Save physical material" }).click(); await page.waitForTimeout(1500);
      await openDesign(page); await openMaterials(page);
      await page.getByRole("button", { name: "Sync to project material register" }).click(); await page.waitForTimeout(1500);
      const syncSays = clean(await page.locator("[role=status].arch-note").first().innerText());
      note("the-designs-own-sync-calls-the-edited-register-matching", syncSays, /Material register already matches this design revision\./.test(syncSays));
      await page.locator("[role=status].arch-note").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await shot(page, vp.name, "03-the-sync-says-it-matches.png", "the design's own sync button says the register already matches, after one quantity was typed over");
      await openEvidence(page);
      reg = await secText(page, "register");
      const edited = await sec(page, "register").locator('[data-consistency-finding="register-edited"]').allInnerTexts();
      note("the-check-names-the-edited-line-with-both-numbers", clean(edited.join(" | ")) + " || " + reg.slice(0, 160),
        edited.length === 1 && new RegExp(`Register line "[^"]+" says ${m2(typed)} m2, but its own calculation records ${m2(before)} m2 from design revision \\d+ and the design still computes ${m2(before)} m2: the quantity was edited by hand after the sync\\. Syncing will not correct it`).test(clean(edited[0]))
        && /1 disagreement between the design and the material register/.test(reg));
      await showPanel(page);
      await shot(page, vp.name, "04-the-check-names-the-edited-line.png", "the check names the edited register line with the number typed, the number the sync recorded and the number the design computes", panel(page));

      // 4. Issue a drawing set: the issued drawings agree with the model.
      await issueDrawingSet(page, "For tender");
      await openEvidence(page);
      drw = await secText(page, "drawings");
      note("the-issued-drawings-agree-with-the-model", drw, /Issue "For tender" \(design revision A, issued 20\d\d-\d\d-\d\d\) was made at model revision \d+; the model is now revision \d+ but its geometry is unchanged, so the sheets still show the model\./.test(drw) && (await sec(page, "drawings").getAttribute("data-consistency-status")) === "agree");
      await showPanel(page);
      await shot(page, vp.name, "05-issued-drawings-agree.png", "the issued drawing set still shows the model: recording the issue moved the revision on, but no element changed", panel(page));

      // 5. A wall is made taller: the register lines are behind and the issued drawings no longer match the model.
      await openDesign(page); await openMaterials(page);
      const row = page.locator(".arch-table-scroll tbody tr").filter({ hasText: "Brickwork" }).first();
      await row.scrollIntoViewIfNeeded(); await row.click();
      const height = page.getByLabel("Wall height mm").first();
      await height.waitFor(); await height.scrollIntoViewIfNeeded(); await height.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("3000"); await page.keyboard.press("Tab"); await page.waitForTimeout(800);
      await openEvidence(page);
      reg = await secText(page, "register"); drw = await secText(page, "drawings");
      const behind = await sec(page, "register").locator('[data-consistency-finding="register-behind"]').allInnerTexts();
      note("the-register-lines-are-behind-with-numbers", clean(behind.join(" | ")) || reg.slice(0, 200),
        behind.length >= 1 && behind.every((t) => /^Register line "[^"]+" holds \d+\.\d\d m2 from design revision \d+; the design is now revision \d+ and computes \d+\.\d\d m2 for it \(\d+\.\d\d m2 more\)\. Sync the register again before pricing from it\.$/.test(clean(t))));
      note("the-issued-drawings-no-longer-match-the-model", drw,
        /Issue "For tender" \(design revision A, model revision \d+, issued 20\d\d-\d\d-\d\d\) does not match the model any more \(now revision \d+\)\. The sheets show \d+\.\d\d m2 of quantity lines; the model now has \d+\.\d\d m2: 1 element changed, 0 added, 0 removed\. Largest change: "[^"]+" \d+\.\d\d -> \d+\.\d\d m2 \(\+\d+\.\d\d\)\. Issue a new drawing set before sending these sheets\./.test(drw));
      await showPanel(page);
      await shot(page, vp.name, "06-register-behind-and-drawings-behind.png", "after a wall is made taller: the register lines are behind and the issued drawings no longer match the model, each with its numbers", panel(page));

      // 6. Sync again and issue again: everything agrees.
      await syncRegister(page);
      await issueDrawingSet(page, "Reissue after the height change");
      await openEvidence(page);
      reg = await secText(page, "register"); drw = await secText(page, "drawings");
      const headline = clean(await panel(page).locator("[data-consistency-headline]").innerText());
      note("after-the-sync-and-a-new-issue-the-register-and-the-drawings-agree", reg.slice(0, 200) + " || " + drw.slice(0, 200),
        /material register agree: 9 lines/.test(reg) && /Issue "Reissue after the height change" .* its geometry is unchanged, so the sheets still show the model/.test(drw) && /^Nothing found out of step between the saved records\./.test(headline));
      await showPanel(page);
      await shot(page, vp.name, "07-everything-agrees-again.png", "after a new sync and a new issue the register and the issued drawings agree", panel(page));

      // 7. An issued quote and a newer revision of its price book (made with the app's own functions in the page, not through the quote form).
      const made = await page.evaluate(async () => {
        const pb = await import("/src/studio/pricing/priceBooks.ts"), qp = await import("/src/studio/pricing/quotePdf.ts"), st = await import("/src/studio/store.ts");
        const jobId = st.useStudio.getState().job.id, now = new Date();
        const rates = (effectiveDate, rate) => ({ metadata: { supplier: "Synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate, sourceReference: "Synthetic fixture" },
          source: { fileName: "synthetic-rates.csv", sizeBytes: 100, sha256: "c".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
          rows: [{ sourceLine: 2, stockCode: "SYN-1", description: "Synthetic post", unit: "ea", rate }] });
        // Each step is saved on its own, as the app saves them: the saved revision moves on by one each time.
        const step = (make) => { const session = pb.readBrowserPriceBooks(jobId); const saved = pb.persistPriceBooks(localStorage, session, make(session.value)); return saved.value; };
        let lib = step((v) => pb.appendPriceBookRevision(v, rates("2026-09-23", 18.5), "Synthetic rates", null));
        const bookId = lib.books[0].id;
        lib = step((v) => pb.addPricedLine(v, bookId, 1, 2, "10"));
        lib = step((v) => qp.issueQuote(v, { from: "Synthetic Builder", customer: "Synthetic customer", siteAddress: "1 Synthetic Street", reference: "Q-SYN-1", validDays: 30, notes: "" }, null, now));
        return { reference: lib.issuedQuotes[0].reference, issued: lib.issuedQuotes[0].issue.issuedAt.slice(0, 10) };
      });
      await openEvidence(page);
      quo = await secText(page, "quotes");
      note("a-quote-priced-from-the-latest-book-agrees", quo, /1 issued quote was priced from the latest revision of every price book it used\./.test(quo));
      await page.evaluate(async () => {
        const pb = await import("/src/studio/pricing/priceBooks.ts"), st = await import("/src/studio/store.ts");
        const jobId = st.useStudio.getState().job.id, session = pb.readBrowserPriceBooks(jobId);
        const rates = { metadata: { supplier: "Synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-01", sourceReference: "Synthetic fixture" },
          source: { fileName: "synthetic-rates-2.csv", sizeBytes: 100, sha256: "d".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
          rows: [{ sourceLine: 2, stockCode: "SYN-1", description: "Synthetic post", unit: "ea", rate: 21 }] };
        const next = pb.appendPriceBookRevision(session.value, rates, "Synthetic rates", session.value.books[0].id);
        const saved = pb.persistPriceBooks(localStorage, session, next); if (saved.error) throw Error(saved.error);
      });
      await page.waitForTimeout(3600); // the open panel re-reads the saved records by itself every 2.5 seconds
      quo = await secText(page, "quotes");
      note("a-newer-price-book-revision-names-the-quote", `${made.reference} issued ${made.issued} || ${quo}`,
        /Quote "Q-SYN-1" \(issued 20\d\d-\d\d-\d\d\) was priced from "Synthetic rates" revision 1; revision 2 now exists \(effective 2026-10-01\)\. Check whether the rates changed before sending the quote again\./.test(quo));
      await showPanel(page);
      await shot(page, vp.name, "08-quote-behind-its-price-book.png", "a quote priced from revision 1 of a price book that now has revision 2", panel(page));

      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) { await showPanel(page).catch(() => {}); await shot(page, vp.name, "99-state-at-the-failing-check.png", "what the page showed at the check that failed").catch(() => {}); }
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 900)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Consistency red run failed as expected: ${evidence.failure}` : "Consistency red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Consistency PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
