// U-14, Z-11, Z-08: Diagnostics > Report a problem, the way a stuck person uses it. Desktop 1280x800 and tablet 834x1112, headless, a fresh
// profile per size, real pointer and keyboard events. In each size:
//   1. A planted project name: the header's project name is clicked and the name typed.
//   2. A real failure: Open drawing is given a synthetic file whose name carries the project name and a credential-shaped piece and whose
//      bytes are not a whole PDF; the app refuses it ("No plans were imported ...").
//   3. A second real failure: a chat message carrying the project name and a planted key is sent to a stand-in provider (page.route on
//      /api/minimax-ai, the only stand-in) that fails with HTTP 502 and echoes the request with a bearer token and an api key.
//   4. Report a problem (the button at the left of the Diagnostics strip) is clicked, the two boxes are typed into (the first holds the
//      project name and another planted key), and Download support report is clicked.
//   5. The downloaded file is read here, in node: the failure context is in it (the build the strip shows, the browser and window, the
//      refused import and the assistant failure, the session log with times, the person's words, the recovery steps) and none of the
//      planted keys, the project name (any case, URL-encoded), the file name or the chat sentences is anywhere in it. No request left the
//      page while the report was made.
//   6. The ticket on screen and in this device's storage names that file's SHA-256 and size, the build and the recovery steps; it is
//      still there after a reload, and still resolved after Mark resolved and another reload.
//   node support-report.mjs <base url> [--expect-red] [--tag=name]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8133/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `support-report-red${tag ? "-" + tag : ""}.json` : (process.env.XRAY_RESULT_FILE ?? "support-report-identity.json"));
const evidence = makeEvidence({ schema: "xray.support-report-journey/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/supportReport.ts", "src/studio/supportTickets.ts", "src/studio/SupportReportPanel.tsx", "src/studio/supportReport.css", "src/studio/WorkspaceDiagnostics.tsx", "src/lib/credentialShapes.ts", "src/studio/diagnosticsBuffer.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Every value below is invented for this run.
const NAME = "Quokka Ridge Residence";
const FILE_KEY = "PlantedFileKey0123456789abcdef";
const FILE_NAME = `${NAME} plans api_key=${FILE_KEY}.pdf`;
const CHAT_KEY = "sk-live-PlantedChatKey0123456789abcdef";
const CHAT_SENTENCES = [`Please check the ${NAME} plans before Friday.`, "Keep the side gate exactly where it is."];
const CHAT = `${CHAT_SENTENCES[0]} ${CHAT_SENTENCES[1]} My key is ${CHAT_KEY}`;
const ECHO_BEARER = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJwbGFudGVkLXN1cHBvcnQifQ.UGxhbnRlZEVjaG9TaWduYXR1cmUwMTIzNDU2Nzg5";
const ECHO_KEY = "PlantedEchoKey9876543210fedcba";
const FORM_KEY = "sk-live-PlantedFormKey0123456789abcdef";
const WHAT = `The ${NAME} plans would not open and then the assistant failed. I pasted my key ${FORM_KEY} in case it helps.`;
const STEPS = "Opened the plan file, then asked the assistant to check it.";
const NEVER = [NAME, "quokka", encodeURIComponent(NAME), FILE_NAME, FILE_KEY, CHAT_KEY, ...CHAT_SENTENCES, ECHO_BEARER, ECHO_BEARER.split(".")[2], ECHO_KEY, FORM_KEY, "Keep the side gate"];

async function boot(browser, vp, errors) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  // Pointer lock confines the owner's real mouse (Chrome on Windows, even headless): refused in automated runs, as in walk-lib.mjs.
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  // The stand-in provider: configured, and every message fails with 502, echoing what it was sent with a bearer token and a key.
  await context.route("**/api/minimax-ai", async (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: { provider: "minimax", model: "MiniMax-M2", configured: true, available: true, message: "Deterministic stand-in provider" } });
    const sent = JSON.stringify(JSON.parse(request.postData()).contents?.at(-1)?.parts ?? []).slice(0, 400);
    return route.fulfill({ status: 502, json: { error: `upstream failure for prompt ${sent} using Authorization: Bearer ${ECHO_BEARER} and api_key=${ECHO_KEY}` } });
  });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await ready(page);
  return { context, page };
}
const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); };
const ticketsInStorage = (page) => page.evaluate(() => localStorage.getItem("xray:support-tickets:v1"));

