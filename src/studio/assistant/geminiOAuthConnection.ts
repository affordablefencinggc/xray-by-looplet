/**
 * Native Gemini CLI Google-OAuth connection & transport (browser Google sign-in — zero API key).
 * Mirrors claudeConnection.ts & chatGptConnection.ts.
 */
import { AI_OFF_MESSAGE, isProjectAiOff } from "../aiPrivacy.ts";
import { safeErrorText } from "../../lib/credentialShapes.ts";
import { chatGptState, parseChatGptReply, prepareChatGptTurn } from "./chatGptProtocol.ts";
import { assistantResponseSchema, type AssistantRequest } from "./contract.ts";

export const GEMINI_OAUTH_MODEL = "Gemini-OAuth";
type ConnectionAction = "status" | "login" | "cancel" | "logout";

export async function geminiOAuthConnection(action: ConnectionAction) {
  const inactive = (message: string) => ({
    provider: "Gemini (Google)",
    model: GEMINI_OAUTH_MODEL,
    configured: false,
    available: false,
    state: "unavailable" as const,
    message,
  });
  if ((action === "status" || action === "login") && isProjectAiOff()) return inactive(AI_OFF_MESSAGE);
  if (!(typeof window !== "undefined" && "__TAURI_INTERNALS__" in window)) {
    return inactive("Gemini Google-account sign-in runs inside the X-Ray desktop app.");
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const data: unknown = await invoke("xray_gemini_oauth_connection", { action });
    const { state, message } = chatGptState.parse(data);
    const available = state === "connected";
    return {
      state,
      provider: "Gemini (Google)",
      model: GEMINI_OAUTH_MODEL,
      configured: available,
      available,
      message: safeErrorText(message, "Check Gemini CLI Google sign-in on this computer."),
    };
  } catch {
    return inactive("Install Google Gemini CLI (`npm i -g @google/gemini-cli`) for one-click Google sign-in.");
  }
}

export async function nativeGeminiOAuthTurn(request: AssistantRequest, signal: AbortSignal) {
  const turn = prepareChatGptTurn(request);
  const { invoke } = await import("@tauri-apps/api/core");
  signal.throwIfAborted();
  const cancel = () => {
    void invoke("xray_gemini_oauth_cancel", { requestId: turn.requestId }).catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const output = await invoke<Parameters<typeof parseChatGptReply>[1]>("xray_gemini_oauth_turn", { turn }).catch(
      (error) => {
        throw Error(safeErrorText(error, "Gemini (Google login) request failed. Check your Google sign-in."));
      },
    );
    signal.throwIfAborted();
    const parsed = parseChatGptReply(request, output);
    return assistantResponseSchema.parse({ ...parsed, model: GEMINI_OAUTH_MODEL });
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
