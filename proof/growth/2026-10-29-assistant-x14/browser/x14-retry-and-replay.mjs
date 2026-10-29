// X-14, second pass. The first proof (2026-10-22-x14-integration-health) showed that an outage is visible, that a failed request makes exactly one request, and that a replayed call ID is
// refused. Its two named limits were: no automatic retry policy, and a provider that repeats an action under a NEW call ID was not detected. This run shows both:
//   A. a provider outage is tried again on its own, the wait is shown in the chat with its reason, and the attempt is saved in the task record;
//   B. the retries are bounded: after the last one the failure is shown, with the number of attempts;
//   C. a refusal is never retried, and D. Stop during a wait ends it with nothing more sent, and E. a setting of 0 turns retries off;
//   F. a wall is drawn (the person allowed it), the provider then fails, and the retry (automatic, or the person sending again) is answered by a provider that repeats the same drawing
//      under a NEW call ID: the app refuses it without a second permission prompt, and the design keeps exactly one new wall.
// The provider is a scripted stand-in behind the app's own route; the conversation loop, permission gate, tools, retry policy, stores and settings are the app's.
//   node x14-retry-and-replay.mjs [--base=...] [--expect-red] [--tag=name]
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { answerPrompts, assert, boot, call, clean, conclude, currentPacketId, designContent, eachViewport, finish, hasToolResult, idle, installProvider, lastToolResult, makeEvidence, openAssistant, openDesignWithDemonstration, openSettings, openSyntheticDrawing, closeSettings, panelText, repoRootOf, send, settleTask, shotWriter, startApp, storedDesign, turnOffDeveloperReview, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `x14-retry-and-replay-red${tag ? "-" + tag : ""}.json` : "x14-retry-and-replay.json");
const evidence = makeEvidence({ schema: "xray.x14.retry-and-replay/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/conversation.ts", "src/studio/assistant/providerRetry.ts", "src/studio/assistant/transport.ts", "src/studio/assistant/useAssistantChat.ts", "src/studio/assistant/workPacketRuntime.ts", "src/lib/minimaxAi.server.ts", "src/lib/assistantAi.server.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const OUTAGE = { status: 503, json: { error: "MiniMax rejected the assistant request (HTTP 503). Check provider access, balance and quota.", retryable: true } };
const REFUSAL = { status: 502, json: { error: "MiniMax rejected the assistant request (HTTP 401). Check provider access, balance and quota.", retryable: false } };

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: String(text).slice(0, 600) }); if (!pass) throw Error(`${vp.name}: ${id}: ${String(text).slice(0, 300)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    // The world the scripted provider reads: what to do with each request.
    const world = { failing: null, failuresLeft: 0, mode: "discuss", failedAfterDraw: false, afterDrawFailure: OUTAGE, replaySent: false, againId: null, levelId: null, drawSeq: 0 };
    const WALL = (levelId, ref) => ({ kind: "wall", levelId, a: [0, 7000], b: [4000, 7000], ref });
    const { turns } = await installProvider(page, {
      fail: (n, body) => {
        const last = lastToolResult(body);
        // Draw mode: the request that follows a successful drawing fails once, as a provider can right after an action.
        if (world.mode === "draw" && last?.name === "draw_architect_elements" && !last.isError && !world.failedAfterDraw) { world.failedAfterDraw = true; return world.afterDrawFailure; }
        if (world.failuresLeft > 0) { world.failuresLeft--; return world.failing; }
        return null;
      },
      decide: ({ body, last, jobId, turns: seen }) => {
        if (world.mode === "discuss") return hasToolResult(body) ? null : call("read_workflow_route", { expectedJobId: jobId, workflow: "discussion" });
        // Draw mode: select the architecture workflow, read the design, draw one wall, report.
        if (last === null) return call("read_workflow_route", { expectedJobId: jobId, workflow: "architecture" });
        if (last.name === "read_architect_design" && !last.isError) {
          world.levelId = last.json.project.levels[0].id;
          const id = world.againId ?? (world.failedAfterDraw ? "draw-replay-" + seen.length : "draw-first");
          return call("draw_architect_elements", { expectedJobId: jobId, expectedRevision: last.json.project.revision, operations: [WALL(world.levelId, "ref-" + ++world.drawSeq)] }, id);
        }
        if (last.name === "draw_architect_elements") {
          // The request retried after the failure: the provider reads the design again, as the workflow requires between edits, and repeats the same drawing under a NEW call ID.
          if (!last.isError && world.failedAfterDraw && !world.replaySent) { world.replaySent = true; return call("read_architect_design", { expectedJobId: jobId }, "reread-" + seen.length); }
          return [{ text: last.isError ? "The drawing was refused: " + last.text.slice(0, 160) : "The wall was drawn." }];
        }
        return null;
      },
    });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await openSyntheticDrawing(page);
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    const dir = "x14/" + vp.name;
    const exportRecord = async () => {
      const d = page.locator("details.assistant-work-packet");
      if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
      const path = join(packageDir, "runs" + (red ? "-red" + (tag ? "-" + tag : "") : ""), dir, "records", "task-" + Date.now() + ".json");
      mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      await d.locator("summary").click();
      return JSON.parse(readFileSync(path, "utf8"));
    };
    const noticeText = () => page.locator("[data-retry-notice]").first().innerText().then(clean);
    const turn = async (prompt, { prompts = false } = {}) => {
      const before = turns.length, previous = await currentPacketId(page);
      await send(page, prompt);
      if (prompts) await answerPrompts(page, (title) => (/Draw design elements/.test(title) ? "Allow once" : "Allow for this chat"));
      await settleTask(page, previous); await idle(page, 500);
      return { requests: turns.length - before };
    };

    // A. An outage on the first request is tried again by itself: the wait is shown, the task then completes, and the attempt is saved in the task record.
    world.mode = "discuss"; world.failing = OUTAGE; world.failuresLeft = 1;
    const beforeA = turns.length, previousA = await currentPacketId(page);
    await send(page, "Explain what this workspace is for");
    await page.locator("[data-retry-notice]").waitFor({ timeout: 20000 });
    const noticeA = await noticeText();
    step("the-wait-is-shown-with-its-reason", noticeA, /provider was unavailable: MiniMax rejected the assistant request \(HTTP 503\)/.test(noticeA) && /attempt 2 of 3/.test(noticeA) && /Press Stop to cancel/.test(noticeA));
    await page.locator("[data-retry-notice]").first().evaluate((el) => el.scrollIntoView({ block: "end", behavior: "instant" }));
    await shot(page, dir, "01-retry-notice.png", "the provider was unavailable: the chat says why, that the assistant will try again in a moment (attempt 2 of 3) and that Stop cancels");
    await settleTask(page, previousA); await idle(page, 500);
    const A = turns.length - beforeA;
    step("one-failed-attempt-then-the-task-runs-on", `${A} provider requests (1 failed, then route + answer)`, A === 3);
    step("the-notice-is-gone-when-the-retries-end", String(await page.locator("[data-retry-notice]").count()), (await page.locator("[data-retry-notice]").count()) === 0);
    const recordA = await exportRecord();
    const retryEvent = recordA.events.find((e) => e.kind === "provider-retry");
    step("the-attempt-is-saved-in-the-task-record", JSON.stringify(retryEvent?.payload), !!retryEvent && retryEvent.payload.attempt === 2 && retryEvent.payload.of === 3 && /HTTP 503/.test(retryEvent.payload.reason) && retryEvent.payload.modelRequestSent === false);
    step("the-task-finished-normally", recordA.packet.state, recordA.packet.state === "review-required");

    // B. Every request fails: one attempt and two retries, then the failure is shown with the number of attempts.
    world.failing = OUTAGE; world.failuresLeft = 99;
    const beforeB = turns.length, previousB = await currentPacketId(page);
    await send(page, "Explain what the Estimate pane is for");
    await page.locator("[data-retry-notice]", { hasText: "attempt 3 of 3" }).waitFor({ timeout: 20000 });
    await shot(page, dir, "02-last-retry-notice.png", "the second retry is announced (attempt 3 of 3) before the assistant gives up");
    await settleTask(page, previousB); await idle(page, 500);
    const B = turns.length - beforeB;
    step("one-attempt-and-two-retries", `${B} provider requests`, B === 3);
    const failureB = await page.locator(".assistant-chat-error").last().innerText();
    step("the-failure-says-how-many-times-it-tried", clean(failureB), /MiniMax rejected the assistant request \(HTTP 503\)/.test(failureB) && /tried 3 times and stopped\. Nothing was changed by the failed attempts\./.test(failureB));
    await page.locator(".assistant-chat-error").last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "03-gave-up-after-three-attempts.png", "after three attempts the failure is shown with the number of attempts and the statement that the failed attempts changed nothing");
    world.failuresLeft = 0;

    // C. A refusal (the provider says the key is wrong) is not tried again.
    world.failing = REFUSAL; world.failuresLeft = 99;
    const C = await turn("Explain what the Sheets pane is for");
    step("a-refusal-makes-exactly-one-request", `${C.requests} provider request(s)`, C.requests === 1);
    step("no-retry-notice-for-a-refusal", String(await page.locator("[data-retry-notice]").count()), (await page.locator("[data-retry-notice]").count()) === 0);
    step("the-refusal-is-shown-as-it-is", clean(await page.locator(".assistant-chat-error").last().innerText()), /HTTP 401/.test(await page.locator(".assistant-chat-error").last().innerText()) && !/tried/.test(await page.locator(".assistant-chat-error").last().innerText()));
    world.failuresLeft = 0;

    // D. Stop during the wait: nothing more is sent.
    world.failing = OUTAGE; world.failuresLeft = 99;
    const beforeD = turns.length, previousD = await currentPacketId(page);
    await send(page, "Explain what the Overview pane is for");
    await page.locator("[data-retry-notice]").waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: "Stop assistant response" }).click();
    await settleTask(page, previousD); await idle(page, 2500);
    step("stop-during-the-wait-sends-nothing-more", `${turns.length - beforeD} provider request(s)`, turns.length - beforeD === 1);
    step("the-person-is-told-it-was-stopped", clean(await page.locator(".assistant-chat-error").last().innerText()), /Assistant stopped/.test(await page.locator(".assistant-chat-error").last().innerText()));
    world.failuresLeft = 0;

    // E. A setting of 0 turns the retries off.
    await openSettings(page);
    const retryField = page.getByLabel("Automatic retries after a provider outage", { exact: true });
    await retryField.scrollIntoViewIfNeeded(); await retryField.fill("9"); await page.keyboard.press("Tab");
    step("a-count-above-three-is-refused-in-words", clean(await page.locator('[aria-label="Automatic retries"]').innerText()), /whole number from 0 to 3/.test(await page.locator('[aria-label="Automatic retries"]').innerText()));
    await retryField.fill("0"); await page.keyboard.press("Tab");
    step("zero-is-saved-and-says-what-it-means", clean(await page.locator('[aria-label="Automatic retries"]').innerText()), /Automatic retries are off/.test(await page.locator('[aria-label="Automatic retries"]').innerText()));
    await retryField.evaluate((el) => (el.closest("label") ?? el).scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "04-retry-setting-off.png", "the setting for automatic retries set to 0 with its explanation");
    await closeSettings(page);
    world.failing = OUTAGE; world.failuresLeft = 99;
    const E = await turn("Explain what the Cost pane is for");
    step("with-retries-off-an-outage-makes-one-request", `${E.requests} provider request(s)`, E.requests === 1);
    step("and-no-retry-notice", String(await page.locator("[data-retry-notice]").count()), (await page.locator("[data-retry-notice]").count()) === 0);
    world.failuresLeft = 0;
    await openSettings(page);
    await retryField.fill("2"); await page.keyboard.press("Tab");
    await closeSettings(page);

    // F. A wall is drawn with the person's permission, the provider then fails, and the retry is answered by a provider that repeats the drawing under a NEW call ID.
    // The design is opened only now: beside the Sketch workspace the assistant is a narrow box, and the steps above read better in the docked rail.
    await openDesignWithDemonstration(page);
    const wallCount = async () => JSON.parse((await storedDesign(page, jobId)) ?? "{}").walls?.length ?? 0;
    const walls0 = await wallCount();
    world.mode = "draw"; world.failedAfterDraw = false; world.replaySent = false; world.afterDrawFailure = OUTAGE;
    const beforeF1 = turns.length, previousF1 = await currentPacketId(page);
    await send(page, "Draw one wall on the line at 7000");
    const promptsF1 = await answerPrompts(page, (title) => (/Draw design elements/.test(title) ? "Allow once" : "Allow for this chat"));
    await settleTask(page, previousF1); await idle(page, 600);
    step("the-first-drawing-asked-and-was-allowed", JSON.stringify(promptsF1.map((p) => p.title)), promptsF1.some((p) => /Draw design elements/.test(p.title)));
    step("exactly-one-new-wall-after-the-failure-retry-and-replay", `walls ${walls0} -> ${await wallCount()}`, (await wallCount()) === walls0 + 1);
    step("the-replay-asked-for-no-second-permission", JSON.stringify(promptsF1.map((p) => p.title)), promptsF1.filter((p) => /Draw design elements/.test(p.title)).length === 1);
    const drawCallIds = (since) => [...new Set(turns.slice(since).flatMap((t) => t.contents.flatMap((c) => c.parts.filter((p) => p.functionCall?.name === "draw_architect_elements").map((p) => p.functionCall.id))))];
    step("the-provider-really-replayed-under-a-new-call-id", JSON.stringify(drawCallIds(beforeF1)), drawCallIds(beforeF1).length === 2 && drawCallIds(beforeF1)[0] !== drawCallIds(beforeF1)[1]);
    step("the-retry-happened-by-itself", `${turns.length - beforeF1} provider requests, one of them the injected failure`, turns.length - beforeF1 >= 5);
    const refusal = page.locator('[data-tool="draw_architect_elements"][data-failed]').last();
    const refusalText = clean(await refusal.innerText());
    step("the-refusal-is-visible-in-the-chat", refusalText, /Same drawing already applied; not executed/.test(refusalText));
    await refusal.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "05-replay-under-a-new-id-refused.png", "a wall was drawn, the provider failed, and its retry repeated the drawing under a new call ID: the app refused it, with no second prompt, and the design has one new wall");

    // F2. A new message later (a different task): the provider repeats the same drawing once more under another new call ID. The saved history is what remembers it.
    const walls1 = await wallCount();
    world.failedAfterDraw = true; world.replaySent = true; world.againId = "draw-again-from-a-later-message";
    const previousF2 = await currentPacketId(page);
    await send(page, "Please draw that wall again");
    const promptsF2 = await answerPrompts(page, (title) => (/Draw design elements/.test(title) ? "Allow once" : "Allow for this chat"));
    await settleTask(page, previousF2); await idle(page, 600);
    step("a-later-message-repeating-the-drawing-is-refused-before-it-asks", `walls ${walls1} -> ${await wallCount()}; prompts ${JSON.stringify(promptsF2.map((p) => p.title))}`, (await wallCount()) === walls1 && !promptsF2.some((p) => /Draw design elements/.test(p.title)));
    const refusal2 = clean(await page.locator('[data-tool="draw_architect_elements"][data-failed]').last().innerText());
    step("and-says-so", refusal2, /Same drawing already applied; not executed/.test(refusal2));
    const recordF2 = await exportRecord();
    step("the-task-record-holds-no-second-drawing", String(recordF2.events.filter((e) => e.kind === "tool-result" && e.payload.tool === "draw_architect_elements").length), recordF2.events.filter((e) => e.kind === "tool-result" && e.payload.tool === "draw_architect_elements").length === 0);
    await page.locator('[data-tool="draw_architect_elements"][data-failed]').last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "06-later-message-replay-refused.png", "a later message made the provider repeat the same drawing again: refused before any prompt, design unchanged");
    // F3 (review finding 1). Two messages later, after one plain exchange, and after a replay already refused: each new message starts
    // from a shortened transcript that holds no tool calls, so only the chat's own ledger of what it executed can still recognise the drawing.
    world.mode = "discuss";
    let previousF3 = await currentPacketId(page);
    await send(page, "What is on the plan now?"); await settleTask(page, previousF3); await idle(page, 400);
    world.mode = "draw"; world.againId = "draw-again-two-messages-later";
    const walls3 = await wallCount();
    previousF3 = await currentPacketId(page);
    await send(page, "Draw that wall once more");
    const promptsF3 = await answerPrompts(page, (title) => (/Draw design elements/.test(title) ? "Allow once" : "Allow for this chat"));
    await settleTask(page, previousF3); await idle(page, 600);
    step("a-replay-two-messages-later-and-after-a-refused-one-is-refused", `walls ${walls3} -> ${await wallCount()}; prompts ${JSON.stringify(promptsF3.map((p) => p.title))}`, (await wallCount()) === walls3 && !promptsF3.some((p) => /Draw design elements/.test(p.title)));
    const refusal3 = clean(await page.locator('[data-tool="draw_architect_elements"][data-failed]').last().innerText());
    step("and-says-so-again", refusal3, /Same drawing already applied; not executed/.test(refusal3));
    await page.locator('[data-tool="draw_architect_elements"][data-failed]').last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "07-replay-two-messages-later-refused.png", "two messages after the drawing, and after one replay was already refused, the provider repeats it again: refused before any prompt, design unchanged");
    step("no-unexpected-browser-errors", errors.slice(0, 3).join(" | "), errors.filter((e) => !/Failed to load resource|status of (401|502|503)/.test(e)).length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, "x14/" + vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-14", red, failure, evidence });
