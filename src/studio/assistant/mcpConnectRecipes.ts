/**
 * Per-host "connect your AI to X-Ray" one-click recipes (Looplet CRM shared/mcp-connect-recipes.ts parity).
 *
 * Pure data built from the X-Ray MCP connector address — zero API keys, zero raw tokens pasted.
 * Hosts are alphabetical so nothing promotes one AI provider over another.
 */
export const XRAY_CONNECT_TEST_QUESTION =
  "Using X-Ray, call xray_bootstrap and tell me my active project, readiness gates, and available engineering solvers.";

export const XRAY_CONNECTOR_NAME = "X-Ray by Looplet";
export const XRAY_CONNECTOR_DESCRIPTION =
  "X-Ray CAD, structural physics, NCC egress, MEP vertical risers & AIQS quantity surveying MCP server";

export type XrayConnectActionKind = "link" | "command" | "copy-address" | "copy";

export interface XrayConnectAction {
  kind: XrayConnectActionKind;
  label: string;
  value: string;
  openUrl?: string;
}

export interface XrayConnectRecipe {
  id: string;
  name: string;
  effort: string;
  requirements: string;
  primary: XrayConnectAction;
  fallbacks: XrayConnectAction[];
  steps: string[];
  enableInChatHint: string;
  note?: string;
}

const SERVER_NAME = "xray";
const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function base64Utf8(text: string): string {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
  }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += BASE64_ALPHABET[(triple >> 18) & 63];
    out += BASE64_ALPHABET[(triple >> 12) & 63];
    out += b === undefined ? "=" : BASE64_ALPHABET[(triple >> 6) & 63];
    out += c === undefined ? "=" : BASE64_ALPHABET[triple & 63];
  }
  return out;
}

export function buildXrayClaudeInstallUrl(connectorUrl: string): string {
  return (
    "https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=" +
    encodeURIComponent(XRAY_CONNECTOR_NAME) +
    "&connectorUrl=" +
    encodeURIComponent(connectorUrl)
  );
}

