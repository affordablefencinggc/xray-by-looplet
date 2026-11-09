// X-11 "Provider usage is capped and reported per operation": what the cap does when the provider does NOT report usage (wk-b12, 2026-11-09).
// At 1280x800 and 834x1112, real pointer and keyboard events, a scripted stand-in behind the app's own /api/minimax-ai route (no live model). The cap bounds every request by the request's own size
// (so each request is limited whatever the provider says), and stops the NEXT request once the provider's REPORTED total reaches the cap. What a provider that reports nothing, or little, does to the second
// half is measured here, with an honest provider as the control:
//   1  a probe task with no cap (one request): the request's own byte bound, worked out here from the body sent (independent of the app);
//   2  the cap, typed in Assistant settings > Execution limits, set to that bound plus about 60,000 so a task of five requests fits by the byte bound;
//   3  task C, the provider reports NO usage in any of its five responses (four tool rounds and an answer): how many requests are sent, whether each is bounded, what the task record says;
//   4  task D, the provider reports 10 tokens per response (a hostile understatement): the same;
//   5  task E, the control: the provider reports honestly (more than the cap leaves): the second request is not sent and the chat says why in numbers.
// Checks (must hold) are about the per-request bound and the honesty of the record; the cumulative cap under omitted or understated usage is a GAP (recorded, never counted as a pass).
//   node x11-unreported-usage.mjs [--base=...] [--expect-red=<break>]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { boot, call, clean, currentPacketId, hasToolResult, idle, installProvider, makeEvidence, openAssistant, openSettings, repoRootOf, send, settleTask, shotWriter, startApp, turnOffDeveloperReview, viewports, PORT } from "./lib.mjs";

const args = process.argv.slice(2);
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const given = (args.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, `x11-unreported-usage${red ? "-red-" + redArg : ""}.json`);

