import { create } from "zustand";

/**
 * Which model the assistant talks to, chosen by the user from the composer.
 *
 * The choice is a routing decision only: it selects the server route, and every provider answers
 * the same request and response contract. Nothing about permissions, tool policy or the safety
 * manual changes with it.
 *
 * Persisted per browser profile so a reload does not silently move the user back to a provider
 * they switched away from.
 */
export type AssistantProvider = "gemini" | "gemini-oauth" | "minimax" | "chatgpt" | "claude";

// Default new and existing profiles to Gemini (reliable tool calling, vision, web search, and rendering);
// subsequent explicit choices persist cleanly.
export const PROVIDER_KEY = "xray:assistant-provider:v3";

/** The local X-Ray server and desktop app use an isolated Codex sign-in for ChatGPT. */
export const PROVIDERS: ReadonlyArray<{ provider: AssistantProvider; label: string; endpoint: string; hint: string }> = [
  { provider: "gemini", label: "Gemini", endpoint: "/api/assistant-ai", hint: "Google Gemini (API key). Supports images, reliable plan tracing, and grounded web search." },
  { provider: "gemini-oauth", label: "Gemini (Google)", endpoint: "/api/gemini-oauth-ai", hint: "Sign in with your Google account via Gemini CLI (no API key). Full X-Ray CAD & engineering MCP tools. No image generation." },
  { provider: "minimax", label: "MiniMax", endpoint: "/api/minimax-ai", hint: "MiniMax. M3 supports source images and screenshots; older M2 models are text only. No grounded web search." },
  { provider: "chatgpt", label: "ChatGPT", endpoint: "/api/chatgpt-ai", hint: "Sign in through Codex on this computer. Supports images, X-Ray tools, and live web search. No image generation." },
  { provider: "claude", label: "Claude", endpoint: "/api/claude-ai", hint: "Sign in through claude.ai in your browser (no API key). Full X-Ray CAD & engineering MCP tools. No image generation." },
];

export function isAssistantProvider(value: unknown): value is AssistantProvider {
  return value === "gemini" || value === "gemini-oauth" || value === "minimax" || value === "chatgpt" || value === "claude";
}

/** Missing or unreadable preferences default to Gemini. */
export function readProvider(raw: string | null | undefined): AssistantProvider {
  return isAssistantProvider(raw) ? raw : "gemini";
}

export function providerEndpoint(provider: AssistantProvider): string {
  return (PROVIDERS.find(entry => entry.provider === provider) ?? PROVIDERS[0]).endpoint;
}

/** Never spend another provider's quota to fill a capability gap. */
export function providerSupportsTool(provider: AssistantProvider, name: string): boolean {
  if (provider === 'gemini') return true;
  if (provider === 'chatgpt') return name !== 'generate_render_visualisation';
  if (provider === 'claude' || provider === 'gemini-oauth') return !['web_search', 'generate_render_visualisation'].includes(name);
  return !['web_search', 'generate_render_visualisation'].includes(name);
}

export function providerToolError(provider: AssistantProvider, name: string): string {
  const capability = name === 'web_search' ? 'Web search' : 'Image generation';
  const supported = name === 'web_search' ? 'Gemini or ChatGPT' : 'Gemini';
  return `${capability} requires ${supported} and is unavailable with ${providerLabel(provider)} selected. No Gemini request was sent.`;
}

export function providerLabel(provider: AssistantProvider): string {
  return (PROVIDERS.find(entry => entry.provider === provider) ?? PROVIDERS[0]).label;
}

/** True only when the user has explicitly persisted a provider choice in storage. */
export function hasExplicitStoredProvider(storage: Pick<Storage, "getItem"> | null | undefined): boolean {
  try { return isAssistantProvider(storage?.getItem(PROVIDER_KEY)); }
  catch { return false; }
}

/**
 * When the user has not explicitly picked a provider and the default is unconfigured/unavailable
 * on this workspace, prefer the alternate provider if it is configured and available.
 */
export function resolveAvailableDefaultProvider(args: {
  explicit: boolean;
  selected: AssistantProvider;
  selectedAvailable: boolean;
  fallbackProvider: AssistantProvider;
  fallbackAvailable: boolean;
}): AssistantProvider {
  const isOAuth = (p: AssistantProvider) => p === "chatgpt" || p === "claude" || p === "gemini-oauth";
  if (!isOAuth(args.selected) && !isOAuth(args.fallbackProvider) && !args.explicit && !args.selectedAvailable && args.fallbackAvailable) return args.fallbackProvider;
  return args.selected;
}

const PROVIDER_FAILURE_RE = /HTTP\s+(\d{3})|rejected|quota|billing|balance|credentials|not configured|disabled|timed out|invalid JSON|incomplete response|connection failed|provider/i;

/**
 * Honest header/rail status label: never reports "Configured" while the most recent request to the
 * active provider failed (e.g. HTTP 402 billing/quota refusal or HTTP 401/403/502 error).
 */
export function deriveAssistantStatusDisplay(args: {
  busy: boolean;
  status: { available: boolean; message: string } | null;
  connected: boolean;
  lastError: string | null;
  aiOff?: boolean;
}): { label: string; ready: boolean; detail: string; failed: boolean } {
  if (args.aiOff) {
    return {
      label: "AI is off for this project",
      ready: false,
      detail: "AI is off for this project. No drawings, quantities, or prompts leave this device.",
      failed: false,
    };
  }
  if (args.busy) {
    return {
      label: "Working",
      ready: Boolean(args.status?.available),
      detail: args.status?.message ?? "Working…",
      failed: false,
    };
  }
  const err = (args.lastError ?? "").trim();
  const isUserStop = /^assistant stopped\b/i.test(err);
  if (err && !isUserStop && PROVIDER_FAILURE_RE.test(err)) {
    const httpMatch = /HTTP\s+(\d{3})/i.exec(err);
    return {
      label: httpMatch ? `Provider error (HTTP ${httpMatch[1]})` : "Provider error",
      ready: false,
      detail: err,
      failed: true,
    };
  }
  if (args.status?.available) {
    return {
      label: args.connected ? "Configured (unverified)" : "Connecting tools",
      ready: true,
      detail: args.status.message,
      failed: false,
    };
  }
  if (args.status) {
    return {
      label: "Connection needed",
      ready: false,
      detail: args.status.message,
      failed: false,
    };
  }
  return {
    label: "Connecting",
    ready: false,
    detail: "Checking provider connection…",
    failed: false,
  };
}

/** A throwing or unavailable storage must never stop the panel from rendering. */
function load(): AssistantProvider {
  try { return readProvider(typeof localStorage === "undefined" ? null : localStorage.getItem(PROVIDER_KEY)); }
  catch { return "gemini"; }
}

export const useAssistantProvider = create<{ provider: AssistantProvider; setProvider: (value: AssistantProvider) => void }>((set) => ({
  provider: load(),
  setProvider: (value) => {
    const provider = readProvider(value);
    try { if (typeof localStorage !== "undefined") localStorage.setItem(PROVIDER_KEY, provider); }
    catch { /* The choice still applies to this session; persistence is a convenience. */ }
    set({ provider });
  },
}));
