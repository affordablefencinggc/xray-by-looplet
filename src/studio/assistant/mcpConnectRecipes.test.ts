import test from "node:test";
import assert from "node:assert/strict";
import {
  XRAY_CONNECT_TEST_QUESTION,
  buildXrayClaudeCodeCommand,
  buildXrayClaudeInstallUrl,
  buildXrayCodexCommand,
  buildXrayConnectRecipes,
  buildXrayCursorInstallUrl,
  buildXrayGeminiCommand,
  buildXrayVsCodeInstallUrl,
} from "./mcpConnectRecipes.ts";

test("X-Ray MCP connect recipes cover every major AI host alphabetically with zero API keys or raw tokens", () => {
  const url = "http://127.0.0.1:47821/mcp";
  const recipes = buildXrayConnectRecipes(url);
  assert.deepEqual(
    recipes.map((r) => r.id),
    ["chatgpt", "claude", "claude-code", "codex", "cursor", "gemini-cli", "vscode"],
  );
  assert.match(buildXrayClaudeInstallUrl(url), /^https:\/\/claude\.ai\/customize\/connectors\?/);
  assert.match(buildXrayCursorInstallUrl(url), /^cursor:\/\/anysphere\.cursor-deeplink\/mcp\/install\?name=xray/);
  assert.match(buildXrayVsCodeInstallUrl(url), /^vscode:mcp\/install\?/);
  assert.equal(buildXrayClaudeCodeCommand(url), `claude mcp add --transport http --scope user xray ${url}`);
  assert.equal(buildXrayCodexCommand(url), `codex mcp add xray --url ${url}`);
  assert.equal(buildXrayGeminiCommand(url), `gemini mcp add --transport http --scope user xray ${url}`);
  assert.match(XRAY_CONNECT_TEST_QUESTION, /xray_bootstrap/);
  for (const r of recipes) {
    assert.ok(!/api[_-]?key|bearer|secret|token/i.test(r.primary.value), `${r.id} must never embed secrets`);
  }
});
