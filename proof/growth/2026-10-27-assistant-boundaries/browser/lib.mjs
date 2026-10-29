// Shared helpers for the assistant-boundary journeys (X-10, X-11, X-12, X-14, Z-08). Everything here stands in for the model PROVIDER only:
// the browser runs the app's own conversation loop, permission gate, tools, stores and settings. Every key, token and price below is invented.
//   - startApp: the app's own dev server on this worker's port, optionally with synthetic provider keys in its environment.
//   - installProvider: a scripted provider behind the /api/minimax-ai route (page.route), reporting tokens with an input/output split.
//   - openDesignWithDemonstration: Design > Architectural workspace > Load demonstration (five authored walls), the way a person does it.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { join } from "node:path";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

export { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports };
// 8123 was assigned to this worker but was already held by a dev server it did not start (PID 53196, started 20:51), which is left alone; 8133 is free.
export const PORT = 8133;
export const PROVIDER_ROUTE = "**/api/minimax-ai";

/** Start the app's own server in the repository working tree. `env` is merged over the process environment. Returns { baseUrl, stop, log }. */
export async function startApp({ repoRoot, port = PORT, env = {} }) {
  // A server that is already listening on the port is not this run's server: refuse rather than test somebody else's build.
  await new Promise((resolve, reject) => { const probe = createServer(); probe.once("error", () => reject(Error("port " + port + " is already in use; this run starts its own server and will not use another one"))); probe.listen(port, "127.0.0.1", () => probe.close(() => resolve())); });
  const nodeBin = join(repoRoot, "node_modules", ".bin");
  const child = spawn(process.execPath, ["scripts/with-app-env.mjs", "vite", "dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: repoRoot, env: { ...process.env, ...env, PATH: nodeBin + (process.platform === "win32" ? ";" : ":") + (process.env.PATH ?? "") }, stdio: ["ignore", "pipe", "pipe"] });
  const log = [];
  child.stdout.on("data", (d) => log.push(String(d)));
  child.stderr.on("data", (d) => log.push(String(d)));
  const baseUrl = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 180; i++) {
    try { const r = await fetch(baseUrl + "api/minimax-ai"); if (r.ok) break; } catch { /* not up yet */ }
    if (child.exitCode !== null) throw Error("the app server exited early: " + log.join("").slice(-600));
    await new Promise((r) => setTimeout(r, 1000));
  }
  // Only the process this run started, and its own children.
  const stop = () => { if (!child.pid) return; if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }); else child.kill("SIGTERM"); };
  // A fresh dev server compiles the app on its first page load, which can take longer than a journey's own page timeout: load it once first.
  try {
    const { chromium } = await import("playwright");
    const warm = await chromium.launch({ headless: true });
    try { const page = await warm.newPage(); await page.goto(baseUrl, { timeout: 300000 }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 300000 }); }
    finally { await warm.close(); }
  } catch (error) { stop(); throw error; }
  return { baseUrl, stop, log };
}

export const call = (name, args, id) => [{ functionCall: { name, args, id: id ?? "fx-" + name + "-" + Math.random().toString(16).slice(2, 8) } }];

/** The last tool result the app sent back to the model, parsed. */
export function lastToolResult(body) {
  const part = body.contents.at(-1)?.parts?.find((p) => p.functionResponse);
  if (!part) return null;
  const response = part.functionResponse.response ?? {};
  let json = null;
  try { json = JSON.parse(response.text); } catch { /* plain text result */ }
  return { name: part.functionResponse.name, id: part.functionResponse.id, isError: !!response.isError, text: response.text ?? "", json };
}

/**
 * The scripted provider. `decide(ctx)` returns the model's parts (or null for the app's own `next` hint, then a short text).
 * `usage(n)` returns { totalTokens, inputTokens, outputTokens } for the n-th answered request (any field may be left out).
 * `fail(n, body)` returns { status, json } to make the n-th request fail instead of answering; every request is counted in `turns`.
 */
