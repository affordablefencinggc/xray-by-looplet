import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, CheckCircle2, Copy, ExternalLink, Plug, RefreshCw, ShieldCheck, Zap } from "lucide-react";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { ChatGptConnect } from "./assistant/ChatGptConnect";
import { ClaudeConnect } from "./assistant/ClaudeConnect";
import { GeminiOAuthConnect } from "./assistant/GeminiOAuthConnect";
import {
  MCP_TOOL_GROUPS,
  XRAY_MCP_CATALOG_VERSION,
  XRAY_MCP_HTTP_DEFAULT_URL,
  useMcpGovernance,
  type McpGrantLevel,
  type McpToolGroupLevel,
} from "./assistant/mcpGovernance";
import {
  MCP_HOSTS_CHANGED_EVENT,
  connectAllInstalledMcpHosts,
  listMcpHosts,
  setMcpHostConnected,
  type McpHostId,
  type McpHostStatus,
} from "./assistant/mcpHosts";
import { buildXrayConnectRecipes, XRAY_CONNECT_TEST_QUESTION } from "./assistant/mcpConnectRecipes";
import { useLiveAssistant } from "./liveAssistantState";
import { GLOSSARY } from "./glossary";
import { safeErrorText } from "../lib/credentialShapes";

type LocalMcpStatus = {
  listening: boolean;
  endpoint: string;
  helpUrl: string;
  catalog: string;
  grantLevel: string;
  planMode: boolean;
  webviewBridged?: boolean;
  liveToolCount?: number;
};

const isNativeDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function McpConnectionButton() {
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [config, setConfig] = useState("");
  const [status, setStatus] = useState("");
  const [tools, setTools] = useState<string[]>([]);
  const [standaloneDesktop, setStandaloneDesktop] = useState(false);
  const [localHttp, setLocalHttp] = useState<LocalMcpStatus | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [hosts, setHosts] = useState<McpHostStatus[]>([]);
  const [busyHostId, setBusyHostId] = useState<string | null>(null);
  const [hostNote, setHostNote] = useState("");

  const policy = useMcpGovernance((s) => s.policy);
  const setGrantLevel = useMcpGovernance((s) => s.setGrantLevel);
  const setPlanMode = useMcpGovernance((s) => s.setPlanMode);
  const setGroupLevel = useMcpGovernance((s) => s.setGroupLevel);

  async function syncNativeMcpGovernance(nextGrant: McpGrantLevel, nextPlan: boolean) {
    if (!isNativeDesktop()) return;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const updated = await invoke<LocalMcpStatus>("xray_mcp_http_configure", {
        grantLevel: nextGrant,
        planMode: nextPlan,
      });
      setLocalHttp(updated);
    } catch {
      /* ignore when outside desktop bridge */
    }
  }

  async function refreshHosts() {
    if (!isNativeDesktop()) return;
    const list = await listMcpHosts();
    setHosts(list);
  }

  async function toggleHost(hostId: McpHostId, connect: boolean) {
    setBusyHostId(hostId);
    setHostNote("");
    try {
      const updated = await setMcpHostConnected(hostId, connect);
      if (updated) {
        setHosts((prev) => prev.map((h) => (h.id === updated.id ? updated : h)));
        setHostNote(
          connect
            ? `${updated.name} is now connected to X-Ray. Start a new chat in ${updated.name} to use X-Ray tools.`
            : `Disconnected X-Ray from ${updated.name}.`,
        );
      }
    } catch (error) {
      setHostNote(error instanceof Error ? error.message : "Could not update app connection.");
    } finally {
      setBusyHostId(null);
    }
  }

  async function connectAllHosts() {
    setBusyHostId("__all__");
    setHostNote("");
    try {
      const updated = await connectAllInstalledMcpHosts();
      setHosts(updated);
      const count = updated.filter((h) => h.connected).length;
      setHostNote(
        count > 0
          ? `Connected ${count} AI ${count === 1 ? "app" : "apps"} to live X-Ray MCP — no terminal commands needed.`
          : "No installed AI apps were detected automatically. Click Connect beside any app below to pre-configure it.",
      );
    } catch (error) {
      setHostNote(error instanceof Error ? error.message : "Could not connect installed AI apps.");
    } finally {
      setBusyHostId(null);
    }
  }

  useEffect(() => {
    if (!open || !isNativeDesktop()) return;
    let active = true;
    const sync = async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const [st, hostList] = await Promise.all([
          invoke<LocalMcpStatus>("xray_mcp_http_configure", {
            grantLevel: policy.grantLevel,
            planMode: policy.planMode,
          }),
          listMcpHosts(),
        ]);
        if (active) {
          setLocalHttp(st);
          setHosts(hostList);
        }
      } catch {
        /* ignore */
      }
    };
    void sync();
    const onHostsChanged = () => void refreshHosts();
    window.addEventListener(MCP_HOSTS_CHANGED_EVENT, onHostsChanged);
    return () => {
      active = false;
      window.removeEventListener(MCP_HOSTS_CHANGED_EVENT, onHostsChanged);
    };
  }, [open, policy.grantLevel, policy.planMode]);

  function copyValue(id: string, value: string) {
    void navigator.clipboard.writeText(value).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    });
  }

  async function readJsonOrDetectStandalone(response: Response): Promise<Record<string, unknown> | null> {
    const ct = response.headers.get("content-type") || "";
    const text = await response.text();
    if (!ct.includes("application/json") || text.trimStart().startsWith("<")) {
      return null;
    }
    return JSON.parse(text) as Record<string, unknown>;
  }

  async function load() {
    setStandaloneDesktop(false);
    setStatus("Loading external stdio MCP settings…");
    try {
      const response = await fetch("/api/mcp-connection");
      const data = await readJsonOrDetectStandalone(response);
      if (!data) {
        setStandaloneDesktop(true);
        setConfig("");
        setStatus(
          isNativeDesktop()
            ? "Use the live local Streamable HTTP MCP endpoint above (http://127.0.0.1:47821/mcp) to connect Claude Code, Codex, Cursor, VS Code or Gemini CLI."
            : "External stdio MCP requires the local X-Ray server. Use the built-in Live Assistant, or run X-Ray Desktop to expose local MCP.",
        );
        return;
      }
      if (!response.ok) throw Error(safeErrorText(data.error, "External MCP request failed."));
      setConfig(JSON.stringify(data.config, null, 2));
      setStatus("Configuration ready. Test the external MCP server below.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? safeErrorText(error.message, "External MCP configuration unavailable.")
          : "External MCP configuration unavailable.",
      );
    }
  }

  async function inspect() {
    setChecking(true);
    setTools([]);
    setStatus("Starting an external MCP client and testing the engine…");
    try {
      const response = await fetch("/api/mcp-connection", { method: "POST" });
      const data = await readJsonOrDetectStandalone(response);
      if (!data) {
        setStandaloneDesktop(true);
        setStatus(
          "External stdio MCP testing is available when running the local X-Ray web server. In X-Ray Desktop, use the live Streamable HTTP MCP server above.",
        );
        return;
      }
      if (!response.ok) throw Error(safeErrorText(data.error, "External MCP check failed."));
      const toolList = Array.isArray(data.tools) ? (data.tools as string[]) : [];
      setTools(toolList);
      setStatus(`External MCP verified: ${toolList.length} engine tools discovered and engine_info executed successfully.`);
    } catch (error) {
      setStatus(
        error instanceof Error
          ? safeErrorText(error.message, "External MCP check failed.")
          : "External MCP check failed.",
      );
    } finally {
      setChecking(false);
    }
  }

  const endpointUrl = localHttp?.endpoint || XRAY_MCP_HTTP_DEFAULT_URL;
  const recipes = buildXrayConnectRecipes(endpointUrl);

  return (
    <>
      <button
        type="button"
        className="pill"
        aria-label="MCP connections"
        title={GLOSSARY.mcp}
        onClick={() => setOpen(true)}
      >
        <Plug size={16} /> MCP
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <WorkspaceDialog title={`AI & MCP connections · ${XRAY_MCP_CATALOG_VERSION}`} onClose={() => setOpen(false)}>
          <div className="mcp-connection-body" style={{ display: "grid", gap: "14px" }}>
            <section aria-label="One-click provider login" style={{ display: "grid", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <strong>1. Sign in with your AI account (no API key)</strong>
                <small style={{ opacity: 0.72 }}>Browser OAuth · Provider keeps your credentials</small>
              </div>
              <ChatGptConnect
                mode="dialog"
                onReady={() => {
                  setOpen(false);
                  useLiveAssistant.setState({ open: true });
                }}
              />
              <ClaudeConnect
                mode="dialog"
                onReady={() => {
                  setOpen(false);
                  useLiveAssistant.setState({ open: true });
                }}
              />
              <GeminiOAuthConnect
                mode="dialog"
                onReady={() => {
                  setOpen(false);
                  useLiveAssistant.setState({ open: true });
                }}
              />
            </section>

            <section
              aria-label="One-click connect AI apps"
              style={{
                display: "grid",
                gap: "10px",
                padding: "14px",
                borderRadius: "10px",
                border: "1px solid var(--color-line)",
                background: "var(--color-paper, #faf8f3)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Zap size={16} /> 2. Connect your AI apps (1 click, no terminal)
                </strong>
                {isNativeDesktop() && (
                  <div style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="pill"
                      disabled={busyHostId !== null}
                      onClick={() => void connectAllHosts()}
                    >
                      <Plug size={14} />
                      {busyHostId === "__all__" ? "Connecting…" : "Connect all detected"}
                    </button>
                    <button
                      type="button"
                      className="pill"
                      disabled={busyHostId !== null}
                      aria-label="Refresh detected AI apps"
                      onClick={() => void refreshHosts()}
                    >
                      <RefreshCw size={14} />
                    </button>
                  </div>
                )}
              </div>
              <p style={{ margin: 0, fontSize: "13px", opacity: 0.8 }}>
                X-Ray configures your AI apps automatically — no copying URLs or typing terminal commands. Connected apps
                drive your open 2D/3D workspace directly under your safety controls below.
              </p>
              {hostNote && (
                <p role="status" style={{ margin: 0, fontSize: "12px", fontWeight: 600, color: "#15803d" }}>
                  {hostNote}
                </p>
              )}
              {isNativeDesktop() ? (
                <div style={{ display: "grid", gap: "8px" }}>
                  {hosts.map((host) => {
                    const busy = busyHostId === host.id || busyHostId === "__all__";
                    return (
                      <div
                        key={host.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "10px",
                          padding: "8px 10px",
                          borderRadius: "8px",
                          border: "1px solid var(--color-line)",
                          flexWrap: "wrap",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                            {host.connected && <CheckCircle2 size={14} color="#15803d" />}
                            {host.name}
                          </strong>{" "}
                          <small
                            style={{
                              fontWeight: 600,
                              color: host.connected ? "#15803d" : host.installed ? "inherit" : undefined,
                              opacity: host.connected ? 1 : 0.72,
                            }}
                          >
                            · {host.connected ? "Connected" : host.installed ? "Detected" : "Not installed"}
                          </small>
                          <div style={{ fontSize: "12px", opacity: 0.78 }}>{host.detail}</div>
                        </div>
                        <button
                          type="button"
                          className="pill"
                          disabled={busy}
                          onClick={() => void toggleHost(host.id, !host.connected)}
                        >
                          {busy ? "Saving…" : host.connected ? "Disconnect" : "Connect"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: "grid", gap: "8px" }}>
                  {recipes
                    .filter((r) => r.primary.kind === "link")
                    .map((recipe) => (
                      <div
                        key={recipe.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "10px",
                          padding: "8px 10px",
                          borderRadius: "8px",
                          border: "1px solid var(--color-line)",
                          flexWrap: "wrap",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <strong>{recipe.name}</strong> <small style={{ opacity: 0.7 }}>· 1 click</small>
                          <div style={{ fontSize: "12px", opacity: 0.78 }}>{recipe.enableInChatHint}</div>
                        </div>
                        <a
                          className="pill"
                          href={recipe.primary.value}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink size={14} /> {recipe.primary.label}
                        </a>
                      </div>
                    ))}
                  <small style={{ opacity: 0.75 }}>
                    Open X-Ray Desktop for automatic 1-click connection to Claude Code, Claude Desktop, Gemini CLI, Codex,
                    Cursor, and VS Code.
                  </small>
                </div>
              )}
            </section>

            <section
              aria-label="MCP server governance"
              style={{
                display: "grid",
                gap: "10px",
                padding: "14px",
                borderRadius: "10px",
                border: "1px solid var(--color-line)",
                background: "var(--color-paper, #faf8f3)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <ShieldCheck size={16} /> 3. Guided MCP Server &amp; Governance
                </strong>
                <small style={{ fontWeight: 600, color: localHttp?.listening ? "#15803d" : "inherit" }}>
                  {localHttp?.listening
                    ? localHttp.webviewBridged && (localHttp.liveToolCount ?? 0) > 0
                      ? `Live · ${localHttp.liveToolCount} live tools bridged`
                      : "Live · Local desktop bridge"
                    : `Desktop endpoint · ${endpointUrl}`}
                </small>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}>
                  <span>Grant level</span>
                  <select
                    aria-label="MCP grant level"
                    value={policy.grantLevel}
                    onChange={(e) => {
                      const next = e.target.value === "read" ? "read" : "drafts";
                      setGrantLevel(next);
                      void syncNativeMcpGovernance(next, policy.planMode);
                    }}
                  >
                    <option value="drafts">Drafts &amp; Edits (with gates)</option>
                    <option value="read">Read-only (no writes)</option>
                  </select>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={policy.planMode}
                    onChange={(e) => {
                      setPlanMode(e.target.checked);
                      void syncNativeMcpGovernance(policy.grantLevel, e.target.checked);
                    }}
                  />
                  <span>Plan mode brake (preview writes without saving)</span>
                </label>
              </div>

              <details>
                <summary style={{ cursor: "pointer", fontSize: "13px", fontWeight: 600 }}>
                  Tool groups ({MCP_TOOL_GROUPS.length} server-enforced groups)
                </summary>
                <div style={{ display: "grid", gap: "6px", marginTop: "8px" }}>
                  {MCP_TOOL_GROUPS.map((group) => (
                    <div
                      key={group.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        fontSize: "12px",
                        padding: "6px 8px",
                        borderRadius: "6px",
                        border: "1px solid var(--color-line)",
                      }}
                    >
                      <span style={{ minWidth: 0 }}>
                        <strong>{group.label}</strong>
                        <br />
                        {/* Preflight makes `small` 80% of its parent: 9.6 px here without a size. */}
                        <small style={{ opacity: 0.72, fontSize: "12px" }}>{group.description}</small>
                      </span>
                      <select
                        aria-label={`Tool group ${group.label}`}
                        value={policy.groupLevels[group.key]}
                        onChange={(e) => setGroupLevel(group.key, e.target.value as McpToolGroupLevel)}
                      >
                        {group.allowedLevels.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl === "off" ? "Off" : lvl === "ask" ? "Ask me first" : "Allowed"}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </details>
            </section>

            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Manual setup &amp; advanced MCP URL
              </summary>
              <div style={{ display: "grid", gap: "8px", marginTop: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                  <code style={{ fontSize: "12px" }}>{endpointUrl}</code>
                  <button
                    type="button"
                    className="pill"
                    onClick={() => copyValue("mcp-url", endpointUrl)}
                  >
                    {copiedId === "mcp-url" ? <Check size={14} /> : <Copy size={14} />}
                    {copiedId === "mcp-url" ? "Copied URL" : "Copy MCP URL"}
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: "13px", opacity: 0.8 }}>
                  Any connected AI app calls <code>xray_bootstrap</code> first so X-Ray guides it through the right structural,
                  egress, MEP and QS steps automatically. Test question: <em>“{XRAY_CONNECT_TEST_QUESTION}”</em>
                </p>
                {recipes.map((recipe) => (
                  <div
                    key={recipe.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--color-line)",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <strong>{recipe.name}</strong>{" "}
                      <small style={{ opacity: 0.7 }}>· {recipe.effort}</small>
                      <div style={{ fontSize: "12px", opacity: 0.78 }}>{recipe.enableInChatHint}</div>
                    </div>
                    {recipe.primary.kind === "link" ? (
                      <a
                        className="pill"
                        href={recipe.primary.value}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink size={14} /> {recipe.primary.label}
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="pill"
                        onClick={() => copyValue(recipe.id, recipe.primary.value)}
                      >
                        {copiedId === recipe.id ? <Check size={14} /> : <Copy size={14} />}
                        {copiedId === recipe.id ? "Copied" : recipe.primary.label}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </details>

            <details
              className="external-mcp-details"
              onToggle={(event) => {
                if (event.currentTarget.open) void load();
              }}
            >
              <summary>Advanced · External MCP clients (stdio)</summary>
              <p>
                Connect Claude Desktop, Cursor or another MCP-compatible client to the X-Ray engine on this computer.
                Your external model launches the server when it connects.
              </p>
              <p role="status">{status}</p>
              {!standaloneDesktop && (
                <>
                  <button
                    type="button"
                    className="pill"
                    disabled={checking || !config}
                    onClick={() => void inspect()}
                  >
                    <RefreshCw size={16} /> Test external connection
                  </button>
                  <p>
                    Transport: <strong>stdio</strong>. No URL, port or built-in model selection is required.
                  </p>
                  <details open>
                    <summary>External client configuration</summary>
                    <pre>{config || "Configuration unavailable on this host."}</pre>
                  </details>
                  <button
                    type="button"
                    className="pill"
                    disabled={!config}
                    onClick={() => {
                      void navigator.clipboard.writeText(config).then(
                        () => setStatus("External MCP configuration copied."),
                        () => setStatus("Clipboard unavailable. Select the configuration text to copy it."),
                      );
                    }}
                  >
                    <Copy size={16} /> Copy configuration
                  </button>
                </>
              )}
              {!!tools.length && (
                <details>
                  <summary>Verified external tools ({tools.length})</summary>
                  <ul>
                    {tools.map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                  </ul>
                </details>
              )}
            </details>
          </div>
        </WorkspaceDialog>,
          document.querySelector(".workbench") ?? document.body,
        )}
    </>
  );
}
