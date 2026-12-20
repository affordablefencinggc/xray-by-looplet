import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claudeConnection } from "./claudeConnection.ts";
import { geminiOAuthConnection } from "./geminiOAuthConnection.ts";

test("claudeConnection returns desktop-only unavailable in web mode without firing a 404 fetch", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw Error("fetch must not be called in web mode");
  }) as typeof fetch;

  try {
    const res = await claudeConnection("status");
    assert.equal(fetchCalls, 0);
    assert.equal(res.state, "unavailable");
    assert.equal(res.available, false);
    assert.match(res.message, /desktop app/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("geminiOAuthConnection returns desktop-only unavailable in web mode without firing a 404 fetch", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw Error("fetch must not be called in web mode");
  }) as typeof fetch;

  try {
    const res = await geminiOAuthConnection("status");
    assert.equal(fetchCalls, 0);
    assert.equal(res.state, "unavailable");
    assert.equal(res.available, false);
    assert.match(res.message, /desktop app/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("McpConnectionButton portals WorkspaceDialog outside studio-header-actions and Studio guards hydration pane overwrites", () => {
  const mcp = readFileSync(new URL("../McpConnectionButton.tsx", import.meta.url), "utf8");
  assert.match(mcp, /createPortal\(/);
  assert.match(mcp, /document\.querySelector\("\.workbench"\)\s*\?\?\s*document\.body/);

  const studio = readFileSync(new URL("../Studio.tsx", import.meta.url), "utf8");
  assert.match(studio, /createHydrationPaneGuard\(/);
  assert.match(studio, /!paneParam && !paneGuard\.userNavigated\(\)/);
});