export async function installProvider(page, { decide, usage, fail, delayMs = 0 } = {}) {
  const turns = [], answered = [];
  await page.route(PROVIDER_ROUTE, async (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: { provider: "minimax", model: "MiniMax-M2", configured: true, available: true, message: "Deterministic test fixture" } });
    const body = JSON.parse(request.postData());
    turns.push(body);
    const failure = fail?.(turns.length, body);
    if (failure) return route.fulfill({ status: failure.status, json: failure.json });
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const last = lastToolResult(body);
    let parts = (await decide?.({ n: turns.length, body, last, jobId, turns })) ?? null;
    if (!parts && last?.json?.next?.tool) parts = [{ functionCall: { name: last.json.next.tool, args: last.json.next.args ?? {}, id: "fx-next-" + turns.length } }];
    if (!parts) parts = [{ text: "Fixture reply " + turns.length + "." }];
    if (turns.length > 120) parts = [{ text: "Fixture stop: too many turns." }];
    answered.push(turns.length);
    return route.fulfill({ json: { requestId: body.requestId, content: { role: "model", parts }, sources: [], model: "MiniMax-M2", ...(usage?.(answered.length) ?? { totalTokens: 10 }) } });
  });
  return { turns, answered };
}

export async function openAssistant(page) {
  const composer = page.locator("#live-assistant-prompt");
  if (!(await composer.count())) { await page.getByRole("button", { name: /Live assistant/ }).first().click(); await page.waitForTimeout(1000); }
  await composer.waitFor({ timeout: 20000 });
}
/** Type into the composer and send with real pointer events. */
export async function send(page, text) {
  const composer = page.locator("#live-assistant-prompt");
  await composer.click();
  await composer.fill(text);
  await page.locator('button[aria-label="Send assistant message"]').click();
}
export const idle = async (page, ms = 1500) => { await page.waitForFunction(() => document.querySelector('button[aria-label="Send assistant message"]') !== null, null, { timeout: 90000 }); await page.waitForTimeout(ms); };
/** Wait until a NEW task record (different from `previousId`) has finished: the work packet reports review-required or blocked. */
export async function settleTask(page, previousId, timeout = 120000) {
  await page.waitForFunction((prev) => { const d = document.querySelector("details.assistant-work-packet"); return !!d && d.dataset.packetId !== prev && ["review-required", "blocked"].includes(d.dataset.packetState); }, previousId ?? null, { timeout });
  await page.waitForTimeout(800);
}
export const currentPacketId = (page) => page.locator("details.assistant-work-packet").first().getAttribute("data-packet-id");
export const panelText = async (page) => clean(await page.locator(".live-assistant-panel").first().innerText());

/** The authoritative design record as saved by the real architect workspace. */
export const storedDesign = (page, jobId) => page.evaluate(async (id) => {
  const { architectKey } = await import("/src/studio/architect/persistence.ts");
  return localStorage.getItem(architectKey(id));
}, jobId);
/** The design without the revision counters and timestamps a save or undo changes, to compare content. */
export function designContent(raw) {
  const strip = (value) => Array.isArray(value) ? value.map(strip) : value && typeof value === "object"
    ? Object.fromEntries(Object.entries(value).filter(([k]) => !["revision", "updatedAt", "createdAt"].includes(k)).map(([k, v]) => [k, strip(v)])) : value;
  return JSON.stringify(strip(JSON.parse(raw)));
}

export const SYNTHETIC_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic assistant source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
/** Open a synthetic SVG drawing through the real "Open drawing" file chooser and wait until its source is registered and saved: the assistant's edit tools need an active, bound source. */
export async function openSyntheticDrawing(page, name = "Synthetic-assistant-source.svg", svgText = SYNTHETIC_SVG) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
  await chooser.setFiles({ name, mimeType: "image/svg+xml", buffer: Buffer.from(svgText) });
  await page.waitForFunction(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.activePlanBinary !== null && state.lastSavedJobRevision === state.job.revision && state.persistenceError === null;
  }, null, { timeout: 60000 });
}

/** Design > Architectural workspace > Load demonstration, like a person: five authored walls and two openings. */
export async function openDesignWithDemonstration(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
}

