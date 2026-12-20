import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Download, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { isProjectAiOff, subscribeAiPrivacy } from "../aiPrivacy";
import { isProjectActivityBusy, useProjectActivity } from "../projectActivity";
import { useStudio } from "../store";
import { claudeConnection } from "./claudeConnection";
import { createChatGptPanel } from "./ChatGptConnect";
import { ensureMcpHostConnected, isDesktopApp, setupAiProviderRuntime } from "./mcpHosts";
import { useAssistantProvider } from "./provider";
import "./providerSwitch.css";

type Session = Awaited<ReturnType<typeof claudeConnection>>;
type Action = Parameters<typeof claudeConnection>[0];
type State = Session["state"] | "checking" | "offline" | "off";
type Mode = "compact" | "settings" | "dialog";
export const CLAUDE_CONNECTION_CHANGED = "xray:claude-connection-changed";

const messages: Record<State, string> = {
  checking: "Checking the Claude connection…",
  signedOut: "Sign in through claude.ai in your browser to use Claude in Live Assistant. No API key needed.",
  pending: "Waiting for sign-in. Finish in your browser, then return to X-Ray.",
  connected: "Claude is connected to X-Ray via your claude.ai account (no API key).",
  unavailable: "Claude sign-in isn't set up on this computer yet. Click Set up & Sign in for 1-click setup (no terminal needed).",
  failed: "Sign-in did not finish. Try again in your browser.",
  offline: "Could not check the Claude connection on this computer.",
  off: "AI is off for this project. You can turn it on in Settings → Administration.",
};

export function ClaudeCard({
  mode,
  state,
  working,
  busy,
  selected,
  onAction,
  setupNote,
  settingUp,
  onSetup,
}: {
  mode: Mode;
  state: State;
  working: boolean;
  busy: boolean;
  selected: boolean;
  onAction: (action: Action | "use") => void;
  setupNote?: string;
  settingUp?: boolean;
  onSetup?: () => void;
}) {
  const compact = mode === "compact";
  const connected = state === "connected";
  if (compact && (connected || state === "off" || state === "checking")) return null;
  const login = state === "signedOut" || state === "failed";
  const retry = state === "unavailable" || state === "offline";
  const disabled = working || busy || Boolean(settingUp);
  const desktop = isDesktopApp();
  const statusText =
    setupNote ||
    (state === "unavailable" && !desktop
      ? "Open the X-Ray desktop app for 1-click Claude browser sign-in (no API key needed)."
      : messages[state]);
  return (
    <section className={`chatgpt-connect${compact ? " is-compact" : ""}`} aria-label="Claude connection" data-state={state}>
      {!compact && (
        <h3>
          {connected ? <CheckCircle2 size={18} /> : <Sparkles size={18} />} Claude
        </h3>
      )}
      {(!compact || state !== "signedOut") && <p role="status">{statusText}</p>}
      {state !== "checking" && (
        <div className="chatgpt-connect-actions">
          {state === "off" && (
            <button className="chatgpt-primary" type="button" disabled>
              Connect Claude
            </button>
          )}
          {login && (
            <button className="chatgpt-primary" type="button" disabled={disabled} onClick={() => onAction("login")}>
              <ExternalLink size={16} />
              {working ? "Opening browser…" : state === "failed" ? "Retry Claude sign-in" : "Connect Claude"}
            </button>
          )}
          {compact && state === "signedOut" && <small>claude.ai browser sign-in · No API key</small>}
          {state === "pending" && (
            <button type="button" disabled={working} onClick={() => onAction("cancel")}>
              Cancel sign-in
            </button>
          )}
          {state === "unavailable" && onSetup && isDesktopApp() && (
            <button className="chatgpt-primary" type="button" disabled={disabled} onClick={onSetup}>
              <Download size={15} /> {settingUp ? "Setting up Claude…" : "Set up & Sign in"}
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
                  {selected ? "Open Live Assistant" : "Use Claude"}
                </button>
              )}
              <button type="button" disabled={disabled} onClick={() => onAction("logout")}>
                Disconnect Claude
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function ClaudeConnect({ mode, onReady, disabled = false }: { mode: Mode; onReady: () => void; disabled?: boolean }) {
  const projectId = useStudio((s) => s.job.id);
  const aiOff = useSyncExternalStore(subscribeAiPrivacy, () => isProjectAiOff(projectId), () => true);
  const busy = useProjectActivity((s) => s.activeActivities > 0 || s.switching);
  const selected = useAssistantProvider((s) => s.provider === "claude");
  const current = useRef({ onReady, disabled });
  current.current = { onReady, disabled };
  const controller = useRef<ReturnType<typeof createChatGptPanel> | null>(null);
  const [view, setView] = useState<{ state: State; working: boolean }>({ state: "checking", working: false });
  const [settingUp, setSettingUp] = useState(false);
  const [setupNote, setSetupNote] = useState("");

  useEffect(() => {
    if (aiOff) return;
    setView({ state: "checking", working: false });
    const panel = createChatGptPanel({
      request: claudeConnection,
      allowed: () => useStudio.getState().job.id === projectId && !isProjectAiOff(projectId),
      busy: () => current.current.disabled || isProjectActivityBusy(),
      visible: () => document.visibilityState !== "hidden",
      choice: useAssistantProvider.getState,
      render: (state, working) => setView({ state, working }),
      select: () => {
        useAssistantProvider.getState().setProvider("claude");
        void ensureMcpHostConnected("claude-code");
        current.current.onReady();
      },
      changed: () => window.dispatchEvent(new Event(CLAUDE_CONNECTION_CHANGED)),
    });
    controller.current = panel;
    const check = () => void panel.run("status");
    document.addEventListener("visibilitychange", check);
    window.addEventListener(CLAUDE_CONNECTION_CHANGED, check);
    check();
    return () => {
      controller.current = null;
      panel.close();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener(CLAUDE_CONNECTION_CHANGED, check);
    };
  }, [projectId, aiOff]);

  async function handleOneClickSetup() {
    setSettingUp(true);
    setSetupNote("Setting up Claude sign-in automatically (no terminal needed)…");
    const res = await setupAiProviderRuntime("claude");
    setSettingUp(false);
    setSetupNote(
      res.ok
        ? "Claude sign-in is ready — opening browser…"
        : "Automatic Claude setup could not finish on this computer. Check your connection and try again.",
    );
    if (res.ok) {
      await ensureMcpHostConnected("claude-code");
      await controller.current?.run("login");
    }
  }

  return (
    <ClaudeCard
      mode={mode}
      state={aiOff ? "off" : view.state}
      working={view.working}
      busy={busy || disabled}
      selected={selected}
      setupNote={setupNote}
      settingUp={settingUp}
      onSetup={() => void handleOneClickSetup()}
      onAction={(action) => void controller.current?.run(action)}
    />
  );
}
