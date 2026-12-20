/**
 * Desktop bridge for zero-terminal 1-click MCP host wiring and automatic AI sign-in setup.
 * Safe no-op in pure browser mode.
 */

export type McpHostId =
  | "claude-code"
  | "claude-desktop"
  | "gemini-cli"
  | "codex"
  | "cursor"
  | "vscode";

export type McpHostStatus = {
  id: McpHostId;
  name: string;
  installed: boolean;
  connected: boolean;
  endpoint: string;
  detail: string;
};

export type AiCliSetupResult = {
  ok: boolean;
  alreadyInstalled: boolean;
  message: string;
};

export const MCP_HOSTS_CHANGED_EVENT = "xray:mcp-hosts-changed";

export function isDesktopApp(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function listMcpHosts(): Promise<McpHostStatus[]> {
  if (!isDesktopApp()) return [];
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<McpHostStatus[]>("xray_mcp_hosts_status");
  } catch {
    return [];
  }
}

export async function setMcpHostConnected(
  hostId: McpHostId,
  connect: boolean,
): Promise<McpHostStatus | null> {
  if (!isDesktopApp()) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  const updated = await invoke<McpHostStatus>("xray_mcp_host_connect", {
    hostId,
    connect,
  });
  window.dispatchEvent(new Event(MCP_HOSTS_CHANGED_EVENT));
  return updated;
}

export async function connectAllInstalledMcpHosts(): Promise<McpHostStatus[]> {
  if (!isDesktopApp()) return [];
  const { invoke } = await import("@tauri-apps/api/core");
  const updated = await invoke<McpHostStatus[]>("xray_mcp_connect_all");
  window.dispatchEvent(new Event(MCP_HOSTS_CHANGED_EVENT));
  return updated;
}

export async function ensureMcpHostConnected(hostId: McpHostId): Promise<void> {
  if (!isDesktopApp()) return;
  try {
    await setMcpHostConnected(hostId, true);
  } catch {
    /* best-effort background wire; user can retry in MCP Hub */
  }
}

export async function setupAiProviderRuntime(
  provider: "claude" | "gemini" | "chatgpt",
): Promise<AiCliSetupResult> {
  if (!isDesktopApp()) {
    return {
      ok: false,
      alreadyInstalled: false,
      message: "One-click setup is available in the X-Ray Desktop app.",
    };
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<AiCliSetupResult>("xray_ai_cli_setup", { provider });
  } catch {
    return {
      ok: false,
      alreadyInstalled: false,
      message: "Could not complete automatic setup on this computer.",
    };
  }
}