/** Answer permission prompts like a person, by clicking. `policy(title, summary, seen)` returns "Allow once" | "Allow for this chat" | "Deny". */
export async function answerPrompts(page, policy, { idleMs = 1800, timeoutMs = 90000 } = {}) {
  const seen = [], started = Date.now();
  let quietSince = Date.now();
  while (Date.now() - started < timeoutMs) {
    const card = page.locator('.assistant-permission-card[role="alertdialog"]').first();
    if (await card.count()) {
      const title = (await card.locator("strong").first().innerText()).trim();
      const summary = (await card.locator(".assistant-permission-card-text span").first().innerText()).trim();
      const choice = policy(title, summary, seen);
      seen.push({ title, summary, choice });
      await card.getByRole("button", { name: choice, exact: true }).click();
      quietSince = Date.now();
      await page.waitForTimeout(400);
      continue;
    }
    if ((await page.locator('button[aria-label="Send assistant message"]').count()) > 0 && Date.now() - quietSince > idleMs) return seen;
    await page.waitForTimeout(250);
  }
  throw Error("the assistant turn did not finish: " + JSON.stringify(seen));
}

/** Open Assistant settings (the gear) and bring a labelled control into view. */
export async function openSettings(page) {
  await page.getByRole("button", { name: "Assistant settings" }).click();
  await page.waitForTimeout(800);
}
/** Settings > Developer mode: untick "Review assistant performance after each task" so a task is its own requests and no review reminder. */
export async function turnOffDeveloperReview(page) {
  await openSettings(page);
  const box = page.getByLabel("Review assistant performance after each task");
  await box.scrollIntoViewIfNeeded();
  if (await box.isChecked()) await box.click();
  await closeSettings(page);
}
/** True once any tool result is in the conversation the app sent: the scripted route selection must happen only once. */
export const hasToolResult = (body) => body.contents.some((c) => c.parts.some((p) => p.functionResponse));
export async function closeSettings(page) {
  await page.getByRole("button", { name: "Assistant settings" }).click();
  await page.waitForTimeout(500);
}
export async function fillSetting(page, label, value) {
  const field = page.getByLabel(label, { exact: true });
  await field.scrollIntoViewIfNeeded();
  await field.click();
  await field.fill(value);
}
export const blur = (page) => page.keyboard.press("Tab");

/**
 * Run the journey at every viewport. A green run stops at the first failure. A red run (the build under test is deliberately broken)
 * must fail at EVERY viewport: each is run to its failure, and a viewport that passes makes the red run itself invalid.
 */
export async function eachViewport(red, journey, onRedFailure) {
  const failures = [];
  for (const vp of viewports) {
    const ctx = { page: null };
    try { await journey(vp, ctx); }
    catch (error) {
      if (!red) throw error;
      failures.push(vp.name + ": " + clean(error instanceof Error ? error.message : error).replace(/\u001b\[[0-9;]*m/g, "").replace(/\s+/g, " ").trim());
      // What the page showed at the moment the check failed, for the red run's own evidence.
      if (ctx.page && onRedFailure) await onRedFailure(vp, ctx.page, error).catch(() => {});
    }
  }
  // A break that only shows in one layout (--red-at=desktop-1280x800) is required to fail there; the other viewport is still run and reported.
  const required = (process.argv.find((a) => a.startsWith("--red-at=")) ?? "").slice(9).split(",").filter(Boolean);
  const mustFail = required.length ? viewports.filter((v) => required.includes(v.name)) : viewports;
  const failedNames = failures.map((f) => f.split(":")[0]);
  const missing = mustFail.filter((v) => !failedNames.includes(v.name));
  if (red && missing.length) throw Error(RED_INVALID + " (" + missing.map((v) => v.name).join(", ") + " did not fail): " + failures.join(" || "));
  if (red) throw Error(failures.join(" || "));
}
export const RED_INVALID = "RED RUN INVALID: the broken build did not fail at every viewport";
/** The exit status and message for the end of a journey. */
export function conclude({ name, red, failure, evidence }) {
  if (red) {
    const valid = !!failure && !String(evidence.failure).startsWith(RED_INVALID);
    const at = (process.argv.find((a) => a.startsWith("--red-at=")) ?? "").slice(9) || "every viewport";
    console.log(valid ? `${name} red run failed as expected at ${at}: ${evidence.failure}` : `${name} red run is NOT a valid red: ${failure ? evidence.failure : "it passed"}`);
    process.exitCode = valid ? 0 : 1;
  } else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
  else console.log(`${name} PASS: ${evidence.walks.reduce((s, r) => s + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
}
export { assert };
