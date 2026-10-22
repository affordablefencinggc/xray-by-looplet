// Shared test fixture for the X-category assistant proofs. It stands in for the model provider ONLY:
// the browser still runs the real conversation loop, the real permission gate, the real tools and the real stores.
// The "provider" is a scripted function. It is clearly synthetic: its status says "Deterministic test fixture".
import { createHash } from "node:crypto";

export const PROVIDER_ROUTE = "**/api/minimax-ai";
export const sha = (value) => createHash("sha256").update(value).digest("hex");

/** Parse the text of the last tool result the app sent back to the model, if any. */
export function lastToolResult(body) {
  const part = body.contents.at(-1)?.parts?.find(p => p.functionResponse);
  if (!part) return null;
  const response = part.functionResponse.response ?? {};
  let json = null;
  try { json = JSON.parse(response.text); } catch { /* plain text result */ }
  return { name: part.functionResponse.name, id: part.functionResponse.id, isError: !!response.isError, text: response.text ?? "", json, origin: response.executionOrigin };
}

/**
 * Install the provider fixture. `decide(ctx)` returns the model's parts for this turn:
 *   ctx = { n, body, last, jobId, turns }
 * When it returns null the default applies: follow the app's own `next` hint when a tool was refused for a missing
 * prerequisite, otherwise finish with a short text. Every request body is kept in `turns` so a harness can inspect
 * exactly what the app sent to the provider.
 */
export async function installProvider(page, { decide, status = { configured: true, available: true }, onRequest, tokens, statusFn, delayMs } = {}) {
  const turns = [];
  await page.route(PROVIDER_ROUTE, async (route) => {
    const request = route.request();
    if (request.method() === "GET" && statusFn) { const r = await statusFn(); return route.fulfill({ status: r.status ?? 200, json: r.json }); }
    if (request.method() === "GET") return route.fulfill({ json: { provider: "minimax", model: "MiniMax-M2", ...status, message: "Deterministic test fixture" } });
    const body = JSON.parse(request.postData());
    turns.push(body);
    if (onRequest) { const handled = await onRequest({ body, turns, route }); if (handled) return; }
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, typeof delayMs === "function" ? delayMs(turns.length) : delayMs));
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const last = lastToolResult(body);
    const ctx = { n: turns.length, body, last, jobId, turns };
    let parts = (await decide?.(ctx)) ?? null;
    if (!parts && last?.json?.next?.tool) parts = [{ functionCall: { name: last.json.next.tool, args: last.json.next.args ?? {}, id: "fx-next-" + turns.length } }];
    if (!parts) parts = [{ text: "Fixture reply " + turns.length + "." }];
    if (turns.length > 120) parts = [{ text: "Fixture stop: too many turns." }];
    return route.fulfill({ json: { requestId: body.requestId, content: { role: "model", parts }, sources: [], model: "MiniMax-M2", totalTokens: tokens ? tokens(turns.length) : 10 } });
  });
  return { turns };
}

export const call = (name, args, id) => [{ functionCall: { name, args, id: id ?? "fx-" + name + "-" + Math.random().toString(16).slice(2, 8) } }];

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

/**
 * Answer permission prompts like a person would, by clicking the buttons. `policy(title, summary)` returns
 * "Allow once" | "Allow for this chat" | "Deny". Resolves when no prompt has appeared for `idleMs` and the send
 * button is back (the turn finished). Returns the prompts seen.
 */
export async function answerPrompts(page, policy, { idleMs = 1800, timeoutMs = 60000 } = {}) {
  const seen = [];
  const started = Date.now();
  let quietSince = Date.now();
  while (Date.now() - started < timeoutMs) {
    const card = page.locator('.assistant-permission-card[role="alertdialog"]').first();
    if (await card.count()) {
      const title = (await card.locator("strong").first().innerText()).trim();
      const summary = (await card.locator("span").first().innerText()).trim();
      const choice = policy(title, summary, seen);
      seen.push({ title, summary, choice });
      await card.getByRole("button", { name: choice, exact: true }).click();
      quietSince = Date.now();
      await page.waitForTimeout(400);
      continue;
    }
    const idle = (await page.locator('button[aria-label="Send assistant message"]').count()) > 0;
    if (idle && Date.now() - quietSince > idleMs) return seen;
    await page.waitForTimeout(250);
  }
  throw Error("The assistant turn did not finish: " + JSON.stringify(seen));
}

/** The authoritative design record as saved by the real architect workspace. */
export const storedDesign = (page, jobId) => page.evaluate(async (id) => {
  const { architectKey } = await import("/src/studio/architect/persistence.ts");
  return localStorage.getItem(architectKey(id));
}, jobId);

/** Open a synthetic SVG drawing through the real "Open drawing" file chooser and wait until the source is registered and saved. */
export async function openSyntheticDrawing(page, name, svgText) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
  await chooser.setFiles({ name, mimeType: "image/svg+xml", buffer: Buffer.from(svgText) });
  await page.waitForFunction(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.activePlanBinary !== null && state.lastSavedJobRevision === state.job.revision && state.persistenceError === null;
  }, null, { timeout: 60000 });
}