// ---- PREDICTIONS (committed before any red run)
const BREAKS = {
  "cap-ignores-reported-tokens": { file: "src/studio/assistant/usageCost.ts", from: "  const room = cap - reported - input.inputTokens;", to: "  const room = cap - input.inputTokens;",
    why: "the room left for an answer no longer subtracts the tokens the provider has already reported for the task",
    // Tasks C and D report nothing or 10 tokens, so they are unaffected. Task E, the honest control, reports more than the cap leaves after its first response: with the break the second request is sent (the
    // reported total is no longer counted), so the checks that the second request is not sent, that the record says why and that the chat says why in numbers fail.
    // FIRST PREDICTION MISSED (kept as ...-FIRST-ATTEMPT-prediction-missed.json): it listed three checks, the third being honest-usage-the-chat-says-why-in-numbers. That check passed. With the break the second
    // request WAS sent (2 requests) and its response reported 298,800 tokens in all; the app then stopped the third request with a second message ("the provider has reported 298,800 tokens for this task, which
    // reaches your cap of 249,000. Nothing further was sent."), which begins with the same words and names the cap, so the chat check matched it. I had assumed one gate (before the request) and there are two
    // (before the request, by the room left; after a response, by the reported total reaching the cap). The task record of that second stop has modelRequestSent false but reports 298,800 tokens, not 60 per cent of
    // the cap, so the record check still fails. Corrected list, written after that run and before the re-run:
    red: ["honest-usage-the-second-request-is-not-sent", "honest-usage-the-refusal-is-in-the-task-record"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}

const evidence = makeEvidence({ schema: "xray.x11.unreported-usage/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red:" + redArg : "green", repoRoot,
  sourcePaths: ["src/studio/assistant/usageCost.ts", "src/studio/assistant/workPacketRuntime.ts", "src/studio/assistant/useAssistantChat.ts", "src/lib/minimaxAi.server.ts"] });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null; evidence.predictedRed = brk?.red ?? [];
const shotReal = shotWriter({ packageDir, evidence, red: false });
const shot = async (...a) => { if (!red) await shotReal(...a); };
const bytes = (text) => Buffer.byteLength(text, "utf8");
const n = (value) => value.toLocaleString("en-US");
evidence.runs = [];

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.provider = "scripted stand-in behind /api/minimax-ai (no live model)";
  for (const vp of viewports) {
    const run = { name: vp.name, viewport: vp, checks: [], gaps: [], observed: [] }; evidence.runs.push(run);
    const size = vp.name.split("-")[0];
    const check = (id, pass, detail = {}) => { run.checks.push({ id, pass: Boolean(pass), ...detail }); console.log(`[${size}] ${pass ? "ok   " : "FAIL "}${id}${pass ? "" : " " + JSON.stringify(detail).slice(0, 260)}`); };
    const gap = (id, expected, observed) => { run.gaps.push({ id, status: "GAP", expected, observed }); console.log(`[${size}] GAP  ${id}`); };
    const observe = (id, value) => { run.observed.push({ id, value }); console.log(`[${size}] obs  ${id} = ${JSON.stringify(value).slice(0, 260)}`); };
    const errors = [];
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    const plan = { rounds: 0, count: 0, usage: () => ({}) };
    const { turns } = await installProvider(page, {
      usage: () => plan.usage(),
      decide: ({ jobId }) => (plan.count++ < plan.rounds ? call("read_workflow_route", { expectedJobId: jobId, workflow: "discussion" }) : null),
    });
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    const manual = await page.evaluate(async () => (await import("/src/studio/assistant/contract.ts")).ASSISTANT_SYSTEM_INSTRUCTION);
    /** The byte bound of a request, worked out here: the request, the declarations again, the manual and 1,024 for framing (the app's stated rule, recomputed independently). */
    const byteBound = (body) => bytes(JSON.stringify({ contents: body.contents, declarations: body.declarations })) + bytes(manual) + bytes(JSON.stringify(body.declarations)) + 1024;
    const exportRecord = async (name) => {
      const d = page.locator("details.assistant-work-packet"); if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
      const path = join(packageDir, "runs/" + vp.name + "/" + name); mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      if (await d.evaluate((el) => el.open)) await d.locator("summary").click();
      return JSON.parse(readFileSync(path, "utf8"));
    };
    const operate = async (prompt, rounds, usage) => { plan.rounds = rounds; plan.count = 0; plan.usage = usage; const before = turns.length, previous = await currentPacketId(page); await send(page, prompt); await settleTask(page, previous); await idle(page, 600); return turns.slice(before); };
    const setCap = async (cap) => {
      await openSettings(page);
      const capBox = page.locator('[aria-label="Reported token cap"]'); await capBox.scrollIntoViewIfNeeded();
      const field = capBox.getByLabel("Reported token cap per task", { exact: true });
      await field.click(); await field.fill(String(cap)); await page.keyboard.press("Tab");
      const text = clean(await capBox.innerText()); await openSettings(page); return text;
    };
    try {
      // 1. probe
      const probe = await operate("Explain what the Overview pane is for", 0, () => ({}));
      // (the first run asserted exactly one request and saw three: the app follows the workflow route's own next step even when the stand-in does not ask for a tool, as the older probe in x11-cap-bounds-request saw two)
      check("probe-with-no-cap-the-first-request-has-the-default-output-limit", probe.length >= 1 && probe[0].execution?.maxOutputTokens === 32768, { requests: probe.length, limit: probe[0]?.execution?.maxOutputTokens });
      const bound = byteBound(probe[0]);
      const cap = Math.ceil((bound + 60000) / 1000) * 1000;
      const capText = await setCap(cap);
      check("the-cap-is-saved", capText.includes(`reported ${n(cap)} tokens`), { cap, text: capText.slice(0, 120) });
      observe("probe-byte-bound-and-cap", { byteBound: bound, cap });

      // 2. task C: no usage reported at all
      const sentC = await operate("Explain what the Sheets pane is for", 4, () => ({}));
      const limitsC = sentC.map((b) => ({ limit: b.execution?.maxOutputTokens, bound: byteBound(b) }));
      check("no-usage-every-request-is-bounded-by-its-own-size", sentC.length > 0 && limitsC.every((x) => typeof x.limit === "number" && x.limit + x.bound <= cap), { limitsC });
      const recordC = await exportRecord("task-c-no-usage.json");
      const responsesC = recordC.events.filter((e) => e.kind === "model-response-unreviewed");
      check("no-usage-the-record-says-the-provider-reported-nothing", responsesC.length === sentC.length && responsesC.every((e) => e.payload?.totalTokens === undefined) && !(recordC.packet?.tokenUsage?.total > 0), { responses: responsesC.length, tokenUsage: recordC.packet?.tokenUsage });
      const packetTextC = clean(await page.locator("details.assistant-work-packet").innerText().catch(() => ""));
      const open = page.locator("details.assistant-work-packet"); if (!(await open.evaluate((el) => el.open))) await open.locator("summary").click();
      const shownC = clean(await page.locator("details.assistant-work-packet").innerText());
      check("no-usage-the-task-says-usage-was-not-reported", /Usage not reported by the provider|not reported/i.test(shownC), { text: shownC.slice(0, 200) });
      await page.locator("details.assistant-work-packet").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
      await shot(page, vp.name, "01-no-usage-reported.png", `a task whose provider reported no usage: ${sentC.length} requests were sent under a cap of ${n(cap)}`);
      if (await open.evaluate((el) => el.open)) await open.locator("summary").click();
      observe("task-c-requests-sent", { requests: sentC.length, cap, reportedTotal: recordC.packet?.tokenUsage?.total ?? 0 });
      if (sentC.length > 1) gap("cap-does-not-stop-a-task-whose-provider-reports-no-usage", "a task is stopped at the cap whatever the provider reports", { cap, requestsSent: sentC.length, reportedTokens: 0, whatBoundsTheTask: "each request is bounded by its own size; the number of requests by the execution budget (64 rounds by default)" });

      // 3. task D: 10 tokens per response
      const sentD = await operate("Explain what the Takeoff pane is for", 4, () => ({ totalTokens: 10, inputTokens: 5, outputTokens: 5 }));
      const recordD = await exportRecord("task-d-understated.json");
      check("understated-every-request-is-bounded-by-its-own-size", sentD.length > 0 && sentD.every((b) => b.execution?.maxOutputTokens + byteBound(b) <= cap), { requests: sentD.length });
      check("understated-the-record-keeps-what-the-provider-said", (recordD.packet?.tokenUsage?.total ?? 0) === sentD.length * 10, { reported: recordD.packet?.tokenUsage?.total, requests: sentD.length });
      observe("task-d-requests-sent", { requests: sentD.length, cap, reportedTotal: recordD.packet?.tokenUsage?.total ?? 0 });
      if (sentD.length > 1) gap("cap-does-not-stop-a-task-whose-provider-understates-usage", "a task is stopped when the true usage reaches the cap, whatever the provider reports", { cap, requestsSent: sentD.length, reportedTokens: sentD.length * 10 });

      // 4. task E: the control, an honest provider
      const sentE = await operate("Explain what the Estimate pane is for", 4, () => ({ totalTokens: Math.ceil(cap * 0.6), inputTokens: Math.ceil(cap * 0.5), outputTokens: Math.ceil(cap * 0.6) - Math.ceil(cap * 0.5) }));
      check("honest-usage-the-second-request-is-not-sent", sentE.length === 1, { requests: sentE.length });
      const recordE = await exportRecord("task-e-honest.json");
      const stopE = recordE.events.find((e) => e.kind === "usage-cap-reached");
      check("honest-usage-the-refusal-is-in-the-task-record", !!stopE && stopE.payload.cap === cap && stopE.payload.modelRequestSent === false && stopE.payload.reportedTokens === Math.ceil(cap * 0.6), { payload: stopE?.payload });
      const shownE = clean(await page.locator(".assistant-chat-error").last().innerText().catch(() => ""));
      check("honest-usage-the-chat-says-why-in-numbers", /Stopped before the next provider request/.test(shownE) && shownE.includes(`your cap of ${n(cap)}`), { text: shownE.slice(0, 240) });
      await page.locator(".assistant-chat-error").last().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {}); await page.waitForTimeout(300);
      await shot(page, vp.name, "02-honest-usage-stops-the-task.png", "the control: a provider that reports honestly is stopped before its second request, and the chat says why");
    } catch (error) { check("journey-step-error", false, { error: clean(error instanceof Error ? error.message : error).slice(0, 300) }); }
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    check("no-unexpected-browser-errors", unexpected.length === 0, { errors: unexpected.slice(0, 3) });
    await context.close();
  }
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }

