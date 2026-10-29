// Pricing-rows copy (2026-10-29, w-assistant) of proof/growth/2026-10-29-assistant-review-7-10/browser/x11-input-bound.mjs, so this row's commit-pinned verifier reads its newest journey from this package. Outputs go to this package. Nothing else changed.
// X-11, review finding 10: the usage cap holds against what the provider counts. The review's input: the app estimated a request's
// input at 26,544 tokens (characters / 4) and let the answer use the rest of a 30,000 cap; a provider that counts 26,545 and writes
// the whole answer reports 30,001. At 1280x800 and 834x1112, real pointer and keyboard events, a scripted stand-in behind the app's own
// /api/minimax-ai route (no live model) that writes the whole answer it is allowed and counts a capped request's input as one token
// more than the app allowed for (the cap less the output limit sent), but never more than a byte-level tokenizer could (every byte):
//   1. a probe task with no cap: the harness measures the first request the app sends (its contents and declarations, plus the
//      operating manual the route adds): the old estimate, and the UTF-8 byte bound worked out independently;
//   2. task A, the review's case: a cap of the old estimate plus about 4,000. The app no longer sends a request it cannot bound: the
//      byte bound does not fit, so nothing is sent and the chat and the task record say so, with the basis. (The code before the fix
//      sends it, and the stand-in reports one token over the cap: the red run.)
//   3. task B: a cap of task A's byte bound plus about 10,000. The first request is sent with the output limit the cap leaves after its
//      byte bound; the task record's usage-cap-bound names the basis (utf8-bytes, guaranteed); what the stand-in reports (its count
//      plus the whole answer) is within the cap; and even a byte-level tokenizer's worst count (every byte sent) plus that limit is
//      within the cap. The second request, which would leave too little, is not sent.
// Expectations come from the bodies the stand-in received, the harness's own byte count and the exported task records.
//   node x11-input-bound.mjs [--base=...] [--expect-red] [--tag=name]
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { call, boot, clean, conclude, currentPacketId, eachViewport, finish, hasToolResult, idle, installProvider, makeEvidence, openAssistant, openSettings, repoRootOf, send, settleTask, shotWriter, startApp, turnOffDeveloperReview, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `x11-input-bound-red${tag ? "-" + tag : ""}.json` : "x11-input-bound.json");
const evidence = makeEvidence({ schema: "xray.x11.input-bound/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/usageCost.ts", "src/studio/assistant/workPacketRuntime.ts", "src/studio/assistant/useAssistantChat.ts", "src/studio/assistant/transport.ts", "src/studio/assistant/ExecutionSettings.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const bytes = (text) => Buffer.byteLength(text, "utf8");
const n = (value) => value.toLocaleString("en-US");

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.provider = "scripted stand-in behind /api/minimax-ai (no live model): counts input as the app's old estimate + 1, writes the whole answer allowed";
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    let seen = [], manual = "";
    const world = { cap: null };
    /** The app's old estimate of a request's input: characters of its text, calls, results and declarations, plus the manual, over four. */
    const estimate = (body) => {
      let chars = manual.length + JSON.stringify(body.declarations ?? []).length;
      for (const c of body.contents) for (const p of c.parts) chars += (p.text?.length ?? 0) + (p.thoughtSignature?.length ?? 0) + (p.functionCall ? JSON.stringify(p.functionCall).length : 0) + (p.functionResponse ? JSON.stringify(p.functionResponse).length : 0);
      return Math.ceil(chars / 4);
    };
    /** The most a byte-level tokenizer can count for what the provider reads: every byte of the request and of the manual. */
    const worstCount = (body) => bytes(JSON.stringify({ contents: body.contents, declarations: body.declarations })) + bytes(manual);
    /** The byte bound, worked out here from the body sent: the request, the declarations again, the manual and 1,024 for framing. */
    const byteBound = (body) => worstCount(body) + bytes(JSON.stringify(body.declarations)) + 1024;
    const { turns } = await installProvider(page, {
      // The stand-in writes the whole answer it is allowed; under a cap it counts one token more input than the app allowed for, as in
      // the review (26,545 against 26,544), but never more than every byte of what it reads.
      usage: () => {
        const body = seen.at(-1), output = body.execution?.maxOutputTokens ?? 32768;
        const input = world.cap !== null ? Math.min(worstCount(body), world.cap - output + 1) : estimate(body) + 1;
        return { totalTokens: input + output, inputTokens: input, outputTokens: output };
      },
      decide: ({ body, jobId }) => (!hasToolResult(body) ? call("read_workflow_route", { expectedJobId: jobId, workflow: "discussion" }) : null),
    });
    seen = turns;
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    manual = await page.evaluate(async () => (await import("/src/studio/assistant/contract.ts")).ASSISTANT_SYSTEM_INSTRUCTION);
    const exportRecord = async (name) => {
      const d = page.locator("details.assistant-work-packet"); if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
      const path = join(packageDir, (red ? `runs-red-${tag || "x"}` : "runs") + "/" + vp.name + "/" + name); mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      if (await d.evaluate((el) => el.open)) await d.locator("summary").click();
      return JSON.parse(readFileSync(path, "utf8"));
    };
    const operate = async (prompt) => { const before = turns.length, previous = await currentPacketId(page); await send(page, prompt); await settleTask(page, previous); await idle(page, 600); return turns.slice(before); };
    const setCap = async (cap) => {
      await openSettings(page);
      const capBox = page.locator('[aria-label="Reported token cap"]');
      await capBox.scrollIntoViewIfNeeded();
      const field = capBox.getByLabel("Reported token cap per task", { exact: true });
      await field.click(); await field.fill(String(cap)); await page.keyboard.press("Tab");
      const text = clean(await capBox.innerText());
      await capBox.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
      return text;
    };
    const reportedOf = (record) => record.packet?.tokenUsage?.total ?? record.events.filter((e) => e.kind === "model-response-unreviewed").reduce((sum, e) => sum + (e.payload?.totalTokens ?? 0), 0);

    // 1. Probe with no cap: the first request of a task, measured three ways.
    const probe = await operate("Explain what the Overview pane is for");
    const p = probe[0], oldEstimate = estimate(p), bound = byteBound(p);
    step("the-probe-request-measured", `old estimate ${n(oldEstimate)}; byte bound ${n(bound)}; worst byte-level count ${n(worstCount(p))}; sent with output limit ${p.execution?.maxOutputTokens}`, probe.length >= 1 && p.execution?.maxOutputTokens === 32768 && bound > oldEstimate * 3);

    // 2. Task A, the review's case: a cap that fits the old estimate and an answer, not the byte bound.
    const capA = Math.ceil((oldEstimate + 4000) / 1000) * 1000;
    const capAText = await setCap(capA); world.cap = capA;
    step("cap-a-is-saved", capAText, capAText.includes(`reported ${n(capA)} tokens`));
    await openSettings(page);
    const sentA = await operate("Explain what the Sheets pane is for");
    const recordA = await exportRecord("task-a.json");
    const reportedA = reportedOf(recordA);
    // The finding: whatever the app sends, the provider's own report for the task never passes the cap.
    step("task-a-the-provider-reported-total-is-within-the-cap", `${sentA.length} request(s) sent; reported ${n(reportedA)} of the cap ${n(capA)}`, reportedA <= capA);
    const stopA = recordA.events.find((e) => e.kind === "usage-cap-reached");
    step("task-a-nothing-is-sent-the-byte-bound-does-not-fit", `${sentA.length} request(s); ${JSON.stringify(stopA?.payload)}`, sentA.length === 0 && stopA?.payload.basis === "utf8-bytes" && stopA.payload.guaranteed === true
      && stopA.payload.modelRequestSent === false && stopA.payload.inputTokens + 1024 > capA && Math.abs(stopA.payload.inputTokens - bound) <= Math.ceil(bound * 0.02));
    const shownA = clean(await page.locator(".assistant-chat-error").last().innerText());
    step("task-a-the-chat-says-why-and-on-what-basis", shownA, /Stopped before the next provider request: this request's input is at most [\d,]+ tokens \(its size in bytes, which a byte-level tokenizer never exceeds\); with the 0 tokens the provider has already reported for this task, that leaves 0 of your cap of /.test(shownA) && shownA.includes(n(capA)));
    await page.locator(".assistant-chat-error").last().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "01-cap-a-not-sent.png", `cap ${n(capA)}: the request's byte bound leaves no room for an answer, so nothing is sent and the chat says why`);

    // 3. Task B: a cap that fits the byte bound and some thousands of tokens of answer. Each message carries the chat so far, so the
    //    cap is taken from task A's recorded bound plus 10,000.
    const capB = Math.ceil(((stopA?.payload.inputTokens ?? bound) + 10000) / 1000) * 1000;
    const capBText = await setCap(capB); world.cap = capB;
    step("cap-b-is-saved", capBText, capBText.includes(`reported ${n(capB)} tokens`));
    await shot(page, vp.name, "02-cap-b-set.png", `the cap set to ${n(capB)}, the byte bound of task A's request plus about 10,000`);
    await openSettings(page);
    const sentB = await operate("Explain what the Estimate pane is for");
    const first = sentB[0], limit = first?.execution?.maxOutputTokens;
    step("task-b-only-the-first-request-is-sent", `${sentB.length} request(s)`, sentB.length === 1);
    step("task-b-even-a-byte-level-tokenizers-worst-count-plus-the-limit-fits", `worst count ${n(worstCount(first))} + output limit ${n(limit)} = ${n(worstCount(first) + limit)} <= cap ${n(capB)}`, typeof limit === "number" && worstCount(first) + limit <= capB);
    const recordB = await exportRecord("task-b.json");
    const boundB = recordB.events.find((e) => e.kind === "usage-cap-bound"), stopB = recordB.events.find((e) => e.kind === "usage-cap-reached");
    step("task-b-the-bound-and-its-basis-are-in-the-task-record", JSON.stringify(boundB?.payload), !!boundB && boundB.payload.basis === "utf8-bytes" && boundB.payload.guaranteed === true && boundB.payload.images === 0
      && boundB.payload.cap === capB && boundB.payload.maxOutputTokens === limit && boundB.payload.inputTokens + limit <= capB && boundB.payload.inputTokens >= byteBound(first) && boundB.payload.inputTokens - byteBound(first) <= 16);
    const reportedB = reportedOf(recordB);
    step("task-b-the-provider-reported-total-is-within-the-cap", `reported ${n(reportedB)} (its count ${n(worstCount(first))}, every byte, + the whole answer ${n(limit)}) of the cap ${n(capB)}`, reportedB <= capB && reportedB === worstCount(first) + limit);
    step("task-b-the-second-request-is-not-sent-and-the-record-says-why", JSON.stringify(stopB?.payload), stopB?.payload.basis === "utf8-bytes" && stopB.payload.modelRequestSent === false && stopB.payload.reportedTokens === reportedB);
    await page.locator(".assistant-chat-error").last().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "03-cap-b-second-not-sent.png", "the first request was sent within the cap; the second would leave too little and is not sent");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-11 input bound", red, failure, evidence });
