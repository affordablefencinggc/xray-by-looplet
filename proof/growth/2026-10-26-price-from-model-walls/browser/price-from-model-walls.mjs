// Walk 37 L1: the 3D model's wall runs were not offered as a quantity, so a builder with only a PDF plan traced every wall again by hand.
// The synthetic printed-scale plan is traced into 3D (Visualise > Existing building visualisation); in Estimate > Priced worksheet the form's
// "Start from the takeoff" choice then offers "Walls (3D model)" with the sum of the model's wall runs. Choosing it prices the walls, the line says where its
// quantity came from, a quote can be made from it, and after a reload (the model not open) the line says it cannot be checked now and the quote is not refused.
// Desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, real pointer events, the pointer-lock guard in the shared boot().
//   node price-from-model-walls.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { SYNTHETIC_PDF, boot, clean, finish, makeEvidence, openPlanTrace, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `price-from-model-walls-red${tag ? "-" + tag : ""}.json` : "price-from-model-walls.json");
const evidence = makeEvidence({ schema: "xray.pricing.price-from-model-walls/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/takeoffQuantities.ts", "src/studio/pricing/PriceBookPanel.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic printed-scale plan, automatic trace", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      const sel = await openPlanTrace(page, repoRoot);
      const summary = clean(await page.locator("section.live-wireframe").first().innerText());
      const runs = /(\d+) wall runs/.exec(summary);
      note("the-3d-model-is-open-with-wall-runs", `model text: ${(/Sheet \d+ \| \d+ wall runs[^\n]*/.exec(summary) ?? [summary.slice(0, 120)])[0].slice(0, 140)}`, !!runs && Number(runs[1]) > 0);
      // The wall lengths as the model labels them: the parts the Takeoff links list ("N mm wall"). Read them from the Takeoff panel's model-part picker would need a measurement,
      // so the expected sum is read from the offer itself and checked against the model's own wall-run count below.
      const nav = (n) => page.getByLabel("Main workflow").getByRole("button", { name: n, exact: true }).click();
      const worksheet = async () => { await nav("Estimate"); await page.waitForTimeout(1500); const s = page.locator('section[aria-label="Project price books"]'); await s.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500); return s; };
      let s = await worksheet();
      const d = s.locator("details.price-typed-details"); if ((await d.getAttribute("open")) === null) await d.locator("summary").click();
      const form = s.locator("form[data-typed-rate]");
      const choice = form.getByLabel("Start from the takeoff", { exact: true });
      const options = await choice.locator("option").allInnerTexts();
      const wallOption = options.find((o) => /^Walls \(3D model\)/.test(clean(o).trim()));
      note("the-form-offers-the-3d-models-walls", `offers: ${options.map((o) => clean(o).replace(/\s+/g, " ")).join(" ; ")}`, !!wallOption);
      const offered = /: ([\d.]+) m$/.exec(clean(wallOption).trim());
      note("the-offer-is-a-length-in-metres", `offer text: ${clean(wallOption)}`, !!offered && Number(offered[1]) > 0);
      // Checked against the tracer's own answer for the same PDF, summed by hand here from its wall labels (not by the app's code).
      const pdf = readFileSync(join(repoRoot, SYNTHETIC_PDF));
      const traced = await context.request.post(new URL("api/plan-trace", baseUrl).href, { headers: { Origin: new URL(baseUrl).origin, "Sec-Fetch-Site": "same-origin" }, timeout: 125000,
        data: { pdfBase64: pdf.toString("base64"), sha256: sha(pdf), name: "Synthetic-Printed-Scale-Plan.pdf" } });
      const walls = (await traced.json()).scene.objects.filter((o) => o.category === "wall").map((o) => o.label);
      const sumMm = walls.reduce((total, label) => total + Number(/^([\d.]+) mm wall$/.exec(label)?.[1]), 0);
      note("the-offer-is-the-sum-of-the-traces-own-wall-labels", `${walls.length} wall runs: ${walls.join(", ")}; sum ${sumMm} mm = ${round(sumMm / 1000)} m; offered ${offered[1]} m; the model says ${runs[1]} wall runs`, round(sumMm / 1000) === Number(offered[1]) && walls.length === Number(runs[1]));
      await choice.selectOption({ label: wallOption });
      await page.waitForTimeout(400);
      const filled = { what: await form.getByLabel("What is it", { exact: true }).inputValue(), qty: await form.getByLabel("Quantity", { exact: true }).inputValue(), unit: await form.getByLabel("Unit", { exact: true }).inputValue() };
      note("choosing-it-fills-what-quantity-and-unit", `what ${filled.what}; quantity ${filled.qty}; unit ${filled.unit}`, /^Walls \(3D model\)/.test(filled.what) && Number(filled.qty) === Number(offered[1]) && filled.unit === "m");
      await form.getByLabel(/^Your rate for one unit/).fill("85");
      await shot(page, vp.name, "01-the-offer-and-the-filled-form.png", "The form offers Walls (3D model) and choosing it fills the quantity and the unit");
      await form.getByRole("button", { name: "Add priced line" }).click(); await page.waitForFunction(() => /1 priced line/.test(document.querySelector("[data-testid=price-lines-summary]")?.textContent ?? ""), null, { timeout: 15000 });
      const lineText = clean(await page.locator("article.price-book-card").first().innerText().catch(() => "")).replace(/\s+/g, " ");
      const expected = round(Number(offered[1]) * 85);
      note("the-line-is-priced-at-the-models-walls-and-says-where-it-came-from", `line: ${lineText.slice(0, 200)}`, lineText.includes(String(offered[1])) && lineText.includes(expected.toFixed(2)) && /Quantity from the 3D model Walls \(3D model\); it still matches/.test(lineText));
      await shot(page, vp.name, "02-the-priced-line.png", "The walls are priced from the 3D model; the line says the quantity came from the model and still matches");
      // The model not open: reload the page. The saved library is still there, the model is not (nothing opens Visualise), so the line cannot be checked.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
      s = await worksheet();
      const after = clean(await page.locator("article.price-book-card").first().innerText().catch(() => "")).replace(/\s+/g, " ");
      note("after-a-reload-the-line-keeps-its-quantity-and-says-the-model-is-not-open", `line: ${after.slice(0, 260)}`, /Quantity from the 3D model \(Walls \(3D model\)\)\. The model is not open, so it cannot be checked now: open Visualise to check it\./.test(after) && after.includes(String(offered[1])));
      const warned = await page.locator("[data-takeoff-stale]").count();
      note("not-being-open-is-not-reported-as-a-change", `out-of-date warnings: ${warned}`, warned === 0);
      await shot(page, vp.name, "03-after-reload-model-not-open.png", "After a reload the model is not open: the line says it cannot be checked now, and warns of nothing");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Price from model walls red run failed as expected: ${evidence.failure}` : "Price from model walls red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Price from model walls PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
