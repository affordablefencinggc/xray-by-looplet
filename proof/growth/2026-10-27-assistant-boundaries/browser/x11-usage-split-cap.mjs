// X-11, second pass. Two things the first proof (2026-10-22-x11-usage-cost) could not show:
//   1. the provider's input and output tokens are priced at an input price and an output price (and tokens it did not split are priced at the higher
//      one, and said so), with the arithmetic checked independently of the app;
//   2. a cap on the tokens the PROVIDER has reported for one task stops the next provider request (the first proof's cap was an estimate).
// The provider is a scripted stand-in behind the app's own route; the app's conversation loop, work packet, settings and history are real.
//   node x11-usage-split-cap.mjs [--base=http://127.0.0.1:8123/] [--expect-red] [--tag=name]
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { assert, boot, call, conclude, eachViewport, clean, currentPacketId, finish, hasToolResult, idle, installProvider, settleTask, turnOffDeveloperReview, makeEvidence, openAssistant, openSettings, repoRootOf, send, shotWriter, startApp, viewports, PORT } from "./lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `x11-usage-split-cap-red${tag ? "-" + tag : ""}.json` : "x11-usage-split-cap.json");
const evidence = makeEvidence({ schema: "xray.x11.usage-split-cap/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/usageCost.ts", "src/studio/assistant/workPacketRuntime.ts", "src/studio/assistant/useAssistantChat.ts", "src/studio/assistant/ExecutionSettings.tsx", "src/lib/minimaxAi.server.ts", "src/lib/assistantAi.server.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

// Synthetic prices: invented, not any provider's.
const SPLIT = { currency: "AUD", input: "3.00", output: "15.00", source: "Synthetic price sheet QA-2" };
const BLENDED = { currency: "AUD", amount: "3.60", source: "Synthetic price sheet QA-1" };
// Independent arithmetic: tokens x price per million, in ten-thousandths of the currency, summed first and rounded UP once.
const cents = (price) => { const [w, f = ""] = price.split("."); return BigInt(w + f.padEnd(6, "0")); };
const costOf = (parts) => { const numerator = parts.reduce((sum, [tokens, price]) => sum + BigInt(tokens) * cents(price) * 10000n, 0n), d = 10n ** 12n; const u = (numerator + d - 1n) / d, s = u.toString().padStart(5, "0"); return s.slice(0, -4) + "." + s.slice(-4); };
const n = (v) => v.toLocaleString("en-US");

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    // The scripted provider: the usage of each answered request is taken, in order, from the plan for the operation being run.
    const plan = { usages: [], tool: false };
    const { turns } = await installProvider(page, {
      usage: () => plan.usages.shift() ?? { totalTokens: 10 },
      decide: ({ body, jobId }) => (!hasToolResult(body) ? call("read_workflow_route", { expectedJobId: jobId, workflow: "discussion" }) : null),
    });
    ctx.page = page;
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    const dir = "x11/" + vp.name;
    const exportRecord = async () => {
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
      const path = join(packageDir, "runs" + (red ? "-red" + (tag ? "-" + tag : "") : ""), dir, "records", "task-" + Date.now() + ".json");
      mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      return JSON.parse(readFileSync(path, "utf8"));
    };
    const openPacket = async () => { const d = page.locator("details.assistant-work-packet"); if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click(); await page.waitForTimeout(400); };
    const closePacket = async () => { const d = page.locator("details.assistant-work-packet"); if (await d.evaluate((el) => el.open)) await d.locator("summary").click(); await page.waitForTimeout(300); };
    const centre = (locator) => locator.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const packetLine = async () => clean(await page.locator("[data-usage-cost]").first().innerText());
    const operate = async (prompt, usages) => { plan.usages = [...usages]; const before = turns.length, previous = await currentPacketId(page); await send(page, prompt); await settleTask(page, previous); await idle(page, 600); await openPacket(); return { requests: turns.length - before, record: await exportRecord() }; };

    // Operation A (two responses, both split), no rate yet: tokens and their split are shown, no cost is invented.
    const A = [{ totalTokens: 4000, inputTokens: 3000, outputTokens: 1000 }, { totalTokens: 2500, inputTokens: 2000, outputTokens: 500 }];
    const a = await operate("Explain what this workspace is for", A);
    step("two-requests-for-operation-a", `operation A made ${a.requests} provider requests`, a.requests === 2);
    const lineA0 = await packetLine();
    step("tokens-and-split-without-a-rate", lineA0, lineA0 === "6,500 tokens reported by the provider (5,000 input, 1,500 output) | cost not shown: no rate entered");
    const usageA = a.record.packet.tokenUsage;
    step("the-record-keeps-the-providers-split", `record: ${JSON.stringify(usageA)}`, usageA.total === 6500 && usageA.inputTokens === 5000 && usageA.outputTokens === 1500 && usageA.splitResponses === 2);
    await shot(page, dir, "01-split-tokens-no-rate.png", "operation A: 6,500 tokens with the provider's 5,000 input and 1,500 output, and no cost because no rate is entered");

    // Enter the input and output prices through the settings with real input. Mixed, half and source-less entries are refused in words.
    // The task record is folded away first, as a person would, so the settings have the room of the panel.
    await closePacket(page);
    await openSettings(page);
    const box = page.locator('[aria-label="Cost reporting"]');
    await box.scrollIntoViewIfNeeded();
    const say = async () => clean(await box.locator("[role=status]").last().innerText());
    await box.getByLabel("Cost currency", { exact: true }).fill(SPLIT.currency);
    await box.getByLabel("Cost per million tokens", { exact: true }).fill(BLENDED.amount);
    await box.getByLabel("Input price per million tokens", { exact: true }).fill(SPLIT.input);
    await box.getByLabel("Cost rate source", { exact: true }).fill(SPLIT.source);
    await box.getByRole("button", { name: "Save cost rate" }).click();
    step("one-price-and-split-prices-together-are-refused", await say(), /not both/.test(await say()));
    await box.getByLabel("Cost per million tokens", { exact: true }).fill("");
    await box.getByRole("button", { name: "Save cost rate" }).click();
    step("an-input-price-without-an-output-price-is-refused", await say(), /output price/i.test(await say()));
    await box.getByLabel("Output price per million tokens", { exact: true }).fill(SPLIT.output);
    await box.getByLabel("Cost rate source", { exact: true }).fill("");
    await box.getByRole("button", { name: "Save cost rate" }).click();
    step("a-rate-without-a-source-is-refused", await say(), /where this rate comes from/i.test(await say()));
    await box.getByLabel("Cost rate source", { exact: true }).fill(SPLIT.source);
    await box.getByRole("button", { name: "Save cost rate" }).click();
    step("the-split-rate-is-saved", await say(), /Rate saved on this device/.test(await say()));
    await box.getByLabel("Input price per million tokens", { exact: true }).evaluate((el) => (el.closest("label") ?? el).scrollIntoView({ block: "start", behavior: "instant" })); await page.waitForTimeout(400);
    await shot(page, dir, "02-split-rate-entered.png", "the settings with an input price and an output price entered, each with its own field, and the source");
    await openSettings(page);
    await openPacket();
    const costA = costOf([[5000, SPLIT.input], [1500, SPLIT.output]]);
    const lineA = await packetLine();
    step("operation-a-is-priced-input-and-output-separately", lineA, lineA === `6,500 tokens reported by the provider (5,000 input, 1,500 output) | AUD ${costA} at AUD ${SPLIT.input} per million input tokens and AUD ${SPLIT.output} per million output tokens (${SPLIT.source})`);
    await shot(page, dir, "03-operation-a-priced-split.png", `operation A: AUD ${costA} = 5,000 input at ${SPLIT.input} plus 1,500 output at ${SPLIT.output} per million, rounded up once (checked independently)`);

    // Operation B: one response with no split. Those tokens are priced at the higher rate and the line says so.
    const B = [{ totalTokens: 2000 }, { totalTokens: 1000, inputTokens: 800, outputTokens: 200 }];
    const b = await operate("Explain what the Estimate pane is for", B);
    const costB = costOf([[800, SPLIT.input], [200, SPLIT.output], [2000, SPLIT.output]]);
    const lineB = await packetLine();
    step("unsplit-tokens-are-priced-at-the-higher-rate-and-said", lineB, lineB === `3,000 tokens reported by the provider (800 input, 200 output, 2,000 with no split) | AUD ${costB} at AUD ${SPLIT.input} per million input tokens and AUD ${SPLIT.output} per million output tokens (${SPLIT.source}) | 2,000 tokens had no input and output split and are priced at the higher rate`);
    step("operation-b-has-its-own-record", b.record.packet.id, b.record.packet.id !== a.record.packet.id && b.record.packet.tokenUsage.splitResponses === 1);
    await shot(page, dir, "04-operation-b-unsplit-note.png", `operation B: one response had no split, so 2,000 tokens are priced at the higher rate (AUD ${costB}) and the line says so`);

    // The history shows each operation with its own split and cost; switching to one blended price re-prices both, as before the split existed.
    await page.getByRole("button", { name: "Task history" }).click(); await page.waitForTimeout(600);
    const rows = page.locator(".assistant-work-history li details");
    for (let i = 0; i < (await rows.count()); i++) await rows.nth(i).locator("summary").click();
    await page.waitForTimeout(400);
    const histogram = (await page.locator(".assistant-work-history-detail [data-usage-cost]").allInnerTexts()).map(clean);
    step("the-history-prices-each-operation-on-its-own", JSON.stringify(histogram), histogram.some((l) => l.includes(`AUD ${costA} at`)) && histogram.some((l) => l.includes(`AUD ${costB} at`)));
    await page.locator(".assistant-work-history-detail [data-usage-cost]", { hasText: `AUD ${costA}` }).evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(400);
    await shot(page, dir, "05-history-split-costs.png", "the task history lists both operations, each with its own split tokens and cost");
    await page.getByRole("button", { name: "Task history" }).click();
    await closePacket(page);
    await openSettings(page);
    await box.scrollIntoViewIfNeeded();
    for (const label of ["Input price per million tokens", "Output price per million tokens"]) await box.getByLabel(label, { exact: true }).fill("");
    await box.getByLabel("Cost per million tokens", { exact: true }).fill(BLENDED.amount);
    await box.getByLabel("Cost rate source", { exact: true }).fill(BLENDED.source);
    await box.getByRole("button", { name: "Save cost rate" }).click();
    await openSettings(page);
    await openPacket();
    const blendedCost = costOf([[3000, BLENDED.amount]]);
    const lineBlended = await packetLine();
    step("a-single-price-still-prices-the-total", lineBlended, lineBlended.includes(`AUD ${blendedCost} at AUD ${BLENDED.amount} per million tokens (${BLENDED.source})`) && !/input tokens and/.test(lineBlended));

    // The cap on provider-reported tokens. Below the cap a task runs to its end; once the provider has reported the cap, the next request is not sent.
    await closePacket(page);
    await openSettings(page);
    const capBox = page.locator('[aria-label="Reported token cap"]');
    await capBox.scrollIntoViewIfNeeded();
    await capBox.getByLabel("Reported token cap per task", { exact: true }).fill("500");
    await page.keyboard.press("Tab");
    step("a-cap-below-1000-is-refused-in-words", clean(await capBox.innerText()), /1,000 to 1,000,000,000/.test(clean(await capBox.innerText())));
    await capBox.getByLabel("Reported token cap per task", { exact: true }).fill("5000");
    await page.keyboard.press("Tab");
    step("the-cap-is-saved", clean(await capBox.innerText()), /reported 5,000 tokens/.test(clean(await capBox.innerText())));
    await centre(capBox.getByLabel("Reported token cap per task", { exact: true })); await page.waitForTimeout(300);
    await shot(page, dir, "06-reported-token-cap-set.png", "the cap on provider-reported tokens set to 5,000 for one task");
    await openSettings(page);

    const under = await operate("Explain what the Overview pane is for", [{ totalTokens: 1200, inputTokens: 1000, outputTokens: 200 }, { totalTokens: 1300, inputTokens: 1000, outputTokens: 300 }]);
    step("under-the-cap-the-task-finishes", `${under.requests} requests, state ${under.record.packet.state}`, under.requests === 2 && !under.record.events.some((e) => e.kind === "usage-cap-reached"));

    const over = await operate("Explain what the Sheets pane is for", [{ totalTokens: 6000, inputTokens: 5000, outputTokens: 1000 }, { totalTokens: 800 }]);
    step("the-next-request-after-the-cap-is-not-sent", `${over.requests} provider request(s) for the capped task`, over.requests === 1);
    const stop = over.record.events.find((e) => e.kind === "usage-cap-reached");
    step("the-stop-is-saved-in-the-task-record", JSON.stringify(stop?.payload), !!stop && stop.payload.cap === 5000 && stop.payload.reportedTokens === 6000 && stop.payload.modelRequestSent === false);
    step("the-task-is-blocked-and-says-why", over.record.packet.nextAction, over.record.packet.state === "blocked" && /reaches your cap of 5,000/.test(over.record.packet.nextAction));
    const shown = await page.locator(".assistant-chat-error").last().innerText();
    step("the-chat-says-so", clean(shown), /provider has reported 6,000 tokens for this task, which reaches your cap of 5,000/.test(shown));
    await closePacket(page);
    await page.locator(".assistant-chat-error").last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "07-cap-stops-the-task.png", "the task whose first response reported 6,000 tokens stops before its second request; the chat says which cap was reached");
    await openPacket();
    await page.locator("[data-usage-cost]").first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(300);
    await shot(page, dir, "08-capped-task-record.png", "the capped task's record: 6,000 tokens reported, blocked, with its next action naming the cap");

    // Removing the cap lets the same kind of task run to its end again.
    await closePacket(page);
    await openSettings(page);
    await capBox.scrollIntoViewIfNeeded();
    await capBox.getByLabel("Reported token cap per task", { exact: true }).fill("");
    await page.keyboard.press("Tab");
    await openSettings(page);
    const free = await operate("Explain what the Cost pane is for", [{ totalTokens: 6000, inputTokens: 5000, outputTokens: 1000 }, { totalTokens: 800 }]);
    step("with-no-cap-the-same-task-runs-on", `${free.requests} requests`, free.requests === 2);

    step("no-browser-errors", errors.slice(0, 3).join(" | "), errors.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, "x11/" + vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-11", red, failure, evidence });
