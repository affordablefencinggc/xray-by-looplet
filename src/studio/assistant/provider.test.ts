import test from "node:test";
import assert from "node:assert/strict";
import { PROVIDERS, PROVIDER_KEY, deriveAssistantStatusDisplay, hasExplicitStoredProvider, isAssistantProvider, providerEndpoint, providerLabel, readProvider, resolveAvailableDefaultProvider, providerSupportsTool, providerToolError } from "./provider.ts";

test('MiniMax cannot silently use Gemini-only tools', () => {
  for (const name of ['web_search', 'generate_render_visualisation']) {
    assert.equal(providerSupportsTool('minimax', name), false);
    assert.equal(providerSupportsTool('gemini', name), true);
    assert.match(providerToolError('minimax', name), /No Gemini request was sent/);
  }
  for (const name of ['draw_floor_plan', 'read_attachments', 'capture_model_view']) assert.equal(providerSupportsTool('minimax', name), true);
});

test("an unknown, missing or malformed stored value falls back to Gemini", () => {
  for (const value of [null, undefined, "", "openai", "MINIMAX", "gemini-pro", "{}", "0"]) {
    assert.equal(readProvider(value as string | null), "gemini", `expected fallback for ${JSON.stringify(value)}`);
  }
  assert.equal(readProvider("minimax"), "minimax");
  assert.equal(readProvider("gemini"), "gemini");
});

test("the type guard accepts the shipped providers", () => {
  assert.equal(isAssistantProvider("gemini"), true);
  assert.equal(isAssistantProvider("gemini-oauth"), true);
  assert.equal(isAssistantProvider("minimax"), true);
  assert.equal(isAssistantProvider("chatgpt"), true);
  assert.equal(isAssistantProvider("claude"), true);
  assert.equal(readProvider("gemini-oauth"), "gemini-oauth");
  assert.equal(providerLabel("gemini-oauth"), "Gemini (Google)");
  assert.equal(providerEndpoint("gemini-oauth"), "/api/gemini-oauth-ai");
  assert.equal(providerSupportsTool("gemini-oauth", "generate_parametric_tower"), true);
  assert.equal(providerSupportsTool("gemini-oauth", "generate_render_visualisation"), false);
  assert.equal(readProvider("claude"), "claude");
  assert.equal(providerLabel("claude"), "Claude");
  assert.equal(providerEndpoint("claude"), "/api/claude-ai");
  assert.equal(providerSupportsTool("claude", "generate_parametric_tower"), true);
  assert.equal(providerSupportsTool("claude", "generate_render_visualisation"), false);
  assert.equal(readProvider("chatgpt"), "chatgpt");
  assert.equal(providerLabel("chatgpt"), "ChatGPT");
  assert.equal(providerEndpoint("chatgpt"), "/api/chatgpt-ai");
  assert.equal(providerSupportsTool("chatgpt", "read_attachments"), true);
  assert.equal(providerSupportsTool("chatgpt", "web_search"), true);
  assert.equal(providerSupportsTool("chatgpt", "generate_render_visualisation"), false);
  for (const value of ["openai", "", null, undefined, 1, {}]) assert.equal(isAssistantProvider(value), false);
});

test("each provider routes to its own endpoint and no two share one", () => {
  assert.equal(providerEndpoint("gemini"), "/api/assistant-ai");
  assert.equal(providerEndpoint("minimax"), "/api/minimax-ai");
  const endpoints = PROVIDERS.map(entry => entry.endpoint);
  assert.equal(new Set(endpoints).size, endpoints.length, "two providers sharing a route would silently send to the wrong one");
});

test("an unrecognised provider still resolves to a usable route rather than undefined", () => {
  // Defence in depth: a persisted value from a future build must not produce `fetch(undefined)`.
  assert.equal(providerEndpoint("openai" as never), "/api/assistant-ai");
  assert.equal(providerLabel("openai" as never), "Gemini");
});

test("every provider carries a label and a hint that states its limits", () => {
  for (const entry of PROVIDERS) {
    assert.ok(entry.label.length > 0, `${entry.provider} needs a label`);
    assert.ok(entry.hint.length > 10, `${entry.provider} needs a hint`);
    assert.match(entry.endpoint, /^\/api\//, "an endpoint must be a same-origin app route");
  }
  const minimax = PROVIDERS.find(entry => entry.provider === "minimax")!;
  assert.match(minimax.hint, /M3 supports source images/i, "M3 image support must be stated");
  assert.match(minimax.hint, /M2 models are text only/i, "older model limits must remain explicit");
  assert.match(minimax.hint, /no grounded web search/i, "the search limitation must be stated too");
});

test("the storage key is versioned so a later format cannot be misread", () => {
  assert.match(PROVIDER_KEY, /:v\d+$/);
});

test("audit regressions: auto-fallback to available provider when no explicit choice was saved", () => {
  const emptyStorage = { getItem: () => null };
  const explicitStorage = { getItem: () => "minimax" };
  assert.equal(hasExplicitStoredProvider(emptyStorage), false);
  assert.equal(hasExplicitStoredProvider(explicitStorage), true);
  assert.equal(
    resolveAvailableDefaultProvider({
      explicit: false,
      selected: "minimax",
      selectedAvailable: false,
      fallbackProvider: "gemini",
      fallbackAvailable: true,
    }),
    "gemini",
  );
  assert.equal(
    resolveAvailableDefaultProvider({
      explicit: true,
      selected: "minimax",
      selectedAvailable: false,
      fallbackProvider: "gemini",
      fallbackAvailable: true,
    }),
    "minimax",
    "an explicit user selection is respected",
  );
});

test("audit regressions: status never shows Configured after an HTTP 402 or provider rejection", () => {
  const rejected = deriveAssistantStatusDisplay({
    busy: false,
    status: { available: true, message: "Gemini is configured." },
    connected: true,
    lastError: "Gemini rejected the assistant request (HTTP 402). Check provider access, balance and quota.",
  });
  assert.equal(rejected.failed, true);
  assert.equal(rejected.ready, false);
  assert.equal(rejected.label, "Provider error (HTTP 402)");

  const stopped = deriveAssistantStatusDisplay({
    busy: false,
    status: { available: true, message: "Gemini is configured." },
    connected: true,
    lastError: "Assistant stopped. Completed tool actions remain in the project.",
  });
  assert.equal(stopped.failed, false);
  assert.equal(stopped.ready, true);
});
