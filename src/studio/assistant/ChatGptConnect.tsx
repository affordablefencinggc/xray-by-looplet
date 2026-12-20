import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Download, ExternalLink, MessageCircle, RefreshCw } from "lucide-react";
import { isProjectAiOff, subscribeAiPrivacy } from "../aiPrivacy";
import { isProjectActivityBusy, useProjectActivity } from "../projectActivity";
import { useStudio } from "../store";
import { chatGptConnection } from "./chatGptConnection";
import { ensureMcpHostConnected, isDesktopApp, setupAiProviderRuntime } from "./mcpHosts";
import { useAssistantProvider } from "./provider";
import "./providerSwitch.css";

type Session = Awaited<ReturnType<typeof chatGptConnection>>;
type Action = Parameters<typeof chatGptConnection>[0];
type State = Session["state"] | "checking" | "offline" | "off";
type Mode = "compact" | "settings" | "dialog";
export const CHATGPT_CONNECTION_CHANGED = "xray:chatgpt-connection-changed";

// Keep the sign-in intent on the control that received the click. Merely seeing a
// connected account on startup, in another dialog or after a reload is never consent.
export function createChatGptPanel(options: {
  request: typeof chatGptConnection;
  allowed: () => boolean;
  busy: () => boolean;
  visible: () => boolean;
  choice: () => object;
  render: (state: State, working: boolean) => void;
  select: () => void;
  changed: () => void;
}) {
  let generation = 0;
  let closed = false;
  let working = false;
  let state: State = "checking";
  let intent: object | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const update = (next: State, saving = false) => {
    state = next;
    working = saving;
    options.render(state, working);
  };
  const canSelect = () => !closed && options.allowed() && !options.busy() && options.visible();

  async function run(action: Action | "use") {
    if (closed || working || !options.allowed() || !options.visible()) return;
    if (action !== "status" && action !== "cancel" && options.busy()) return;
    if (action === "use") {
      if (state === "connected") options.select();
      return;
    }
    clearTimeout(timer);
    const ticket = ++generation;
    if (action !== "status") {
      intent = action === "login" ? options.choice() : null;
      update(state, true);
    }
    let next: State;
    try {
      const result = await options.request(action);
      // Only the enumerated state is displayed. CLI details can include account names.
      next = result.state === "connected" && !result.available ? "unavailable" : result.state;
    } catch {
      next = "offline";
    }
    if (closed || ticket !== generation || !options.allowed()) return;
    update(next);
    if (next === "pending") {
      timer = setTimeout(() => void run("status"), 2000);
      return;
    }
    const signedIn = next === "connected" && intent !== null;
    if (signedIn && !options.visible()) return; // recheck on return from the browser
    const select = signedIn && intent === options.choice() && canSelect();
    intent = null;
    if (select) options.select();
    if (signedIn || action === "logout" || action === "cancel") options.changed();
  }
  return {
    run,
    close() { closed = true; clearTimeout(timer); intent = null; },
  };
}

const messages: Record<State, string> = {
  checking: "Checking the ChatGPT connection…",
  signedOut: "Sign in through your browser to use ChatGPT in Live Assistant. No API key needed.",
  pending: "Waiting for sign-in. Finish in your browser, then return to X-Ray.",
  connected: "ChatGPT is connected to X-Ray on this computer.",
  unavailable: "ChatGPT sign-in isn't set up on this computer yet. Click Set up & Sign in for 1-click setup (no terminal needed).",
  failed: "Sign-in did not finish. Try again in your browser.",
  offline: "Could not check the connection. Check that X-Ray is running locally and try again.",
  off: "AI is off for this project. You can turn it on in Settings → Administration.",
};