export function buildXrayCursorInstallUrl(connectorUrl: string): string {
  const config = base64Utf8(JSON.stringify({ url: connectorUrl }));
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=${SERVER_NAME}&config=${encodeURIComponent(config)}`;
}

export function buildXrayVsCodeInstallUrl(connectorUrl: string): string {
  return `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: SERVER_NAME, type: "http", url: connectorUrl }))}`;
}

export function buildXrayClaudeCodeCommand(connectorUrl: string): string {
  return `claude mcp add --transport http --scope user ${SERVER_NAME} ${connectorUrl}`;
}

export function buildXrayCodexCommand(connectorUrl: string): string {
  return `codex mcp add ${SERVER_NAME} --url ${connectorUrl}`;
}

export function buildXrayGeminiCommand(connectorUrl: string): string {
  return `gemini mcp add --transport http --scope user ${SERVER_NAME} ${connectorUrl}`;
}

export function buildXrayConnectRecipes(connectorUrl: string): XrayConnectRecipe[] {
  return [
    {
      id: "chatgpt",
      name: "ChatGPT",
      effort: "Built-in 1-click sign-in",
      requirements: "ChatGPT Free, Plus, Pro or Team (no API key)",
      primary: {
        kind: "copy-address",
        label: "Copy X-Ray MCP URL",
        value: connectorUrl,
        openUrl: "https://chatgpt.com/",
      },
      fallbacks: [
        { kind: "copy", label: "Copy name", value: XRAY_CONNECTOR_NAME },
        { kind: "copy", label: "Copy description", value: XRAY_CONNECTOR_DESCRIPTION },
      ],
      steps: [
        "For instant in-app ChatGPT, click Connect ChatGPT above — signs in through your browser with no API key.",
        "To connect ChatGPT Desktop / Web as an external MCP host, paste the X-Ray MCP URL under Developer mode → Connectors.",
        "Start a new chat and ask the verification question.",
      ],
      enableInChatHint: "Click Connect ChatGPT above or pick X-Ray in Developer mode",
    },
    {
      id: "claude",
      name: "Claude",
      effort: "1-click browser sign-in",
      requirements: "Claude Pro, Max, Team or Enterprise (no API key)",
      primary: {
        kind: "link",
        label: "Open Claude connector setup",
        value: buildXrayClaudeInstallUrl(connectorUrl),
      },
      fallbacks: [
        { kind: "copy-address", label: "Copy X-Ray MCP URL", value: connectorUrl },
      ],
      steps: [
        "For instant in-app Claude, click Connect Claude above — signs in through claude.ai with no API key.",
        "To connect Claude.ai / Claude Desktop as an external MCP host, open the connector link and confirm Add.",
        "Start a new chat and send the test question.",
      ],
      enableInChatHint: "Click Connect Claude above or enable X-Ray in Connectors",
    },
    {
      id: "claude-code",
      name: "Claude Code",
      effort: "1 command",
      requirements: "Claude Code CLI (browser login)",
      primary: {
        kind: "command",
        label: "Copy Claude Code command",
        value: buildXrayClaudeCodeCommand(connectorUrl),
      },
      fallbacks: [],
      steps: [
        "Run the one-line command in your terminal.",
        "Start a new Claude Code session and call xray_bootstrap.",
      ],
      enableInChatHint: "X-Ray tools load automatically in every Claude Code session",
    },
    {
      id: "codex",
      name: "Codex CLI",
      effort: "1 command",
      requirements: "OpenAI Codex CLI (browser login)",
      primary: {
        kind: "command",
        label: "Copy Codex command",
        value: buildXrayCodexCommand(connectorUrl),
      },
      fallbacks: [],
      steps: [
        "Run the one-line command in your terminal.",
        "Start a new Codex session; X-Ray guides the model automatically via xray_bootstrap.",
      ],
      enableInChatHint: "X-Ray tools load automatically in Codex",
    },
    {
      id: "cursor",
      name: "Cursor",
      effort: "1 click",
      requirements: "Cursor IDE",
      primary: {
        kind: "link",
        label: "Install in Cursor",
        value: buildXrayCursorInstallUrl(connectorUrl),
      },
      fallbacks: [{ kind: "copy-address", label: "Copy X-Ray MCP URL", value: connectorUrl }],
      steps: [
        "Click Install in Cursor and confirm the MCP server prompt.",
        "Open a new Composer / Agent chat and call xray_bootstrap.",
      ],
      enableInChatHint: "Enabled automatically under Cursor Settings → MCP",
    },
    {
      id: "gemini-cli",
      name: "Gemini CLI",
      effort: "1 command",
      requirements: "Google Gemini CLI (Google OAuth login)",
      primary: {
        kind: "command",
        label: "Copy Gemini CLI command",
        value: buildXrayGeminiCommand(connectorUrl),
      },
      fallbacks: [],
      steps: [
        "Run the one-line command in your terminal (signs in with your Google account — no API key).",
        "Start a new Gemini CLI chat and ask the test question.",
      ],
      enableInChatHint: "X-Ray tools load automatically in Gemini CLI",
    },
    {
      id: "vscode",
      name: "VS Code",
      effort: "1 click",
      requirements: "VS Code with Copilot / MCP support",
      primary: {
        kind: "link",
        label: "Install in VS Code",
        value: buildXrayVsCodeInstallUrl(connectorUrl),
      },
      fallbacks: [{ kind: "copy-address", label: "Copy X-Ray MCP URL", value: connectorUrl }],
      steps: [
        "Click Install in VS Code and confirm.",
        "Open Copilot Chat in Agent mode and call xray_bootstrap.",
      ],
      enableInChatHint: "Pick X-Ray in VS Code MCP tools",
    },
  ];
}