evidence.counts = evidence.runs.map((r) => ({ viewport: r.name, checks: r.checks.length, passed: r.checks.filter((c) => c.pass).length, gaps: r.gaps.length, observed: r.observed.length }));
const failed = [...new Set(evidence.runs.flatMap((r) => r.checks.filter((c) => !c.pass).map((c) => c.id)))].sort();
const perSize = Object.fromEntries(evidence.runs.map((r) => [r.name, r.checks.filter((c) => !c.pass).map((c) => c.id).sort()]));
evidence.failedChecks = failed; evidence.failedPerSize = perSize;
const ok = !failure && (!brk ? failed.length === 0 : Object.values(perSize).every((ids) => JSON.stringify(ids) === JSON.stringify([...brk.red].sort())));
evidence.finishedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : ok ? (brk ? "RED AS EXPECTED" : "PASS") : (brk ? "UNEXPECTED" : "FAIL");
if (failure) evidence.failure = clean(failure instanceof Error ? failure.message : failure);
if (original) {
  writeFileSync(original.path, original.bytes);
  const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
  evidence.restored = { [brk.file]: restored };
  if (!restored) { evidence.result = "UNEXPECTED"; console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
}
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
console.log(`X-11 unreported usage ${red ? "(red " + redArg + ") " : ""}${evidence.result} ${JSON.stringify(evidence.counts)}` + (ok ? "" : " failed " + JSON.stringify(perSize).slice(0, 500) + (evidence.failure ? " " + evidence.failure.slice(0, 300) : "")));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
