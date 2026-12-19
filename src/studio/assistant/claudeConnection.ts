/**
 * Native Claude OAuth connection & headless structured-output transport (zero API keys).
 * Mirrors chatGptConnection.ts; Claude CLI owns claude.ai OAuth browser sign-in.
 */
import { AI_OFF_MESSAGE, isProjectAiOff } from "../aiPrivacy.ts";
import { safeErrorText } from "../../lib/credentialShapes.ts";
import { chatGptState, parseChatGptReply, prepareChatGptTurn } from "./chatGptProtocol.ts";
import { assistantResponseSchema, type AssistantRequest } from "./contract.ts";
import { providerEndpoint } from "./provider.ts";

export const CLAUDE_MODEL = "Claude-OAuth";
type ConnectionAction = "status" | "login" | "cancel" | "logout";

export async function claudeConnection(action: ConnectionAction) {
  const inactive = (message: string) => ({
    provider: "Claude",
    model: CLAUDE_MODEL,
    configured: false,
    available: false,
    state: "unavailable" as const,
    message,
  });
  if ((action === "status" || action === "login") && isProjectAiOff()) return inactive(AI_OFF_MESSAGE);
  try {
    let data: unknown;
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      const { invoke } = await import("@tauri-apps/api/core");
      data = await invoke("xray_claude_connection", { action });
    } else {
      const response = await fetch(providerEndpoint("claude"), {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json", "X-Xray-Client": "live-assistant" },
        body: JSON.stringify({ action }),
      });
      if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
        return inactive("Claude one-click browser sign-in runs inside the X-Ray desktop app.");
      }
      data = await response.json();
    }
    const { state, message } = chatGptState.parse(data);
    const available = state === "connected";
    return {
      state,
      provider: "Claude",
      model: CLAUDE_MODEL,
      configured: available,
      available,
      message: safeErrorText(message, "Check the Claude connection on this computer."),
    };
  } catch {
    return inactive("Could not check Claude on this computer. Check that Claude Code CLI is installed.");
  }
}

export async function nativeClaudeTurn(request: AssistantRequest, signal: AbortSignal) {
  const turn = prepareChatGptTurn(request);
  const { invoke } = await import("@tauri-apps/api/core");
  signal.throwIfAborted();
  const cancel = () => {
    void invoke("xray_claude_cancel", { requestId: turn.requestId }).catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const output = await invoke<Parameters<typeof parseChatGptReply>[1]>("xray_claude_turn", { turn }).catch(
      (error) => {
        throw Error(safeErrorText(error, "Claude request failed. Check your claude.ai sign-in."));
      },
    );
    signal.throwIfAborted();
    const parsed = parseChatGptReply(request, output);
    return assistantResponseSchema.parse({ ...parsed, model: CLAUDE_MODEL });
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
