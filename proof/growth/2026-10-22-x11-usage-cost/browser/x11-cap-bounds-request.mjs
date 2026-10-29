// Pricing-rows copy (2026-10-29, w-assistant) of proof/growth/2026-10-29-assistant-x11/browser/x11-cap-bounds-request.mjs, so this row's commit-pinned verifier reads its newest journey from this package. Outputs go to this package. One change: before capture 01 the cap box is scrolled back into view (Tab had moved the settings to the next field, so at 834x1112 the typed cap was off screen).
// X-11: provider usage is capped per operation, the first request of a task included. At 1280x800 and 834x1112, real pointer and
// keyboard events, a scripted stand-in provider behind the app's own route (no live model):
//   1. a probe task with no cap: the harness measures the first request the app sends (its contents and declarations, plus the
//      operating manual the server adds), to choose a cap that will bind the first request's answer;
//   2. the cap is typed in Assistant settings > Execution limits;
//   3. task A: the first request is sent with an output limit no larger than what the cap leaves after its estimated input (checked
//      against the request the provider received and against the task record's usage-cap-bound event); the stand-in reports a large
//      usage for that first response; the second request, which would leave too little of the cap, is not sent, and the chat and the
//      task record say why in numbers.
// The stand-in counts every request it receives. Expectations come from the bodies the stand-in received and the exported task record.
//   node x11-cap-bounds-request.mjs [--base=...] [--expect-red] [--tag=name]
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { boot, call, clean, conclude, currentPacketId, eachViewport, finish, hasToolResult, idle, installProvider, makeEvidence, openAssistant, openSettings, repoRootOf, send, settleTask, shotWriter, startApp, turnOffDeveloperReview, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `x11-cap-bounds-request-red${tag ? "-" + tag : ""}.json` : "x11-cap-bounds-request.json");
const evidence = makeEvidence({ schema: "xray.x11.cap-bounds-request/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/usageCost.ts", "src/studio/assistant/workPacketRuntime.ts", "src/studio/assistant/useAssistantChat.ts", "src/studio/assistant/ExecutionSettings.tsx", "src/lib/minimaxAi.server.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.provider = "scripted stand-in behind /api/minimax-ai (no live model)";
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const plan = { usages: [] };
    const { turns } = await installProvider(page, {
      usage: () => plan.usages.shift() ?? { totalTokens: 10 },
      decide: ({ body, jobId }) => (!hasToolResult(body) ? call("read_workflow_route", { expectedJobId: jobId, workflow: "discussion" }) : null),
    });
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    const manualChars = await page.evaluate(async () => (await import("/src/studio/assistant/contract.ts")).ASSISTANT_SYSTEM_INSTRUCTION.length);
    /** The harness's own estimate of a request's input: characters of its text, calls, results and declarations, plus the manual, over four. */
    const estimate = (body) => {
      let chars = manualChars + JSON.stringify(body.declarations ?? []).length;
      for (const c of body.contents) for (const p of c.parts) chars += (p.text?.length ?? 0) + (p.thoughtSignature?.length ?? 0) + (p.functionCall ? JSON.stringify(p.functionCall).length : 0) + (p.functionResponse ? JSON.stringify(p.functionResponse).length : 0);
      return Math.ceil(chars / 4);
    };
    const exportRecord = async (name) => {
      const d = page.locator("details.assistant-work-packet"); if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
      const path = join(packageDir, (red ? `runs-red-${tag || "x"}` : "runs") + "/" + vp.name + "/" + name); mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      if (await d.evaluate((el) => el.open)) await d.locator("summary").click();
      return JSON.parse(readFileSync(path, "utf8"));
    };
    const operate = async (prompt, usages) => { plan.usages = [...usages]; const before = turns.length, previous = await currentPacketId(page); await send(page, prompt); await settleTask(page, previous); await idle(page, 600); return turns.slice(before); };

    // 1. Probe with no cap: what the first request of a task costs, by the harness's own count.
    const probe = await operate("Explain what the Overview pane is for", [{ totalTokens: 900, inputTokens: 800, outputTokens: 100 }, { totalTokens: 900 }]);
    const probeEstimate = estimate(probe[0]);
    step("with-no-cap-the-request-keeps-its-own-output-limit", `first request output limit ${probe[0].execution?.maxOutputTokens}; estimated input ${probeEstimate}`, probe.length === 2 && probe[0].execution?.maxOutputTokens === 32768);
    // A cap that leaves room for an answer of about 4,000 tokens after the first request's input.
    const cap = Math.ceil((probeEstimate + 4000) / 1000) * 1000;
    evidence.cap = cap;

    // 2. The cap, typed in the settings.
    await openSettings(page);
    const capBox = page.locator('[aria-label="Reported token cap"]');
    await capBox.scrollIntoViewIfNeeded();
    const field = capBox.getByLabel("Reported token cap per task", { exact: true });
    await field.click(); await field.fill(String(cap)); await page.keyboard.press("Tab");
    step("the-cap-is-saved", clean(await capBox.innerText()), clean(await capBox.innerText()).includes(`reported ${cap.toLocaleString("en-US")} tokens`));
    await capBox.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
    await shot(page, vp.name, "01-cap-set.png", `the cap on reported tokens set to ${cap.toLocaleString("en-US")}`);
    await openSettings(page);

    // 3. Task A: the first response reports most of the cap; the second request would leave too little and is not sent.
    const reported = cap - 2000;
    const sent = await operate("Explain what the Sheets pane is for", [{ totalTokens: reported, inputTokens: reported - 1000, outputTokens: 1000 }, { totalTokens: 10 }]);
    const first = sent[0], firstEstimate = first ? estimate(first) : null, limit = first?.execution?.maxOutputTokens;
    step("only-the-first-request-is-sent", `${sent.length} provider request(s)`, sent.length === 1);
    step("the-first-request-is-bounded-to-the-cap", `output limit ${limit}; harness estimate of its input ${firstEstimate}; cap ${cap}`, typeof limit === "number" && limit < 32768 && limit + firstEstimate <= cap + Math.ceil(cap * 0.02));
    const record = await exportRecord("task-a.json");
    const bound = record.events.find((e) => e.kind === "usage-cap-bound"), stop = record.events.find((e) => e.kind === "usage-cap-reached");
    step("the-bound-is-in-the-task-record", JSON.stringify(bound?.payload), !!bound && bound.payload.cap === cap && bound.payload.maxOutputTokens === limit && bound.payload.estimatedInputTokens + limit === cap
      && Math.abs(bound.payload.estimatedInputTokens - firstEstimate) <= Math.ceil(firstEstimate * 0.02));
    step("the-refusal-is-in-the-task-record", JSON.stringify(stop?.payload), !!stop && stop.payload.cap === cap && stop.payload.reportedTokens === reported && stop.payload.modelRequestSent === false);
    const shown = clean(await page.locator(".assistant-chat-error").last().innerText());
    step("the-chat-says-why-in-numbers", shown, /Stopped before the next provider request: this request is estimated at [\d,]+ input tokens; with the [\d,]+ tokens the provider has already reported for this task/.test(shown) && shown.includes(`your cap of ${cap.toLocaleString("en-US")}`));
    await page.locator(".assistant-chat-error").last().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "02-second-request-not-sent.png", "the second request would leave too little of the cap: it is not sent and the chat says why");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-11", red, failure, evidence });