export function ChatGptCard({ mode, state, working, busy, selected, onAction, setupNote, settingUp, onSetup }: {
  mode: Mode; state: State; working: boolean; busy: boolean; selected: boolean;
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
  const desktop = typeof isDesktopApp === "function" && isDesktopApp();
  const statusText =
    setupNote ||
    (state === "unavailable" && !desktop
      ? "Open the X-Ray desktop app for 1-click ChatGPT browser sign-in (no API key needed)."
      : messages[state]);
  return <section className={`chatgpt-connect${compact ? " is-compact" : ""}`} aria-label="ChatGPT connection" data-state={state}>
    {!compact && <h3>{connected ? <CheckCircle2 size={18} /> : <MessageCircle size={18} />} ChatGPT</h3>}
    {(!compact || state !== "signedOut") && <p role="status">{statusText}</p>}
    {state !== "checking" && <div className="chatgpt-connect-actions">
      {state === "off" && <button className="chatgpt-primary" type="button" disabled>Connect ChatGPT</button>}
      {login && <button className="chatgpt-primary" type="button" disabled={disabled} onClick={() => onAction("login")}>
        <ExternalLink size={16} />{working ? "Opening browser…" : state === "failed" ? "Retry ChatGPT sign-in" : "Connect ChatGPT"}
      </button>}
      {compact && state === "signedOut" && <small>Browser sign-in · No API key</small>}
      {state === "pending" && <button type="button" disabled={working} onClick={() => onAction("cancel")}>Cancel sign-in</button>}
      {state === "unavailable" && onSetup && isDesktopApp() && <button className="chatgpt-primary" type="button" disabled={disabled} onClick={onSetup}>
        <Download size={15} /> {settingUp ? "Setting up ChatGPT…" : "Set up & Sign in"}
      </button>}
      {retry && <button type="button" disabled={disabled} onClick={() => onAction("status")}><RefreshCw size={15} /> Check again</button>}
      {connected && <>
        {(mode === "dialog" || !selected) && <button className="chatgpt-primary" type="button" disabled={disabled} onClick={() => onAction("use")}>
          {selected ? "Open Live Assistant" : "Use ChatGPT"}
        </button>}
        <button type="button" disabled={disabled} onClick={() => onAction("logout")}>Disconnect ChatGPT</button>
      </>}
    </div>}
  </section>;
}

export function ChatGptConnect({ mode, onReady, disabled = false }: { mode: Mode; onReady: () => void; disabled?: boolean }) {
  const projectId = useStudio(s => s.job.id);
  const aiOff = useSyncExternalStore(subscribeAiPrivacy, () => isProjectAiOff(projectId), () => true);
  const busy = useProjectActivity(s => s.activeActivities > 0 || s.switching);
  const selected = useAssistantProvider(s => s.provider === "chatgpt");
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
      request: chatGptConnection,
      allowed: () => useStudio.getState().job.id === projectId && !isProjectAiOff(projectId),
      busy: () => current.current.disabled || isProjectActivityBusy(),
      visible: () => document.visibilityState !== "hidden",
      choice: useAssistantProvider.getState,
      render: (state, working) => setView({ state, working }),
      select: () => {
        useAssistantProvider.getState().setProvider("chatgpt");
        void ensureMcpHostConnected("codex");
        current.current.onReady();
      },
      changed: () => window.dispatchEvent(new Event(CHATGPT_CONNECTION_CHANGED)),
    });
    controller.current = panel;
    const check = () => void panel.run("status");
    document.addEventListener("visibilitychange", check);
    window.addEventListener(CHATGPT_CONNECTION_CHANGED, check);
    check();
    return () => {
      controller.current = null;
      panel.close();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener(CHATGPT_CONNECTION_CHANGED, check);
    };
  }, [projectId, aiOff]);

  async function handleOneClickSetup() {
    setSettingUp(true);
    setSetupNote("Setting up ChatGPT sign-in automatically (no terminal needed)…");
    const res = await setupAiProviderRuntime("chatgpt");
    setSettingUp(false);
    setSetupNote(
      res.ok
        ? "ChatGPT sign-in is ready — opening browser…"
        : "Automatic ChatGPT setup could not finish on this computer. Check your connection and try again.",
    );
    if (res.ok) {
      await ensureMcpHostConnected("codex");
      await controller.current?.run("login");
    }
  }

  return <ChatGptCard mode={mode} state={aiOff ? "off" : view.state} working={view.working} busy={busy || disabled}
    selected={selected} setupNote={setupNote} settingUp={settingUp} onSetup={() => void handleOneClickSetup()}
    onAction={action => void controller.current?.run(action)} />;
}
