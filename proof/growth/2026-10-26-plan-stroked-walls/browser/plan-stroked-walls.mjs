// Topic 4, wave 1: a sheet that draws its walls as single lines has no wall thickness to read, so the app asks for one and builds the 3D model from the lines.
// Synthetic plans only (the plan-coverage generator: the same house drawn with single stroked lines, 6 pt and 0.5 pt, and with solid black walls for the control).
// Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, real clicks and typing, the pointer-lock guard in boot().
//   node plan-stroked-walls.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-stroked-walls-red${tag ? "-" + tag : ""}.json` : "plan-stroked-walls.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.stroked-walls/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "engine/python/xray/plan_trace_protocol.py", "engine/python/xray/source_wireframe.py", "src/studio/LiveWireframeViewer.tsx", "src/studio/planTrace.ts", "src/studio/WallThicknessForm.tsx", "src/lib/planTrace.server.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const PLANS = {
  heavy: { name: "Single-Lines-6pt.pdf", variant: { style: "stroke", strokePt: 6 } },
  hair: { name: "Single-Lines-Hairline.pdf", variant: { style: "stroke", strokePt: 0.5 } },
  solid: { name: "Solid-Black-Walls.pdf", variant: { style: "fill" } },
};

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house, walls as single lines", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };

    /** A fresh profile with one of the plans open in Visualise > Existing building visualisation, the trace settled. Returns the page and the trace requests seen. */
    const open = async (plan) => {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      const requests = [];
      page.on("request", (request) => { if (request.url().endsWith("/api/plan-trace")) { try { requests.push(JSON.parse(request.postData() ?? "{}")); } catch { requests.push({}); } } });
      await openDrawing(page, plan.name, "application/pdf", pdfFor(plan.variant), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.waitForTimeout(1200);
      return { context, page, requests };
    };
    /** Waits for the trace request to go out (the viewer starts it after a short delay), then for the trace to finish. */
    const settleAfter = async (page, requests, count) => { for (let i = 0; i < 100 && requests.length < count; i++) await page.waitForTimeout(100); await settle(page); };
    const settle = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 }).then(() => page.waitForTimeout(1500));
    const text = async (page) => clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");

    // ---- A control: a plan that reads on its own is not asked anything ----
    { const { context, page, requests } = await open(PLANS.solid);
      const t = await text(page);
      note("a-plan-that-reads-on-its-own-is-not-asked-for-a-thickness", `asks: ${await page.getByTestId("live-trace-thickness-ask").count()}; text: ${(/Sheet \d+ \| \d+ wall runs[^|]*/.exec(t) ?? [t.slice(0, 80)])[0]}`, (await page.getByTestId("live-trace-thickness-ask").count()) === 0 && /8 wall runs/.test(t) && requests.every((r) => !("wallThicknessMm" in r)));
      await context.close(); }

    // ---- Single lines at a drawn weight: the app asks, suggests the weight, and refuses an unusable figure without calling the engine ----
    { const { context, page, requests } = await open(PLANS.heavy);
      const ask = page.getByTestId("live-trace-thickness-ask");
      note("single-lines-make-the-app-ask-how-thick-the-walls-are", `ask shown: ${await ask.count()}; requests so far: ${requests.length}`, (await ask.count()) === 1 && requests.length === 1);
      const askText = clean(await ask.innerText()).replace(/\s+/g, " ");
      note("the-question-says-why-and-offers-the-drawn-weight-to-check", `ask text: ${askText.slice(0, 260)}`, /How thick are the walls\?/.test(askText) && /single lines, which do not say/.test(askText) && /drawn about 212 mm wide at the sheet's scale/.test(askText) && /so check it/.test(askText));
      const input = ask.getByLabel(/Wall thickness \(mm\)/);
      note("the-field-starts-at-the-suggestion-and-no-model-is-built-yet", `field: ${await input.inputValue()}; model canvas: ${await page.locator("section.live-wireframe canvas").count()}`, (await input.inputValue()) === "212" && (await page.locator("section.live-wireframe canvas").count()) === 0);
      await shot(page, vp.name, "01-the-question.png", "Single-line walls: the app asks how thick the walls are and offers the drawn line weight to check");
      await input.fill("30"); await ask.getByRole("button", { name: "Build 3D from these lines" }).click(); await page.waitForTimeout(600);
      const refused = clean(await ask.locator('[role="alert"]').innerText().catch(() => ""));
      note("a-thickness-the-reader-cannot-use-is-refused-in-words-and-nothing-is-sent", `alert: ${refused}; requests: ${requests.length}`, /Enter a thickness from 60 to 400 mm/.test(refused) && requests.length === 1);
      await shot(page, vp.name, "02-an-unusable-thickness-is-refused.png", "30 mm is refused in words and no request is made");
      await input.fill("150"); await ask.getByRole("button", { name: "Build 3D from these lines" }).click(); await settleAfter(page, requests, 2);
      const built = await text(page);
      note("with-a-typed-thickness-the-model-is-built-from-the-lines", `status: ${(/Sheet \d+ \| \d+ wall runs[^|]*\|[^|]*/.exec(built) ?? [built.slice(0, 100)])[0]}; request thickness: ${requests.at(-1)?.wallThicknessMm}`, /8 wall runs \| 3 openings/.test(built) && requests.length === 2 && requests.at(-1).wallThicknessMm === 150);
      note("the-question-is-gone-and-the-model-says-what-it-rests-on", `note: ${clean(await page.getByTestId("live-trace-stroked-note").innerText().catch(() => "none"))}; ask still shown: ${await ask.count()}`, (await ask.count()) === 0 && /Built from single lines with the 150 mm wall thickness you typed/.test(clean(await page.getByTestId("live-trace-stroked-note").innerText().catch(() => ""))));
      await shot(page, vp.name, "03-model-built-from-single-lines.png", "The 3D model built from the single lines with the 150 mm the person typed, and the note that says so");
      const change = page.getByTestId("live-trace-thickness-change");
      await change.getByLabel(/Wall thickness \(mm\)/).fill("250"); await change.getByRole("button", { name: "Rebuild with this thickness" }).click(); await settleAfter(page, requests, 3);
      const rebuilt = await text(page);
      note("the-thickness-can-be-changed-and-the-model-is-rebuilt-with-it", `request thickness: ${requests.at(-1)?.wallThicknessMm}; note: ${clean(await page.getByTestId("live-trace-stroked-note").innerText().catch(() => "none")).slice(0, 80)}; ${(/\d+ wall runs \| \d+ openings/.exec(rebuilt) ?? ["?"])[0]}`,
        requests.length === 3 && requests.at(-1).wallThicknessMm === 250 && /8 wall runs \| 3 openings/.test(rebuilt) && /with the 250 mm wall thickness/.test(clean(await page.getByTestId("live-trace-stroked-note").innerText().catch(() => ""))));
      await shot(page, vp.name, "04-thickness-changed-and-rebuilt.png", "The thickness changed to 250 mm and the model rebuilt from the same lines");
      await context.close(); }

    // ---- Hairlines: the drawn weight says nothing, so nothing is suggested ----
    { const { context, page } = await open(PLANS.hair);
      const ask = page.getByTestId("live-trace-thickness-ask");
      const askText = clean(await ask.innerText()).replace(/\s+/g, " ");
      note("hairlines-offer-no-thickness-and-say-so", `ask text: ${askText.slice(0, 230)}; field: "${await ask.getByLabel(/Wall thickness \(mm\)/).inputValue()}"`, /hairlines or very heavy, so they do not say how thick the walls are/.test(askText) && (await ask.getByLabel(/Wall thickness \(mm\)/).inputValue()) === "");
      await shot(page, vp.name, "05-hairlines-no-suggestion.png", "Hairline walls: nothing is suggested and the field is empty");
      await context.close(); }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Stroked walls red run failed as expected: ${evidence.failure}` : "Stroked walls red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Stroked walls PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