async function journey(browser, vp) {
  const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
  const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
  const { context, page } = await boot(browser, vp, errors);
  try {
    // 1. The project name, typed into the header's rename field.
    await page.locator("button.project-name").click();
    const field = page.getByLabel("Project name", { exact: true });
    await field.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(NAME); await page.keyboard.press("Enter");
    await page.waitForTimeout(800); await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    const header = clean(await page.locator("button.project-name").innerText());
    note("planted-project-name-is-the-project-name", `header reads "${header}"`, header.includes(NAME));

    // 2. A refused import through Open drawing.
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: FILE_NAME, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\nsynthetic bytes that are not a whole PDF\n") });
    const refusal = page.getByText("No plans were imported", { exact: false }).first();
    await refusal.waitFor({ timeout: 30000 });
    const refusalText = clean(await refusal.innerText());
    note("the-import-is-refused-on-screen", refusalText.slice(0, 240), /No plans were imported/.test(refusalText));
    await shot(page, vp.name, "01-import-refused.png", "The planted project name in the header and the refused import on screen");

    // 3. The assistant fails on a message that carries the project name and a key.
    if (!(await page.locator("#live-assistant-prompt").count())) await page.locator(".live-assistant-launcher").click();
    const composer = page.locator("#live-assistant-prompt");
    await composer.waitFor({ timeout: 20000 }); await composer.click(); await page.keyboard.type(CHAT);
    await page.locator('button[aria-label="Send assistant message"]').click();
    const failed = page.locator(".assistant-chat-error").first();
    await failed.waitFor({ timeout: 60000 });
    const failedText = clean(await failed.innerText());
    note("the-assistant-failure-is-on-screen", failedText.slice(0, 240), /upstream failure/.test(failedText));
    await shot(page, vp.name, "02-assistant-failed.png", "The assistant's failure on screen after the planted message");
    await page.getByRole("button", { name: "Collapse live assistant" }).click(); await page.waitForTimeout(800);

    // 4. Report a problem: the button at the left of the Diagnostics strip, the two boxes, Download.
    const button = page.locator("button.workspace-report-problem");
    const box = await button.boundingBox();
    const hit = box && await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("button")?.textContent?.trim() ?? null, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    note("report-a-problem-is-visible-and-on-top-in-the-strip", `button at ${JSON.stringify(box)}; the element at its centre is "${hit}"`, !!box && box.y + box.height <= vp.height && hit === "Report a problem");
    await button.click(); await page.waitForTimeout(700);
    const what = page.getByLabel("What went wrong"), steps = page.getByLabel("What you were doing just before (optional)");
    await what.click(); await page.keyboard.type(WHAT);
    await steps.click(); await page.keyboard.type(STEPS);
    await shot(page, vp.name, "03-report-form-filled.png", "Report a problem: the short form, typed into, with the planted name and key");
    const stripBuild = await page.locator(".workspace-build-label").getAttribute("data-xray-build");
    const stripLabel = clean(await page.locator(".workspace-build-label").first().innerText());
    const requests = [];
    const onRequest = (r) => requests.push({ method: r.method(), url: r.url(), body: r.postData() ?? "" });
    page.on("request", onRequest);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download support report" }).click()]);
    const path = await download.path(); const bytes = readFileSync(path);
    await page.waitForTimeout(600); page.off("request", onRequest);
    const text = bytes.toString("utf8"), report = JSON.parse(text), fileSha = sha(bytes);

    // 5. The file, read here.
    note("the-file-is-the-support-report", `${download.suggestedFilename()} ${bytes.length} bytes, schema ${report.schema}`, report.schema === "xray.support-report/v1" && download.suggestedFilename() === `xray-support-${report.ticket.id}.json`);
    const head12 = (evidence.source.commit ?? "").slice(0, 12);
    // The build identity this run must find: the development server's own (commit, no uncommitted changes, development true) or,
    // for the production preview, what the build record names (XRAY_BUILD_EXPECT is that record's source block plus its release id).
    const expectBuild = process.env.XRAY_BUILD_EXPECT ? JSON.parse(process.env.XRAY_BUILD_EXPECT) : null;
    const identityOk = expectBuild
      ? report.build.commit === expectBuild.commit && report.build.changedFiles === expectBuild.changedFiles
        && report.build.changesSha256 === expectBuild.changesSha256 && report.build.development === expectBuild.development
        && report.build.releaseId === expectBuild.releaseId
      : report.build.commit === (evidence.source.commit ?? "") && report.build.changedFiles === 0
        && report.build.changesSha256 === null && report.build.development === true && report.build.releaseId === null
        && stripBuild === "development" && stripLabel === "Development";
    const labelCommit = expectBuild ? String(expectBuild.commit).slice(0, 12) : head12;
    note("the-build-is-the-one-the-strip-shows-and-the-commit-under-test", `report commit ${report.build.commit} "${report.build.label}", strip ${stripBuild} "${stripLabel}", HEAD ${head12}`, identityOk && report.build.label.includes(labelCommit) && !report.build.label.includes("the source commit was not recorded"));
    const lower = text.toLowerCase(), leaked = NEVER.filter((s) => lower.includes(s.toLowerCase()));
    note("no-planted-key-name-file-name-or-chat-sentence-is-anywhere-in-the-file", leaked.length ? "leaked: " + leaked.join(" | ") : `none of ${NEVER.length} planted texts in ${bytes.length} bytes`, leaked.length === 0);
    note("the-browser-and-window-are-recorded", JSON.stringify(report.environment.viewport) + " " + report.environment.timeZone, report.environment.viewport.width === vp.width && report.environment.viewport.height === vp.height && !!report.environment.userAgent);
    const importError = report.workspace.errors["Import error"] ?? "";
    note("the-refused-import-is-in-the-report-without-its-names", importError.slice(0, 260), /No plans were imported/.test(importError) && /end marker/.test(importError) && importError.includes("[private text removed]"));
    note("the-assistant-failure-is-in-the-report", (report.assistant.lastFailure ?? "").slice(0, 260), /upstream failure for prompt/.test(report.assistant.lastFailure ?? "") && report.chatChecked === true);
    const logImport = report.sessionLog.find((e) => e.level === "error" && e.source === "workspace" && /^Import error: No plans were imported/.test(e.message));
    const times = report.sessionLog.map((e) => Date.parse(e.time));
    note("the-session-log-holds-the-failure-with-its-time-in-order", `${report.sessionLog.length} lines; import error line at ${logImport?.time}`, !!logImport && times.every((t, i) => Number.isFinite(t) && (i === 0 || t >= times[i - 1])));
    note("the-persons-words-are-there-cleaned", `${report.person.whatHappened} | ${report.person.steps}`, report.person.whatHappened.includes("plans would not open and then the assistant failed") && report.person.whatHappened.includes("[redacted]") && report.person.steps === STEPS);
    const recovery = report.recovery.join(" | ");
    note("the-recovery-steps-follow-the-failures", recovery.slice(0, 300), /A drawing could not be opened/.test(recovery) && /The assistant failed/.test(recovery) && /Save project backup/.test(recovery));
    const sent = requests.filter((r) => r.method !== "GET" || !r.url.startsWith(baseUrl.replace(/\/$/, "")) || r.url.includes(report.ticket.id) || r.body.includes(report.ticket.id));
    note("nothing-was-sent-while-the-report-was-made", `${requests.length} requests, ${sent.length} not a same-origin GET: ${sent.map((r) => r.method + " " + r.url).join(", ").slice(0, 200)}`, sent.length === 0);
    const ascii = text.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
    const copy = (red ? (tag ? `runs-red-${tag}` : "runs-red") : "runs") + `/${vp.name}/support-report.ascii.json`;
    mkdirSync(join(packageDir, (red ? (tag ? `runs-red-${tag}` : "runs-red") : "runs"), vp.name), { recursive: true }); writeFileSync(join(packageDir, copy), ascii);
    evidence.exports.push({ viewport: vp.name, file: download.suggestedFilename(), bytes: bytes.length, sha256: fileSha, asciiCopy: copy, note: "the copy escapes non-ASCII characters as \\u sequences; the hash is of the downloaded bytes" });

    // 6. The ticket, on screen and on this device.
    const item = page.locator(`[data-ticket-id="${report.ticket.id}"]`);
    await item.waitFor({ timeout: 10000 });
    const onScreen = { sha: clean(await item.locator("[data-ticket-sha256]").innerText()), build: clean(await item.locator("[data-ticket-build]").innerText()),
      recovery: (await item.locator("[data-ticket-recovery] > li").allInnerTexts()).map(clean) };
    const stored = JSON.parse(await ticketsInStorage(page)).tickets.find((t) => t.id === report.ticket.id);
    note("the-ticket-names-the-files-sha-256-and-size", `screen ${onScreen.sha}, stored ${stored?.reportSha256} ${stored?.reportBytes} B, file ${fileSha} ${bytes.length} B`, onScreen.sha === fileSha && stored?.reportSha256 === fileSha && stored?.reportBytes === bytes.length && stored?.reportFile === download.suggestedFilename());
    note("the-ticket-names-the-build-and-the-recovery-steps", `screen build "${onScreen.build}", ${onScreen.recovery.length} steps`, onScreen.build === clean(report.build.label) && JSON.stringify(stored?.build) === JSON.stringify(report.build) && JSON.stringify(stored?.recovery) === JSON.stringify(report.recovery) && JSON.stringify(onScreen.recovery) === JSON.stringify(report.recovery.map(clean)));
    note("the-ticket-records-what-failed", JSON.stringify(stored?.failures), stored?.failures.includes("Import error") && stored?.failures.includes("Assistant"));
    const outcome = clean(await page.locator(".support-report-outcome").first().innerText());
    note("the-person-is-told-what-to-send", outcome, outcome.includes(download.suggestedFilename()) && outcome.includes(report.ticket.id));
    await shot(page, vp.name, "04-report-downloaded-ticket.png", "After Download: the outcome, and the ticket with its SHA-256, build and recovery steps");

    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page);
    await page.locator("button.workspace-report-problem").click(); await page.waitForTimeout(700);
    const again = page.locator(`[data-ticket-id="${report.ticket.id}"]`);
    await again.waitFor({ timeout: 10000 });
    const reloaded = { sha: clean(await again.locator("[data-ticket-sha256]").innerText()), build: clean(await again.locator("[data-ticket-build]").innerText()), status: await again.getAttribute("data-ticket-status") };
    note("the-ticket-survives-a-reload", JSON.stringify(reloaded), reloaded.sha === fileSha && reloaded.build === clean(report.build.label) && reloaded.status === "open");
    await again.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "05-ticket-after-reload.png", "After a reload: the same ticket, open, with the same SHA-256 and build");
    await again.getByRole("button", { name: "Mark resolved" }).click(); await page.waitForTimeout(400);
    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page);
    await page.locator("button.workspace-report-problem").click(); await page.waitForTimeout(700);
    const resolved = page.locator(`[data-ticket-id="${report.ticket.id}"]`);
    await resolved.waitFor({ timeout: 10000 }); await resolved.scrollIntoViewIfNeeded();
    const stillStored = JSON.parse(await ticketsInStorage(page)).tickets.find((t) => t.id === report.ticket.id);
    note("marked-resolved-survives-a-reload", `${await resolved.getAttribute("data-ticket-status")} at ${stillStored?.resolvedAt}`, (await resolved.getAttribute("data-ticket-status")) === "resolved" && !!stillStored?.resolvedAt && stillStored.reportSha256 === fileSha);
    await shot(page, vp.name, "06-ticket-resolved-after-reload.png", "Marked resolved, then reloaded: still resolved");
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
  } finally { await context.close(); }
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    try { await journey(browser, vp); }
    catch (error) { if (!red) throw error; failures.push(clean(error instanceof Error ? error.message : error)); }
  }
  // A red run is valid only if the broken build fails at every viewport.
  if (red) failure = Error(failures.length === viewports.length ? failures.join(" || ") : `RED RUN INVALID: only ${failures.length} of ${viewports.length} viewports failed: ${failures.join(" || ")}`);
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { const valid = failure && !String(evidence.failure).startsWith("RED RUN INVALID"); console.log(valid ? `Support-report red run failed as expected: ${evidence.failure}` : `Support-report red run is NOT a valid red: ${evidence.failure}`); process.exitCode = valid ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Support-report PASS: ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures, ${evidence.exports.length} reports read`);
