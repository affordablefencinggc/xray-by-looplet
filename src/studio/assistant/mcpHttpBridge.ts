/**
 * Live Tauri WebView Bridge for X-Ray's Local Streamable HTTP MCP Server (http://127.0.0.1:47821/mcp).
 *
 * On desktop mount:
 * 1. Pushes the full live X-Ray tool catalog (with `readOnlyHint` annotations derived from toolRegistry.ts)
 *    to Rust (`xray_mcp_http_register_tools`) and keeps Grant Level + Plan Mode synced.
 * 2. Listens to `xray:mcp-bridge-call` emitted by Rust whenever an external AI host (Claude Code, Cursor,
 *    Codex CLI, VS Code, Gemini CLI, Antigravity) sends a JSON-RPC `tools/call` to `POST /mcp`.
 * 3. Runs the REAL live workspace tool through `getAssistantMcp()` (enforcing Grant Level, Tool Groups,
 *    Plan Mode, G0 project/revision & professional authority gates, and driving the live AI mouse pointer + 2D/3D canvas!) and replies to Rust
 *    via `xray_mcp_http_respond`.
 */
import { getToolContract } from "./toolRegistry.ts";
import {
  ALWAYS_OPEN_PLUMBING_TOOLS,
  evaluateMcpGovernanceCall,
  isToolWriteForGovernance,
  useMcpGovernance,
  type McpGovernancePolicy,
} from "./mcpGovernance.ts";
import { checkProfessionalAction } from "./workPacket.ts";

export interface ExternalMcpToolDescriptor {
  name: string;
  description: string;
  inputSchema: object;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
}

export interface BridgeCallRequest {
  callId: string;
  name: string;
  arguments: Record<string, unknown>;
  grantLevel: string;
  planMode: boolean;
}

export function buildExternalToolDescriptors(
  tools: ReadonlyArray<{ name: string; description?: string; inputSchema: object }>,
): ExternalMcpToolDescriptor[] {
  return tools.map((tool) => {
    const readOnly = ALWAYS_OPEN_PLUMBING_TOOLS.has(tool.name) || !isToolWriteForGovernance(tool.name);
    const contract = getToolContract(tool.name);
    return {
      name: tool.name,
      description: tool.description || contract?.doneTitle || tool.name,
      inputSchema: tool.inputSchema,
      annotations: {
        readOnlyHint: readOnly,
        destructiveHint: false,
        idempotentHint: readOnly,
        openWorldHint: tool.name === "web_search",
      },
    };
  });
}

/** Pure testable dispatcher used by the live Tauri event listener. */
export async function executeExternalMcpBridgeCall(
  req: BridgeCallRequest,
  deps: {
    getPolicy: () => McpGovernancePolicy;
    callTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
    onToolStart?: (name: string, args: Record<string, unknown>) => void;
    onToolEnd?: (name: string, isError: boolean) => void;
  },
): Promise<unknown> {
  try {
    checkProfessionalAction(req.name);
    const policy: McpGovernancePolicy = {
      ...deps.getPolicy(),
      grantLevel: req.grantLevel === "drafts" ? "drafts" : "read",
      planMode: Boolean(req.planMode),
    };
    const decision = evaluateMcpGovernanceCall(req.name, policy, { isExternalClient: true });
    if (decision.action === "refuse") {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: false,
              code: decision.code,
              group: decision.group ?? null,
              applied: false,
              message: decision.message,
            }),
          },
        ],
      };
    }
    if (decision.action === "preview") {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              planMode: decision.code === "PLAN_MODE_ACTIVE",
              code: decision.code,
              group: decision.group ?? null,
              applied: false,
              tool: req.name,
              preview: req.arguments ?? {},
              message: decision.message,
            }),
          },
        ],
      };
    }

    deps.onToolStart?.(req.name, req.arguments ?? {});
    let isError = false;
    try {
      const result = await deps.callTool(req.name, req.arguments ?? {});
      isError = Boolean((result as { isError?: boolean } | null)?.isError);
      return result;
    } finally {
      deps.onToolEnd?.(req.name, isError);
    }
  } catch (error) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: error instanceof Error ? error.message : "External MCP tool execution failed.",
        },
      ],
    };
  }
}

let bridgeMounted = false;

/** Mounts the live Rust <-> WebView Streamable HTTP MCP bridge once inside Tauri Desktop. */
export function startNativeMcpHttpBridge(): () => void {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window) || bridgeMounted) {
    return () => {};
  }
  bridgeMounted = true;
  let disposed = false;
  let unlisten: (() => void) | null = null;
  let unsubGov: (() => void) | null = null;

  void (async () => {
    try {
      const [{ invoke }, { listen }, { getAssistantMcp }, { useAssistantPointer }] = await Promise.all([
        import("@tauri-apps/api/core"),
        import("@tauri-apps/api/event"),
        import("./session"),
        import("./assistantPointer"),
      ]);
      if (disposed) return;

      const syncCatalogAndPolicy = async () => {
        if (disposed) return;
        const policy = useMcpGovernance.getState().policy;
        await invoke("xray_mcp_http_configure", {
          grantLevel: policy.grantLevel,
          planMode: policy.planMode,
        });
        const session = await getAssistantMcp();
        await session.refreshTools?.();
        const descriptors = buildExternalToolDescriptors(session.tools);
        await invoke("xray_mcp_http_register_tools", { tools: descriptors });
      };

      await syncCatalogAndPolicy();

      unsubGov = useMcpGovernance.subscribe(() => {
        void syncCatalogAndPolicy();
      });

      unlisten = await listen<BridgeCallRequest>("xray:mcp-bridge-call", async (event) => {
        const req = event.payload;
        const pointer = useAssistantPointer.getState();
        const result = await executeExternalMcpBridgeCall(req, {
          getPolicy: () => useMcpGovernance.getState().policy,
          callTool: async (name, args) => {
            const session = await getAssistantMcp();
            return session.client.callTool({ name, arguments: args }, undefined, { timeout: 120_000 });
          },
          onToolStart: (name, args) => {
            pointer.startTurn("External MCP");
            pointer.notifyToolStart(name, args);
          },
          onToolEnd: (name, isError) => {
            pointer.notifyToolEnd(name, isError);
            pointer.finishTurn();
          },
        });
        await invoke("xray_mcp_http_respond", {
          input: { callId: req.callId, result },
        });
      });
    } catch {
      /* ignore when outside Tauri runtime */
    }
  })();

  return () => {
    disposed = true;
    bridgeMounted = false;
    unlisten?.();
    unsubGov?.();
  };
}
