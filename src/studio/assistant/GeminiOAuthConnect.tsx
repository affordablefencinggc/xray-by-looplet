import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle2, ExternalLink, Globe, RefreshCw } from "lucide-react";
import { isProjectAiOff, subscribeAiPrivacy } from "../aiPrivacy";
import { isProjectActivityBusy, useProjectActivity } from "../projectActivity";
import { useStudio } from "../store";
import { createChatGptPanel } from "./ChatGptConnect";
import { geminiOAuthConnection } from "./geminiOAuthConnection";
import { useAssistantProvider } from "./provider";
import "./providerSwitch.css";

type Session = Awaited<ReturnType<typeof geminiOAuthConnection>>;
type Action = Parameters<typeof geminiOAuthConnection>[0];
type State = Session["state"] | "checking" | "offline" | "off";
type Mode = "compact" | "settings" | "dialog";
export const GEMINI_OAUTH_CONNECTION_CHANGED = "xray:gemini-oauth-connection-changed";

const messages: Record<State, string> = {
  checking: "Checking Gemini Google-account sign-in…",
  signedOut: "Sign in with your Google account in your browser to use Gemini without an API key.",
  pending: "Waiting for Google sign-in. Finish in your browser, then return to X-Ray.",
  connected: "Gemini is connected to X-Ray via your Google account (no API key).",
  unavailable: "Install Google Gemini CLI (`npm i -g @google/gemini-cli`) on this computer to enable one-click Google sign-in.",
  failed: "Google sign-in did not finish. Try again in your browser.",
  offline: "Could not check Gemini CLI sign-in on this computer.",
  off: "AI is off for this project. You can turn it on in Settings → Administration.",
};

export function GeminiOAuthCard({
  mode,
  state,
  working,
  busy,
  selected,
  onAction,
}: {
  mode: Mode;
  state: State;
  working: boolean;
  busy: boolean;
  selected: boolean;
  onAction: (action: Action | "use") => void;
}) {
  const compact = mode === "compact";
  const connected = state === "connected";
  if (compact && (connected || state === "off" || state === "checking")) return null;
  const login = state === "signedOut" || state === "failed";
  const retry = state === "unavailable" || state === "offline";
  const disabled = working || busy;
  return (
    <section className={`chatgpt-connect${compact ? " is-compact" : ""}`} aria-label="Gemini Google connection" data-state={state}>
      {!compact && (
        <h3>
          {connected ? <CheckCircle2 size={18} /> : <Globe size={18} />} Gemini (Google login)
        </h3>
      )}
      {(!compact || state !== "signedOut") && <p role="status">{messages[state]}</p>}
      {state !== "checking" && (
        <div className="chatgpt-connect-actions">
          {state === "off" && (
            <button className="chatgpt-primary" type="button" disabled>
              Connect Google
            </button>
          )}
          {login && (
            <button className="chatgpt-primary" type="button" disabled={disabled} onClick={() => onAction("login")}>
              <ExternalLink size={16} />
              {working ? "Opening browser…" : state === "failed" ? "Retry Google sign-in" : "Connect Google"}
            </button>
          )}
          {compact && state === "signedOut" && <small>Google browser sign-in · No API key</small>}
          {state === "pending" && (
            <button type="button" disabled={working} onClick={() => onAction("cancel")}>
              Cancel sign-in
            </button>
          )}
          {retry && (
            <button type="button" disabled={disabled} onClick={() => onAction("status")}>
              <RefreshCw size={15} /> Check again
            </button>
          )}
          {connected && (
            <>
              {(mode === "dialog" || !selected) && (
                <button className="chatgpt-primary" type="button" disabled={disabled} onClick={() => onAction("use")}>
                  {selected ? "Open Live Assistant" : "Use Gemini (Google)"}
                </button>
              )}
              <button type="button" disabled={disabled} onClick={() => onAction("logout")}>
                Disconnect Google
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function GeminiOAuthConnect({ mode, onReady, disabled = false }: { mode: Mode; onReady: () => void; disabled?: boolean }) {
  const projectId = useStudio((s) => s.job.id);
  const aiOff = useSyncExternalStore(subscribeAiPrivacy, () => isProjectAiOff(projectId), () => true);
  const busy = useProjectActivity((s) => s.activeActivities > 0 || s.switching);
  const selected = useAssistantProvider((s) => s.provider === "gemini-oauth");
  const current = useRef({ onReady, disabled });
  current.current = { onReady, disabled };
  const controller = useRef<ReturnType<typeof createChatGptPanel> | null>(null);
  const [view, setView] = useState<{ state: State; working: boolean }>({ state: "checking", working: false });

  useEffect(() => {
    if (aiOff) return;
    setView({ state: "checking", working: false });
    const panel = createChatGptPanel({
      request: geminiOAuthConnection,
      allowed: () => useStudio.getState().job.id === projectId && !isProjectAiOff(projectId),
      busy: () => current.current.disabled || isProjectActivityBusy(),
      visible: () => document.visibilityState !== "hidden",
      choice: useAssistantProvider.getState,
      render: (state, working) => setView({ state, working }),
      select: () => {
        useAssistantProvider.getState().setProvider("gemini-oauth");
        current.current.onReady();
      },
      changed: () => window.dispatchEvent(new Event(GEMINI_OAUTH_CONNECTION_CHANGED)),
    });
    controller.current = panel;
    const check = () => void panel.run("status");
    document.addEventListener("visibilitychange", check);
    window.addEventListener(GEMINI_OAUTH_CONNECTION_CHANGED, check);
    check();
    return () => {
      controller.current = null;
      panel.close();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener(GEMINI_OAUTH_CONNECTION_CHANGED, check);
    };
  }, [projectId, aiOff]);

  return (
    <GeminiOAuthCard
      mode={mode}
      state={aiOff ? "off" : view.state}
      working={view.working}
      busy={busy || disabled}
      selected={selected}
      onAction={(action) => void controller.current?.run(action)}
    />
  );
}
